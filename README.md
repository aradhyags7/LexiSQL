# LexiSQL: Natural Language to Legal Database Query System

> **DBMS Course Project & Research Contribution**  
> An AI-powered Natural Language to SQL generation system for legal databases using **RAG (Retrieval-Augmented Generation)** grounded in database schemas and domain-specific legal glossaries.

---

## ⚖️ Problem Statement

Legal professionals routinely need to query case records, presiding judges, and court hearing schedules. However:
1. Writing raw SQL requires technical expertise that legal professionals typically lack.
2. Existing judicial management systems only provide rigid, predefined filter forms that cannot handle ad-hoc or complex multi-table queries.

**LegalNL2SQL** bridges this gap by enabling non-technical users to query judicial databases directly in plain English, translating questions into accurate, performant, read-only SQL queries.

---

## 🔬 Research Contributions

This project provides empirical research and benchmarking across three key axes:

1. **SQL Generation Accuracy Across Query Classifications**:
   - Simple & Compound Filters (e.g. status, case type, court type)
   - Temporal & Date Range Queries (e.g. filed in 2023, scheduled on cause list)
   - Multi-Table Relational Joins (e.g. judges joined with cases, courts, and advocate representation)
   - Aggregations & Analytics (e.g. cases per court, case distribution per judge, status breakdown)

2. **Ablation Study: Legal Glossary RAG vs. Schema-Only Retrieval**:
   - **Baseline (Schema-Only RAG)**: Provides LLM only with table names, column descriptions, and foreign keys.
   - **Proposed (Schema + Legal Glossary RAG)**: Injects domain-specific legal terminology mappings (e.g., *"disposed"* $\rightarrow$ `status = 'DISPOSED'`, *"quashed"* $\rightarrow$ `disposal_nature = 'QUASHED'`, *"interim stay"* $\rightarrow$ `order_type = 'INTERIM_STAY' AND relief_granted = 1`).
   - **Ablation Findings**: Adding the legal glossary delivers a **+33.3% net accuracy gain** overall, jumping from **20% to 100% on domain filter queries**.

3. **Execution Efficiency & Query Plan Profiling**:
   - Real-time latency measurement on indexed database tables.
   - Index hit analysis via `EXPLAIN QUERY PLAN` verifying index scans vs. full table scans.
   - Average query execution latency of **< 1 ms** on SQLite.

---

## 🏛️ System Architecture

```
User Question (Plain English)
            │
            ▼
┌─────────────────────────────────────────┐
│        1. User Interface (Web)          │
│ React + TypeScript + Glassmorphic UI    │
└───────────────────┬─────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│     2. Retrieval Layer (RAG)            │
│  - Schema DDL & Foreign Key Extractor   │
│  - Legal Domain Glossary Retriever      │
│  - Ablation Toggle (Baseline/Proposed)  │
└───────────────────┬─────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│     3. Generation Layer (LLM)           │
│  - Prompt Grounding Engine              │
│  - Knowledge-Grounded SQL Generator     │
│  - SQL AST Validator (Read-Only Guard)  │
└───────────────────┬─────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│     4. Execution Layer (DBMS)           │
│  - SQLite Database (4,800+ Records)     │
│  - EXPLAIN QUERY PLAN Profiler          │
│  - Execution Latency Measurement        │
└───────────────────┬─────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│     5. Response Layer                   │
│  - Plain-English Legal Summary          │
│  - Syntax-Highlighted SQL Code Block    │
│  - Interactive Results Table & CSV Export│
└─────────────────────────────────────────┘
```

---

## 🗄️ Database Schema

The database (`backend/database/legal_cases.db`) models a comprehensive court information system:

| Table | Description | Records Seeded |
| :--- | :--- | :--- |
| `courts` | National, High, District Courts, & Tribunals | 10 |
| `judges` | Presiding judicial officers, designations, appointments | 24 |
| `cases` | Case dockets, types, CNR numbers, filing dates, statuses | 600 |
| `parties` | Petitioners, respondents, advocates, states | 1,200 |
| `hearings` | Listing dates, court halls, purposes, next dates | 1,825 |
| `orders_judgments` | Final verdicts, interim stays, bail orders, relief flags | 318 |
| `acts_sections` | IPC, CrPC, CPC, and Constitutional article citations | 899 |

---

## 🚀 Getting Started

### Prerequisites
- Python 3.11+
- Node.js 18+ and npm

### 1. Launch with One Click (Windows)
Double-click `run.bat` or run:
```powershell
.\run.bat
```

### 2. Manual Start

**Backend**:
```bash
py -3.11 -m uvicorn backend.main:app --port 8000 --reload
```
API Documentation: `http://127.0.0.1:8000/docs`

**Frontend**:
```bash
cd frontend
npm install
npm run dev
```
Web Application: `http://127.0.0.1:5173`

---

## 📊 Benchmark Results Summary

| Query Category | Schema-Only Accuracy | Schema + Legal Glossary | Net Gain |
| :--- | :---: | :---: | :---: |
| **Filters** | 20.0% | 100.0% | **+80.0%** |
| **Date Ranges** | 50.0% | 100.0% | **+50.0%** |
| **Joins** | 100.0% | 100.0% | 0.0% |
| **Aggregations** | 100.0% | 100.0% | 0.0% |
| **Overall** | **66.7%** | **100.0%** | **+33.3%** |

- **Average Query Latency**: ~0.4 - 0.7 ms
- **Index Hit Rate**: 100% on status, filing date, and relational lookups
