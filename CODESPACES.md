# MedAtlas AI — Codespaces Quick Start

This workspace is configured to run **backend services in Docker** and **frontend locally** on Codespaces.

## Setup (Automatic)

When Codespaces starts, it automatically:
1. ✅ Installs backend dependencies (`npm install` in `medichain-backend/`)
2. ✅ Starts Docker containers (PostgreSQL, Redis, MinIO)
3. ✅ Runs database migrations
4. ✅ Forwards all ports to Codespaces browser URLs
5. ✅ Starts the FastAPI AI service container via `scripts/start-backend-ai.sh`

## Running the Application

### 1. Backend (Docker Container)

The backend services are **already running**. Check status:

```bash
docker-compose -f medichain-backend/docker-compose.yml ps
```

Expected output:
```
CONTAINER ID   IMAGE                 STATUS
...            postgres:15-alpine    Up (healthy)
...            redis:7-alpine        Up (healthy)
...            minio/minio           Up (healthy)
...            medichain_api         Up
```

If containers aren't running, start them:

```bash
cd medichain-backend
docker-compose up -d
```

To start only the AI microservice container:

```bash
sh scripts/start-backend-ai.sh
```

### 2. Frontend (Local Dev Server)

In a **new terminal**, run:

```bash
cd medichain-frontend
npm install  # First time only
npm run dev
```

Frontend will be available at:
- **Local**: `http://localhost:5173`
- **Codespaces**: `https://<codespace-name>-5173.preview.app.github.dev`

The frontend automatically proxies API calls to `http://localhost:3000`.

## Accessing Services

| Service | Local URL | Codespaces URL |
|---------|-----------|---|
| **Frontend** | http://localhost:5173 | `https://<codespace>-5173.preview.app.github.dev` |
| **Backend API** | http://localhost:3000 | `https://<codespace>-3000.preview.app.github.dev` |
| **PostgreSQL** | localhost:5432 | `<codespace>-5432.preview.app.github.dev` |
| **Redis** | localhost:6379 | `<codespace>-6379.preview.app.github.dev` |
| **MinIO Console** | http://localhost:9001 | `https://<codespace>-9001.preview.app.github.dev` |

### MinIO Credentials
- **Username**: `admin`
- **Password**: `password123`

## Stopping Services

To stop all containers:

```bash
cd medichain-backend
docker-compose down
```

To stop and remove volumes (delete data):

```bash
docker-compose down -v
```

## Troubleshooting

### Backend not responding?
Check if containers are healthy:
```bash
docker-compose -f medichain-backend/docker-compose.yml logs api
docker-compose -f medichain-backend/docker-compose.yml logs postgres
```

### Database connection errors?
Verify PostgreSQL is ready:
```bash
docker-compose -f medichain-backend/docker-compose.yml logs postgres
```

Wait for "database system is ready to accept connections" message.

### Frontend can't reach API?
Ensure backend is running:
```bash
curl http://localhost:3000/health
```

Should return a 200 status with JSON response.

### Port conflicts?
If ports are already in use, modify `docker-compose.yml` port mappings or stop other services.

## Environment File

The backend uses **`.env.codespaces`** for Codespaces-specific configuration (Docker service names, etc.).

To use a different `.env` file:
```bash
cp .env.example .env
# Edit as needed, then:
docker-compose up -d --env-file .env
```

## Next Steps

- **Frontend development**: Edit files in `medichain-frontend/src/` — changes auto-reload on save
- **Backend development**: Edit files in `medichain-backend/src/` — use `npm run dev` in backend container or rebuild with `docker-compose up -d --build`
- **Database changes**: Migrations go in `medichain-backend/src/db/migrations/`

Enjoy! 🚀
