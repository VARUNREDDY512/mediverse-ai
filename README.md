# Mediverse-Ai

![Node.js](https://img.shields.io/badge/Node.js-20%2B%20Express-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![React](https://img.shields.io/badge/React-18%20%2B%20Vite%205-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![Python](https://img.shields.io/badge/Python-3.12%20FastAPI-3776AB?style=for-the-badge&logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15%20%2B%20pgvector-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)
![Coverage](https://img.shields.io/badge/pytest%20Coverage-96%25-1a7f37?style=for-the-badge)
![pgvector](https://img.shields.io/badge/pgvector%20p95-49.4%20ms-8250df?style=for-the-badge)

A privacy-first, **full-stack healthcare records & AI platform** engineered in **15,961 LOC across 167 source files** (Express REST API, React/Vite UI, decoupled Bull/Redis AI workers, private MinIO storage, and a standalone **FastAPI + LangGraph + `pgvector`** RAG prototype).

---

> [!NOTE]
> **Medical & Prototype Disclaimer:** This project is for educational and demonstration purposes only and is **not** certified clinical or medical software. The `mediverse-api` RAG prototype uses **synthetic data only** and does not yet include authentication or grant enforcement — do not expose it publicly or use it with real patient records.

---

## Quantitative Highlights & Benchmarks

> Measured locally on Windows / Docker Desktop (`pgvector/pgvector:pg16`, PostgreSQL 15, Redis 7, MinIO via `pgsty/minio`, Python 3.12.10).

| Dimension | Measured / Verified Metric | Engineering Context |
| :--- | :--- | :--- |
| **`pgvector` Patient-Scoped Latency** | **42.306 ms** median · **49.413 ms** p95 | 500 docs · 50 FHIR R4 profiles · `top_k=3` · 3 warmup · concurrency 1 (target `< 300 ms`) |
| **`pgvector` Global Search Latency** | **43.556 ms** median · **51.141 ms** p95 | HNSW cosine index (`vector(128)`) · includes PostgreSQL connection setup |
| **Synthetic Retrieval Match Rate** | **1.0** (`50 / 50` profiles) | Simple synthetic keyword queries & labels (baseline, no neural embeddings) |
| **`mediverse-api` Test Coverage** | **96%** statement coverage (`13 passed`) | `pytest --cov=mediverse_api --cov-report=term-missing` (DB mocked in unit tests) |
| **Live End-to-End Verification** | **8 / 8** checks passed | Auth -> MIME rejection (`400`) -> presigned PUT (`200`) -> anon GET (`403`) -> Bull -> Postgres |
| **Database Security & Schema** | **7** migrations · **5** active RLS policies | `set_config(..., true)` inside `BEGIN`/`COMMIT` + append-only `record_versions` & `audit_log` |
| **Async AI Worker Pipeline** | **4** decoupled workers · **3-tier** fallback | `OCR`, `Handwriting`, `Transcription`, and `Summary` via duplicated Redis clients |
| **Codebase Footprint** | **15,961 LOC** across **167** source files | Backend: `112` (`9,672` LOC) · Frontend: `44` (`5,933` LOC) · RAG API: `11` (`356` LOC) |

---

## Ontological Architecture

```mermaid
flowchart TD
    Root["Mediverse-Ai Platform (167 source files, 15,961 LOC)"]

    Root --> UI
    Root --> API
    Root --> Queue
    Root --> Store
    Root --> RAG

    subgraph UI["1. Presentation Layer (medichain-frontend, port 5173)"]
        React["React 18 + Vite 5 + Tailwind + Zustand + Three.js"]
        Pages["Patient, Doctor and Admin Views - Records, Timeline, Access"]
        AITools["AI Tools (/ai-tools): Live MediaRecorder Audio, Transcription, Summary"]
        React --> Pages
        React --> AITools
    end

    subgraph API["2. API Producer Layer (medichain_api, Express port 3000)"]
        Auth["Auth & Security: JWT 15m, Refresh Rotation 7d, AES-256-GCM PII"]
        Domains["REST Domains: records, access, appointments, prescriptions, doctors, admin"]
        AIProd["AI Producer Routes (/api/ai/*): MIME/Size Checks, Presigned URLs, Job Enqueue"]
        Auth --> Domains
        Auth --> AIProd
    end

    subgraph Queue["3. Async AI Worker Layer (medichain_workers, Bull + Redis 6379)"]
        Redis[("Redis 7: Grant Cache, jti Revocation, Duplicated Bull Clients")]
        W1["OCR Worker: tesseract.js -> Gemini Flash -> GPT-4o"]
        W2["Handwriting Worker: TrOCR -> Gemini Flash -> Claude Sonnet"]
        W3["Transcription Worker: Whisper local -> OpenAI Whisper -> Sarvam AI"]
        W4["Summary Worker: Ollama llama3.1:8b -> Gemini Flash -> Claude Sonnet"]
        Redis --> W1
        Redis --> W2
        Redis --> W3
        Redis --> W4
    end

    subgraph Store["4. Data & Private Storage Layer"]
        PG[("PostgreSQL 15 (5432): Migrations 001-007, 5 RLS Policies, Audit Log")]
        MinIO[("MinIO S3 (9000 / 9001): Private prescriptions Bucket (unsigned GET = 403)")]
    end

    subgraph RAG["5. Synthetic FHIR + RAG Prototype (mediverse-api, FastAPI 8001)"]
        Fast["FastAPI + Uvicorn (/docs): 13+ Endpoints, 50 FHIR R4 Bundles"]
        Graph["LangGraph Workflow: retrieve -> extract (source-grounded IDs)"]
        PGVec[("PostgreSQL + pgvector (5433): 500 Docs, HNSW Index, 42.3 ms median")]
        Fast --> Graph
        Graph --> PGVec
    end

    UI -->|"REST /api/* (Vite proxy)"| API
    AITools -->|"Direct Presigned PUT"| MinIO
    API -->|"set_config + BEGIN/COMMIT"| PG
    API -->|"Sign PUT/GET URLs"| MinIO
    AIProd -->|"Enqueue named jobs"| Redis
    W1 --> MinIO
    W2 --> MinIO
    W3 --> MinIO
    W1 --> PG
    W2 --> PG
    W3 --> PG
    W4 --> PG
```

---

## Domain Ontology

```text
Mediverse-Ai/
├── Core Platform (medichain)
│   ├── User (id, email, role: patient | doctor | admin)
│   │   ├── has 0..1 ──► PatientProfile (user_id, full_name)
│   │   ├── has 0..1 ──► DoctorProfile (user_id, specialization, verified)
│   │   ├── receives * ──► Notification (id, type, is_read)
│   │   ├── attends * ──► Appointment (id, patient_id, doctor_id, status)
│   │   ├── requests * (doctor) ──► AccessGrant
│   │   └── owns 0..1 (patient) ──► MedicalRecord
│   │
│   └── MedicalRecord (id, patient_id, blood_type, allergies, chronic_conditions, version_count)
│       ├── contains * (append-only) ──► RecordVersion (id, version_number, content)
│       ├── governed by * ──► AccessGrant (id, doctor_id, status, expires_at)
│       ├── summarized by * ──► AIResult (result_type: summary, output, confidence_score, model_name)
│       └── attaches * ──► Prescription (id, s3_bucket [private], s3_key, mime_type, scan_status)
│           └── analyzed into * ──► AIResult (result_type: ocr | transcript)
│
└── RAG Prototype (mediverse-api — synthetic data only)
    └── SyntheticPatient (id, fhir_bundle: Patient + Condition)
        └── indexed as * ──► SyntheticDocument (id, topic, embedding: vector(128) [pgvector HNSW])
```

---

## Key Capabilities

### 1. Security, Consent & Versioned Medical Records (`medichain-backend`)
* **Auth & Encryption:** Role-based access (`patient` | `doctor` | `admin`), JWT (`15m`) + rotating refresh tokens (`7d`) with Redis `jti` revocation, and AES-256-GCM encryption for PII.
* **Consent Grants & RLS:** Doctors request time-limited access to a patient's record; patients approve or revoke grants enforced via Redis-cached checks and **5 PostgreSQL RLS policies** (`medical_records`, `record_versions`, `access_grants`, `prescriptions`, `notifications`).
* **Append-Only History:** `record_versions` and `audit_log` are immutable with version diffing, timeline queries, and dual audit logging (Express middleware + PostgreSQL triggers).
* **Private Object Storage:** MinIO bucket `prescriptions` runs with anonymous access disabled (`none`, unsigned `GET -> 403`), CORS restricted to `http://localhost:5173`, and credentials sourced from `.env`.

### 2. AI Tools & Live Audio Pipeline (`AIToolsPage.jsx`, `medichain_workers`)
* **Live Browser Audio Recording:** Built-in `MediaRecorder` recorder in `/ai-tools` captures consultation audio directly from the microphone with a live timer and playback preview — or drag-and-drop upload (`webm`, `mp3`, `wav`, `mp4`, `ogg`, max `50 MB`).
* **Clean Producer / Worker Separation:** `medichain_api` only validates uploads and enqueues named Bull jobs (`transcription`, `summary`, `ocr`, `handwriting`) using `redisQueue.duplicate()`; `medichain_workers` consumes them independently.
* **Upload Enforcement:** Magic-byte validation (`fileValidator.js`, including RIFF `WEBP` vs `WAVE` disambiguation), MIME allowlists, PostgreSQL `CHECK` constraint (`007_allow_audio_mime_types.sql`), and fail-loud presigned URL signing.
* **3-Tier Model Fallback:** Works offline with free local tools (`tesseract.js`, `whisper.cpp`, `Ollama`) or escalates to cloud APIs (`Gemini`, `OpenAI`, `Anthropic`, `HuggingFace`, `Sarvam AI`) when configured in `.env`.

### 3. Synthetic FHIR R4 + `pgvector` RAG (`mediverse-api`)
* **Reproducible Corpus:** Generates **50** synthetic FHIR R4 `Patient`/`Condition` bundles and **500** visit documents indexed in PostgreSQL `pgvector` with an HNSW cosine index.
* **LangGraph Context Extraction:** `POST /api/patients/{patient_id}/context` executes a `retrieve -> extract` graph returning source-grounded snippets and exact `source_ids`.
* **Built-In Evaluation:** `python -m mediverse_api.evaluate` benchmarks patient-scoped and global search latency (median/p95) and synthetic context match rate.

---

## Quick Start

### 1. Start Backend Stack (`medichain-backend`)
Create `medichain-backend/.env` from `.env.example` (set `JWT_SECRET`, `JWT_REFRESH_SECRET`, 32-char `PG_ENCRYPT_KEY`, `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`; leave `DATABASE_REPLICA_URL` omitted if unused):

```powershell
cd medichain-backend
docker compose up -d --build
```

> Uses `pgsty/minio` and `pgsty/mc` as drop-in replacements for the removed Docker Hub `minio/*` images.

### 2. Start Frontend (`medichain-frontend`)
```powershell
cd medichain-frontend
npm install
npm run dev
```

### 3. Start `mediverse-api` & `pgvector`
```powershell
cd mediverse-api
docker compose up -d --wait
python -m venv .venv
& .venv/Scripts/python.exe -m pip install -e ".[test]"

$env:MEDIVERSE_DATABASE_URL = "postgresql://mediverse_demo:local-demo-only@127.0.0.1:5433/mediverse_demo"
& .venv/Scripts/python.exe -m mediverse_api.seed
& .venv/Scripts/python.exe -m uvicorn mediverse_api.main:app --host 127.0.0.1 --port 8001
```

### Service Endpoints
| Service | Address | Notes |
| :--- | :--- | :--- |
| **Web App (Main UI)** | http://localhost:5173 | Includes **AI Tools** at `/ai-tools` |
| **Backend API Health** | http://localhost:3000/health | Express API producer |
| **Mediverse API Docs** | http://127.0.0.1:8001/docs | FastAPI Swagger UI (synthetic data only) |
| **MinIO Console** | http://localhost:9001 | Private bucket (`MINIO_ROOT_USER` / `PASSWORD` from `.env`) |
| **PostgreSQL / Redis / `pgvector`** | `5432` / `6379` / `5433` | Internal database ports (use DB clients, not browser) |

---

## Optional AI Keys & Security Notes

* **No API key required for core platform & printed OCR:** `tesseract.js` runs locally in Docker; transcription/summary workers cleanly fall back until Ollama/Whisper or API keys are configured in `medichain-backend/.env`.
* **Supported optional env vars:** `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `HUGGINGFACE_API_KEY`, `SARVAM_API_KEY`, `OLLAMA_URL`, `OLLAMA_MODEL`. *(Agents currently default to `gemini-1.5-flash`.)*
* **Production hardening notes:**
  * Separate the PostgreSQL owner/superuser role from a non-owner `app_user` role so PostgreSQL actively enforces the 5 RLS policies on runtime queries.
  * `mediverse-api` serves **synthetic data only** without authentication — do not expose it to the internet or connect it to real patient records.
  * Root `.gitignore` excludes `.env`, `node_modules/`, `dist/`, `.venv/`, and caches.

---

## Project Structure

| Path | Responsibility |
| :--- | :--- |
| `medichain-backend/src/server.js`, `app.js` | Express API factory, security middleware, CORS, rate limits, graceful shutdown |
| `medichain-backend/src/db/pool.js`, `redis.js` | PG read/write pools with parameterized `set_config` inside `BEGIN`/`COMMIT`; Redis cache/queue clients |
| `medichain-backend/src/db/migrations/` | SQL migrations `001`–`007` (schema, indexes, triggers, 5 RLS policies, audio MIME check) |
| `medichain-backend/src/domains/` | Auth, records, versions, access grants, appointments, prescriptions, doctors, notifications, admin |
| `medichain-backend/src/agents/shared/agentQueue.js` | Shared Bull queue producers (`ocr`, `handwriting`, `transcription`, `summary`) with duplicated Redis clients |
| `medichain-backend/src/agents/aiRoutes.js` | Producer-only AI HTTP routes with MIME/size validation & `ai_results` schema mapping |
| `medichain-backend/src/agents/{ocr,handwriting,transcription,summary}/` | Decoupled background workers with 3-tier local-first model fallback |
| `medichain-backend/src/storage/` | Private MinIO/S3 client, fail-loud presigned URL signer, magic-byte validator (`fileValidator.js`) |
| `medichain-frontend/src/pages/AIToolsPage.jsx` | Live `MediaRecorder` audio capture, upload progress, polling, and AI Summary view |
| `medichain-frontend/src/pages/` | Patient, Doctor, and Admin pages (records, timeline, access manager, prescription upload, doctors) |
| `mediverse-api/mediverse_api/` | FastAPI app (`main.py`), synthetic FHIR corpus (`corpus.py`), LangGraph (`rag.py`), `pgvector` store, evaluator |
| `mediverse-api/tests/` | Pytest suite (`13 passed`, `96%` coverage) |
