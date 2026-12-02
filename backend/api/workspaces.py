"""Endpoints for knowledge, research, dataset operations, and approved orders."""

import json
import logging
import sqlite3
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.config import settings
from backend.database.datasets import PROFILES, build_dataset
from backend.database.observatory import observe
from backend.execution.db_executor import DBExecutor, executor
from backend.ingestion.importer import ImportRequest, import_records
from backend.knowledge.schema_graph import schema_graph
from backend.research.experiment import CONDITIONS, load_corpus, run_experiment
from backend.security.access import Credential, require_data_read, require_role
from backend.stenography.orders import Review, Submission, Transcript, approve, extract, history, submit


router = APIRouter(prefix="/api")
logger = logging.getLogger("uvicorn.error")
admin = require_role("administrator")
researcher = require_role("researcher", "administrator")
stenographer = require_role("stenographer")
reviewer = require_role("reviewer")
workflow_role = require_role("stenographer", "reviewer")


def record_event(event: str, identity: Credential, **fields) -> None:
    logger.info("%s", json.dumps({"event": event, "actor": identity.actor, **fields}))


def dataset_path(name: str) -> Path:
    root = settings.dataset_directory.resolve()
    path = (root / name).resolve()
    if path.parent != root or path.suffix != ".db" or not path.stem.replace("-", "").replace("_", "").isalnum():
        raise HTTPException(400, "Select a dataset filename containing letters, numbers, dashes, or underscores.")
    return path


def get_dataset(name: str | None) -> DBExecutor:
    if not name:
        return executor
    path = dataset_path(name)
    if not path.is_file():
        raise HTTPException(404, "Dataset not found.")
    return DBExecutor(path)


@router.get("/knowledge/graph")
def get_graph():
    return {**schema_graph().explain(), "statutes": [
        {"name": "Code of Criminal Procedure, 1973", "abbreviation": "CrPC", "jurisdiction": "IN",
         "dataset_name": "Code of Criminal Procedure",
         "note": "Historical references retain their original act name. Determine transitional applicability separately.",
         "source": "https://www.mha.gov.in/sites/default/files/2024-05/Advisory_01052024_0.pdf"},
        {"name": "Bharatiya Nagarik Suraksha Sanhita, 2023", "abbreviation": "BNSS", "jurisdiction": "IN",
         "commencement": "2024-07-01", "dataset_name": "Bharatiya Nagarik Suraksha Sanhita",
         "note": "General commencement date. Statutory exceptions and transitional provisions can apply.",
         "source": "https://egazette.gov.in/WriteReadData/2024/252354.pdf#page=2"},
    ]}


@router.get("/observatory", dependencies=[Depends(require_data_read)])
def database_observatory(dataset: str | None = None):
    try:
        return observe(get_dataset(dataset))
    except sqlite3.Error as error:
        raise HTTPException(503, "The dataset could not be inspected.") from error


@router.get("/datasets")
def list_datasets():
    root = settings.dataset_directory.resolve()
    return {"profiles": PROFILES, "active": executor.db_path.name,
            "files": sorted(path.name for path in root.glob("*.db") if path.is_file() and path.resolve().parent == root)}


class DatasetRequest(BaseModel):
    name: str = Field(min_length=1, max_length=60, pattern=r"^[a-zA-Z0-9_-]+$")
    profile: Literal["small", "medium", "large", "stress"] = "small"
    seed: int = Field(default=42, ge=0, le=2_147_483_647)


@router.post("/datasets/generate")
def generate_dataset(req: DatasetRequest, identity: Credential = Depends(admin)):
    try:
        result = build_dataset(dataset_path(req.name + ".db"), req.profile, req.seed)
        record_event("dataset_generated", identity, filename=result["filename"], profile=req.profile)
        return result
    except FileExistsError as error:
        raise HTTPException(409, "A dataset with that filename already exists.") from error
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "The dataset could not be created.") from error


@router.post("/datasets/import")
def ingest(req: ImportRequest, dataset: str | None = None, identity: Credential = Depends(admin)):
    if not req.dry_run and not dataset and not settings.require_read_auth:
        raise HTTPException(400, "Select a separate dataset or configure read authentication for the active dataset before committing.")
    result = import_records(get_dataset(dataset).db_path, req, identity)
    record_event("dataset_import", identity, committed=not req.dry_run and result["valid"], valid=result["valid"])
    return result


class ExperimentRequest(BaseModel):
    provider: Literal["ollama", "gemini", "openai"] = "ollama"
    conditions: list[Literal["B0", "B1", "B2", "B3", "B4", "B5", "offline"]] = Field(
        default_factory=lambda: list(CONDITIONS), min_length=1, max_length=7,
    )
    split: Literal["development", "candidate"] = "development"
    case_ids: list[str] = Field(default_factory=list, max_length=22)
    limit: int = Field(default=3, ge=1, le=22)
    datasets: list[str] = Field(default_factory=list, max_length=2)


@router.get("/research/corpus")
def list_evaluation_cases():
    cases = load_corpus()
    return {"counts": {split: sum(case.split == split for case in cases) for split in ("development", "candidate")},
            "conditions": list(CONDITIONS), "independently_reviewed": False}


@router.post("/research/experiments")
async def experiment(req: ExperimentRequest, identity: Credential = Depends(researcher)):
    corpus = [case for case in load_corpus() if case.split == req.split
              and (not req.case_ids or case.id in req.case_ids)]
    if not corpus or req.case_ids and set(req.case_ids) != {case.id for case in corpus}:
        raise HTTPException(400, "No matching cases, or case IDs are outside the selected split.")
    databases = [executor, *(get_dataset(name) for name in dict.fromkeys(req.datasets))]
    try:
        result = await run_experiment(corpus[:req.limit], databases, req.provider, list(dict.fromkeys(req.conditions)))
        record_event("experiment_complete", identity, queries=len(result["case_ids"]), provider=req.provider)
        return result
    except ValueError as error:
        raise HTTPException(400, str(error)) from error


@router.post("/stenography/extract", dependencies=[Depends(stenographer)])
def extract_order(req: Transcript):
    return extract(req)


@router.post("/stenography/drafts", status_code=201)
def submit_order(req: Submission, identity: Credential = Depends(stenographer)):
    try:
        return {"draft_id": submit(executor.db_path, req, identity), "status": "pending"}
    except sqlite3.Error as error:
        raise HTTPException(503, "The draft could not be saved.") from error


@router.get("/stenography/drafts")
def order_history(identity: Credential = Depends(workflow_role)):
    try:
        return {"drafts": history(executor.db_path, identity)}
    except sqlite3.Error as error:
        raise HTTPException(503, "The review history is currently unavailable.") from error


@router.post("/stenography/drafts/{draft_id}/approve")
def approve_order(draft_id: int, req: Review, identity: Credential = Depends(reviewer)):
    try:
        return approve(executor.db_path, draft_id, identity)
    except LookupError as error:
        raise HTTPException(404, str(error)) from error
    except PermissionError as error:
        raise HTTPException(403, str(error)) from error
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except sqlite3.Error as error:
        raise HTTPException(503, "The order could not be approved.") from error
