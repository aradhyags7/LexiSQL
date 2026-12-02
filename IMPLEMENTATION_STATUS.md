# LexiSQL implementation status

## Baseline

- Recorded the original pipeline, gaps, dependencies and acceptance criteria in `IMPLEMENTATION_PLAN.md`.
- Confirmed 4,876 rows in the checked-in synthetic snapshot and successful offline execution for all 22 bundled questions. The legacy exercise reported 50.0% and 100.0% in its two scripted modes. The build passed with Node.js 22.22.3 and Vite 8.2.2.
- The existing local edit to `run.bat` was present before the upgrade.

## Implemented and verified

| Work | Changed files | Verification |
| --- | --- | --- |
| SQL policy, SQLite isolation, configuration and budgets | `backend/validation/sql_policy.py`, `backend/execution/db_executor.py`, `backend/config.py`, `backend/main.py`, `backend/requirements.txt` | Legacy rule outputs, AST policy rejection, column validation, SQLite write protection, resource limits and parameterized execution |
| Retrieval, graph, plans, clarification and correction | `backend/rag/`, `backend/knowledge/`, `backend/planning/`, `backend/generator/` | Typo retrieval evidence, join roles, multi-turn refinement, ranked plans, clarification, unsupported intent routing and provider-failure fixtures |
| Research | `backend/research/experiment.py`, `backend/research/corpus.json`, `backend/research/benchmark.py` | 283 reference statements on two snapshots, 24 live development questions across B0–B5, raw JSON/CSV, and a separate offline reference |
| Dataset operations and observability | `backend/database/`, `backend/ingestion/importer.py` | 600-, 10,000- and 100,000-case profiles, FK and de-duplication checks, transactional rollback, and equivalent-workload index measurements |
| Authorized review and audit | `backend/stenography/orders.py`, `backend/security/access.py`, `backend/api/workspaces.py` | Extraction provenance, separate roles, unauthorized access rejection, atomic approval, repeat approval and append-only audit tests |
| Workspace UI | `frontend/src/App.tsx`, `frontend/src/workspaces/`, `frontend/src/index.css`, `frontend/vite.config.ts` | Production build, clean lint, browser verification of query, clarification, plan review, health, interactive schema graph, theme switch, and workload |
| Documentation and startup | `README.md`, `USER_MANUAL.md`, `docs/`, `run.bat` | Start and reproduction commands, API mapping, architecture and ER diagrams, study results, and threat model |

The latest full automated backend run passed 58 tests on Python 3.14. Starlette emitted an advisory about its test client dependency. The frontend build and lint passed, and the repository passed `git diff --check`.

## Measured results

- Hybrid grounding increased labeled concept recall from 86.4% to 100% in the development run while both lexical and hybrid grounding scored 13/18 on semantic answer accuracy. The simpler lexical mode is the interactive default. Hybrid remains selectable.
- After tightening supported planner semantics, the development retest scored 13/18 with planning and 15/18 with planning plus correction. Both configurations clarified 3/3 annotated ambiguity cases. Correction increased the model call count from 21 to 28.
- On the 10,000-case isolated index study, the median fell from 2.015 to 0.423 ms for status and date and from 2.570 to 0.626 ms for statutory citations. Results matched and the database grew from 8,822,784 to 9,805,824 bytes.
- Raw reports are in `experiments/local/`. See `docs/RESEARCH.md` for configuration, outcomes, and snapshot limitations.

## Remaining validation

- The 265 candidate evaluation cases include templated families. Independently authored and reviewed held-out data and a corresponding live evaluation are outstanding.
- The imported-record workflow has automated synthetic-fixture coverage. Real authorized source ingestion and jurisdiction-specific archival are unverified.
- The one-million-case profile was not generated. Physical microphone recognition, local Whisper, PostgreSQL, and production identity integration were outside this verification.
