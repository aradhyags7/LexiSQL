# LexiSQL

LexiSQL is a local natural-language-to-SQL and research workspace for a judicial SQLite schema. It retrieves schema and glossary evidence, asks for clarification when it detects an unresolved choice, and executes supported plans as parameterized SQL. Optional model adapters handle questions outside the local planner's supported patterns.

The checked-in database contains 600 synthetic cases and 4,876 records. Some names in this historical fixture refer to real people or institutions. All case associations and outcomes in the fixture are fictional. New datasets use fictional names.

## Start locally

Use Python 3.11 or newer and Node.js 20.19+ within Node 20, or 22.12+. On Windows, run `run.bat` from the repository. It starts the API at `127.0.0.1:8000` and the Vite app at `127.0.0.1:5173`.

For manual startup, run:

```powershell
python -m pip install -r backend/requirements.txt
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

In a second terminal:

```powershell
npm --prefix frontend ci
npm --prefix frontend run dev -- --host 127.0.0.1
```

The local planner and reference engine work without API credentials. For more complex queries, use Ollama with an installed model, or configure a supported API provider. Vite proxies `/api` to the backend. For a production frontend build, route `/api` to FastAPI at the reverse proxy or configure `VITE_API_BASE` and the matching backend CORS origin.

| Environment variable | Purpose |
| --- | --- |
| `LEXISQL_DATABASE`, `LEXISQL_DATASET_DIRECTORY` | Active database and directory for generated snapshots |
| `LEXISQL_REQUIRE_READ_AUTH`, `LEXISQL_ACCESS_TOKENS` | Read protection and JSON bearer credential registry |
| `LEXISQL_CORS_ORIGINS` | Comma-separated allowed browser origins |
| `LEXISQL_ROW_LIMIT`, `LEXISQL_RESULT_BYTES`, `LEXISQL_QUERY_TIMEOUT_MS`, `LEXISQL_VM_STEPS` | Read-side resource budgets |
| `OLLAMA_URL`, `OLLAMA_MODEL`, `LEXISQL_EMBEDDING_MODEL` | Local generation and optional Ollama embeddings |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` | OpenAI-compatible model settings |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini model settings |
| `LEXISQL_CORRECTION_ATTEMPTS` | Maximum number of model correction turns |

Set variables in the environment of the backend process. Guard credentials and approved data as described in the [threat model](docs/SECURITY.md). The bundled local demo allows anonymous reads. Generated datasets and imports can be managed through protected API operations.

## Workspaces

- **Query Intelligence** supports follow-up refinements, plan previews, a read-only SQL editor, CSV export, and actual execution diagnostics.
- **Research Laboratory** configures model conditions, snapshots, comparisons and exports. Use the research CLI for full-split runs.
- **Judicial Knowledge Explorer** browses foreign-key relationships, glossary evidence, and statutory provenance.
- **Database Observatory** measures a fixed workload and shows actual SQLite plans.
- **Stenography Studio** extracts explicit transcript fields into editable drafts and records an approved order after separate human review.
- **Data Management** creates fictional snapshots and validates authorized CSV, JSON, and structured document exports.

## Verify and reproduce

```powershell
python -m pip install pytest
python -m pytest -q backend/tests
npm --prefix frontend run build
npm --prefix frontend run lint
python -m backend.database.datasets datasets/evaluation.db --profile small --seed 2026
python -m backend.research.experiment --provider ollama --snapshot backend/database/legal_cases.db --snapshot datasets/evaluation.db --record-prompts --out experiments/local/reproduction
```

The repository includes a [user guide](USER_MANUAL.md), [architecture and API overview](docs/ARCHITECTURE.md), [research methodology and results](docs/RESEARCH.md), and [implementation status](IMPLEMENTATION_STATUS.md). The PDF manuals in the repository describe the original prototype.
