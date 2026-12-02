"""Compare targeted composite indexes on isolated copies using an identical workload."""

import argparse
import json
import sqlite3
import tempfile
from contextlib import closing
from pathlib import Path

from backend.database.observatory import WORKLOAD, observe
from backend.execution.db_executor import DBExecutor


INDEXES = {
    "status_and_date": "CREATE INDEX idx_probe_status_date ON cases(status, filing_date)",
    "citation_lookup": "CREATE INDEX idx_probe_statute_case ON acts_sections(act_name, section_number, case_id)",
}


def compare_indexes(source: Path) -> dict:
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "probe.db"
        with closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as original:
            with closing(sqlite3.connect(path)) as variant:
                original.backup(variant)
        database = DBExecutor(path)
        baseline = observe(database)
        expected = {name: database.execute(sql, params=params) for name, (sql, params) in WORKLOAD.items()}
        with closing(sqlite3.connect(path)) as variant, variant:
            for statement in INDEXES.values():
                variant.execute(statement)
        indexed = observe(database)
        equivalent = {}
        for name, (sql, params) in WORKLOAD.items():
            result = database.execute(sql, params=params)
            truth = expected[name]
            equivalent[name] = (result["success"] and truth["success"]
                                and not (result["truncated"] or truth["truncated"])
                                and result["row_values"] == truth["row_values"])
    return {
        "source": source.name, "index_candidates": INDEXES, "baseline": baseline,
        "indexed": indexed, "equivalent": equivalent,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    arguments = parser.parse_args()
    report = compare_indexes(arguments.snapshot)
    arguments.out.parent.mkdir(parents=True, exist_ok=True)
    arguments.out.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print({"equivalent": report["equivalent"], "baseline_bytes": report["baseline"]["bytes"],
           "indexed_bytes": report["indexed"]["bytes"]})
