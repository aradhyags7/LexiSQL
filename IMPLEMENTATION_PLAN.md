# LexiSQL implementation plan

## Current architecture

React and Vite call a single FastAPI application. `/api/query` ranks hand-maintained schema descriptions and JSON glossary entries by keyword, builds an LLM prompt, and falls back to deterministic rules. A keyword guard precedes SQLite execution and `EXPLAIN QUERY PLAN`. The seven-table schema centers on `cases`, with courts, judges, parties, hearings, orders, and citations connected by foreign keys. The checked-in database is synthetic. The research screen runs an offline rule comparison, and the stenography screen combines browser dictation with static examples.

## Baseline and weaknesses

- The supplied snapshot has 600 cases and 4,876 total records. All 22 bundled prompts executed through the glossary-enabled rule engine. The frontend production build passed.
- The legacy exercise reported 50% versus 100% in the current snapshot. The disabled mode changes the rules themselves and some checks use identifier coverage or row-count parity. This measures a scripted demonstration.
- Generation, validation, and fallback are coupled. Keyword validation cannot establish the statement shape, schema alignment, or relational intent. The application opens SQLite in its default writable mode, fetches every result row, and has no work budget.
- Schema metadata can drift from the database. Retrieval misses paraphrases and gives no ranked evidence or join alternatives. Query interpretation has no typed, editable state, and ambiguous wording can trigger unrelated results.
- The hardcoded local API URL, wildcard CORS, single-size destructive seeder, and static stenography metrics limit deployment and auditability. The read path must stay isolated from import and approved-order writes.

## Dependency order and acceptance

| Phase | Changes | Acceptance |
| --- | --- | --- |
| 0. Baseline | Record reproducible sample-query behavior and snapshot counts. | The existing offline samples have a regression fixture and the frontend compiles. |
| 1. Safety | Central settings, SQLite AST validation, live-schema checks, SQLite read-only URI and authorizer, output and work budgets. | Safe joins/CTEs still work, rejected statements do not reach execution, and SQLite independently rejects writes. |
| 2. Interpretation | Schema graph from foreign keys, glossary provenance, lexical and optional dense retrieval, typed plans, clarification, parameterized compilation and bounded repair. | Ranked evidence is observable, supported queries compile and execute, and material ambiguity returns a question. |
| 3. Research | B0–B5 model evaluation, offline reference, outcome scoring, held-out data, raw output and reproducibility. | Conditions share the model, decoding setup, fixtures and snapshots. Model outages are recorded separately. Reference output is verified on multiple snapshots. |
| 4. Data | Synthetic scale profiles, authorized transactional import, provenance and plan observatory. | Import validation covers duplicates and foreign keys, generated datasets use bounded memory, and measured plans and timings are exposed. |
| 5. Approvals | Browser transcript extraction, editable order drafts, authenticated separation of submission and approval, transactional audit. | Approval persists exactly once with an audit entry. Invalid, unauthorized and failed approvals leave records intact. |
| 6. Product | Make query state, evidence, research, observatory, ingestion and the approval workflow accessible in React. | Workspaces have working backend actions, usable keyboard controls, responsive layouts and working themes. |
| 7. Verification | Run the automated suite, production build, available experiments and document results. | Every published result is traceable to a recorded run and remaining evidence gaps are explicit. |

## Tests and research design

Use temporary writable fixtures for imports and approval tests, read-only snapshots for query tests, and controlled provider responses for deterministic failures. Run backend tests and the frontend build at phase boundaries. Live provider measurements and test doubles should be reported separately.

B0 receives all schema, B1 retrieved schema, B2 retrieved schema plus lexical glossary, B3 hybrid glossary, B4 adds typed planning, and B5 adds feedback-driven correction. Keep the model identity, decoding settings, questions and database snapshots fixed within a run. Benchmark answerable requests by projected result semantics on multiple snapshots, including order and duplicate policy, and score clarification and unsupported requests by their expected disposition. Record model usage, retrieval, timing, failure categories, inputs and snapshot hashes. Publish uncertainty intervals and raw results alongside comparison metrics. Keep independently reviewed examples separate from development prompts and label any unreviewed entries explicitly.
