"""Transcript evidence, order review and atomic approval."""

import json
import re
import sqlite3
from datetime import date
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from backend.database.writes import write_transaction
from backend.security.access import Credential


OrderType = Literal["FINAL_JUDGMENT", "INTERIM_STAY", "BAIL_ORDER", "DIRECTION", "PROCEDURAL"]


class Transcript(BaseModel):
    text: str = Field(min_length=10, max_length=30_000)


class OrderDraft(BaseModel):
    case_identifier: str | None = Field(default=None, max_length=80)
    judge_id: int | None = Field(default=None, ge=1)
    hearing_date: date | None = None
    next_hearing_date: date | None = None
    order_type: OrderType | None = None
    directions: str | None = Field(default=None, max_length=4000)
    relief_granted: bool | None = None
    parties: list[str] = Field(default_factory=list, max_length=20)
    statutory_references: list[str] = Field(default_factory=list, max_length=30)

    @model_validator(mode="after")
    def dates_in_order(self):
        if self.next_hearing_date and self.hearing_date and self.next_hearing_date < self.hearing_date:
            raise ValueError("The next hearing date must be on or after the hearing date.")
        return self


class Submission(BaseModel):
    draft: OrderDraft
    transcript: Transcript


class Review(BaseModel):
    confirmed: Literal[True]


def extract(transcript: Transcript) -> dict:
    evidence = {}
    values = {}
    patterns = {
        "case_identifier": r"\b(?:case(?: number)?|cnr)\s*[:#]?\s+([a-z0-9]+(?:[/.-][a-z0-9]+)*)",
        "judge_id": r"\bjudge\s+(?:id|identifier)\s*[:#]?\s*(\d+)\b",
        "hearing_date": r"(?:^|[.;\n]\s*)hearing date\s*[:]?\s*(\d{4}-\d{2}-\d{2})",
        "next_hearing_date": r"\bnext hearing(?: date)?\s*[:]?\s*(\d{4}-\d{2}-\d{2})",
        "directions": r"\b(?:court directions|directions)\s*:\s*([^\n]+)",
    }
    for field, pattern in patterns.items():
        match = re.search(pattern, transcript.text, re.IGNORECASE)
        if not match:
            continue
        value = match.group(1).strip()
        if field == "case_identifier" and not any(char.isdigit() for char in value):
            continue
        if field.endswith("_date"):
            try:
                value = date.fromisoformat(value)
            except ValueError:
                continue
        values[field] = value
        evidence[field] = match.group(0).strip()
    for field, choices in {
        "order_type": {"final judgment": "FINAL_JUDGMENT", "interim stay": "INTERIM_STAY",
                       "bail order": "BAIL_ORDER", "direction": "DIRECTION", "procedural": "PROCEDURAL"},
        "relief_granted": {"granted": True, "denied": False},
    }.items():
        label = "order type" if field == "order_type" else "relief"
        match = re.search(rf"\b{label}\s*:\s*({'|'.join(choices)})\b", transcript.text, re.IGNORECASE)
        if match:
            values[field] = choices[match.group(1).lower()]
            evidence[field] = match.group(0)
    party_matches = re.findall(r"\b(?:petitioner|respondent|applicant)\s*:\s*([^;\n]+)", transcript.text, re.IGNORECASE)[:20]
    citations = re.findall(r"\b(?:section|article)\s+\d+[a-z]*\s+(?:of\s+)?(?:crpc|bnss|ipc|bns|cpc|constitution)\b",
                           transcript.text, re.IGNORECASE)[:30]
    if party_matches:
        values["parties"] = evidence["parties"] = party_matches
    if citations:
        values["statutory_references"] = evidence["statutory_references"] = citations
    warning = None
    if values.get("hearing_date") and values.get("next_hearing_date") and values["next_hearing_date"] < values["hearing_date"]:
        values.pop("next_hearing_date")
        warning = "The transcript lists a next hearing earlier than the hearing date. Correct it before approval."
    if len(values.get("directions", "")) > 4000:
        values.pop("directions")
        warning = "The extracted directions exceeded the draft limit. Enter the verified directions manually."
    draft = OrderDraft.model_validate(values)
    return {"draft": draft, "evidence": evidence, "warning": warning,
            "segments": len([segment for segment in re.split(r"[^\S\n]*[;\n]+", transcript.text) if segment.strip()])}


def ensure_workflow(connection: sqlite3.Connection) -> None:
    connection.execute("""CREATE TABLE IF NOT EXISTS order_drafts (
        draft_id INTEGER PRIMARY KEY, submitter TEXT NOT NULL, submitted_at TEXT DEFAULT CURRENT_TIMESTAMP,
        payload TEXT NOT NULL, transcript TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending',
        order_id INTEGER UNIQUE REFERENCES orders_judgments(order_id)
    )""")
    connection.execute("""CREATE TABLE IF NOT EXISTS order_audit (
        audit_id INTEGER PRIMARY KEY, draft_id INTEGER NOT NULL REFERENCES order_drafts(draft_id),
        actor TEXT NOT NULL, action TEXT NOT NULL, occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, order_id INTEGER
    )""")
    for operation in ("UPDATE", "DELETE"):
        connection.execute(f"""CREATE TRIGGER IF NOT EXISTS order_audit_no_{operation.lower()}
            BEFORE {operation} ON order_audit BEGIN SELECT RAISE(ABORT, 'Audit records are append-only'); END""")


def submit(path: Path, submission: Submission, identity: Credential) -> int:
    with write_transaction(path) as connection:
        ensure_workflow(connection)
        cursor = connection.execute("INSERT INTO order_drafts(submitter,payload,transcript) VALUES(?,?,?)",
                                    (identity.actor, submission.draft.model_dump_json(), submission.transcript.text))
        draft_id = cursor.lastrowid
        connection.execute("INSERT INTO order_audit(draft_id,actor,action) VALUES(?,?,'submitted')",
                           (draft_id, identity.actor))
    return draft_id


def history(path: Path, identity: Credential) -> list[dict]:
    from contextlib import closing
    with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)) as connection:
        connection.row_factory = sqlite3.Row
        if not connection.execute("SELECT 1 FROM sqlite_schema WHERE name='order_drafts'").fetchone():
            return []
        condition = "WHERE submitter=?" if identity.role == "stenographer" else ""
        params = (identity.actor,) if condition else ()
        return [{**dict(row), "payload": json.loads(row["payload"])} for row in connection.execute(
            f"SELECT draft_id,submitter,submitted_at,state,order_id,payload,transcript FROM order_drafts {condition} "
            "ORDER BY draft_id DESC LIMIT 100", params
        )]


def approve(path: Path, draft_id: int, identity: Credential) -> dict:
    with write_transaction(path) as connection:
        ensure_workflow(connection)
        stored = connection.execute("SELECT * FROM order_drafts WHERE draft_id=?", (draft_id,)).fetchone()
        if not stored:
            raise LookupError("Draft not found.")
        if stored["submitter"] == identity.actor:
            raise PermissionError("The submitter cannot approve the same draft.")
        if stored["state"] == "approved":
            return {"draft_id": draft_id, "status": "approved", "order_id": stored["order_id"]}
        draft = OrderDraft.model_validate_json(stored["payload"])
        if (
            not draft.case_identifier or not draft.hearing_date or not draft.judge_id
            or not draft.order_type or not (draft.directions or "").strip() or draft.relief_granted is None
        ):
            raise ValueError("Verify the case, hearing date, judge, order type, directions, and relief before approval.")
        cases = connection.execute("SELECT case_id,court_id,filing_date FROM cases WHERE case_number=? OR cnr_number=?",
                                   (draft.case_identifier, draft.case_identifier)).fetchall()
        if len(cases) != 1:
            raise ValueError("The case identifier must resolve to exactly one case.")
        case = cases[0]
        judge = connection.execute("SELECT court_id FROM judges WHERE judge_id=?", (draft.judge_id,)).fetchone()
        if not judge or judge["court_id"] != case["court_id"]:
            raise ValueError("The judge must exist and belong to the case's court.")
        if draft.hearing_date.isoformat() < case["filing_date"]:
            raise ValueError("The hearing date cannot precede the filing date.")
        cursor = connection.execute(
            "INSERT INTO orders_judgments(case_id,judge_id,order_date,order_type,verdict_summary,relief_granted) VALUES(?,?,?,?,?,?)",
            (case["case_id"], draft.judge_id, draft.hearing_date.isoformat(),
             draft.order_type, draft.directions, int(draft.relief_granted)),
        )
        order_id = cursor.lastrowid
        connection.execute("UPDATE order_drafts SET state='approved', order_id=? WHERE draft_id=?", (order_id, draft_id))
        connection.execute("INSERT INTO order_audit(draft_id,actor,action,order_id) VALUES(?,?,'approved',?)",
                           (draft_id, identity.actor, order_id))
    return {"draft_id": draft_id, "status": "approved", "order_id": order_id}
