#!/usr/bin/env sh
set -eu

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/medichain-backend/docker-compose.yml"

cd "$ROOT_DIR/medichain-backend"

echo "Starting MedAtlas backend AI container..."
docker compose -f "$COMPOSE_FILE" up -d ai

echo "MedAtlas AI service should now be available on port 8000."
