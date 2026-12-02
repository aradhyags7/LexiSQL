"""Fixed, read-only workload probes and dataset summaries."""

import statistics
from contextlib import closing

from backend.database.datasets import table_counts
from backend.execution.db_executor import DBExecutor


WORKLOAD = {
    "status_and_date": ("SELECT COUNT(*) FROM cases WHERE status = ? AND filing_date >= ?", ("PENDING", "2023-01-01")),
    "court_distribution": ("SELECT t.name, COUNT(c.case_id) FROM courts t JOIN cases c ON c.court_id = t.court_id "
                           "GROUP BY t.court_id, t.name ORDER BY COUNT(c.case_id) DESC", ()),
    "citation_lookup": ("SELECT COUNT(DISTINCT case_id) FROM acts_sections WHERE act_name = ? AND section_number = ?",
                        ("Code of Criminal Procedure", "Section 439")),
}


def observe(database: DBExecutor) -> dict:
    with closing(database.get_connection()) as connection:
        counts = table_counts(connection)
    probes = []
    for name, (sql, params) in WORKLOAD.items():
        runs = [database.execute(sql, params=params) for _ in range(4)]
        first, subsequent = runs[0], runs[1:]
        opportunities = []
        plan = first["query_plan"]
        if plan and name == "status_and_date" and not any("filing_date>?" in step for step in plan["steps"]):
            opportunities.append("Compare a composite index on cases(status, filing_date) in an isolated copy.")
        if plan and name == "citation_lookup" and not any("act_name=?" in step for step in plan["steps"]):
            opportunities.append("Compare a covering index on acts_sections(act_name, section_number, case_id).")
        durations = [run["execution_time_ms"] for run in subsequent if run["success"]]
        probes.append({
            "name": name, "sql": sql, "parameters": params, "success": first["success"],
            "error_code": first["error_code"], "plan": first["query_plan"],
            "first_execution_ms": first["execution_time_ms"] if first["success"] else None,
            "subsequent_median_ms": statistics.median(durations) if durations else None,
            "subsequent_samples_ms": durations, "failed_runs": sum(not item["success"] for item in runs),
            "optimization_opportunities": opportunities,
        })
    return {"filename": database.db_path.name, "bytes": database.db_path.stat().st_size, "table_counts": counts,
            "cache_policy": "Fresh SQLite connection per run. Operating-system cache is shared and uncontrolled.",
            "workload": probes}
