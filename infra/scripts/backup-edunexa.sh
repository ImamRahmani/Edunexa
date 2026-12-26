#!/usr/bin/env bash
# ==============================================================================
# Edunexa Home — Skrip Backup Otomatis (Jadwal Cron: 02:00 WITA)
# Mencakup:
#   1. Dump konsisten MySQL 8.0 (`mysqldump --single-transaction`) -> `.sql.gz`
#   2. Arsip privat volume `edunexa_storage` (/pdfs & /images) -> `.tar.gz`
#   3. Checksum SHA-256 untuk verifikasi integritas sebelum restore
#   4. Retensi otomatis 14 hari (menghapus arsip > 14 hari)
#
# Contoh cron (host TZ=Asia/Makassar):
#   - Bulanan (tanggal 1 setiap bulan pukul 02:00 WITA, retensi 90 hari / ~3 bulan):
#     0 2 1 * * APP_DIR=/opt/edunexa/app RETENTION_DAYS=90 /opt/edunexa/app/infra/scripts/backup-edunexa.sh >> /var/log/edunexa-backup.log 2>&1
#   - Harian (pukul 02:00 WITA, retensi 14 hari):
#     0 2 * * * APP_DIR=/opt/edunexa/app RETENTION_DAYS=14 /opt/edunexa/app/infra/scripts/backup-edunexa.sh >> /var/log/edunexa-backup.log 2>&1
# ==============================================================================
set -euo pipefail

APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
BACKUP_ROOT="${BACKUP_ROOT:-/opt/edunexa/backups}"
COMPOSE_FILE="${COMPOSE_FILE:-${APP_DIR}/docker-compose.prod.yml}"
RETENTION_DAYS="${RETENTION_DAYS:-90}"
TIMESTAMP="$(TZ='Asia/Makassar' date '+%Y%m%d_%H%M%S_WITA')"
RUN_DIR="${BACKUP_ROOT}/${TIMESTAMP}"

if [[ ! -f "${APP_DIR}/.env" ]]; then
  echo "[ERROR] File ${APP_DIR}/.env tidak ditemukan." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source "${APP_DIR}/.env"
set +a

mkdir -p "${RUN_DIR}"
chmod 700 "${BACKUP_ROOT}" "${RUN_DIR}"

COMPOSE_ARGS=()
if [[ -f "${COMPOSE_FILE}" ]]; then
  COMPOSE_ARGS=(-f "${COMPOSE_FILE}")
fi

echo "[$(date -u '+%Y-%m-%dT%H:%M:%SZ')] Memulai backup Edunexa Home -> ${RUN_DIR}"

# 1. Dump MySQL 8.0 secara konsisten tanpa mengunci tabel InnoDB (--no-tablespaces wajib untuk user non-root MySQL 8.0)
SQL_GZ="${RUN_DIR}/edunexa_db_${TIMESTAMP}.sql.gz"
docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T mysql \
  sh -c 'exec mysqldump --single-transaction --no-tablespaces --quick --routines --triggers --hex-blob -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' \
  | gzip -9 > "${SQL_GZ}"

if [[ ! -s "${SQL_GZ}" ]]; then
  echo "[ERROR] Hasil dump MySQL kosong: ${SQL_GZ}" >&2
  exit 1
fi

# 2. Arsipkan isi volume privat edunexa_storage (/pdfs & /images) dari container api
STORAGE_TGZ="${RUN_DIR}/edunexa_storage_${TIMESTAMP}.tar.gz"
docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T api \
  tar -czf - -C /data edunexa_storage > "${STORAGE_TGZ}"

if [[ ! -s "${STORAGE_TGZ}" ]]; then
  echo "[ERROR] Hasil arsip edunexa_storage kosong: ${STORAGE_TGZ}" >&2
  exit 1
fi

# 3. Buat checksum SHA-256 untuk validasi integritas
(
  cd "${RUN_DIR}"
  sha256sum "$(basename "${SQL_GZ}")" "$(basename "${STORAGE_TGZ}")" > SHA256SUMS.txt
)

# 4. Retensi 14 hari: hapus folder backup yang lebih tua dari RETENTION_DAYS
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime +"${RETENTION_DAYS}" -exec rm -rf {} +

echo "[OK] Backup selesai:"
ls -lh "${RUN_DIR}"
