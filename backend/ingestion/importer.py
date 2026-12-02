"""Validate and import authorized structured records in a single transaction."""

import csv
import hashlib
import io
import json
import sqlite3
from datetime import date
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl

from backend.database.writes import write_transaction
from backend.planning.query_plan import ENUMS
from backend.security.access import Credential


TABLE_ORDER = ("courts", "judges", "cases", "parties", "hearings", "orders_judgments", "acts_sections")
NATURAL_KEYS = {
    "courts": ("name", "state"),
    "judges": ("court_id", "name", "appointment_date"),
    "cases": ("cnr_number",),
    "parties": ("case_id", "party_type", "name"),
    "hearings": ("case_id", "hearing_date", "court_hall", "purpose_of_hearing"),
    "acts_sections": ("case_id", "act_name", "section_number"),
    "orders_judgments": ("case_id", "judge_id", "order_date", "order_type", "verdict_summary"),
}


class ImportRequest(BaseModel):
    format: Literal["csv", "json", "structured_document"]
    table: str | None = None
    content: str = Field(min_length=2, max_length=2_000_000)
    field_map: dict[str, str] = Field(default_factory=dict, max_length=50)
    source_label: str = Field(min_length=2, max_length=200)
    source_url: HttpUrl | None = None
    authorized: Literal[True]
    dry_run: bool = True


class ImportFailure(Exception):
    def __init__(self, table: str, row: int, message: str):
        self.detail = {"table": table, "row": row, "message": message}
        super().__init__(message)


def decode_import(request: ImportRequest) -> dict[str, list[dict]]:
    if request.format == "csv":
        reader = csv.DictReader(io.StringIO(request.content), strict=True)
        if not reader.fieldnames or len(reader.fieldnames) != len(set(reader.fieldnames)):
            raise ValueError("CSV requires a unique header row.")
        records = {request.table: list(reader)}
    else:
        payload = json.loads(request.content)
        if request.format == "structured_document":
            if not isinstance(payload, dict) or not isinstance(payload.get("records"), dict):
                raise ValueError("A structured document requires a records object.")
            payload = payload["records"]
        records = {request.table: payload} if isinstance(payload, list) else payload
    if not isinstance(records, dict) or not records or any(table not in TABLE_ORDER for table in records):
        raise ValueError("Specify one or more known judicial tables.")
    if any(not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows) for rows in records.values()):
        raise ValueError("Each table must contain an array of records.")
    if not 1 <= sum(map(len, records.values())) <= 10_000:
        raise ValueError("An import must contain 1 to 10,000 records.")
    return records


def normalize_row(raw: dict, columns: dict, mapping: dict, table: str) -> dict:
    result = {}
    for external, value in raw.items():
        column = mapping.get(external, external)
        if column not in columns or column in result:
            raise ValueError("Unrecognized or duplicate mapped field.")
        kind, required, default, primary = columns[column]
        value = value.strip() or None if isinstance(value, str) else value
        if value is None and (primary or default is not None):
            continue
        if value is None and required:
            raise ValueError(f"'{column}' is required.")
        if value is not None:
            if kind == "INTEGER":
                if isinstance(value, (float, bool)):
                    raise ValueError(f"'{column}' requires an integer.")
                value = int(value)
            elif not isinstance(value, str) or len(value) > 20_000:
                raise ValueError(f"'{column}' requires text of up to 20,000 characters.")
            if kind == "DATE":
                value = date.fromisoformat(value).isoformat()
            allowed = ENUMS.get(f"{table}.{column}")
            if allowed and value not in allowed:
                raise ValueError(f"'{column}' is outside the supported values.")
        result[column] = value
    for column, (_, required, default, primary) in columns.items():
        if required and default is None and not primary and column not in result:
            raise ValueError(f"'{column}' is required.")
    return result


def import_records(path: Path, request: ImportRequest, identity: Credential) -> dict:
    try:
        records = decode_import(request)
    except (ValueError, csv.Error) as error:
        return {"valid": False, "dry_run": request.dry_run, "issues": [{"message": str(error)}]}
    counts = {}
    digest = hashlib.sha256(request.content.encode()).hexdigest()
    try:
        with write_transaction(path, dry_run=request.dry_run) as connection:
            for table in TABLE_ORDER:
                if table not in records:
                    continue
                columns = {row["name"]: (row["type"], row["notnull"], row["dflt_value"], row["pk"])
                           for row in connection.execute(f"PRAGMA table_info({table})")}
                key = NATURAL_KEYS[table]
                counts[table] = {"inserted": 0, "duplicates": 0}
                for number, raw in enumerate(records[table], 1):
                    try:
                        values = normalize_row(raw, columns, request.field_map, table)
                        if table == "cases" and values.get("judge_id") is not None:
                            court = connection.execute("SELECT court_id FROM judges WHERE judge_id = ?",
                                                       (values["judge_id"],)).fetchone()
                            if court and court["court_id"] != values.get("court_id"):
                                raise ValueError("The assigned judge belongs to a different court.")
                        if all(name in values and values[name] is not None for name in key):
                            match = connection.execute(
                                f"SELECT * FROM {table} WHERE " + " AND ".join(f"{name} = ?" for name in key),
                                tuple(values[name] for name in key),
                            ).fetchone()
                            if match:
                                if any(match[name] != value for name, value in values.items()):
                                    raise ValueError("The record conflicts with an existing natural key.")
                                counts[table]["duplicates"] += 1
                                continue
                        names = ", ".join(values)
                        placeholders = ", ".join("?" for _ in values)
                        connection.execute(f"INSERT INTO {table} ({names}) VALUES ({placeholders})", tuple(values.values()))
                        counts[table]["inserted"] += 1
                    except sqlite3.IntegrityError as error:
                        raise ImportFailure(table, number, str(error)) from error
                    except (ValueError, TypeError, OverflowError) as error:
                        raise ImportFailure(table, number, str(error)) from error
            connection.execute(
                """CREATE TABLE IF NOT EXISTS import_provenance (
                    import_id INTEGER PRIMARY KEY, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    actor TEXT NOT NULL, source_label TEXT NOT NULL, source_url TEXT, sha256 TEXT NOT NULL, counts TEXT NOT NULL
                )"""
            )
            cursor = connection.execute(
                "INSERT INTO import_provenance(actor,source_label,source_url,sha256,counts) VALUES(?,?,?,?,?)",
                (identity.actor, request.source_label, str(request.source_url) if request.source_url else None,
                 digest, json.dumps(counts)),
            )
            import_id = cursor.lastrowid if not request.dry_run else None
    except ImportFailure as error:
        return {"valid": False, "dry_run": request.dry_run, "issues": [error.detail]}
    except sqlite3.Error:
        return {"valid": False, "dry_run": request.dry_run, "issues": [{"message": "The dataset is currently unavailable."}]}
    return {"valid": True, "dry_run": request.dry_run, "issues": [], "counts": counts, "sha256": digest, "import_id": import_id}
