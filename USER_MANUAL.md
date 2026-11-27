# LexiSQL — User Manual & Portfolio Guide
> **AI-Powered Natural Language to Legal Database Query System**  
> *DBMS Course Project, Empirical RAG Research & Public Interest Legal Tech*

---

## 🏛️ 1. Project Overview & Societal Purpose

### The Real-World Problem
Across the judicial system, millions of court cases are logged in database management systems like the National Judicial Data Grid (NJDG). However:
1. **The Technical Barrier**: Legal aid lawyers, human rights workers, journalists, and ordinary citizens cannot write complex SQL queries involving 5-table relational joins, foreign keys, and date arithmetic.
2. **The Linguistic Gap**: Judicial databases use strict legal terminology (e.g. `status = 'DISPOSED'`, `order_type = 'BAIL_ORDER'`, `disposal_nature = 'QUASHED'`). A layperson asking *"has the FIR been thrown out?"* or *"which prisoners are stuck in jail awaiting bail?"* fails on generic SQL tools because the database schema does not have a column called `jail` or `thrown_out`.
3. **The Backlog Crisis**: Over 75% of incarcerated individuals in India are **undertrials** awaiting bail hearings. Finding delayed bail petitions requires complex relational joins across cases, courts, hearings, and orders.

### What LexiSQL Does
**LexiSQL** bridges this gap using **Retrieval-Augmented Generation (RAG)** grounded in relational schemas and domain-specific legal glossaries. It translates natural language questions into **safe, read-only, optimized SQLite queries** in under **1 millisecond**.

---

## 🚀 2. Quick Start Guide (How to Run)

### Prerequisites
- **Python 3.11+** installed
- **Node.js 18+** & npm installed

### One-Click Launch (Windows)
Double-click `run.bat` in the project root:
```powershell
.\run.bat
```

### Manual Launch
If you prefer running components in separate terminals:

**Terminal 1 — Backend API**:
```powershell
py -3.11 -m uvicorn backend.main:app --port 8000 --reload
```
- API Docs (Swagger): [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

**Terminal 2 — Frontend Application**:
```powershell
cd frontend
npm run dev
```
- Web Application: [http://127.0.0.1:5173](http://127.0.0.1:5173)

---

## 🖥️ 3. User Interface Tour

LexiSQL provides a high-contrast, Porsche & GTA 6-inspired technical 3D interface organized into three primary sections:

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│  [LEXISQL PRO]  [QUERY CONSOLE]  [ABLATION LAB]  [SCHEMA & GLOSS]  [AI STENOGRAPHY 🎤] │
└───────────────────────────────────────────┬────────────────────────────────────────────┘
```

### The 4 Functional Workspaces
1. **Query Console**: The main Natural Language to SQL interface. Type questions, toggle glossary grounding, select execution engines (Auto, Heuristic, Ollama, Gemini), or click the **`VOICE`** button to speak.
2. **Ablation Lab**: The empirical research benchmark. Shows side-by-side comparison between Schema-Only and Schema+Glossary RAG with live accuracy (+50% gain) and execution latency.
3. **Schema & Glossary**: Interactive relational database viewer covering all 7 tables with primary/foreign keys and 28 legal glossary definitions.
4. **AI Stenography Studio**: Multimodal real-time courtroom dictation (165+ WPM), live audio telemetry visualizer, oral order ingestion simulator for judges, and manual vs AI benchmarking.
┌───────────────────────────────┐               ┌───────────────────────────────┐
│       1. QUERY CONSOLE        │               │       2. ABLATION LAB         │
│ • Natural Language Input Box  │               │ • Live Research Benchmark     │
│ • Glossary RAG Toggle Switch  │               │ • Schema-Only vs Proposed RAG │
│ • Quick Prompt Category Pills │               │ • Accuracy Gains by Category  │
│ • Real-time Result Synthesis  │               │ • EXPLAIN Plan Index Hits     │
└───────────────────────────────┘               └───────────────────────────────┘
```

### Tab 1: Query Console (Your Daily Legal Assistant)
- **Question Input Box**: Type any legal question in plain English. Press <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to run.
- **Legal Glossary Grounding Toggle**: Switch between **PROPOSED (Glossary RAG)** and **BASELINE (Schema-Only)** to test the ablation difference in real-time.
- **Engine Mode Selector**:
  - `Auto`: Automatic engine selection (Local LLM / Gemini / Heuristic Safety Fallback).
  - `Deterministic Rule Engine`: High-speed reproducible domain parser.
  - `Ollama Local LLM`: Uses local `llama3` or configured LLM.
- **Recent Query History**: Click any recent pill to instantly re-run previous queries.
- **Template Chips**: Categorized prompt templates for instant benchmarking.

### Tab 2: Ablation Lab (The Research Engine)
- Click **"Re-Run Test Suite"** to execute the live empirical evaluation across 19 benchmark test cases.
- View comparative accuracy across **5 query categories**: *Filters*, *Date Ranges*, *Joins*, *Aggregations*, and *Human Rights & Delay*.
- Toggle between **Proposed Mode** and **Baseline Mode** to inspect exact SQL mismatches.

### Tab 3: Schema & Glossary Explorer (The Data Dictionary)
- **Legal Domain Glossary**: Search 25+ legal concepts, definitions, and their target SQL mappings (`undertrial`, `section 439`, `quashed`, `sine die`).
- **Database Schema & Relations**: Inspect all 7 relational tables, column definitions, record counts, and foreign key relations.

---

## 💬 4. How to Prompt LexiSQL (With Expected Results)

You do not need to know SQL. Write naturally, mentioning judicial terms, judge names, case types, or legal sections.

### A. Human Rights, Bail & Undertrial Incarceration
| User Prompt | What LexiSQL Does | Expected SQL Output |
| :--- | :--- | :--- |
| **"Find undertrial cases in custody awaiting bail"** | Identifies `undertrial` mapping to `Bail Application` with status `PENDING`, sorted by oldest filing date. | `SELECT c.case_number, c.case_type, c.filing_date, ct.name ... WHERE c.case_type = 'Bail Application' AND c.status = 'PENDING' ORDER BY c.filing_date ASC` |
| **"List cases citing Section 439 of CrPC for regular bail"** | Joins `cases` with `acts_sections` and filters on CrPC Section 439. | `SELECT ... FROM acts_sections a JOIN cases c ON a.case_id = c.case_id WHERE a.section_number LIKE '%439%'` |
| **"Show all active bail applications"** | Filters cases where `case_type = 'Bail Application'` and joins presiding judges. | `SELECT c.case_number, c.filing_date, j.name FROM cases c JOIN judges j ... WHERE c.case_type = 'Bail Application'` |

### B. Judicial Delay & Court Backlog
| User Prompt | What LexiSQL Does | Expected SQL Output |
| :--- | :--- | :--- |
| **"Find court hearings that were adjourned sine die or postponed indefinitely"** | Searches `hearings` table for adjournment notes and indefinite postponement. | `SELECT h.hearing_date, h.court_hall, h.business_recorded ... WHERE h.business_recorded LIKE '%adjourned%' OR '%sine die%'` |
| **"Find the oldest pending cases contributing to judicial backlog"** | Selects pending dockets sorted chronologically from the earliest filing date. | `SELECT case_number, case_type, filing_date FROM cases WHERE status = 'PENDING' ORDER BY filing_date ASC LIMIT 50` |
| **"How many cases are pending in District Courts?"** | Aggregates pending case counts grouped by District Court name and state. | `SELECT ct.name, COUNT(c.case_id) FROM courts ct JOIN cases c ... WHERE ct.court_type = 'District Court' GROUP BY ct.name` |

### C. Legal Status & Landmark Orders
| User Prompt | What LexiSQL Does | Expected SQL Output |
| :--- | :--- | :--- |
| **"Show all disposed cases"** | Uses glossary mapping `status = 'DISPOSED'` (avoids generic `status = 'closed'`). | `SELECT case_number, case_type, filing_date, status FROM cases WHERE status = 'DISPOSED'` |
| **"List cases where the FIR or proceedings were quashed"** | Joins `orders_judgments` filtering `disposal_nature = 'QUASHED'`. | `SELECT c.case_number, o.verdict_summary FROM cases c JOIN orders_judgments o ... WHERE o.disposal_nature = 'QUASHED'` |
| **"Show cases where an interim stay was granted"** | Filters orders with `order_type = 'INTERIM_STAY'` and `relief_granted = 1`. | `SELECT ... FROM orders_judgments WHERE order_type = 'INTERIM_STAY' AND relief_granted = 1` |

### D. Judicial Officers & Advocate Analytics
| User Prompt | What LexiSQL Does | Expected SQL Output |
| :--- | :--- | :--- |
| **"Show cases presided over by Justice Chandrachud"** | Resolves judge name and joins presiding dockets. | `SELECT c.case_number, c.case_type FROM cases c JOIN judges j ... WHERE j.name = 'Justice D. Y. Chandrachud'` |
| **"Find cases represented by senior advocate Harish Salve"** | Joins `parties` table on `advocate_name LIKE '%Harish Salve%'`. | `SELECT c.case_number, p.name, p.advocate_name FROM parties p JOIN cases c ... WHERE p.advocate_name LIKE '%Harish Salve%'` |
| **"How many cases are assigned to each judge?"** | Computes `COUNT(c.case_id)` grouped by `judge_id` and sorted descending. | `SELECT j.name, COUNT(c.case_id) AS total_cases FROM judges j LEFT JOIN cases c ... GROUP BY j.judge_id ORDER BY total_cases DESC` |

---

## 📊 5. Understanding Your Query Results

When you submit a query, LexiSQL displays five synchronized result modules:

```
┌────────────────────────────────────────────────────────────────────────┐
│ 1. DATA SYNTHESIS // "Successfully retrieved 26 court records..."      │
├────────────────────────────────────────────────────────────────────────┤
│ 2. GENERATED SQL  // Syntax-highlighted SQL with 1-click Copy button   │
├────────────────────────────────────────────────────────────────────────┤
│ 3. TELEMETRY      // Total: 1.2 ms | DB: 0.5 ms | Plan: INDEX HIT 100% │
├────────────────────────────────────────────────────────────────────────┤
│ 4. GROUNDED TERMS // "undertrial" → cases.case_type = 'Bail Application'│
├────────────────────────────────────────────────────────────────────────┤
│ 5. DATA TABLE     // Interactive table with Search filter & CSV Export │
└────────────────────────────────────────────────────────────────────────┘
```

1. **Executive Finding**: A plain-English legal summary explaining the findings in non-technical terms.
2. **Generated Legal SQL**: The validated, read-only SQL generated by the engine.
3. **Hardware & Index Telemetry**:
   - **Total Latency**: End-to-end response time.
   - **DB Execution**: Actual SQLite runtime (typically **< 1 ms** due to B-tree indexes).
   - **Query Plan**: Confirms whether an index was hit (`INDEX HIT`) or a full scan occurred (`TABLE SCAN`).
4. **Interactive Data Table**:
   - Filter rows live using the instant search bar.
   - Click **"Export CSV"** to download the dataset for external analysis.

---

## 🔬 6. Portfolio & Academic Presentation Talking Points

When presenting this project for your **DBMS course, portfolio, or technical interview**, highlight these four pillars:

### 1. Database Indexing & Query Optimization (DBMS Core)
- **Covering Indexes**: We created composite and single-column indexes on `cases(status)`, `cases(case_type)`, `cases(court_id, judge_id)`, and `hearings(hearing_date)`.
- **Query Plan Profiling**: Every query runs through SQLite's `EXPLAIN QUERY PLAN` engine, measuring index utilization and verifying that queries avoid costly sequential table scans.
- **Sub-Millisecond Execution**: Average query execution latency is **0.64 ms** on an indexed 4,800+ record dataset.

### 2. Retrieval-Augmented Generation (RAG) Ablation Study
- **Empirical Research Finding**: Standard schema-only LLMs fail **50% of domain queries** because legal systems use non-obvious enum codes (`DISPOSED`, `QUASHED`, `INTERIM_STAY`).
- Ingesting a specialized domain glossary delivers a **+50.0% net accuracy gain** overall, jumping from **20% to 100% on domain filter queries** and **25% to 100% on human-rights undertrial queries**.
- Grounded on **Set-Equivalence Execution Accuracy (EX)** rather than superficial keyword matching.

### 3. Read-Only AST Guardrails & Security
- Read-only validator blocks data modification statements (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `PRAGMA`).
- Queries are restricted strictly to `SELECT` and `WITH` statements, preventing SQL injection or accidental data mutation.

### 4. Human Rights & Societal Utility
- Directly addresses the **Indian judicial undertrial crisis** (where 75%+ of inmates await bail).
- Enables legal aid advocates and non-profit paralegals to track bail pendency, CrPC Section 436A eligibility, and indefinite *sine die* hearing postponements without database expertise.

---

## 🛠️ 7. Troubleshooting & FAQ

**Q: Can I run this with my own OpenAI or Gemini API key?**  
A: Yes! Simply set your environment variable in PowerShell before launching:
```powershell
$env:GEMINI_API_KEY="your-api-key-here"
py -3.11 -m uvicorn backend.main:app --port 8000 --reload
```
LexiSQL will automatically detect the key and use Google Gemini with self-healing reflection, falling back to the deterministic engine if offline.

**Q: Where is the database file located?**  
A: The SQLite database is stored at `backend/database/legal_cases.db`. You can open and inspect it using any SQLite viewer (e.g., DB Browser for SQLite).

**Q: How do I re-seed or reset the database?**  
A: Run:
```powershell
py -3.11 -c "from backend.database.seed_data import init_database; init_database()"
```
This regenerates all 7 tables with fresh deterministic test data.

