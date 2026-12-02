# LexiSQL research methodology and observations

## Research question

Does domain-specific semantic grounding improve the correctness, reliability, and robustness of natural-language-to-SQL generation compared with schema-only generation?

| Condition | Information or control added |
| --- | --- |
| B0 | All seven schema tables |
| B1 | Retrieved schema and foreign keys |
| B2 | Retrieved schema plus lexical glossary grounding |
| B3 | Hybrid glossary retrieval with optional dense embeddings |
| B4 | Available typed plans and application clarification policy |
| B5 | Plan invariants, enum feedback, and bounded model correction |

All model conditions use the same provider and decoding options. Every query is subject to the execution safety policy. The offline rule engine is evaluated separately on the same questions. The original 22-query exercise is recorded only as a historical baseline in the implementation status.

## Corpus and scoring

[corpus.json](../backend/research/corpus.json) contains 24 development cases and 265 candidates generated from test families. Coverage includes joins, nested and correlated queries, CTEs, windows, temporal reasoning, negation, legal terms, paraphrases, typos, clarification, and refusals. Candidate examples largely vary years, statuses, case types and jurisdictions. Independently authored and reviewed held-out questions remain necessary for a claim about generalization.

Each entry records the question, expected disposition, difficulty, reference SQL for answerable requests, expected semantics, relevant schema and legal concepts, and the result-order and duplicate policy. All 283 answerable reference queries executed without truncation on two different SQLite snapshots. This is a reference execution check. Independent semantic review still needs to validate that each question and reference represent the same intent.

The evaluator freezes each SQLite database with a backup at experiment start. It scores result values and arity across every selected snapshot. It uses positional comparison for ordered output and multiset comparison for unordered output, with one-to-one tolerant matching for floating-point values. Empty result sets only match if projection arity matches. A truncated result cannot pass. Metrics distinguish valid execution from semantic result matching. Wilson intervals describe uncertainty on the scored nominal sample. These development intervals do not justify a population-level accuracy claim.

## Recorded development experiment

The experiment ran on December 2, 2026 with Ollama `qwen3.5:4b`, temperature 0, seed 42, and a 1,024-token cap. B3–B5 used `all-minilm:22m` for embeddings on all 24 cases. Results were checked against the bundled snapshot and a separate 600-case synthetic snapshot generated with seed 2026. Accuracy is the fraction of 18 answerable questions that matched on both snapshots. Overall outcome includes the six clarification and refusal questions.

| Condition | Answer accuracy | Overall outcome | Model calls | Input tokens | Median / P95 latency |
| --- | ---: | ---: | ---: | ---: | ---: |
| B0 | 12/18 (66.7%) | 14/24 | 24 | 25,237 | 1.99 / 3.64 s |
| B1 | 13/18 (72.2%) | 15/24 | 24 | 13,235 | 1.89 / 3.17 s |
| B2 | 13/18 (72.2%) | 15/24 | 24 | 17,759 | 2.06 / 3.57 s |
| B3 | 13/18 (72.2%) | 15/24 | 24 | 17,883 | 2.18 / 3.64 s |
| B4 | 12/18 (66.7%) | 17/24 | 21 | 16,694 | 1.85 / 3.23 s |
| B5 | 13/18 (72.2%) | 18/24 | 32 | 26,516 | 2.41 / 6.51 s |
| Offline reference | 1/18 (5.6%) | 1/24 | 0 | 0 | 0.005 / 0.007 s |

B2 to B3 improved mean labeled concept recall from 86.4% to 100% and mean precision from 29.4% to 40.3%. Downstream answer accuracy stayed at 13/18. Mean measured retrieval time increased from 0.37 ms to 243.19 ms, including local embedding service overhead. The interactive workspace defaults to lexical grounding. Hybrid retrieval remains selectable for comparison.

B4 and B5 correctly requested clarification on all three annotated ambiguity cases. Of eight cases entering correction in B5, five eventually executed and three matched the reference. The recorded errors showed that the planner had assigned limits and groupings to some questions with unsupported semantics. The planner now defers those questions to the model and applies limits only when the interpretation supports one. The follow-up run isolates that change.

The 95% answer-accuracy intervals for 12/18 and 13/18 were 43.8–83.7% and 49.1–87.5%, respectively. The observed differences are exploratory. Model and embedding startup, connection setup, and cache effects contribute to latency. The conditions ran sequentially.

Raw outputs include recorded prompts, model responses, per-query timing, tokens, outcomes, and frozen snapshot hashes. [Development JSON](../experiments/local/development.json) · [Development CSV](../experiments/local/development.csv).

### Planner and correction retest

The follow-up repeated B4 and B5 on the same 24 development questions, model, embeddings, decoding settings and frozen snapshot hashes. The updated B4 matched 13/18 answers and 18/24 outcomes. B5 matched 15/18 answers and 20/24 outcomes, with an answer-accuracy interval of 60.8–94.2%. Both clarified all three ambiguity cases. B5 used 28 model calls and 21,533 input tokens, versus 21 calls and 16,076 input tokens for B4. B5's P95 latency was 5.69 s, compared with 3.64 s for B4. Three of five cases entering correction ultimately executed, and two matched the reference. This is a development-set retest following changes motivated by the first run. [Planner retest JSON](../experiments/local/planner-retest.json) · [Planner retest CSV](../experiments/local/planner-retest.csv).

## Database engineering observations

The workload was run with fresh SQLite connections and an uncontrolled operating-system cache. Values below are medians of three subsequent runs, in milliseconds.

| Snapshot | Bytes | Status and date | Court distribution | Citation |
| --- | ---: | ---: | ---: | ---: |
| Bundled, 600 cases | 851,968 | 0.428 | 0.430 | 0.428 |
| Fictional, 600 cases | 638,976 | 0.470 | 0.487 | 0.446 |
| Fictional, 10,000 cases | 8,822,784 | 2.138 | 1.186 | 2.872 |
| Fictional, 100,000 cases | 90,681,344 | 21.735 | 9.803 | 23.599 |

On an isolated copy of the 10,000-case snapshot, a composite status/date index changed the median from 2.015 to 0.423 ms, and a covering statutory-citation index changed it from 2.570 to 0.626 ms. The actual plans changed from a status-only search to a covering range search, and from an index scan to a covering lookup, respectively. All three workload results matched before and after. The copy grew from 8,822,784 to 9,805,824 bytes. [Scale profiling JSON](../experiments/local/workload.json) · [Index comparison JSON](../experiments/local/index-study.json).

## Reproduction

```powershell
ollama pull all-minilm:22m
$env:OLLAMA_MODEL = 'qwen3.5:4b'
$env:LEXISQL_EMBEDDING_MODEL = 'all-minilm:22m'
python -m backend.database.datasets datasets/reproduction.db --profile small --seed 2026
python -m backend.research.experiment --provider ollama --snapshot backend/database/legal_cases.db --snapshot datasets/reproduction.db --condition B0 --condition B1 --condition B2 --condition B3 --condition B4 --condition B5 --condition offline --record-prompts --out experiments/local/reproduction
python -m backend.database.optimization datasets/reproduction.db --out experiments/local/reproduction-indexes.json
```

The model must be installed and Ollama reachable. Set the same model on a compatible local service to reproduce model output as closely as the runtime allows. Use `--split candidate` for candidate runs. Use `--condition offline` for the reference engine alone. Record the artifacts with the code version before comparing runs. Keep prompt capture off for questions that contain protected information.

## Data sources and further evaluation

The Department of Justice documents the National Judicial Data Grid's statistics dashboard and describes credentialed API access intended for government departments. That documentation does not establish permission for bulk synchronization into LexiSQL. This upgrade did not import external judicial records. The importer processes operator-supplied records with authorization and provenance. [Department of Justice eCourts project report](https://www.doj.gov.in/static/uploads/2025/09/34b4c8790cdb20aa6d9522fd53601037.pdf#page=160).

Before broader claims, have independent reviewers author and validate a held-out corpus, evaluate across model and database families, counterbalance run order, and expand the legal terminology and temporal applicability metadata. The supported one-million-case profile, optional local Whisper, PostgreSQL, and production identity integration were outside the measured environment.
