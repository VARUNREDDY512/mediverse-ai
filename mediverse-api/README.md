# Mediverse API prototype

This standalone service serves **synthetic data only**. It has no authentication or authorization and must not be exposed to the internet or used with real patient records. The existing Node service and frontend are unchanged.

## Run locally

From `mediverse-api` in PowerShell with Python 3.12 installed

```powershell
python -m venv .venv
& .venv/Scripts/python.exe -m pip install -e '.[test]'
& .venv/Scripts/python.exe -m uvicorn mediverse_api.main:app --host 127.0.0.1 --port 8001
```

Open `http://127.0.0.1:8001/docs`. By default the service uses an in-memory corpus of 50 synthetic patients and 500 documents. Search uses normalized hashed token vectors with a small medical synonym mapping as a reproducible baseline. It does not use neural embeddings. The context endpoint runs a LangGraph retrieval and extraction workflow with source IDs. It does not generate clinical advice.

## PostgreSQL and pgvector

With Docker running, use a separate local demo database

```powershell
docker compose up -d --wait
$env:MEDIVERSE_DATABASE_URL = 'postgresql://mediverse_demo:local-demo-only@127.0.0.1:5433/mediverse_demo'
& .venv/Scripts/python.exe -m mediverse_api.seed
& .venv/Scripts/python.exe -m uvicorn mediverse_api.main:app --host 127.0.0.1 --port 8001
```

The seed command creates the vector extension, a demo table and indexes, then upserts the synthetic documents. Set the variable before starting the server. Remove it with `Remove-Item Env:MEDIVERSE_DATABASE_URL` to return to in-memory search. The demo password is for local use only.

## Verify

```powershell
& .venv/Scripts/python.exe -m pytest --cov=mediverse_api --cov-report=term-missing
& .venv/Scripts/python.exe -m mediverse_api.evaluate
```

The evaluation reports patient-scoped context matching and global retrieval latency. With the database variable set, it measures PostgreSQL including connection setup. Without it, results describe the in-memory baseline. Queries and labels are synthetic and intentionally simple. This is not a clinical quality evaluation. Unit tests mock database calls; a live pgvector run is still required to verify database behavior.
