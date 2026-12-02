"""
LegalNL2SQL — FastAPI Application
REST API for Natural Language to Legal SQL generation, database execution,
and research benchmark evaluation.
"""

import os
import sys
import time
from typing import Dict, Any, Optional
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# Ensure backend directory is in sys.path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from rag.retriever import retriever, SCHEMA_METADATA
from generator.sql_generator import generator
from execution.db_executor import executor
from research.benchmark import benchmark


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure database exists
    db_path = executor.db_path
    if not os.path.exists(db_path):
        from database.seed_data import init_database
        init_database()
    executor.ensure_views_and_triggers()
    yield


app = FastAPI(
    title="LexiSQL API",
    description="Natural Language to SQL System for Legal Databases with RAG & Legal Glossary Grounding",
    version="1.0.0",
    lifespan=lifespan
)

# Enable CORS for frontend Vite dev server and production
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request / Response Models ──
class QueryRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000, description="Legal natural language question")
    use_glossary: bool = Field(default=True, description="Enable Legal Glossary RAG grounding (False for schema-only)")
    model_choice: str = Field(default="auto", description="LLM Engine: 'auto', 'ollama', 'heuristic'")


class DirectSQLRequest(BaseModel):
    sql: str = Field(..., min_length=5, description="Direct SQL query to execute")


class OralOrderIngestRequest(BaseModel):
    case_number: str
    order_type: str
    disposal_nature: str
    verdict_summary: str
    relief_granted: int = 1


@app.post("/api/stenography/ingest")
def ingest_oral_order(req: OralOrderIngestRequest):
    """Ingests a spoken oral order into SQLite using an explicit ACID transaction + Trigger."""
    return executor.ingest_oral_order_acid(
        case_number=req.case_number,
        order_type=req.order_type,
        disposal_nature=req.disposal_nature,
        verdict_summary=req.verdict_summary,
        relief_granted=req.relief_granted,
    )


# ── Endpoints ──

@app.get("/api/health")
def health_check():
    """Returns database status, record counts, and engine health."""
    counts = {}
    try:
        conn = executor.get_connection()
        cur = conn.cursor()
        for tbl in ["courts", "judges", "cases", "parties", "hearings", "orders_judgments", "acts_sections"]:
            cur.execute(f"SELECT count(*) FROM {tbl}")
            counts[tbl] = cur.fetchone()[0]
        conn.close()
        db_status = "connected"
    except Exception as e:
        db_status = f"error: {str(e)}"

    return {
        "status": "healthy",
        "database": db_status,
        "table_counts": counts,
        "rag_glossary_terms": len(retriever.glossary_data),
        "timestamp": time.time()
    }


@app.post("/api/query")
async def process_legal_query(req: QueryRequest):
    """
    Core pipeline:
    User Question -> Retrieve Schema + Glossary -> Generate SQL -> Execute on DB -> Plain English Summary
    """
    total_start = time.perf_counter()

    # 1. Retrieval Layer (RAG)
    retrieval_res = retriever.retrieve(req.question, use_glossary=req.use_glossary)

    # 2. Generation Layer (LLM / Knowledge Engine)
    gen_res = await generator.generate_sql(
        query=req.question,
        schema_context=retrieval_res["schema_context"],
        glossary_context=retrieval_res["glossary_context"],
        model_choice=req.model_choice,
        use_glossary=req.use_glossary
    )

    if not gen_res["is_valid"]:
        return {
            "success": False,
            "question": req.question,
            "generated_sql": gen_res["sql"],
            "error": gen_res["validation_error"],
            "retrieval": retrieval_res,
            "generation": gen_res,
            "execution": None,
            "total_latency_ms": round((time.perf_counter() - total_start) * 1000, 2)
        }

    # 3. Execution Layer (DBMS + Query Plan)
    exec_res = executor.execute(gen_res["sql"], req.question)

    total_latency = round((time.perf_counter() - total_start) * 1000, 2)

    return {
        "success": exec_res["success"],
        "question": req.question,
        "generated_sql": gen_res["sql"],
        "summary": exec_res["summary"],
        "columns": exec_res["columns"],
        "rows": exec_res["rows"],
        "row_count": exec_res["row_count"],
        "error": exec_res["error"],
        "retrieval": {
            "use_glossary": req.use_glossary,
            "retrieval_time_ms": retrieval_res["retrieval_time_ms"],
            "selected_tables": retrieval_res["selected_tables"],
            "glossary_matches": [
                {"term": g["term"], "definition": g["legal_definition"], "sql_snippet": g["sql_mapping"].get("sql_snippet")}
                for g in retrieval_res["glossary_matches"]
            ]
        },
        "generation": {
            "engine_used": gen_res["engine_used"],
            "generation_time_ms": gen_res["generation_time_ms"],
            "prompt_tokens_est": gen_res["prompt_tokens_est"],
            "relational_algebra": gen_res.get("relational_algebra", "")
        },
        "execution": {
            "execution_time_ms": exec_res["execution_time_ms"],
            "query_plan": exec_res["query_plan"]
        },
        "total_latency_ms": total_latency
    }


@app.post("/api/execute-sql")
def execute_custom_sql(req: DirectSQLRequest):
    """Executes a user-edited or verified SQL statement."""
    is_valid, cleaned_sql, err = generator.sanitize_and_validate_sql(req.sql)
    if not is_valid:
        raise HTTPException(status_code=400, detail=err)

    res = executor.execute(cleaned_sql, "Custom SQL Execution")
    return res


@app.get("/api/schema")
def get_database_schema():
    """Returns the schema dictionary, table columns, and relational links."""
    conn = executor.get_connection()
    cur = conn.cursor()
    tables = {}

    for tbl, meta in SCHEMA_METADATA.items():
        cur.execute(f"SELECT count(*) FROM {tbl}")
        count = cur.fetchone()[0]
        tables[tbl] = {
            "description": meta["description"],
            "columns": meta["columns"],
            "relations": meta["relations"],
            "record_count": count
        }
    conn.close()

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


@app.post("/api/benchmark/run")
def run_research_benchmark():
    """Executes the complete ablation benchmark and returns the comparative accuracy metrics."""
    return benchmark.run_ablation_benchmark()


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
