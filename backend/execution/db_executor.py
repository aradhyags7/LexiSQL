"""
Database Execution & Profiling Layer for LegalNL2SQL
Executes validated queries against PostgreSQL or SQLite, measures latency,
and analyzes EXPLAIN query plans to evaluate index performance.
"""

import os
import sqlite3
import time
import json
from typing import Dict, Any, List, Optional

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

try:
    import psycopg2
    import psycopg2.extensions
    from psycopg2.extras import RealDictCursor
    HAS_PSYCOPG2 = True
except ImportError:
    HAS_PSYCOPG2 = False

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "database", "legal_cases.db")


class DBExecutor:
    def __init__(self, db_path: str = DB_PATH):
        self.db_path = db_path

    def get_connection(self):
        """
        Returns a database connection (PostgreSQL or SQLite).
        Prefers PostgreSQL if DB_ENGINE='postgresql' or POSTGRES_PASSWORD is set and psycopg2 is available.
        """
        preferred_engine = os.getenv("DB_ENGINE", "auto").lower()
        pg_pass = os.getenv("POSTGRES_PASSWORD")
        pg_host = os.getenv("POSTGRES_HOST", "127.0.0.1")
        pg_port = int(os.getenv("POSTGRES_PORT", "5432"))
        pg_db = os.getenv("POSTGRES_DB", "LexiSQL")
        pg_user = os.getenv("POSTGRES_USER", "postgres")

        if (preferred_engine in ["postgres", "postgresql"] or pg_pass is not None) and HAS_PSYCOPG2:
            try:
                conn = psycopg2.connect(
                    dbname=pg_db,
                    user=pg_user,
                    password=pg_pass or "",
                    host=pg_host,
                    port=pg_port,
                    cursor_factory=RealDictCursor
                )
                return conn
            except Exception as e:
                print(f"PostgreSQL connection error: {e}. Falling back to SQLite...")

        # SQLite Fallback
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def get_engine_type(self, conn: Any) -> str:
        if HAS_PSYCOPG2 and isinstance(conn, psycopg2.extensions.connection):
            return "postgresql"
        return "sqlite"

    def explain_query_plan(self, conn: Any, sql: str) -> Dict[str, Any]:
        """
        Runs EXPLAIN query plan analysis for SQLite or PostgreSQL.
        """
        engine_type = self.get_engine_type(conn)
        try:
            cursor = conn.cursor()

            if engine_type == "postgresql":
                cursor.execute(f"EXPLAIN (FORMAT JSON) {sql}")
                plan_raw = cursor.fetchone()
                if isinstance(plan_raw, dict):
                    plan_data = list(plan_raw.values())[0]
                elif hasattr(plan_raw, "__getitem__"):
                    plan_data = plan_raw[0]
                else:
                    plan_data = plan_raw

                plan_json_str = json.dumps(plan_data, indent=2)
                plan_str_upper = plan_json_str.upper()

                used_indexes = []
                table_scans = []

                if "INDEX SCAN" in plan_str_upper or "INDEX ONLY SCAN" in plan_str_upper or "BITMAP INDEX SCAN" in plan_str_upper:
                    used_indexes.append("PostgreSQL Index Scan Detected")
                if "SEQ SCAN" in plan_str_upper:
                    table_scans.append("PostgreSQL Sequential Table Scan Detected")

                total_accesses = len(used_indexes) + len(table_scans)
                index_utilization = round((len(used_indexes) / total_accesses * 100), 1) if total_accesses > 0 else 100.0

                return {
                    "engine": "postgresql",
                    "steps": [line.strip() for line in plan_json_str.split("\n") if "Node Type" in line or "Relation Name" in line or "Index Name" in line],
                    "used_indexes": used_indexes,
                    "table_scans": table_scans,
                    "index_utilization_pct": index_utilization,
                    "has_index_hit": len(used_indexes) > 0,
                    "is_efficient": len(table_scans) == 0 or len(used_indexes) > 0
                }
            else:
                # SQLite
                explain_cursor = cursor.execute(f"EXPLAIN QUERY PLAN {sql}")
                plan_rows = explain_cursor.fetchall()

                steps = []
                used_indexes = []
                table_scans = []

                for row in plan_rows:
                    detail = row["detail"] if isinstance(row, sqlite3.Row) else str(row)
                    steps.append(detail)

                    if "USING INDEX" in detail.upper() or "USING COVERING INDEX" in detail.upper():
                        used_indexes.append(detail)
                    elif "SCAN" in detail.upper():
                        table_scans.append(detail)

                total_accesses = len(used_indexes) + len(table_scans)
                index_utilization = round((len(used_indexes) / total_accesses * 100), 1) if total_accesses > 0 else 100.0

                return {
                    "engine": "sqlite",
                    "steps": steps,
                    "used_indexes": used_indexes,
                    "table_scans": table_scans,
                    "index_utilization_pct": index_utilization,
                    "has_index_hit": len(used_indexes) > 0,
                    "is_efficient": len(table_scans) == 0 or len(used_indexes) > 0
                }

        except Exception as e:
            return {
                "engine": engine_type,
                "steps": [f"Could not compute EXPLAIN plan: {str(e)}"],
                "used_indexes": [],
                "table_scans": [],
                "index_utilization_pct": 0.0,
                "has_index_hit": False,
                "is_efficient": False
            }

    def generate_plain_english_summary(self, question: str, sql: str, rows: List[Dict[str, Any]]) -> str:
        """
        Creates a coherent plain-English legal summary of the executed query and results.
        """
        count = len(rows)
        if count == 0:
            return f"No judicial records were found matching: '{question}'. The database returned zero rows."

        if count == 1 and any("count" in str(k).lower() for k in rows[0].keys()):
            val = list(rows[0].values())[0]
            metric_name = list(rows[0].keys())[0].replace("_", " ").title()
            return f"Query returned a total of {val:,} for {metric_name}."

        if any("total_cases" in r for r in rows):
            top = rows[0]
            name = top.get("judge_name") or top.get("court_name") or "Top entity"
            cases = top.get("total_cases", 0)
            return f"Retrieved case distribution across {count} entities. {name} has the highest volume with {cases} matters."

        return f"Successfully retrieved {count} relevant court record{'s' if count != 1 else ''} matching your inquiry."

    def execute(self, sql: str, question: str = "") -> Dict[str, Any]:
        """
        Executes query, captures duration and query plan.
        """
        start_time = time.perf_counter()
        conn = None

        try:
            conn = self.get_connection()
            engine_type = self.get_engine_type(conn)
            cursor = conn.cursor()

            # Profile Query Plan
            plan_info = self.explain_query_plan(conn, sql)

            # Execute Query
            exec_start = time.perf_counter()
            cursor.execute(sql)
            results = cursor.fetchall()
            exec_duration_ms = round((time.perf_counter() - exec_start) * 1000, 3)

            # Format rows safely
            formatted_rows = []
            if engine_type == "postgresql":
                columns = [col.name for col in cursor.description] if cursor.description else []
                for row in results:
                    row_dict = dict(row)
                    for k, v in row_dict.items():
                        if hasattr(v, "isoformat"):
                            row_dict[k] = v.isoformat()
                    formatted_rows.append(row_dict)
            else:
                columns = [col[0] for col in cursor.description] if cursor.description else []
                for row in results:
                    row_dict = dict(row)
                    for k, v in row_dict.items():
                        if hasattr(v, "isoformat"):
                            row_dict[k] = v.isoformat()
                    formatted_rows.append(row_dict)

            total_duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
            summary = self.generate_plain_english_summary(question, sql, formatted_rows)

            return {
                "success": True,
                "engine": engine_type,
                "columns": columns,
                "rows": formatted_rows,
                "row_count": len(formatted_rows),
                "execution_time_ms": exec_duration_ms,
                "total_time_ms": total_duration_ms,
                "query_plan": plan_info,
                "summary": summary,
                "error": None
            }

        except Exception as e:
            total_duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
            return {
                "success": False,
                "engine": self.get_engine_type(conn) if conn else "unknown",
                "columns": [],
                "rows": [],
                "row_count": 0,
                "execution_time_ms": 0.0,
                "total_time_ms": total_duration_ms,
                "query_plan": None,
                "summary": f"Query execution failed: {str(e)}",
                "error": str(e)
            }
        finally:
            if conn:
                conn.close()


# Singleton executor
executor = DBExecutor()
