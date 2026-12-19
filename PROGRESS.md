# Mediverse AI development plan

## Current status

- Project located in `work/Mediverse-Ai`.
- Existing frontend and Node.js backend (`medichain-frontend`, `medichain-backend`) are present. PostgreSQL migrations and AI agents were observed. Full audit and tests are pending.
- Target stack is Python, FastAPI, PostgreSQL, LangGraph, RAG and pgvector. Plan a separate Python service first to preserve the existing application during migration.
- No target achievement has been verified yet.

## Schedule

Estimated active effort is 12–20 hours, plus a 2–4 hour contingency if infrastructure or integration needs extra work. Use 60–90 minute blocks around normal work. The example below assumes two blocks on some days; spread them out as needed.

| Day | Suggested blocks | Work and exit condition |
|---|---|---|
| 1 | 1–2 h | Audit routes, data model, tests and frontend contracts. Record migration scope. |
| 2 | 2–3 h | Set up FastAPI, configuration, PostgreSQL access and migrations. Verify health and database checks. |
| 3 | 2–3 h | Implement patient and document endpoints with validation and authorization boundaries. Test contracts. |
| 4 | 2–3 h | Finish 12 useful endpoints and frontend integration where needed. Verify API documentation and tests. |
| 5 | 2–3 h | Add pgvector ingestion and reproducible 500-document synthetic corpus. Verify retrieval. |
| 6 | 1–3 h | Implement LangGraph retrieval workflow with source references and evaluate 50 synthetic FHIR R4 profiles. |
| 7 | 2–3 h | Reach and measure core service coverage, benchmark retrieval, document results and review integration. |

The daily ranges total 12–20 hours. These are estimates, and blocks can be moved around work commitments. Reserve an extra day for the contingency if needed.

## Usage and reset planning

Planning inputs supplied by the user are 27k context per chat and a five-hour usage reset window. Treat these as planning assumptions until confirmed by the app. Start a fresh chat before reaching 27k, ideally around 22–24k if usage is visible, and load this file plus the relevant code. A new chat does not necessarily reset the account usage allowance. If the account is capped, wait until the app's displayed reset time. The five-hour window does not guarantee five hours of continuous work.

| Session | Suggested scope | Handoff |
|---|---|---|
| A | Audit and service design | Route and data mapping |
| B | FastAPI and PostgreSQL | Working service and tests |
| C | Patient and document endpoints | Contract test results |
| D | Remaining endpoints and integration | Endpoint inventory |
| E | pgvector ingestion and search | Corpus and retrieval results |
| F | LangGraph and FHIR evaluation | Evaluation report |
| G | Coverage, latency and final review | Measured results and remaining gaps |

Session boundaries are flexible. Split a session if context runs low. Record the active task, tests and next command here before switching chats. The assistant cannot automatically open the next chat or schedule itself to resume after a reset. Start the next chat with “Continue Mediverse AI using work/Mediverse-Ai/PROGRESS.md.”

The assistant cannot see the account usage allowance or reset countdown here. Check the usage indicator in the app before starting each block. A context window and an account usage limit are separate. Waiting may help an account limit once its displayed reset occurs. Context can be compacted or resumed in a new chat using this file.

Record the actual reset time shown by the app below when a cap occurs. Do not assume a fixed reset interval. If capped, stop at a checkpoint and resume after the displayed reset, or move the next block to another day. Avoid scheduling work during everyday tasks unless explicitly agreed.

| Block | Usage/reset observation | Next available time |
|---|---|---|
| Pending | No reset information available | Unknown |

This file is a handoff record. The assistant can work during active sessions when prompted. No unattended schedule or automatic restart has been configured.

## Acceptance criteria

- 12 documented, functional REST endpoints for patient records and document analysis, with tests.
- 500 synthetic or appropriately licensed medical documents indexed in pgvector. Measure retrieval latency on a stated environment and report sample size, warmup, concurrency and percentiles. Target under 300 ms with the metric explicitly stated.
- At least 80% measured pytest coverage for explicitly identified core backend services. Record the command and report.
- Evaluate RAG context extraction against 50 synthetic FHIR R4 patient profiles. Record methodology, results and limitations.
- Preserve existing frontend behavior or document integration gaps. Use synthetic data and keep secrets out of source control.

## Checkpoints

### Initial checkpoint

Project files found. No code changes or verification runs completed yet.

### Session A/B checkpoint

- Audited Express app mounts, record routes, access middleware, schema and frontend record service. Existing routes use `/api/records/:patientId` and version/summary subroutes. Patients access their own records; doctors require an approved, unexpired grant. Existing schema uses `medical_records`, `record_versions` and `access_grants`.
- Added a separate `mediverse-api` Python project with FastAPI health endpoint, package configuration and initial tests. Existing Node and frontend code remain unchanged.
- Python 3.12 is available. Docker CLI is installed but the daemon is unavailable. Python dependencies were initially absent. Network access was granted for this turn, but pip stalled during installation and was stopped. Retry dependency installation before running tests.
- `python -m compileall -q` on the new package and tests passed. This checks syntax only. Pytest has not run.
- No coverage, latency or FHIR evaluation targets have been verified.

### Next action

See the latest checkpoint below.

### Session C checkpoint

- Installed Python dependencies and verified the FastAPI server locally. Health and LangGraph context requests returned HTTP 200. The server was stopped after verification.
- Added 13 synthetic-data API endpoints, 50 synthetic FHIR Patient/Condition bundles, 500 generated documents, source-grounded context extraction, and a pgvector adapter with seed command and Docker Compose configuration.
- Search uses hashed token vectors and a small medical synonym mapping. This is a baseline, with no neural embedding model or clinical validation.
- `python -m pytest --cov=mediverse_api --cov-report=term-missing -q`: 13 passed, 96% statement coverage across the package. Database calls were mocked. One dependency deprecation warning.
- `python -m mediverse_api.evaluate`: 50 profiles, 500 documents, context match rate 1.0 on simple synthetic queries. On Windows/Python 3.12, one run measured global in-memory search median 41.18 ms and p95 65.889 ms, 50 queries, concurrency 1. These are not pgvector measurements.
- Docker daemon was unavailable, so live PostgreSQL/pgvector integration and latency remain unverified. The new service is synthetic-only and has no authentication. Existing frontend and Node backend are unchanged.

### Next action after Session C

Start Docker and use `mediverse-api/README.md` to seed the local pgvector database. Verify live queries and benchmark with `MEDIVERSE_DATABASE_URL` set. Then design authentication and grant enforcement before connecting any real records or the existing frontend. Consider a validated embedding model and harder retrieval evaluation before claiming semantic quality.

### Update format

After each block, record completed work, changed files, test commands and results, blockers, and the next concrete action. Mark milestones complete only after verification.
