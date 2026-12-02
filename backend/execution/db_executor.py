"""
Database Execution & Profiling Layer for LegalNL2SQL
Executes validated queries against the legal database, measures latency,
and analyzes EXPLAIN QUERY PLAN to evaluate index performance.
"""

import sqlite3
import time
from contextlib import closing
from pathlib import Path
from typing import Any, Protocol, Sequence

from backend.config import Settings, settings
from backend.validation.sql_policy import TABLES, QueryError, validate_sql

DB_PATH = settings.database
SQLValue = str | int | float | bytes | None
FUNCTIONS = frozenset("""
    abs avg cast ceil ceiling char coalesce concat concat_ws count cume_dist date datetime dense_rank
    first_value floor format glob group_concat hex if ifnull iif instr julianday json json_array
    json_extract json_group_array json_group_object json_object json_type lag last_value lead length
    like likelihood likely lower ltrim max min nth_value ntile nullif percent_rank printf rank replace
    round row_number rtrim sign strftime substr substring sum time timediff total trim typeof
    unicode unixepoch unlikely upper
""".split())


class QueryDatabase(Protocol):
    def execute(self, sql: str, question: str = "", params: Sequence[SQLValue] = ()) -> dict[str, Any]: ...


def authorize(action: int, arg1: str | None, arg2: str | None, database: str | None, _: str | None) -> int:
    if action == sqlite3.SQLITE_SELECT:
        return sqlite3.SQLITE_OK
    if action == sqlite3.SQLITE_READ and (arg1 or "").lower() in TABLES and database in {None, "main"}:
        return sqlite3.SQLITE_OK
    if action == sqlite3.SQLITE_FUNCTION and (arg2 or "").lower() in FUNCTIONS:
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY


class DBExecutor:
    def __init__(self, db_path: str | Path = DB_PATH, config: Settings = settings):
        self.db_path = Path(db_path)
        self.config = config

    def get_connection(self):
        conn = sqlite3.connect(self.db_path.resolve().as_uri() + "?mode=ro", uri=True, timeout=self.config.query_timeout_ms / 1000)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA query_only = ON")
        conn.execute("PRAGMA trusted_schema = OFF")
        conn.enable_load_extension(False)
        conn.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, min(1_000_000, self.config.result_byte_limit))
        conn.setlimit(sqlite3.SQLITE_LIMIT_SQL_LENGTH, 25_000)
        conn.setlimit(sqlite3.SQLITE_LIMIT_COLUMN, 200)
        conn.setlimit(sqlite3.SQLITE_LIMIT_EXPR_DEPTH, 100)
        conn.setlimit(sqlite3.SQLITE_LIMIT_COMPOUND_SELECT, 20)
        conn.setlimit(sqlite3.SQLITE_LIMIT_VDBE_OP, 50_000)
        conn.set_authorizer(authorize)
        return conn

    def explain_query_plan(self, conn: sqlite3.Connection, sql: str, params: Sequence[SQLValue] = ()) -> dict[str, Any]:
        steps = [row["detail"] for row in conn.execute(f"EXPLAIN QUERY PLAN {sql}", params)]
        used_indexes = [step for step in steps if "INDEX" in step.upper() or "USING INTEGER PRIMARY KEY" in step.upper()]
        accesses = [step for step in steps if step.startswith(("SCAN ", "SEARCH "))]
        table_scans = [step for step in accesses if step.startswith("SCAN ") and step not in used_indexes
                       and not step.startswith(("SCAN CONSTANT", "SCAN SUBQUERY"))]
        temporary_sorts = [step for step in steps if "USE TEMP B-TREE" in step]
        return {
            "steps": steps,
            "used_indexes": used_indexes,
            "table_scans": table_scans,
            "temporary_sorts": temporary_sorts,
            "access_operations": accesses,
            "index_utilization_pct": round(100 * len(used_indexes) / len(accesses), 1) if accesses else 0.0,
            "has_index_hit": bool(used_indexes),
            "is_efficient": not table_scans and not temporary_sorts,
        }

    def generate_plain_english_summary(self, question: str, rows: list[dict[str, Any]]) -> str:
        """
        Creates a coherent plain-English legal summary of the executed query and results.
        """
        count = len(rows)
        if count == 0:
            return f"No judicial records were found matching: '{question}'. The database returned zero rows."

        # If it's an aggregation with single row
        if count == 1 and len(rows[0]) == 1:
            metric_name, val = next(iter(rows[0].items()))
            metric_name = metric_name.replace("_", " ").title()
            if isinstance(val, (int, float)):
                return f"Query returned {val:,} for {metric_name}."

        # Grouping / ranking
        return f"Successfully retrieved {count} relevant court record{'s' if count != 1 else ''} matching your inquiry."

    def execute(self, sql: str, question: str = "", params: Sequence[SQLValue] = ()) -> dict[str, Any]:
        start_time = time.perf_counter()
        deadline = start_time + self.config.query_timeout_ms / 1000
        steps = 0

        def should_interrupt():
            nonlocal steps
            steps += 1000
            return steps >= self.config.vm_steps or time.perf_counter() > deadline

        try:
            statement = validate_sql(sql)
            with closing(self.get_connection()) as planning:
                planning.set_progress_handler(should_interrupt, 1000)
                plan_info = self.explain_query_plan(planning, statement.sql, params)
            with closing(self.get_connection()) as connection:
                connection.set_progress_handler(should_interrupt, 1000)
                exec_start = time.perf_counter()
                cursor = connection.execute(statement.sql, params)
                columns = [column[0] for column in cursor.description]
                values = []
                result_bytes = 0
                truncated = False
                for row in cursor:
                    if len(values) >= self.config.row_limit:
                        truncated = True
                        break
                    result_bytes += sum(len(value.encode("utf-8")) if isinstance(value, str)
                                        else 2 * len(value) if isinstance(value, bytes) else 16 for value in row)
                    if result_bytes > self.config.result_byte_limit:
                        truncated = True
                        break
                    values.append([value.hex() if isinstance(value, bytes) else value for value in row])
                exec_duration_ms = round((time.perf_counter() - exec_start) * 1000, 3)
            formatted_rows = [dict(zip(columns, row)) for row in values]
            return {
                "success": True,
                "columns": columns,
                "rows": formatted_rows,
                "row_values": values,
                "row_count": len(formatted_rows),
                "truncated": truncated,
                "execution_time_ms": exec_duration_ms,
                "total_time_ms": round((time.perf_counter() - start_time) * 1000, 2),
                "query_plan": plan_info,
                "summary": self.generate_plain_english_summary(question, formatted_rows),
                "error": None,
                "error_code": None,
            }
        except QueryError as error:
            failure = error
        except (sqlite3.Error, MemoryError) as error:
            detail = str(error)
            if "no such column" in detail or "ambiguous column" in detail:
                failure = QueryError("invalid_column", detail)
            elif "no such table" in detail:
                failure = QueryError("unknown_table", detail)
            elif "authorized" in detail or "prohibited" in detail:
                failure = QueryError("unauthorized_sql", "SQLite denied access to a source or function.")
            elif isinstance(error, MemoryError) or getattr(error, "sqlite_errorcode", None) in {
                sqlite3.SQLITE_INTERRUPT, sqlite3.SQLITE_TOOBIG
            }:
                failure = QueryError("resource_limit", "The query exceeded its time, work, or memory budget.")
            elif isinstance(error, sqlite3.ProgrammingError):
                failure = QueryError("invalid_parameters", detail)
            elif "syntax error" in detail or "misuse" in detail:
                failure = QueryError("invalid_sql", detail)
            else:
                failure = QueryError("database_error", "SQLite could not run the query.")
        return {
            "success": False,
            "columns": [],
            "rows": [],
            "row_values": [],
            "row_count": 0,
            "truncated": False,
            "execution_time_ms": 0.0,
            "total_time_ms": round((time.perf_counter() - start_time) * 1000, 2),
            "query_plan": None,
            "summary": f"Query execution failed: {failure.message}",
            "error": failure.message,
            "error_code": failure.code,
        }


# Singleton executor
executor = DBExecutor()
