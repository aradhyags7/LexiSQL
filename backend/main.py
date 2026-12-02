"""
LegalNL2SQL — FastAPI Application
REST API for Natural Language to Legal SQL generation, database execution,
and research benchmark evaluation.
"""

import os
import sqlite3
import time
import logging
from typing import Annotated, Optional
from contextlib import asynccontextmanager, closing

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.config import settings
from backend.api.workspaces import router as workspaces
from backend.rag.retriever import retriever, SCHEMA_METADATA
from backend.planning.query_service import PlanRequest, QueryRequest, QueryResponse, answer_query, run_planned
from backend.execution.db_executor import executor
from backend.database.datasets import build_dataset
from backend.security.access import require_data_read


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database exists
    db_path = executor.db_path
    if not os.path.exists(db_path):
        try:
            build_dataset(db_path)
        except FileExistsError:
            pass
    yield


app = FastAPI(
    title="LexiSQL API",
    description="Natural Language to SQL System for Legal Databases with RAG & Legal Glossary Grounding",
    version="1.0.0",
    lifespan=lifespan
)
app.include_router(workspaces)

# Enable CORS for frontend Vite dev server and production
app.add_middleware(
    CORSMiddleware,
    allow_origins=[str(origin).rstrip("/") for origin in settings.cors_origins],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)


# ── Request / Response Models ──
class DirectSQLRequest(BaseModel):
    sql: str = Field(..., min_length=5, max_length=24_000, description="Direct SQL query to execute")
    parameters: list[Annotated[str, Field(max_length=20_000)] | int | float | None] = Field(default_factory=list, max_length=100)


# ── Endpoints ──

@app.get("/api/health", dependencies=[Depends(require_data_read)])
def health_check():
    """Returns database status, record counts, and engine health."""
    counts = {}
    try:
        with closing(executor.get_connection()) as conn:
            for tbl in SCHEMA_METADATA:
                counts[tbl] = conn.execute(f"SELECT count(*) FROM {tbl}").fetchone()[0]
        db_status = "connected"
    except sqlite3.Error:
        db_status = "unavailable"
        logger.warning("database_health_failed")

    return {
        "status": "healthy" if db_status == "connected" else "degraded",
        "database": db_status,
        "table_counts": counts,
        "rag_glossary_terms": len(retriever.glossary_data),
        "dataset_origin": "bundled_synthetic" if executor.db_path.resolve() == type(settings).model_fields["database"].default.resolve()
        else "configured_dataset",
        "timestamp": time.time()
    }


@app.post("/api/query", dependencies=[Depends(require_data_read)], response_model=QueryResponse)
async def process_legal_query(req: QueryRequest):
    samples = {question.lower().strip(" ?.") for group in get_sample_queries() for question in group["queries"]}
    return await answer_query(req, samples)


@app.post("/api/query/plan", dependencies=[Depends(require_data_read)], response_model=QueryResponse)
def execute_reviewed_plan(req: PlanRequest):
    return run_planned(req)


@app.post("/api/execute-sql", dependencies=[Depends(require_data_read)])
def execute_custom_sql(req: DirectSQLRequest):
    """Executes a user-edited or verified SQL statement."""
    res = executor.execute(req.sql, "Custom SQL Execution", req.parameters)
    if not res["success"]:
        status = 503 if res["error_code"] == "database_error" else 400
        raise HTTPException(status_code=status, detail={"code": res["error_code"], "message": res["error"]})
    return res


@app.get("/api/schema", dependencies=[Depends(require_data_read)])
def get_database_schema():
    """Returns the schema dictionary, table columns, and relational links."""
    tables = {}
    with closing(executor.get_connection()) as conn:
        for tbl, meta in SCHEMA_METADATA.items():
            tables[tbl] = {**meta, "record_count": conn.execute(f"SELECT count(*) FROM {tbl}").fetchone()[0]}

    return {"tables": tables}


@app.get("/api/glossary")
def get_legal_glossary(search: Optional[str] = None):
    """Returns the curated legal domain glossary."""
    terms = retriever.glossary_data
    if search:
        s_lower = search.lower()
        terms = [
            t for t in terms
            if s_lower in t["term"].lower() or any(s_lower in syn.lower() for syn in t.get("synonyms", []))
        ]
    return {
        "count": len(terms),
        "terms": terms
    }


@app.get("/api/sample-queries")
def get_sample_queries():
    """Returns sample legal questions grouped by research query category."""
    return [
        {
            "category": "Filters",
            "queries": [
                "Show all disposed cases",
                "Find cases that are currently pending in court",
                "List cases where the FIR or proceedings were quashed",
                "Show cases where an interim stay was granted",
                "Find all active bail applications"
            ]
        },
        {
            "category": "Date Ranges",
            "queries": [
                "List cases filed in the year 2024",
                "Show all disposed cases filed in 2023",
                "Find pending cases filed in 2022",
                "List court hearings scheduled on the cause list"
            ]
        },
        {
            "category": "Joins",
            "queries": [
                "Show cases presided over by Justice Chandrachud",
                "Show writ petitions filed in Delhi High Court",
                "Find cases represented by senior advocate Harish Salve",
                "Find cases where senior advocate Kapil Sibal appeared"
            ]
        },
        {
            "category": "Aggregations",
            "queries": [
                "What is the total number of disposed cases?",
                "What is the count of pending cases currently in the system?",
                "How many cases are assigned to each judge?",
                "Count total cases handled by each court",
                "Show case count by case status"
            ]
        },
        {
            "category": "Human Rights & Delay",
            "queries": [
                "Find undertrial cases in custody awaiting bail",
                "List cases citing Section 439 of CrPC for regular bail",
                "Find court hearings that were adjourned sine die or postponed indefinitely",
                "Find the oldest pending cases contributing to judicial backlog"
            ]
        }
    ]
