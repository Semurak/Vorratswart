#!/usr/bin/env bash
# Daily MariaDB dump with retention. Runs once at start, then every day at BACKUP_HOUR.
set -euo pipefail

: "${DB_HOST:?}" "${DB_NAME:?}" "${DB_ROOT_PASSWORD:?}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
HOUR="${BACKUP_HOUR:-3}"

backup() {
  local file="/backups/${DB_NAME}-$(date +%Y-%m-%d_%H%M).sql.gz"
  echo "[backup] writing ${file}"
  MYSQL_PWD="${DB_ROOT_PASSWORD}" mariadb-dump \
    --host="${DB_HOST}" --user=root \
    --single-transaction --routines --triggers --default-character-set=utf8mb4 \
    "${DB_NAME}" | gzip > "${file}.tmp"
  mv "${file}.tmp" "${file}"
  find /backups -name "${DB_NAME}-*.sql.gz" -mtime +"${RETENTION_DAYS}" -print -delete
}

seconds_until_next_run() {
  local now next
  now=$(date +%s)
  next=$(date -d "today ${HOUR}:00" +%s)
  if (( next <= now )); then next=$(date -d "tomorrow ${HOUR}:00" +%s); fi
  echo $(( next - now ))
}

mkdir -p /backups
backup
while true; do
  sleep "$(seconds_until_next_run)"
  backup || echo "[backup] failed, retrying at the next run" >&2
done
