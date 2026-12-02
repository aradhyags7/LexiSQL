# LexiSQL architecture

LexiSQL runs as a Vite/React frontend and a FastAPI process. SQLite is the local query implementation of the `QueryDatabase` protocol in `backend/execution/db_executor.py`. A future database adapter would need its own SQL dialect validation, role enforcement, resource limits, query-plan implementation, and migrations.

```mermaid
flowchart LR
    A[Question or follow-up] --> B[Ambiguity and data availability checks]
    B -->|Clarification| C[User supplies scope]
    B -->|Answerable| D[Schema and glossary retrieval]
    D --> E[Typed query plan]
    E -->|Supported and reviewed| F[Parameterized SQLite]
    D -->|Model requested or complex query| G[Provider adapter]
    G --> H[AST policy and SQLite prepare]
    H -->|Bounded diagnostic feedback| G
    F --> H
    H --> I[Read-only SQLite execution]
    I --> J[Results, evidence and observed query plan]
```

## Data model

```mermaid
erDiagram
    COURTS ||--o{ JUDGES : appoints
    COURTS ||--o{ CASES : handles
    JUDGES |o--o{ CASES : assigned
    CASES ||--o{ PARTIES : has
    CASES ||--o{ HEARINGS : lists
    CASES ||--o{ ORDERS_JUDGMENTS : receives
    JUDGES ||--o{ ORDERS_JUDGMENTS : authors
    CASES ||--o{ ACTS_SECTIONS : cites
    ORDER_DRAFTS ||--o{ ORDER_AUDIT : records
    ORDER_DRAFTS |o--o| ORDERS_JUDGMENTS : approves
```

The court of case and court of appointment are separate relations. An order's author and a case's assigned judge are separate relations. New generated databases enforce status, date ordering and relief-flag checks. The checked-in snapshot is preserved for existing sample queries. The ingestion and review paths independently validate their relevant constraints.

## Retrieval and planning

BM25 scores schema descriptions and glossary documents. Exact terminology and aliases produce a separate ranking. Hybrid retrieval incorporates bounded string similarity for single-word variants and model embeddings when configured. Reciprocal rank fusion sums `1/(20 + rank)` per list. Exact glossary evidence takes precedence over weaker matches, and the response exposes individual evidence and source metadata. A match can suggest a concept without establishing that its predicate applies.

For a corpus of `D` documents and `q` unique query tokens, lexical scanning takes up to `O(Dq)` score operations. Ranking takes `O(D log D)`. Dense similarity takes `O(Dd)` for embedding dimension `d`, plus model inference. The corpus embedding cache is keyed by service URL, model and document content. Fuzzy comparisons use short glossary tokens and grow with observed vocabulary and query token counts.

The schema graph derives foreign keys from the checked-in DDL. It uses bounded breadth-first search over simple paths, records up to three alternatives in the retrieval response, and uses caller-selected valid relationships to rank compiler paths. For maximum degree `Δ` and depth limit `h=4`, enumeration is bounded by `O(Δ^h)` states before ranking. A single unweighted shortest path could instead use ordinary BFS in `O(V+E)` time. SQLite validates the resulting query against the active schema at prepare time.

The compiler accepts a typed source, named fields, comparisons, temporal values, aggregates, grouping, sort order, join preferences and limits. Identifiers resolve against the graph. Values go to SQLite as bound parameters. Conversational state is explicitly supplied in the current browser page and validated on each request. The API has no shared mutable conversation store. Questions outside the compiler's supported relational subset can use a model. Clarification signals are based on specific unresolved scopes, schema matches, or matching entities.

## Writes and authorization

```mermaid
flowchart LR
    A[Microphone or transcript] --> B[Explicit field extraction]
    B --> C[Editable draft and source excerpts]
    C --> D[Stenographer submits]
    D --> E[Reviewer checks transcript and draft]
    E --> F[Atomic SQLite approval]
    F --> G[Order row and audit event]
    H[Authorized CSV or JSON] --> I[Field normalization and dry run]
    I --> J[Authorized import transaction and provenance]
```

Stenography, ingestion, and dataset creation are distinct backend services within the application process. Order approval reads the stored draft, checks the case and judge relationship, writes the order, and appends its audit event in one transaction. A repeated approval returns the existing order. Imports apply field mapping, validate referential integrity and natural keys, and roll back the entire batch on errors.

## Main routes

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health`, `GET /api/schema`, `GET /api/glossary` | Local connection and catalog information |
| `POST /api/query`, `POST /api/query/plan` | Interpret a question, preview or execute a typed plan |
| `POST /api/execute-sql` | Run reviewed read-only SQL with optional parameters |
| `GET /api/knowledge/graph`, `GET /api/observatory` | Inspect schema edges, statute sources, and workload plans |
| `GET /api/research/corpus`, `POST /api/research/experiments` | Inspect split sizes and run a bounded experiment |
| `GET /api/datasets`, `POST /api/datasets/generate`, `POST /api/datasets/import` | List, create, validate, and import datasets |
| `POST /api/stenography/extract`, `GET/POST /api/stenography/drafts` | Extract evidence, submit drafts, and inspect review history |
| `POST /api/stenography/drafts/{draft_id}/approve` | Confirm an order as a distinct reviewer |

FastAPI serves OpenAPI and a request console at `/docs`. The query API returns an explicit status and diagnostic category. Provider and retrieval telemetry report observations supplied by the application or provider.
