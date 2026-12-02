# LexiSQL threat model

The trust boundaries are the browser, the FastAPI process, SQLite files, configured model services, and the operators who manage credentials and data. The default launcher binds both services to loopback. Use an authenticated TLS reverse proxy and network restrictions before offering access to other hosts.

| Risk | Implemented controls |
| --- | --- |
| Untrusted model or custom SQL | SQLGlot parses one SQLite SELECT or set operation with nonrecursive CTEs. The policy checks sources and relational JOIN predicates. SQLite prepares the statement on a separate restricted connection before execution. |
| Data writes or internal reads through SQL | Query connections use `mode=ro`, query-only mode, an allowlisted SQLite authorizer, and disabled extension loading. Internal metadata and approval tables are outside the read allowlist. |
| Expensive or excessive queries | SQLite progress handler, wall-clock and VM-step budgets, SQL and value limits, output row and byte caps, rejection of cross joins and recursive CTEs. |
| Unauthorized import or orders | Backend roles and bearer credential validation. Only stenographers submit and only distinct reviewers approve. Protected commits and order auditing use SQLite transactions. |
| Stale or manipulated draft | Approval interprets the saved, typed draft. It validates case and court identity and requires explicit reviewer confirmation. Audit rows reject updates and deletes in SQLite. |
| Sensitive material in telemetry | Routine service logs record event types and authorized actor IDs. Transcript text, bearer credentials, and query bodies are excluded. Explicit research prompt capture persists benchmark questions and model outputs locally. |
| Cross-origin or shared-session access | Exact CORS origin allowlist. Query plans live in the current browser page. The token stays in memory and can be cleared. |

Set `LEXISQL_REQUIRE_READ_AUTH=true` for protected data. Use separate actor tokens for analysts, researchers, administrators, stenographers, and reviewers. Configure each credential as a JSON entry with `actor`, `role`, and `token` under `LEXISQL_ACCESS_TOKENS`. Supply high-entropy tokens through an environment secret store. Restart the server when rotating them. The app starts with protected operations unavailable when no credentials are configured.

Use a local generation and embedding provider where questions may include protected material. Configured remote model adapters send the question, schema and applicable glossary to the selected provider. Keep source data under approved access controls. File-level administrators retain control of SQLite and can alter or replace its contents, so jurisdiction-specific retention and tamper-evident storage require separate controls.

An order reaches the database only after review and technical validation. Local approval is a workflow record. Deployments with legal signature, archival, or filing requirements must establish the applicable procedures separately.
