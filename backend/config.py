"""Configuration for the local LexiSQL application."""

import os
from pathlib import Path

from pydantic import BaseModel, Field, HttpUrl, SecretStr


ROOT = Path(__file__).resolve().parent


class Settings(BaseModel):
    database: Path = ROOT / "database" / "legal_cases.db"
    dataset_directory: Path = ROOT.parent / "datasets"
    access_tokens: SecretStr = SecretStr("[]")
    require_read_auth: bool = False
    cors_origins: tuple[HttpUrl, ...] = (
        HttpUrl("http://127.0.0.1:5173"),
        HttpUrl("http://localhost:5173"),
    )
    row_limit: int = Field(default=500, ge=1, le=10_000)
    result_byte_limit: int = Field(default=2_000_000, ge=256, le=20_000_000)
    query_timeout_ms: int = Field(default=1_500, ge=10, le=60_000)
    vm_steps: int = Field(default=2_000_000, ge=1_000, le=100_000_000)
    correction_attempts: int = Field(default=2, ge=0, le=3)
    ollama_url: HttpUrl = HttpUrl("http://127.0.0.1:11434")
    ollama_model: str = "llama3"
    embedding_model: str = ""
    openai_url: HttpUrl = HttpUrl("https://api.openai.com/v1/chat/completions")
    openai_model: str = "gpt-4o-mini"
    openai_key: SecretStr = SecretStr("")
    gemini_model: str = "gemini-2.5-flash"
    gemini_key: SecretStr = SecretStr("")


def load_settings() -> Settings:
    values = {}
    variables = {
        "database": "LEXISQL_DATABASE",
        "dataset_directory": "LEXISQL_DATASET_DIRECTORY",
        "access_tokens": "LEXISQL_ACCESS_TOKENS",
        "require_read_auth": "LEXISQL_REQUIRE_READ_AUTH",
        "cors_origins": "LEXISQL_CORS_ORIGINS",
        "row_limit": "LEXISQL_ROW_LIMIT",
        "result_byte_limit": "LEXISQL_RESULT_BYTES",
        "query_timeout_ms": "LEXISQL_QUERY_TIMEOUT_MS",
        "vm_steps": "LEXISQL_VM_STEPS",
        "correction_attempts": "LEXISQL_CORRECTION_ATTEMPTS",
        "embedding_model": "LEXISQL_EMBEDDING_MODEL",
        "ollama_url": "OLLAMA_URL",
        "ollama_model": "OLLAMA_MODEL",
        "openai_url": "OPENAI_BASE_URL",
        "openai_model": "OPENAI_MODEL",
        "openai_key": "OPENAI_API_KEY",
        "gemini_model": "GEMINI_MODEL",
        "gemini_key": "GEMINI_API_KEY",
    }
    for name, variable in variables.items():
        if variable in os.environ:
            value = os.environ[variable]
            values[name] = tuple(item.strip() for item in value.split(",") if item.strip()) if name == "cors_origins" else value
    return Settings(**values)


settings = load_settings()
