import sqlite3
from contextlib import closing

import pytest

from backend.config import settings
from backend.execution.db_executor import DBExecutor, executor
from backend.generator.sql_generator import generator
from backend.main import get_sample_queries


BASELINE_COUNTS = (50, 50, 34, 50, 50, 50, 37, 47, 50, 3, 7, 50, 50, 1, 1, 24, 10, 5, 26, 50, 50, 50)


@pytest.mark.parametrize(
    ("question", "expected"),
    tuple(zip((question for group in get_sample_queries() for question in group["queries"]), BASELINE_COUNTS, strict=True)),
)
def test_legacy_offline_samples(question, expected):
    result = executor.execute(generator.generate_heuristic(question), question)
    assert result["success"], result["error"]
    assert result["row_count"] == expected


@pytest.mark.parametrize(
    ("sql", "code"),
    [
        ("SELECT 1; SELECT 2", "statement_count"),
        ("PRAGMA foreign_keys", "read_only"),
        ("SELECT name FROM sqlite_schema", "unknown_table"),
        ("SELECT missing_field FROM cases", "invalid_column"),
        ("SELECT * FROM cases CROSS JOIN judges", "invalid_join"),
        ("SELECT * FROM cases c JOIN courts j ON 1=1", "invalid_join"),
        ("SELECT * FROM cases\x00", "invalid_sql"),
        ("WITH RECURSIVE series AS (SELECT 1 UNION ALL SELECT * FROM series) SELECT * FROM series", "recursive_query"),
    ],
)
def test_query_rejection(sql, code):
    result = executor.execute(sql)
    assert result["error_code"] == code


def test_cte_and_parameter_with_keyword_value():
    result = executor.execute(
        "WITH example AS (SELECT ? AS phrase) SELECT phrase FROM example",
        params=("DROP",),
    )
    assert result["rows"] == [{"phrase": "DROP"}]


def test_sqlite_independently_rejects_mutations():
    with closing(executor.get_connection()) as conn:
        with pytest.raises(sqlite3.DatabaseError):
            conn.execute("CREATE TABLE test_guard (id INTEGER)")
        conn.set_authorizer(None)
        with pytest.raises(sqlite3.DatabaseError, match="readonly"):
            conn.execute("CREATE TABLE test_guard (id INTEGER)")


def test_result_limit_is_reported():
    capped = DBExecutor(config=settings.model_copy(update={"row_limit": 3}))
    result = capped.execute("SELECT case_id FROM cases ORDER BY case_id")
    assert result["rows"] == [{"case_id": 1}, {"case_id": 2}, {"case_id": 3}]
    assert result["truncated"]


def test_work_budget_interrupts_a_scan():
    capped = DBExecutor(config=settings.model_copy(update={"vm_steps": 1000}))
    result = capped.execute("SELECT SUM(LENGTH(case_number)) FROM cases")
    assert result["error_code"] == "resource_limit"
