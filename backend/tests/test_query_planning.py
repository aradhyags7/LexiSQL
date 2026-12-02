import pytest

from backend.execution.db_executor import executor
from backend.knowledge.schema_graph import schema_graph
from backend.planning.query_plan import Predicate, clarification, compile_plan, interpret
from backend.rag.retriever import retriever
from backend.validation.sql_policy import QueryError


def test_fuzzy_and_exact_evidence_are_visible():
    results = retriever.retrieve("Find pendign cases")
    pending = next(item for item in results["glossary_matches"] if item["term"] == "pending")
    assert pending["evidence"]["fuzzy"]
    assert pending["provenance"]["version"]
    assert "cases" in results["selected_tables"]
    assert len(retriever.retrieve("pending", mode="full")["selected_tables"]) == 7
    assert not retriever.retrieve("pending", mode="schema")["glossary_matches"]


def test_schema_alternative_paths_include_order_author():
    paths = schema_graph().paths("judges", "acts_sections")
    assert any(any(edge.source == "orders_judgments" and edge.source_column == "judge_id" for edge in path)
               for path in paths)


def test_ranked_plan_parameters_and_results():
    plan = interpret("Show the five courts with the highest number of unresolved bail applications filed before 2023.")
    sql, params, relationships = compile_plan(plan)
    assert "ORDER BY aggregate_value DESC" in sql and "LIMIT ?" in sql
    assert params == ["PENDING", "Bail Application", "2023-01-01", 5]
    assert relationships == ["cases.court_id -> courts.court_id"]
    result = executor.execute(sql, params=params)
    assert result["success"]
    counts = [row["aggregate_value"] for row in result["rows"]]
    assert counts == sorted(counts, reverse=True)


def test_followup_preserves_prior_filters_and_changes_scope():
    initial = interpret("Show pending criminal cases in Maharashtra.")
    dated = interpret("Only those filed before 2022.", initial)
    grouped = interpret("Group them by court.", dated)
    ranked = interpret("Which court has the highest backlog?", grouped)
    assert ranked.limit == 1 and ranked.aggregation is not None
    assert {item.value for item in ranked.filters} == {"PENDING", "Criminal", "Maharashtra", "2022-01-01"}
    assert initial.limit is None and len(initial.filters) == 3
    assert interpret("Only those filed before 2022.") is None


def test_material_ambiguities_get_questions():
    assert clarification("Show old pending cases")["code"] == "date_scope"
    assert clarification("Which cases were thrown out by the court?")["code"] == "disposal_scope"
    assert clarification("Find cases citing Section 439")["code"] == "statute_scope"


def test_enum_errors_are_structured():
    plan = interpret("Show all disposed cases")
    plan.filters = [Predicate(field="cases.status", operator="=", value="closed")]
    with pytest.raises(QueryError) as error:
        compile_plan(plan)
    assert error.value.code == "invalid_enum"


@pytest.mark.parametrize("question", [
    "Which courts have no associated cases? Return only court names.",
    "Count pending cases by court, including courts with zero.",
    "Return case numbers for the three latest filed bail applications that have a granted bail order.",
    "What is the mean number of cases per court?",
])
def test_unsupported_semantics_do_not_produce_a_misleading_plan(question):
    assert interpret(question) is None


def test_statute_bail_plan_joins_the_order_author_and_citations():
    plan = interpret("Which judges granted bail in cases involving Section 439 of CrPC?")
    sql, params, relationships = compile_plan(plan)
    assert "orders_judgments.judge_id -> judges.judge_id" in relationships
    assert "cases.judge_id -> judges.judge_id" not in relationships
    assert params == ["BAIL_ORDER", 1, "Code of Criminal Procedure", "Section 439"]
    assert executor.execute(sql, params=params)["success"]
