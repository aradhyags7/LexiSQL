"""
Database Execution & Profiling Layer for LegalNL2SQL
Executes validated queries against the legal database, measures latency,
and analyzes EXPLAIN QUERY PLAN to evaluate index performance.
"""

import os
import sqlite3
import time
from typing import Dict, Any, List, Optional

DB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "database", "legal_cases.db")


class DBExecutor:
    def __init__(self, db_path: str = DB_PATH):
        self.db_path = db_path

    def get_connection(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        return conn

    def explain_query_plan(self, conn: sqlite3.Connection, sql: str) -> Dict[str, Any]:
        """
        Runs EXPLAIN QUERY PLAN and analyzes index vs full table scan usage.
        """
        try:
            cursor = conn.cursor()
            explain_cursor = cursor.execute(f"EXPLAIN QUERY PLAN {sql}")
            plan_rows = explain_cursor.fetchall()

            steps = []
            used_indexes = []
            table_scans = []

            for row in plan_rows:
                # Row format: (id, parent, notused, detail)
                detail = row["detail"] if isinstance(row, sqlite3.Row) else str(row)
                steps.append(detail)

                if "USING INDEX" in detail.upper() or "USING COVERING INDEX" in detail.upper():
                    used_indexes.append(detail)
                elif "SCAN" in detail.upper():
                    table_scans.append(detail)

            total_accesses = len(used_indexes) + len(table_scans)
            index_utilization = round((len(used_indexes) / total_accesses * 100), 1) if total_accesses > 0 else 100.0

            return {
                "steps": steps,
                "used_indexes": used_indexes,
                "table_scans": table_scans,
                "index_utilization_pct": index_utilization,
                "has_index_hit": len(used_indexes) > 0,
                "is_efficient": len(table_scans) == 0 or len(used_indexes) > 0
            }
        except Exception as e:
            return {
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

        # If it's an aggregation with single row
        if count == 1 and any("count" in k.lower() for k in rows[0].keys()):
            val = list(rows[0].values())[0]
            metric_name = list(rows[0].keys())[0].replace("_", " ").title()
            return f"Query returned a total of {val:,} for {metric_name}."

        # Grouping / ranking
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
            cursor = conn.cursor()

            # Profile Query Plan
            plan_info = self.explain_query_plan(conn, sql)

            # Execute Query
            exec_start = time.perf_counter()
            cursor.execute(sql)
            results = cursor.fetchall()
            exec_duration_ms = round((time.perf_counter() - exec_start) * 1000, 3)

            # Format rows
            columns = [col[0] for col in cursor.description] if cursor.description else []
            formatted_rows = [dict(row) for row in results]
            total_duration_ms = round((time.perf_counter() - start_time) * 1000, 2)

            summary = self.generate_plain_english_summary(question, sql, formatted_rows)

            return {
                "success": True,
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
