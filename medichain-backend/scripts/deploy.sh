#!/bin/bash
# ═══════════════════════════════════════════════════════════════
# MediChain — deploy.sh
# Full production deployment script
# Run: chmod +x deploy.sh && ./deploy.sh
# ═══════════════════════════════════════════════════════════════

set -euo pipefail   # Exit on any error

# ── Colors ────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log()    { echo -e "${GREEN}[$(date +%H:%M:%S)] ✓ $1${NC}"; }
warn()   { echo -e "${YELLOW}[$(date +%H:%M:%S)] ⚠ $1${NC}"; }
error()  { echo -e "${RED}[$(date +%H:%M:%S)] ✗ $1${NC}"; exit 1; }
header() { echo -e "\n${BLUE}═══════════════════════════════════════${NC}"; echo -e "${BLUE}  $1${NC}"; echo -e "${BLUE}═══════════════════════════════════════${NC}"; }

# ── Configuration ─────────────────────────────────────────────
BACKEND_DIR="./medichain-backend"
FRONTEND_DIR="./frontend"
DEPLOY_DIR="$(pwd)"

header "MediChain Production Deployment"

# ── Step 1: Pre-flight checks ─────────────────────────────────
header "Step 1/7 — Pre-flight checks"

command -v docker     >/dev/null 2>&1 || error "Docker not installed"
command -v node       >/dev/null 2>&1 || error "Node.js not installed"
command -v npm        >/dev/null 2>&1 || error "npm not installed"

log "Docker: $(docker --version)"
log "Node:   $(node --version)"
log "npm:    $(npm --version)"

# Check .env.prod exists
if [ ! -f "$BACKEND_DIR/.env.prod" ]; then
    error ".env.prod not found in $BACKEND_DIR. Copy .env.prod.example and fill in values."
fi
log ".env.prod found"

# Check domain is set
if grep -q "yourdomain.com" "$BACKEND_DIR/.env.prod" 2>/dev/null; then
    warn "yourdomain.com still in .env.prod — update ALLOWED_ORIGINS with your real domain"
fi

# ── Step 2: Build React frontend ──────────────────────────────
header "Step 2/7 — Build React frontend"

cd "$FRONTEND_DIR"
log "Installing frontend dependencies..."
npm ci --silent

log "Building production bundle..."
VITE_API_BASE_URL=/api npm run build

log "Frontend built: $(du -sh dist | cut -f1) in dist/"
cd "$DEPLOY_DIR"

# ── Step 3: Pull latest Docker images ─────────────────────────
header "Step 3/7 — Pull base Docker images"

docker pull postgres:15-alpine
docker pull redis:7-alpine
docker pull nginx:1.25-alpine
log "Base images pulled"

# ── Step 4: Build API Docker image ────────────────────────────
header "Step 4/7 — Build API image"

cd "$BACKEND_DIR"
docker build \
    -f Dockerfile.prod \
    -t medichain-api:latest \
    -t medichain-api:$(date +%Y%m%d-%H%M%S) \
    --target production \
    .
log "API image built"
cd "$DEPLOY_DIR"

# ── Step 5: Stop old containers gracefully ────────────────────
header "Step 5/7 — Graceful shutdown of old containers"

if docker-compose -f docker-compose.prod.yml ps 2>/dev/null | grep -q "Up"; then
    log "Stopping existing containers..."
    docker-compose -f docker-compose.prod.yml stop api workers nginx
    sleep 3
fi
log "Old containers stopped"

# ── Step 6: Start new containers ──────────────────────────────
header "Step 6/7 — Start production stack"

docker-compose -f docker-compose.prod.yml up -d --build

log "Waiting for postgres to be healthy..."
timeout 60 bash -c 'until docker-compose -f docker-compose.prod.yml exec -T postgres pg_isready -U app_user -d medichain; do sleep 2; done'
log "PostgreSQL healthy"

log "Waiting for API to be healthy..."
timeout 60 bash -c 'until curl -sf http://localhost:3000/health; do sleep 3; done'
log "API healthy"

# ── Step 7: Post-deployment verification ──────────────────────
header "Step 7/7 — Verification"

echo ""
log "Checking all containers..."
docker-compose -f docker-compose.prod.yml ps

echo ""
log "Health check:"
curl -s http://localhost/health | python3 -m json.tool || warn "Health endpoint not responding via nginx yet"

echo ""
log "Disk usage:"
docker system df

echo ""
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo -e "${GREEN}  ✓ MediChain deployed successfully!   ${NC}"
echo -e "${GREEN}═══════════════════════════════════════${NC}"
echo ""
echo "  API:      http://localhost:3000"
echo "  Frontend: http://localhost (via nginx)"
echo ""
echo "  View logs:    docker-compose -f docker-compose.prod.yml logs -f"
echo "  Stop all:     docker-compose -f docker-compose.prod.yml down"
echo ""
