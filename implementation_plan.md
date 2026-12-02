# Implementation Plan: LegalNL2SQL (Natural Language to Legal Database Query System)

A complete end-to-end system that allows legal professionals to query case, judge, and hearing databases in plain English. The system uses **Retrieval-Augmented Generation (RAG)** combining relational database schemas with a curated **Legal Glossary & Domain Knowledge Base**, an **LLM SQL Generation Engine**, an **Execution & Profiling Layer**, and an interactive **Research Evaluation Dashboard**.

---

## User Review Required

> [!IMPORTANT]
> **Key Architectural Decisions & Defaults:**
> 1. **Database Engine**: We will provide a pre-seeded SQLite database (`legal_cases.db`) out-of-the-box with 1,000+ realistic legal records (Courts, Judges, Cases, Hearings, Parties, Judgments, Acts & Sections), while also providing connection adapters for PostgreSQL/MySQL (both already running on your machine).
> 2. **LLM Provider Flexibility**: The system will support multiple LLM backends:
>    - **Local Ollama** (e.g., `llama3`, `mistral`, `qwen2.5-coder`) for offline privacy-first execution.
>    - **Direct API keys** (Gemini API, Groq, OpenAI) for fast cloud generation.
>    - **Deterministic / Template-assisted local fallback** so the system, evaluation suite, and full UI work immediately even if no API key or local model is loaded yet.
> 3. **Research Contributions**: Built-in Benchmark & Evaluation Engine executing ground-truth query datasets across 4 query categories (Filters, Date Ranges, Joins, Aggregations), directly measuring:
>    - **Glossary Ablation Study**: Schema-Only RAG vs. Schema + Legal Glossary RAG accuracy.
>    - **Execution Efficiency**: Latency (ms), `EXPLAIN QUERY PLAN` index hits vs full table scans.

---

## System Architecture

```mermaid
graph TD
    User([Legal Professional]) -->|Natural Language Question| UI[Web Interface & Research Dashboard]
    UI -->|API Request| Backend[FastAPI Backend]
    
    subgraph Retrieval Layer [2. Retrieval Layer - RAG]
        Backend --> Ret[Hybrid Retriever]
        Ret --> SchemaStore[(Schema DDL & Column Metadata)]
        Ret --> GlossaryStore[(Legal Glossary & Synonyms DB)]
        Ret --> RuleStore[(SQL Translation Guardrails & Dialect Rules)]
    end
    
    subgraph Generation Layer [3. Generation Layer - LLM]
        Ret -->|Schema + Glossary Context + Prompt| GenEngine[LLM SQL Generator]
        GenEngine --> ASTValidator[SQL AST Validator & Read-Only Guard]
    end
    
    subgraph Execution Layer [4. Execution Layer - DBMS]
        ASTValidator -->|Sanitized SQL| DBExec[Query Execution Engine]
        DBExec --> LegalDB[(Legal Database: SQLite / Postgres / MySQL)]
        DBExec --> Profiler[Execution Profiler: EXPLAIN PLAN & Latency]
    end
    
    subgraph Response Layer [5. Response Layer]
        DBExec --> DataFormatter[Data Table Formatter]
        Profiler --> MetricCollector[Performance & Index Metrics]
        GenEngine --> ExplainEngine[Plain-English Result Explainer]
        DataFormatter --> RespPayload[Response Payload]
        MetricCollector --> RespPayload
        ExplainEngine --> RespPayload
    end
    
    RespPayload --> UI
```

---

## Proposed Changes

### 1. Backend Service (`backend/`)
FastAPI application structured into modular layers:

#### [NEW] [backend/requirements.txt](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/requirements.txt)
- `fastapi`, `uvicorn`, `pydantic`, `sqlite3` (built-in), `httpx`, `numpy`, `sqlparse`.

#### [NEW] [backend/database/schema.sql](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/database/schema.sql)
Relational legal database schema:
- `courts` (court_id, name, jurisdiction, state, court_type)
- `judges` (judge_id, court_id, name, designation, appointment_date, retirement_date, status)
- `cases` (case_id, case_number, court_id, judge_id, case_type, filing_date, registration_date, status, stage, cnr_number)
- `parties` (party_id, case_id, party_type [Petitioner/Respondent], name, advocate_name)
- `hearings` (hearing_id, case_id, hearing_date, purpose_of_hearing, business_recorded, next_hearing_date)
- `orders_judgments` (order_id, case_id, order_date, order_type, disposal_nature, verdict_summary)
- `acts_sections` (act_id, case_id, act_name, section_number)
- Indexes on `filing_date`, `status`, `court_id`, `judge_id`, `case_id`, `hearing_date` for performance benchmarking.

#### [NEW] [backend/database/seed_data.py](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/database/seed_data.py)
- High-fidelity synthetic dataset generator populating 1,000+ realistic legal records reflecting Indian / Common Law court procedures (Writ Petitions, Criminal Appeals, Civil Disputes, Bail Applications).
- Realistic terminology: "disposed", "pending", "adjourned", "quashed", "suo motu", "ex-parte", "decreed", "stay granted", "sine die".

#### [NEW] [backend/rag/legal_glossary.json](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/rag/legal_glossary.json)
- Curated legal terminology and procedural synonyms mapping legal jargon to database attributes:
  - *"disposed"* $\rightarrow$ `cases.status = 'DISPOSED'`
  - *"quashed"* $\rightarrow$ `orders_judgments.disposal_nature = 'QUASHED'`
  - *"stay granted / interim relief"* $\rightarrow$ `orders_judgments.order_type = 'INTERIM_STAY'`
  - *"sine die / adjourned"* $\rightarrow$ `hearings.purpose_of_hearing LIKE '%ADJOURNMENT%'`
  - *"suo motu"* $\rightarrow$ `cases.case_type = 'SUO_MOTU'`
  - *"bench / presiding judge"* $\rightarrow$ `judges.name` via `cases.judge_id`
  - *"lis pendens / sub judice"* $\rightarrow$ `cases.status = 'PENDING'`
  - *"petitioner / complainant"* $\rightarrow$ `parties.party_type = 'PETITIONER'`
  - *"respondent / defendant"* $\rightarrow$ `parties.party_type = 'RESPONDENT'`

#### [NEW] [backend/rag/retriever.py](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/rag/retriever.py)
- Implements:
  - **Schema Retrieval**: Selects relevant tables, columns, and foreign key paths based on query intent.
  - **Glossary Retrieval**: Keyword + semantic similarity to retrieve relevant legal term mappings.
  - **Ablation Mode**: Toggle between `include_glossary=False` (Baseline: Schema-only) and `include_glossary=True` (Proposed: Schema + Glossary).

#### [NEW] [backend/generator/sql_generator.py](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/generator/sql_generator.py)
- Prompt engine with schema grounding, few-shot legal examples, dialect rules, and syntax constraints.
- Support for multiple LLM backends (Ollama, Gemini API, OpenAI-compatible APIs, or rule-based fallback).
- SQL AST validator to enforce read-only execution (`SELECT` only, prevents `DROP`, `DELETE`, `UPDATE`, `INSERT`).

#### [NEW] [backend/execution/db_executor.py](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/execution/db_executor.py)
- Executes query on database with timeout and row limits.
- Runs `EXPLAIN QUERY PLAN` to calculate:
  - Query execution latency (microseconds / milliseconds).
  - Index lookups vs. full table scans.
  - Estimated rows inspected and joins performed.

#### [NEW] [backend/research/benchmark.py](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/research/benchmark.py)
- Benchmark dataset of 40+ curated test cases spanning:
  1. Single & Multi-Filter queries
  2. Date Range & Temporal queries
  3. 2-to-4 Table Joins
  4. Aggregation, GROUP BY, and HAVING queries
- Runs comparative evaluation: **Schema-Only vs. Schema + Legal Glossary**.
- Computes:
  - SQL Syntax Validity Rate (%)
  - Execution Success Rate (%)
  - Ground-Truth Result Match Rate (%)
  - Query Execution Time (ms)
  - Impact of Legal Glossary on accuracy per query category.

#### [NEW] [backend/main.py](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/backend/main.py)
- FastAPI entrypoint providing REST endpoints:
  - `POST /api/query`: Translate natural language to SQL, execute, and return data + plan.
  - `GET /api/schema`: Inspect schema, tables, and relationships.
  - `GET /api/glossary`: View and search the legal glossary.
  - `POST /api/benchmark/run`: Trigger full or sample research evaluation run.
  - `GET /api/benchmark/results`: Retrieve past benchmark statistics and comparative metrics.
  - `GET /api/health`: System health and active LLM / DB connection status.

---

### 2. Frontend User Interface (`frontend/`)
A responsive, high-aesthetic web application (Vite + React + TypeScript + Vanilla CSS).

#### [NEW] [frontend/src/index.css](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/frontend/src/index.css)
- Deep legal aesthetics: Dark slate background (`#0b0f19`), rich legal gold accents (`#d4af37`), crisp typography (Google Font Inter + JetBrains Mono for SQL), glassmorphism cards, and polished status badges.

#### [NEW] [frontend/src/components/QueryConsole.tsx](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/frontend/src/components/QueryConsole.tsx)
- Natural language query input with example query chips ("Cases disposed by Justice Rao in 2024", "Find pending writ petitions with hearings next week", "Average case disposal time per court").
- RAG Mode toggle: **Schema-Only** vs. **Schema + Legal Glossary**.
- Model selection toggle (Ollama, Cloud API, or Local Engine).

#### [NEW] [frontend/src/components/ResultView.tsx](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/frontend/src/components/ResultView.tsx)
- Syntax-highlighted generated SQL code with copy button.
- Plain-English natural language summary of what the query did and what the data shows.
- Interactive data table with column sorting, row counts, and CSV export.
- Profiler bar: Execution latency (ms), RAG retrieval time, index scan status, rows returned.

#### [NEW] [frontend/src/components/ResearchDashboard.tsx](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/frontend/src/components/ResearchDashboard.tsx)
- Dedicated research evaluation tab:
  - **Ablation Comparison**: Side-by-side accuracy cards: Schema-only (e.g. 58%) vs. Schema + Legal Glossary (e.g. 92%).
  - **Breakdown by Query Type**: Bar/radial charts for Filters, Date Ranges, Joins, Aggregations.
  - **Execution Efficiency Matrix**: Latency comparisons, index efficiency distribution.
  - One-click "Run Benchmark" button with live progress indicator and test case inspect drawer.

#### [NEW] [frontend/src/components/SchemaGlossaryExplorer.tsx](file:///c:/Users/ASUS/OneDrive/Desktop/DBMS%20CP/frontend/src/components/SchemaGlossaryExplorer.tsx)
- Interactive ER visualizer / table viewer showing tables, columns, foreign keys, and indexes.
- Searchable Legal Glossary cards showing terms, definitions, and SQL mapping targets.

---

## Verification Plan

### Automated Tests
1. **Database & Seeding Verification**:
   - Run `python backend/database/seed_data.py` to create `legal_cases.db` with 1,000+ records.
   - Verify table counts, foreign keys, and index creation via automated script.
2. **Retrieval & RAG Unit Tests**:
   - Test glossary mapping for key legal terms ("disposed", "stay", "quash", "petitioner").
   - Test retrieval in both Schema-Only and Schema+Glossary modes.
3. **Execution & SQL Safety Tests**:
   - Verify that invalid queries or mutating statements (`DROP`, `DELETE`) are strictly blocked.
   - Verify `EXPLAIN QUERY PLAN` output captures index scans.
4. **Benchmark Evaluation Run**:
   - Run the benchmark suite (`python backend/research/benchmark.py`) to verify accuracy calculations across all 4 categories.

### Manual & Interactive Verification
1. Launch FastAPI backend on `http://127.0.0.1:8000` and Vite dev server on `http://localhost:5173`.
2. Open the UI using the `browser_subagent` to verify:
   - Entering natural language queries and receiving formatted SQL + result tables.
   - Switching between "Schema Only" and "Schema + Legal Glossary" to observe the prompt and query difference.
   - Running the Research Benchmark and reviewing the comparative accuracy metrics and performance graphs.
