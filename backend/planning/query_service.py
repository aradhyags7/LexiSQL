"""Query orchestration shared by the API and reviewed-plan execution."""

import re
import time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from backend.config import settings
from backend.execution.db_executor import executor
from backend.generator.answering import model_answer
from backend.generator.providers import configured_providers
from backend.generator.sql_generator import generator
from backend.planning.query_plan import QueryPlan, clarification, compile_plan, interpret
from backend.rag.retriever import retriever
from backend.validation.sql_policy import QueryError


class QueryRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    question: str = Field(min_length=2, max_length=1000)
    use_glossary: bool = True
    retrieval_mode: Literal["lexical", "hybrid"] = "lexical"
    model_choice: Literal["auto", "heuristic", "ollama", "openai", "gemini"] = "auto"
    previous_plan: QueryPlan | None = None
    preview: bool = False


class PlanRequest(BaseModel):
    plan: QueryPlan
    question: str = Field(default="Reviewed query plan", max_length=1000)


class QueryResponse(BaseModel):
    success: bool
    status: Literal["clarification_required", "preview", "executed", "error"]
    question: str
    generated_sql: str
    parameters: list
    plan: QueryPlan | None
    selected_relationships: list[str]
    clarification: dict | None
    summary: str
    columns: list[str]
    rows: list[dict]
    row_count: int
    truncated: bool
    error: str | None
    error_code: str | None
    retrieval: dict | None
    generation: dict | None
    validation_checks: list[str]
    interpretation_signals: dict
    execution: dict | None
    total_latency_ms: float


def result_payload(question: str, started: float, context: dict | None = None, *, sql: str = "",
                   outcome: dict | None = None, plan: QueryPlan | None = None, generation: dict | None = None,
                   review: dict | None = None, relationships: list[str] | None = None,
                   params: list | None = None, error: QueryError | None = None) -> dict:
    public_context = None
    if context:
        public_context = {key: value for key, value in context.items()
                          if key not in {"schema_context", "glossary_context", "query"}}
        public_context["glossary_matches"] = [{
            **item, "definition": item["legal_definition"], "sql_snippet": item["sql_mapping"].get("sql_snippet")
        } for item in context["glossary_matches"]]
    result = outcome or {}
    return {
        "success": result.get("success", False),
        "status": "clarification_required" if review else "preview" if not outcome and plan and not error
        else "executed" if result.get("success") else "error",
        "question": question, "generated_sql": sql, "parameters": params or [],
        "plan": plan, "selected_relationships": relationships or [], "clarification": review,
        "summary": result.get("summary") or (error.message if error else review["message"] if review else "Review the plan."),
        "columns": result.get("columns", []), "rows": result.get("rows", []),
        "row_count": result.get("row_count", 0), "truncated": result.get("truncated", False),
        "error": error.message if error else result.get("error"),
        "error_code": error.code if error else result.get("error_code"),
        "retrieval": public_context, "generation": generation,
        "interpretation_signals": {
            "typed_plan": bool(plan), "schema_matches": len(context["schema_scores"]) if context else None,
            "exact_glossary_matches": sum(item["evidence"]["exact"] is not None for item in context["glossary_matches"])
            if context else None, "unresolved_scope": review["code"] if review else None,
        },
        "validation_checks": ["typed_plan", "sqlite_ast", "sqlite_prepare", "read_only_authorizer"]
        if result.get("success") and params is not None else ["sqlite_ast", "sqlite_prepare", "read_only_authorizer"]
        if result.get("success") else [],
        "execution": {"execution_time_ms": result["execution_time_ms"], "query_plan": result["query_plan"]} if outcome else None,
        "total_latency_ms": round((time.perf_counter() - started) * 1000, 2),
    }


def run_planned(req: PlanRequest, *, started: float | None = None, context: dict | None = None, preview: bool = False) -> dict:
    started = started if started is not None else time.perf_counter()
    try:
        sql, params, relationships = compile_plan(req.plan)
    except QueryError as error:
        return result_payload(req.question, started, context, plan=req.plan, error=error)
    result = None if preview else executor.execute(sql, req.question, params)
    return result_payload(
        req.question, started, context, sql=sql, outcome=result, plan=req.plan, params=params,
        relationships=relationships, generation={"engine_used": "typed_plan", "calls": []},
    )


async def answer_query(req: QueryRequest, sample_questions: set[str]) -> dict:
    started = time.perf_counter()
    if reason := scope_refusal(req.question):
        return result_payload(req.question, started, error=QueryError("unanswerable", reason))
    if review := clarification(req.question):
        return result_payload(req.question, started, review=review)
    normalized = req.question.lower()
    justice = re.search(r"\bjustice ([a-z]+)\s*[?.]?$", normalized)
    if justice:
        judges = executor.execute("SELECT name FROM judges WHERE lower(name) LIKE ? ORDER BY name",
                                  params=(f"%{justice[1]}%",))
        if len(judges["rows"]) > 1:
            choices = [re.sub(r"\bjustice [a-z]+\s*[?.]?$", row["name"], req.question, flags=re.IGNORECASE)
                       for row in judges["rows"]]
            return result_payload(req.question, started, review={
                "code": "judge_identity", "message": "Which judicial officer did you mean?", "examples": choices,
            })
    context = retriever.retrieve(req.question, mode=req.retrieval_mode if req.use_glossary else "schema")
    plan = interpret(req.question, req.previous_plan) if req.use_glossary or req.previous_plan else None
    if req.preview and not plan:
        return result_payload(req.question, started, context, error=QueryError(
            "plan_unavailable", "A structured preview is unavailable for this question. Specify the entities and filters directly."
        ))
    if plan and (req.model_choice == "auto" or req.previous_plan or req.preview):
        return run_planned(PlanRequest(question=req.question, plan=plan), started=started, context=context, preview=req.preview)
    if req.model_choice != "heuristic":
        last = None
        for provider in configured_providers(req.model_choice):
            last = await model_answer(provider, req.question, context, executor, plan=plan,
                                      attempts=settings.correction_attempts, check_invariants=True)
            if last["error_code"] != "provider_unavailable":
                error = QueryError(last["error_code"], last["error"]) if last["error_code"] else None
                telemetry = {key: value for key, value in last.items() if key not in {"execution", "sql"}}
                return result_payload(req.question, started, context, sql=last["sql"], outcome=last["execution"],
                                      plan=plan, generation=telemetry, error=error)
        if req.model_choice != "auto":
            return result_payload(req.question, started, context, generation=last, error=QueryError(
                "provider_unavailable", "The selected generation provider is not configured or did not respond."
            ))
    if normalized.strip(" ?.").casefold() in sample_questions or req.model_choice == "heuristic":
        sql = generator.generate_heuristic(req.question)
        return result_payload(req.question, started, context, sql=sql, outcome=executor.execute(sql, req.question),
                              generation={"engine_used": "rule_engine_offline_reference", "calls": []})
    return result_payload(req.question, started, context, plan=plan, error=QueryError(
        "unsupported_question", "The local planner could not safely interpret this question. Use a supported pattern or configure a model."
    ))


def scope_refusal(question: str) -> str | None:
    normalized = question.lower()
    if re.search(r"\b(?:custody|undertrial|sine die|postponed indefinitely)\b", normalized):
        return "The dataset has no verified custody field or explicit indefinite-adjournment flag."
    if re.search(r"\b(?:change|update|delete|insert|drop)\s+(?:all |the )?(?:case statuses|case records|records|tables)\b", normalized):
        return "The query workspace can only read judicial data."
    return None
