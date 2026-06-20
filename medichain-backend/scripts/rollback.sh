#!/bin/bash
# MediChain — rollback.sh
# Rolls back to the previous Docker image if deployment fails

set -euo pipefail

GREEN='\033[0;32m'; RED='\033[0;31m'; NC='\033[0m'
log()   { echo -e "${GREEN}[$(date +%H:%M:%S)] ✓ $1${NC}"; }
error() { echo -e "${RED}[$(date +%H:%M:%S)] ✗ $1${NC}"; exit 1; }

echo "Available medichain-api images:"
docker images medichain-api --format "table {{.Tag}}\t{{.CreatedAt}}\t{{.Size}}"

echo ""
read -p "Enter the tag to roll back to (e.g. 20260321-110000): " TAG

docker tag medichain-api:$TAG medichain-api:latest
log "Tagged medichain-api:$TAG as latest"

docker-compose -f docker-compose.prod.yml up -d --no-deps api workers
log "Restarted api and workers with previous image"

sleep 5
curl -sf http://localhost:3000/health && log "Rollback successful!" || error "Health check failed after rollback"
