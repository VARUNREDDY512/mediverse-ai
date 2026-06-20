#!/bin/bash
# MediChain — setup-ssl.sh
# Gets a free SSL certificate from Let's Encrypt using Certbot
# Run ONCE on first deployment, before starting nginx

set -euo pipefail

GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${GREEN}✓ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }

echo "Enter your domain (e.g. medichain.in):"
read -r DOMAIN

echo "Enter your email for SSL renewal notices:"
read -r EMAIL

# Install certbot if not present
if ! command -v certbot &>/dev/null; then
    log "Installing certbot..."
    if [[ "$OSTYPE" == "darwin"* ]]; then
        brew install certbot
    else
        sudo apt-get update -qq
        sudo apt-get install -y certbot
    fi
fi

log "Getting SSL certificate for $DOMAIN..."

# Standalone mode — stops any service on port 80 temporarily
sudo certbot certonly \
    --standalone \
    --preferred-challenges http \
    --email "$EMAIL" \
    --agree-tos \
    --no-eff-email \
    -d "$DOMAIN" \
    -d "www.$DOMAIN"

log "Certificate obtained at /etc/letsencrypt/live/$DOMAIN/"

# Update nginx config with real domain
sed -i "s/yourdomain.com/$DOMAIN/g" nginx/conf.d/medichain.conf
log "nginx config updated with domain: $DOMAIN"

# Auto-renewal cron job
(crontab -l 2>/dev/null; echo "0 3 * * * certbot renew --quiet && docker exec medichain_nginx nginx -s reload") | crontab -
log "Auto-renewal cron job added (runs daily at 3am)"

echo ""
echo "✓ SSL ready. Now update .env.prod:"
echo "  ALLOWED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN"
echo ""
echo "Then run: ./scripts/deploy.sh"
