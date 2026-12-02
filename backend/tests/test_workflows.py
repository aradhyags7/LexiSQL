import json
import sqlite3
from contextlib import closing

import pytest

from backend.database.datasets import build_dataset
from backend.database.optimization import compare_indexes
from backend.execution.db_executor import DBExecutor
from backend.ingestion.importer import ImportRequest, import_records
from backend.security.access import Credential, configured_credentials
from backend.stenography.orders import OrderDraft, Submission, Transcript, approve, extract, history, submit


@pytest.fixture
def dataset(tmp_path):
    path = tmp_path / "test.db"
    report = build_dataset(path, seed=19)
    assert report["counts"]["cases"] == 600
    return path


def credential(role):
    return Credential(actor=f"{role}-test", role=role, token="test-fixture-token-" + "x" * 32)


def test_dataset_generation_never_overwrites(dataset):
    with pytest.raises(FileExistsError):
        build_dataset(dataset)
    with closing(sqlite3.connect(dataset)) as connection:
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
        assert connection.execute("SELECT MIN(name) FROM judges").fetchone()[0].startswith("Fictional ")


def test_csv_mapping_dry_run_commit_and_deduplication(dataset):
    request = ImportRequest(format="csv", table="courts", content="label,jurisdiction,state,court_type\n"
                            "Example District Court,District,Delhi,District Court\n", field_map={"label": "name"},
                            source_label="Test source", authorized=True)
    actor = credential("administrator")
    assert import_records(dataset, request, actor)["counts"]["courts"]["inserted"] == 1
    assert DBExecutor(dataset).execute("SELECT COUNT(*) FROM courts")["row_values"] == [[10]]
    commit = request.model_copy(update={"dry_run": False})
    assert import_records(dataset, commit, actor)["import_id"]
    assert import_records(dataset, commit, actor)["counts"]["courts"]["duplicates"] == 1
    assert DBExecutor(dataset).execute("SELECT COUNT(*) FROM courts")["row_values"] == [[11]]


def test_import_rolls_back_prior_rows_when_fk_fails(dataset):
    request = ImportRequest(format="json", source_label="Test source", authorized=True, dry_run=False,
                            content=json.dumps({"courts": [{"name": "New Court", "jurisdiction": "State", "state": "Delhi",
                                                           "court_type": "District Court"}],
                                                "judges": [{"name": "Missing Court Judge", "court_id": 9999,
                                                            "appointment_date": "2021-01-01", "designation": "Judge"}]}))
    result = import_records(dataset, request, credential("administrator"))
    assert not result["valid"] and result["issues"][0]["table"] == "judges"
    assert DBExecutor(dataset).execute("SELECT COUNT(*) FROM courts")["row_values"] == [[10]]


def test_stenography_does_not_guess_unstated_fields():
    output = extract(Transcript(text="Case number SYN/2020/1; Hearing date: 2026-01-02; Directions: File the response."))
    assert output["draft"].case_identifier == "SYN/2020/1"
    assert output["draft"].relief_granted is None
    assert output["draft"].order_type is None
    assert "directions" in output["evidence"]


def test_approval_is_atomic_idempotent_and_audited(dataset):
    db = DBExecutor(dataset)
    actual = db.execute("SELECT case_number, judge_id FROM cases WHERE case_id = 1")["rows"][0]
    request = Submission(
        draft=OrderDraft(case_identifier=actual["case_number"], judge_id=actual["judge_id"],
                         hearing_date="2026-12-01", order_type="DIRECTION", directions="File a verified response.",
                         relief_granted=False),
        transcript=Transcript(text="Directions: File a verified response."),
    )
    submitter = credential("stenographer")
    reviewer = credential("reviewer")
    draft_id = submit(dataset, request, submitter)
    with pytest.raises(PermissionError):
        approve(dataset, draft_id, submitter)
    before = db.execute("SELECT COUNT(*) FROM orders_judgments")["row_values"][0][0]
    incomplete = request.model_copy(update={"draft": OrderDraft()})
    incomplete_id = submit(dataset, incomplete, submitter)
    with pytest.raises(ValueError):
        approve(dataset, incomplete_id, reviewer)
    assert db.execute("SELECT COUNT(*) FROM orders_judgments")["row_values"] == [[before]]
    result = approve(dataset, draft_id, reviewer)
    assert approve(dataset, draft_id, reviewer) == result
    assert db.execute("SELECT COUNT(*) FROM orders_judgments")["row_values"] == [[before + 1]]
    assert history(dataset, reviewer)[1]["state"] == "approved"
    with closing(sqlite3.connect(dataset)) as connection:
        assert connection.execute("SELECT action FROM order_audit WHERE draft_id=? ORDER BY audit_id", (draft_id,)).fetchall() == [
            ("submitted",), ("approved",),
        ]
        with pytest.raises(sqlite3.IntegrityError, match="append-only"):
            connection.execute("DELETE FROM order_audit")
    assert db.execute("SELECT * FROM order_audit")["error_code"] == "unknown_table"


def test_invalid_credentials_configuration_redacts_tokens():
    token = "value-for-fixture-" + "x" * 30
    with pytest.raises(ValueError, match="distinct"):
        configured_credentials(json.dumps([dict(actor="first", role="reviewer", token=token),
                                           dict(actor="second", role="analyst", token=token)]))


def test_controlled_index_experiment_does_not_mutate_snapshot(dataset):
    report = compare_indexes(dataset)
    assert all(report["equivalent"].values())
    assert any("idx_probe_status_date" in step for step in report["indexed"]["workload"][0]["plan"]["steps"])
    with closing(sqlite3.connect(dataset)) as connection:
        assert not connection.execute("SELECT 1 FROM sqlite_schema WHERE name='idx_probe_status_date'").fetchone()
