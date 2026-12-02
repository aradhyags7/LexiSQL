import asyncio

from backend.execution.db_executor import executor
from backend.generator import answering
from backend.generator.providers import ModelResponse
from backend.rag.retriever import retriever
from backend.research.experiment import equivalent, load_corpus


def result(rows):
    return {"columns": ["value"], "row_values": rows, "success": True, "truncated": False}


def test_equivalence_accounts_for_order_duplicates_nulls_and_tolerance():
    left = result([[1], [1], [None], [1.234000000001]])
    right = result([[None], [1], [1.234], [1]])
    assert equivalent(left, right, ordered=False)
    assert not equivalent(left, right, ordered=True)
    assert not equivalent(left, result([[None], [1], [2], [1.234]]), ordered=False)
    assert equivalent(left, result([[None], [1], [1.234]]), ordered=False, preserve_duplicates=False)
    assert not equivalent(left, {**right, "truncated": True}, ordered=False)


def test_correction_uses_structured_diagnostics(monkeypatch):
    requests = []

    async def fake(provider, prompt, decoding):
        requests.append(prompt)
        sql = "SELECT absent FROM cases" if len(requests) == 1 else "SELECT COUNT(*) FROM cases"
        return ModelResponse(sql, "ollama/test", 40, 8)

    monkeypatch.setattr(answering, "request_model", fake)
    question = "How many cases?"
    reply = asyncio.run(answering.model_answer("ollama", question, retriever.retrieve(question), executor, attempts=2))
    assert reply["execution"]["row_values"] == [[600]]
    assert reply["calls"][0]["failure"] == "invalid_column"
    assert "invalid_column" in requests[1]
    assert len(reply["calls"]) == 2 and not reply["initial_success"]


def test_provider_failure_is_reported_without_a_false_answer(monkeypatch):
    async def unavailable(*args):
        return None

    monkeypatch.setattr(answering, "request_model", unavailable)
    question = "How many cases?"
    reply = asyncio.run(answering.model_answer("ollama", question, retriever.retrieve(question), executor, attempts=2))
    assert reply["error_code"] == "provider_unavailable"
    assert reply["execution"] is None and len(reply["calls"]) == 1


def test_candidate_reference_queries_run_without_truncation():
    cases = load_corpus()
    assert len(cases) == 289
    for case in cases:
        if case.sql:
            response = executor.execute(case.sql)
            assert response["success"] and not response["truncated"], (case.id, response["error"])
