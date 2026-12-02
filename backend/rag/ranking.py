"""Corpus-sized lexical, fuzzy, and rank-fusion primitives."""

import math
import re
from collections import Counter
from difflib import SequenceMatcher
from functools import lru_cache
from typing import Iterable

import httpx

from backend.config import settings


STOP_WORDS = frozenset("a an the of for on in by to which how many was were is are did give me all find show list their".split())


def tokens(text: str) -> list[str]:
    return re.findall(r"[a-z0-9]+", text.lower())


class BM25:
    def __init__(self, documents: Iterable[str]):
        self.documents = tuple(Counter(setup) for setup in (tokens(text) for text in documents))
        frequencies = Counter(word for document in self.documents for word in document)
        self.average = sum(sum(doc.values()) for doc in self.documents) / max(1, len(self.documents)) or 1
        self.weights = {word: math.log1p((len(self.documents) - frequency + 0.5) / (frequency + 0.5))
                        for word, frequency in frequencies.items()}

    def scores(self, question: str) -> dict[int, float]:
        query = set(tokens(question)) - STOP_WORDS
        scores = {}
        for index, document in enumerate(self.documents):
            length = sum(document.values())
            score = sum(self.weights[word] * document[word] * 2.2 /
                        (document[word] + 1.2 * (0.25 + 0.75 * length / self.average))
                        for word in query & document.keys())
            if score:
                scores[index] = score
        return scores


def phrase_hits(question: str, phrases: Iterable[str]) -> list[str]:
    query = " " + " ".join(tokens(question)) + " "
    return [phrase for phrase in dict.fromkeys(phrases) if " " + " ".join(tokens(phrase)) + " " in query]


def fuzzy_hits(question: str, phrases: Iterable[str]) -> list[str]:
    query = {word for word in tokens(question) if len(word) >= 5}
    return [
        phrase for phrase in phrases if len(tokens(phrase)) == 1 and len(phrase) >= 5
        and any(word != phrase and abs(len(word) - len(phrase)) <= 2
                and SequenceMatcher(None, word, phrase.lower()).ratio() >= 0.84 for word in query)
    ]


def reciprocal_ranks(*rankings: dict[int, float]) -> dict[int, float]:
    fused: Counter = Counter()
    for ranking in rankings:
        for rank, key in enumerate(sorted(ranking, key=lambda item: (-ranking[item], item)), start=1):
            fused[key] += 1 / (20 + rank)
    return dict(fused)


def _embed(url: str, model: str, inputs: list[str]) -> list[list[float]]:
    response = httpx.post(f"{url.rstrip('/')}/api/embed", json={"model": model, "input": inputs}, timeout=5)
    response.raise_for_status()
    vectors = response.json()["embeddings"]
    if len(vectors) != len(inputs) or not vectors or not vectors[0] or any(
        len(vector) != len(vectors[0]) or not all(math.isfinite(value) for value in vector) for vector in vectors
    ):
        raise ValueError("Invalid embedding response.")
    return vectors


@lru_cache(maxsize=4)
def _corpus_embeddings(url: str, model: str, docs: tuple[str, ...]) -> tuple[tuple[float, ...], ...]:
    return tuple(tuple(vector) for vector in _embed(url, model, list(docs)))


def dense_scores(question: str, docs: tuple[str, ...]) -> tuple[dict[int, float], str]:
    model = settings.embedding_model
    if not model:
        return {}, "not_configured"
    url = str(settings.ollama_url)
    try:
        corpus = _corpus_embeddings(url, model, docs)
        query = _embed(url, model, [question])[0]
        scores = {}
        for index, vector in enumerate(corpus):
            norm = math.hypot(*query) * math.hypot(*vector)
            if norm and len(query) == len(vector):
                scores[index] = sum(a * b for a, b in zip(query, vector)) / norm
        return dict(sorted(scores.items(), key=lambda item: -item[1])[:12]), "available"
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        return {}, "unavailable"
