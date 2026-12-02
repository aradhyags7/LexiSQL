"""Model adapters with shared decoding settings and recorded provider usage."""

from dataclasses import dataclass
from typing import Literal

import httpx

from backend.config import settings


Provider = Literal["auto", "ollama", "openai", "gemini"]


@dataclass(frozen=True)
class Decoding:
    temperature: float = 0.0
    seed: int = 42
    max_tokens: int = 1024


@dataclass(frozen=True)
class ModelResponse:
    text: str
    model_id: str
    input_tokens: int | None
    output_tokens: int | None


def configured_providers(provider: Provider) -> list[str]:
    available = ["ollama"]
    if settings.openai_key.get_secret_value():
        available.insert(0, "openai")
    if settings.gemini_key.get_secret_value():
        available.insert(0, "gemini")
    return available if provider == "auto" else [provider] if provider in available else []


async def request_model(provider: str, prompt: str, decoding: Decoding) -> ModelResponse | None:
    if provider not in configured_providers("auto"):
        return None
    try:
        async with httpx.AsyncClient(timeout=45.0, trust_env=False) as client:
            if provider == "ollama":
                model = settings.ollama_model
                response = await client.post(f"{str(settings.ollama_url).rstrip('/')}/api/generate", json={
                    "model": model, "prompt": prompt, "stream": False, "think": False,
                    "options": {"temperature": decoding.temperature, "seed": decoding.seed,
                                "num_predict": decoding.max_tokens},
                })
                response.raise_for_status()
                data = response.json()
                text = data.get("response")
                usage = (data.get("prompt_eval_count"), data.get("eval_count"))
                model = data.get("model") or model
            elif provider == "openai":
                model = settings.openai_model
                response = await client.post(str(settings.openai_url), headers={
                    "Authorization": f"Bearer {settings.openai_key.get_secret_value()}",
                }, json={
                    "model": model, "messages": [{"role": "user", "content": prompt}],
                    "temperature": decoding.temperature, "seed": decoding.seed, "max_tokens": decoding.max_tokens,
                })
                response.raise_for_status()
                data = response.json()
                text = data["choices"][0]["message"]["content"]
                usage = (data.get("usage", {}).get("prompt_tokens"), data.get("usage", {}).get("completion_tokens"))
                model = data.get("model") or model
            else:
                model = settings.gemini_model
                response = await client.post(
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
                    headers={"x-goog-api-key": settings.gemini_key.get_secret_value()},
                    json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {
                        "temperature": decoding.temperature, "seed": decoding.seed, "maxOutputTokens": decoding.max_tokens,
                    }},
                )
                response.raise_for_status()
                data = response.json()
                parts = data["candidates"][0]["content"]["parts"]
                text = "".join(item.get("text", "") for item in parts if not item.get("thought"))
                usage = (data.get("usageMetadata", {}).get("promptTokenCount"),
                         data.get("usageMetadata", {}).get("candidatesTokenCount"))
                model = data.get("modelVersion") or model
        if isinstance(text, str) and text.strip():
            return ModelResponse(text, f"{provider}/{model}", *usage)
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError):
        return None
    return None
