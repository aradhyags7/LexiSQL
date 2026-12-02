"""Reproducible model-based ablation and strict result comparison."""

import argparse
import asyncio
import csv
import hashlib
import json
import math
import sqlite3
import statistics
import tempfile
import time
from collections import Counter
from contextlib import closing
from dataclasses import asdict
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from backend.config import settings
from backend.execution.db_executor import DBExecutor
from backend.generator.answering import model_answer
from backend.generator.providers import Decoding, configured_providers
from backend.generator.sql_generator import generator
from backend.planning.query_plan import clarification, interpret
from backend.rag.retriever import retriever


CONDITIONS = {"B0": "full", "B1": "schema", "B2": "lexical", "B3": "hybrid", "B4": "hybrid", "B5": "hybrid"}
CORPUS_PATH = Path(__file__).with_name("corpus.json")


class EvaluationCase(BaseModel):
    id: str
    question: str
    category: str
    difficulty: Literal["easy", "medium", "hard"]
    split: Literal["development", "candidate"]
    expected: Literal["answer", "clarification", "refusal"] = "answer"
    sql: str | None = None
    ordered: bool = False
    duplicates: Literal["preserve", "ignore"] = "preserve"
    entities: list[str] = Field(default_factory=list)
    concepts: list[str] = Field(default_factory=list)
    semantics: str
    paraphrase_group: str | None = None


def load_corpus() -> list[EvaluationCase]:
    entries = [EvaluationCase.model_validate(entry) for entry in json.loads(CORPUS_PATH.read_text(encoding="utf-8"))]
    if len({entry.id for entry in entries}) != len(entries):
        raise ValueError("Benchmark IDs must be unique.")
    if any((entry.expected == "answer") != bool(entry.sql) for entry in entries):
        raise ValueError("Exactly the answerable cases require reference SQL.")
    return entries


def row_equal(left: list, right: list) -> bool:
    return len(left) == len(right) and all(
        math.isclose(a, b, abs_tol=1e-8, rel_tol=1e-8)
        if type(a) in {int, float} and type(b) in {int, float} and (isinstance(a, float) or isinstance(b, float))
        else type(a) is type(b) and a == b
        for a, b in zip(left, right)
    )


def equivalent(actual: dict, expected: dict, *, ordered: bool, preserve_duplicates: bool = True) -> bool:
    if any(not result["success"] or result["truncated"] for result in (actual, expected)):
        return False
    if len(actual["columns"]) != len(expected["columns"]):
        return False
    rows = actual["row_values"]
    reference = expected["row_values"]
    if not preserve_duplicates:
        rows = [list(row) for row in dict.fromkeys(map(tuple, rows))]
        reference = [list(row) for row in dict.fromkeys(map(tuple, reference))]
    if len(rows) != len(reference):
        return False
    if ordered:
        return all(row_equal(a, b) for a, b in zip(rows, reference))
    exact = Counter(map(tuple, rows)) == Counter(map(tuple, reference))
    if exact or all(not isinstance(value, float) for row in [*rows, *reference] for value in row):
        return exact
    # Maximum matching avoids assigning a near-equal floating row to the wrong counterpart.
    edges = [[j for j, candidate in enumerate(reference) if row_equal(row, candidate)] for row in rows]
    assigned: dict[int, int] = {}

    def match(row: int, visited: set[int]) -> bool:
        for candidate in edges[row]:
            if candidate in visited:
                continue
            visited.add(candidate)
            if candidate not in assigned or match(assigned[candidate], visited):
                assigned[candidate] = row
                return True
        return False

    return all(match(row, set()) for row in range(len(rows)))


def precision_recall(found: set[str], expected: list[str]) -> tuple[float | None, float | None]:
    if not expected:
        return None, None
    matched = len(found.intersection(expected))
    return matched / len(found) if found else 0.0, matched / len(set(expected))


def interval(successes: int, total: int) -> list[float] | None:
    if not total:
        return None
    p, z = successes / total, 1.96
    center = (p + z * z / (2 * total)) / (1 + z * z / total)
    radius = z * math.sqrt(p * (1 - p) / total + z * z / (4 * total * total)) / (1 + z * z / total)
    return [round(max(0, center - radius), 4), round(min(1, center + radius), 4)]


def summarize(rows: list[dict]) -> dict:
    attempted = [row for row in rows if row["outcome"] != "provider_unavailable"]
    answers = [row for row in attempted if row["expected"] == "answer"]
    corrected = [row for row in attempted if row["correction_attempts"]]
    refusal_cases = [row for row in attempted if row["expected"] == "refusal"]
    ambiguity_cases = [row for row in attempted if row["expected"] == "clarification"]
    predicted_ambiguity = [row for row in attempted if row["outcome"] == "clarification"]
    timings = sorted(row["latency_ms"] for row in rows)

    def rate(group, predicate):
        return sum(predicate(row) for row in group) / len(group) if group else None

    def average(key):
        return statistics.fmean(row[key] for row in attempted if row[key] is not None) if any(
            row[key] is not None for row in attempted
        ) else None

    paraphrases = {row["paraphrase_group"] for row in attempted if row["paraphrase_group"]}
    grouped = [[row for row in attempted if row["paraphrase_group"] == group] for group in sorted(paraphrases)]
    checked_pairs = [group for group in grouped if len(group) > 1]
    successes = sum(row["correct"] for row in answers)
    return {
        "queries": len(rows), "scored": len(attempted), "provider_unavailable": len(rows) - len(attempted),
        "accuracy": rate(answers, lambda row: row["correct"]),
        "accuracy_ci_95": interval(successes, len(answers)),
        "overall_policy_accuracy": rate(attempted, lambda row: row["correct"]),
        "valid_sql_rate": rate(answers, lambda row: row["valid"]),
        "ambiguity_recall": rate(ambiguity_cases, lambda row: row["outcome"] == "clarification"),
        "ambiguity_precision": rate(predicted_ambiguity, lambda row: row["expected"] == "clarification"),
        "refusal_rate": rate(refusal_cases, lambda row: row["outcome"] == "refusal"),
        "correction_success_rate": rate(corrected, lambda row: row["outcome"] == "answer"),
        "paraphrase_group_success": rate(checked_pairs, lambda group: all(row["correct"] for row in group)),
        "schema_precision": average("schema_precision"), "schema_recall": average("schema_recall"),
        "concept_precision": average("concept_precision"), "concept_recall": average("concept_recall"),
        "retrieval_overhead_ms": average("retrieval_ms"),
        "median_ms": statistics.median(timings) if timings else None,
        "p95_ms": timings[math.ceil(len(timings) * 0.95) - 1] if timings else None,
        "model_calls": sum(row["model_calls"] for row in rows),
        "input_tokens_recorded": sum(row["input_tokens"] for row in rows if row["input_tokens"] is not None),
        "output_tokens_recorded": sum(row["output_tokens"] for row in rows if row["output_tokens"] is not None),
        "calls_with_usage": sum(row["calls_with_usage"] for row in rows),
    }


def snapshot_hash(path: Path) -> str:
    with path.open("rb") as snapshot:
        return hashlib.file_digest(snapshot, "sha256").hexdigest()


async def run_experiment(cases: list[EvaluationCase], databases: list[DBExecutor], provider: str,
                         conditions: list[str], *, decoding: Decoding = Decoding(), record_prompts: bool = False) -> dict:
    with tempfile.TemporaryDirectory(prefix="lexisql-evaluation-") as directory:
        frozen = []
        for index, database in enumerate(databases):
            path = Path(directory) / str(index) / database.db_path.name
            path.parent.mkdir()
            with closing(sqlite3.connect(database.db_path.resolve().as_uri() + "?mode=ro", uri=True)) as source:
                with closing(sqlite3.connect(path)) as copy:
                    source.backup(copy)
            frozen.append(DBExecutor(path, config=database.config))
        return await _evaluate(cases, frozen, provider, conditions, decoding, record_prompts)


async def _evaluate(cases: list[EvaluationCase], databases: list[DBExecutor], provider: str,
                    conditions: list[str], decoding: Decoding, record_prompts: bool) -> dict:
    if not cases or not databases or not conditions or any(condition not in {*CONDITIONS, "offline"} for condition in conditions):
        raise ValueError("Select evaluation cases, snapshots, and valid conditions.")
    if set(conditions) != {"offline"} and (provider == "auto" or provider not in configured_providers("auto")):
        raise ValueError("Select one configured model provider for all LLM conditions.")
    reference = {}
    for case in cases:
        if case.sql:
            result = [db.execute(case.sql) for db in databases]
            if any(not row["success"] or row["truncated"] for row in result):
                raise ValueError(f"Reference output for {case.id} failed or was truncated.")
            reference[case.id] = result

    output = {}
    models = set()
    for condition in conditions:
        rows = []
        unavailable = False
        for case in cases:
            started = time.perf_counter()
            context = retriever.retrieve(case.question, mode=CONDITIONS.get(condition, "schema"))
            plan = interpret(case.question) if condition in {"B4", "B5"} else None
            answer = None
            sql = ""
            calls = []
            if condition in {"B4", "B5"} and clarification(case.question):
                outcome = "clarification"
            elif condition == "offline":
                sql = generator.generate_heuristic(case.question)
                result = databases[0].execute(sql)
                outcome = "answer" if result["success"] else result["error_code"]
            elif unavailable:
                outcome = "provider_unavailable"
            else:
                answer = await model_answer(
                    provider, case.question, context, databases[0], plan=plan, decoding=decoding,
                    attempts=settings.correction_attempts if condition == "B5" else 0,
                    check_invariants=condition == "B5", record_prompts=record_prompts,
                )
                sql, calls = answer["sql"], answer["calls"]
                if answer["error_code"] != "provider_unavailable":
                    models.add(answer["engine_used"])
                    if len(models) > 1:
                        raise ValueError("The provider returned different model identities in one experiment.")
                outcome = "refusal" if answer["error_code"] == "unanswerable" else answer["error_code"] or "answer"
                unavailable = outcome == "provider_unavailable"

            validity = outcome == "answer"
            correct = case.expected == outcome
            checks = []
            if correct and validity:
                for db, truth in zip(databases, reference[case.id], strict=True):
                    actual = db.execute(sql)
                    checks.append(equivalent(actual, truth, ordered=case.ordered,
                                             preserve_duplicates=case.duplicates == "preserve"))
                correct = all(checks)
            schema = precision_recall(set(context["selected_tables"]), case.entities)
            concepts = precision_recall({match["term"] for match in context["glossary_matches"]}, case.concepts)
            usage = {key: [call[key] for call in calls if call[key] is not None] for key in ("input_tokens", "output_tokens")}
            rows.append({
                "id": case.id, "category": case.category, "difficulty": case.difficulty,
                "expected": case.expected, "outcome": outcome, "correct": correct, "valid": validity,
                "sql": sql, "question": case.question, "snapshot_matches": checks, "paraphrase_group": case.paraphrase_group,
                "model_calls": len(calls), "correction_attempts": max(0, len(calls) - 1),
                "initial_success": answer["initial_success"] if answer else None,
                "calls_with_usage": sum(call["input_tokens"] is not None and call["output_tokens"] is not None for call in calls),
                **{key: sum(values) if values else None for key, values in usage.items()},
                "schema_precision": schema[0], "schema_recall": schema[1],
                "concept_precision": concepts[0], "concept_recall": concepts[1],
                "selected_tables": context["selected_tables"], "retrieved_concepts": [term["term"] for term in context["glossary_matches"]],
                "embedding_status": context["embedding_status"], "retrieval_ms": context["retrieval_time_ms"],
                "latency_ms": round((time.perf_counter() - started) * 1000, 3), "calls": calls,
            })
        output[condition] = {"summary": summarize(rows), "rows": rows}
    return {
        "provider": provider, "models": sorted(models), "decoding": asdict(decoding),
        "embedding_model": settings.embedding_model or None, "glossary_version": retriever.version,
        "corpus_sha256": snapshot_hash(CORPUS_PATH),
        "snapshots": [{"name": db.db_path.name, "sha256": snapshot_hash(db.db_path)} for db in databases],
        "case_ids": [case.id for case in cases], "splits": sorted({case.split for case in cases}),
        "correction_attempts": settings.correction_attempts, "conditions": output,
    }


def write_report(report: dict, prefix: Path) -> None:
    prefix.parent.mkdir(parents=True, exist_ok=True)
    prefix.with_suffix(".json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    rows = [{"condition": condition, **{key: value for key, value in row.items() if key != "calls"}}
            for condition, section in report["conditions"].items() for row in section["rows"]]
    if rows:
        with prefix.with_suffix(".csv").open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)


def main(*, default_conditions=tuple(CONDITIONS)) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--provider", choices=("ollama", "gemini", "openai"), default="ollama")
    parser.add_argument("--condition", choices=(*CONDITIONS, "offline"), action="append")
    parser.add_argument("--snapshot", type=Path, action="append")
    parser.add_argument("--split", choices=("development", "candidate"), default="development")
    parser.add_argument("--case", action="append")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--record-prompts", action="store_true")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    cases = [case for case in load_corpus() if case.split == args.split and (not args.case or case.id in args.case)]
    if args.limit is not None:
        cases = cases[:args.limit]
    snapshots = [DBExecutor(path) for path in args.snapshot or [settings.database]]
    report = asyncio.run(run_experiment(cases, snapshots, args.provider, args.condition or list(default_conditions),
                                        record_prompts=args.record_prompts))
    write_report(report, args.out)
    print(json.dumps({key: value["summary"] for key, value in report["conditions"].items()}, indent=2))


if __name__ == "__main__":
    main()
