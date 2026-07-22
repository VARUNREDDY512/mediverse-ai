# MedAtlas AI Backend — orchestration and medical intelligence

Production-grade healthcare backend for the MedAtlas AI platform.
The current implementation is the incremental MediChain foundation; the target architecture centers on secure tool endpoints, AI orchestration, retrieval-augmented generation, and healthcare-grade auditability.

For the target architecture, see [ARCHITECTURE.md](ARCHITECTURE.md).

## Quick Start

```bash
# 1. Clone and install
npm install

# 2. Copy environment template
cp .env.example .env
# Edit .env with your values

# 3. Start Postgres + Redis via Docker
docker-compose up postgres redis -d

# 4. Run migrations (in order)
psql $DATABASE_URL -f src/db/migrations/001_init_schema.sql
psql $DATABASE_URL -f src/db/migrations/002_indexes.sql
psql $DATABASE_URL -f src/db/migrations/003_triggers.sql
psql $DATABASE_URL -f src/db/migrations/004_rls.sql
psql $DATABASE_URL -f src/db/migrations/005_seed_dev.sql  # dev only

# 5. Start the API
npm run dev
```

The API will be live at `http://localhost:3000`.

## API Endpoints

| Method | Endpoint | Auth | Role |
|--------|----------|------|------|
| POST | /api/auth/register | — | public |
| POST | /api/auth/login | — | public |
| POST | /api/auth/refresh | cookie | public |
| POST | /api/auth/logout | JWT | any |
| GET | /api/auth/me | JWT | any |
| PATCH | /api/auth/password | JWT | any |
| GET | /api/records/:patientId | JWT | patient/doctor |
| GET | /api/records/:patientId/versions | JWT + grant | patient/doctor |
| GET | /api/records/:patientId/versions/:vId | JWT + grant | patient/doctor |
| POST | /api/records/:patientId/versions | JWT + grant | doctor |
| GET | /api/records/:patientId/summary | JWT + grant | patient/doctor |
| POST | /api/access/request | JWT | doctor |
| GET | /api/access/my-grants | JWT | any |
| GET | /api/access/pending | JWT | patient |
| PATCH | /api/access/:id/approve | JWT | patient |
| PATCH | /api/access/:id/revoke | JWT | patient |
| POST | /api/appointments | JWT | patient |
| GET | /api/appointments | JWT | any |
| GET | /api/appointments/:id | JWT | owner |
| PATCH | /api/appointments/:id/status | JWT | doctor/patient |
| DELETE | /api/appointments/:id | JWT | patient |
| POST | /api/prescriptions/upload-url | JWT | patient/doctor |
| POST | /api/prescriptions/:id/confirm | JWT | patient/doctor |
| GET | /api/prescriptions/patient/:patientId | JWT + grant | patient/doctor |
| GET | /api/doctors | JWT | any |
| GET | /api/doctors/:id | JWT | any |
| GET | /api/doctors/:id/availability | JWT | any |
| POST | /api/doctors/:id/ratings | JWT | patient |
| PATCH | /api/doctors/me/profile | JWT | doctor |
| GET | /api/notifications | JWT | any |
| PATCH | /api/notifications/:id/read | JWT | any |
| PATCH | /api/notifications/read-all | JWT | any |
| GET | /api/admin/stats | JWT | admin |
| GET | /api/admin/users | JWT | admin |
| PATCH | /api/admin/users/:id/status | JWT | admin |
| POST | /api/admin/doctors/:id/verify | JWT | admin |
| GET | /api/admin/audit-log | JWT | admin |

## MedAtlas AI direction

The current codebase already provides the records, access, prescription, appointment, and notification domains that MedAtlas can build on. The next migration step is to add dedicated AI tool endpoints for:
- patient history retrieval
- prescription checking
- lab interpretation
- RAG-backed medical Q&A
- symptom assessment
- emergency triage
- patient summary generation

ElevenLabs should remain the conversational shell only. All medical reasoning, record access, and orchestration should stay inside this backend boundary or a future FastAPI orchestration service.

## Response Shape

```json
{ "ok": true, "data": { ... } }
{ "ok": false, "error": "message", "details": { ... } }
```

## Project Structure

```
src/
├── server.js              HTTP listener + graceful shutdown
├── app.js                 Express factory, middleware mount
├── config/
│   ├── env.js             Zod-validated env vars
│   └── constants.js       Shared constants
├── db/
│   ├── pool.js            PG pool, read/write routing
│   ├── redis.js           Redis cache + queue instances
│   └── migrations/        SQL migration files (run in order)
├── middleware/
│   └── index.js           authenticate, authorize, auditLog,
│                          validateBody, errorHandler, requestLogger
├── utils/
│   ├── apiResponse.js     success(), paginated(), ApiError
│   ├── crypto.js          AES-256-GCM PII encrypt/decrypt
│   ├── logger.js          Pino logger
│   └── pagination.js      Cursor helpers
└── domains/
    ├── auth/              register, login, refresh, logout
    ├── records/           versioned medical records
    ├── access/            grant request/approve/revoke
    ├── appointments/      booking + state machine
    ├── prescriptions/     S3 upload + OCR trigger
    ├── notifications/     fan-out write + read
    ├── doctors/           profiles, availability, ratings
    └── admin/             user management, audit log
```

## Key Design Decisions

- **JWT (15 min) + rotating refresh tokens (7 days)** with `jti` Redis revocation
- **Optimistic locking** on version creation via PostgreSQL stored function
- **Redis-first grant check** — DB fallback only on cache miss
- **PII encryption** using AES-256-GCM with per-value IVs
- **Append-only** `record_versions` — no UPDATE ever issued
- **Dual audit trail** — app middleware + PostgreSQL triggers
- **Cursor-based pagination** on all list endpoints — no OFFSET

## Environment Variables

See `.env.example` for the full list. Required:

```
DATABASE_URL, JWT_SECRET (min 32 chars), PG_ENCRYPT_KEY (min 32 chars)
```
