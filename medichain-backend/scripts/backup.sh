#!/bin/bash
# MediChain — backup.sh
# Creates a compressed PostgreSQL dump and optionally uploads to S3
# Cron: 0 2 * * * /path/to/backup.sh >> /var/log/medichain-backup.log 2>&1

set -euo pipefail

BACKUP_DIR="./backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
FILENAME="medichain_db_${TIMESTAMP}.sql.gz"
KEEP_DAYS=7

mkdir -p "$BACKUP_DIR"

echo "[$(date)] Starting backup..."

# Dump from running postgres container
docker-compose -f docker-compose.prod.yml exec -T postgres \
    pg_dump -U app_user medichain \
    | gzip > "${BACKUP_DIR}/${FILENAME}"

SIZE=$(du -sh "${BACKUP_DIR}/${FILENAME}" | cut -f1)
echo "[$(date)] Backup created: ${FILENAME} (${SIZE})"

# Remove backups older than KEEP_DAYS
find "$BACKUP_DIR" -name "medichain_db_*.sql.gz" -mtime +$KEEP_DAYS -delete
echo "[$(date)] Old backups cleaned (kept last ${KEEP_DAYS} days)"

# Optional: Upload to S3
if [ -n "${AWS_ACCESS_KEY_ID:-}" ] && [ -n "${S3_BUCKET_PRIMARY:-}" ]; then
    aws s3 cp "${BACKUP_DIR}/${FILENAME}" \
        "s3://${S3_BUCKET_PRIMARY}/backups/${FILENAME}" \
        --storage-class STANDARD_IA
    echo "[$(date)] Uploaded to S3: s3://${S3_BUCKET_PRIMARY}/backups/${FILENAME}"
fi

echo "[$(date)] Backup complete"
