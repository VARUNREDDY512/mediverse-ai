# MedAtlas AI — Deployment Guide

## Architecture

```
Internet
    │
    ▼
[Nginx :443]  ← SSL termination, static files, rate limiting
    │
    ├── /api/*  ──────────► [Node.js API :3000]
    │                              │
    │                    ┌─────────┴──────────┐
    │                    ▼                    ▼
    │              [PostgreSQL]           [Redis]
    │
    └── /*  ──────────► React SPA (static files from dist/)

[AI Workers] ──► [Redis queues] ──► [PostgreSQL]
```

The current deployment still reflects the MediChain stack, but the target MedAtlas AI architecture keeps the same deployment principles: separate the voice layer, secure the backend orchestration layer, and keep medical data inside controlled services.

---

## Option A — Deploy on your Mac (local production test)

### 1. Prepare environment file
```bash
cd medichain-backend
cp .env.prod.example .env.prod
# Edit .env.prod with real values
nano .env.prod
```

### 2. Build and start everything
```bash
# Build the React frontend
cd frontend
npm ci
VITE_API_BASE_URL=/api npm run build
cd ..

# Start full production stack
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

### 3. Verify
```bash
curl http://localhost/health
# → {"status":"ok","service":"medichain-api"}

# Open browser
open http://localhost
```

---

## Option B — Deploy on a Cloud Server (AWS / DigitalOcean / Render)

### Server requirements
- Ubuntu 22.04 LTS
- Minimum: 2 vCPU, 4GB RAM, 20GB SSD
- Ports open: 22 (SSH), 80 (HTTP), 443 (HTTPS)

### Recommended providers and cost

| Provider | Spec | Cost/month |
|---|---|---|
| DigitalOcean Droplet | 2 vCPU, 4GB | $24 |
| AWS EC2 t3.medium | 2 vCPU, 4GB | ~$30 |
| Render.com | Managed | $25 |
| Railway.app | Managed | $20 |

### Step 1 — Server setup
```bash
# SSH into your server
ssh root@YOUR_SERVER_IP

# Install Docker
curl -fsSL https://get.docker.com | sh
usermod -aG docker $USER
newgrp docker

# Install Docker Compose
apt-get install -y docker-compose-plugin
docker compose version

# Install Git
apt-get install -y git
```

### Step 2 — Clone and configure
```bash
# Clone your project
git clone https://github.com/YOURUSERNAME/medichain.git /opt/medichain
cd /opt/medichain

# Set up production env
cp medichain-backend/.env.prod.example medichain-backend/.env.prod
nano medichain-backend/.env.prod    # Fill in all values
```

### Step 3 — Generate secure secrets
```bash
# Run these — copy output into .env.prod
node -e "console.log('JWT_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('JWT_REFRESH_SECRET=' + require('crypto').randomBytes(64).toString('hex'))"
node -e "console.log('PG_ENCRYPT_KEY=' + require('crypto').randomBytes(16).toString('hex'))"
```

### Step 4 — Get SSL certificate
```bash
chmod +x scripts/setup-ssl.sh
./scripts/setup-ssl.sh
# Enter your domain and email when prompted
```

### Step 5 — Update nginx config
```bash
# Replace yourdomain.com with your actual domain
sed -i 's/yourdomain.com/YOURDOMAIN.COM/g' \
    medichain-backend/nginx/conf.d/medichain.conf
```

### Step 6 — Deploy
```bash
chmod +x scripts/deploy.sh
./scripts/deploy.sh
```

### Step 7 — Set up daily backups
```bash
chmod +x scripts/backup.sh

# Add cron job — runs backup at 2am every day
(crontab -l 2>/dev/null; echo "0 2 * * * /opt/medichain/scripts/backup.sh >> /var/log/medichain-backup.log 2>&1") | crontab -
```

---

## Option C — GitHub Actions (Auto-deploy on push)

### 1. Add these secrets to your GitHub repository
Go to: `Settings → Secrets → Actions → New repository secret`

| Secret name | Value |
|---|---|
| `SERVER_HOST` | Your server IP address |
| `SERVER_USER` | `root` or your SSH username |
| `SERVER_SSH_KEY` | Contents of your `~/.ssh/id_rsa` private key |
| `SLACK_WEBHOOK` | Your Slack webhook URL (for notifications) |

### 2. Push to main
```bash
git add .
git commit -m "deploy: production release"
git push origin main
```

GitHub Actions will automatically:
1. Run backend tests
2. Build React frontend
3. SSH into your server
4. Pull latest code
5. Run `deploy.sh`
6. Send Slack notification

---

## Useful commands after deployment

```bash
# View all container logs
docker-compose -f docker-compose.prod.yml logs -f

# View only API logs
docker-compose -f docker-compose.prod.yml logs -f api

# Restart just the API (after code changes)
docker-compose -f docker-compose.prod.yml restart api

# Check container status
docker-compose -f docker-compose.prod.yml ps

# Run a database query
docker-compose -f docker-compose.prod.yml exec postgres \
    psql -U app_user -d medichain -c "SELECT COUNT(*) FROM users;"

# Manual backup
./scripts/backup.sh

# Rollback to previous version
./scripts/rollback.sh

# Stop everything
docker-compose -f docker-compose.prod.yml down

# Stop and delete all data (DANGEROUS)
docker-compose -f docker-compose.prod.yml down -v
```

---

## Environment variables — what each one does

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | Must be `production` |
| `PORT` | Yes | API port — keep as 3000 |
| `POSTGRES_PASSWORD` | Yes | PostgreSQL password |
| `DATABASE_URL` | Yes | Full PostgreSQL connection string |
| `REDIS_PASSWORD` | Yes | Redis password |
| `REDIS_CACHE_URL` | Yes | Redis URL for caching |
| `REDIS_QUEUE_URL` | Yes | Redis URL for job queues |
| `JWT_SECRET` | Yes | 64+ char random string |
| `JWT_REFRESH_SECRET` | Yes | Different 64+ char random string |
| `PG_ENCRYPT_KEY` | Yes | Exactly 32 characters |
| `ALLOWED_ORIGINS` | Yes | Your domain URLs |
| `AWS_ACCESS_KEY_ID` | For uploads | AWS credentials for S3 |
| `AWS_SECRET_ACCESS_KEY` | For uploads | AWS credentials for S3 |
| `S3_BUCKET_PRIMARY` | For uploads | S3 bucket name |
| `ANTHROPIC_API_KEY` | Optional | Better AI quality |
| `OPENAI_API_KEY` | Optional | Better OCR/transcription |
| `GEMINI_API_KEY` | Optional | Cheap AI upgrade |
| `OLLAMA_URL` | Optional | Self-hosted AI server |

---

## Checklist before going live

- [ ] `.env.prod` filled with real values (no placeholder text)
- [ ] SSL certificate obtained for your domain
- [ ] Nginx config updated with real domain name
- [ ] Database backups scheduled
- [ ] At least one admin user created
- [ ] Tested registration and login
- [ ] Tested prescription upload
- [ ] Tested doctor search and booking
- [ ] `ALLOWED_ORIGINS` set to your real domain
- [ ] All AI API keys configured (or accepted fallbacks)
