#!/usr/bin/env bash
# ==============================================================================
# Edunexa Home — Skrip Restore Database MySQL & Volume edunexa_storage
#
# Penggunaan:
#   # Restore penuh ke database produksi & volume edunexa_storage:
#   bash infra/scripts/restore-edunexa.sh /opt/edunexa/backups/20261227_020000_WITA
#
#   # Uji restore aman (non-destruktif) ke database sementara tanpa menimpa produksi:
#   bash infra/scripts/restore-edunexa.sh /opt/edunexa/backups/20261227_020000_WITA --verify-only
# ==============================================================================
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Penggunaan: $0 <direktori_backup> [--verify-only]" >&2
  exit 1
fi

BACKUP_DIR="$1"
VERIFY_ONLY="${2:-}"
APP_DIR="${APP_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
COMPOSE_FILE="${COMPOSE_FILE:-${APP_DIR}/docker-compose.prod.yml}"

if [[ ! -d "${BACKUP_DIR}" ]]; then
  echo "[ERROR] Direktori backup tidak ditemukan: ${BACKUP_DIR}" >&2
  exit 1
fi

if [[ ! -f "${APP_DIR}/.env" ]]; then
  echo "[ERROR] File ${APP_DIR}/.env tidak ditemukan." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source "${APP_DIR}/.env"
set +a

COMPOSE_ARGS=()
if [[ -f "${COMPOSE_FILE}" ]]; then
  COMPOSE_ARGS=(-f "${COMPOSE_FILE}")
fi

echo "=== [1/3] Verifikasi Checksum SHA-256 ==="
if [[ -f "${BACKUP_DIR}/SHA256SUMS.txt" ]]; then
  (cd "${BACKUP_DIR}" && sha256sum -c SHA256SUMS.txt)
else
  echo "[WARN] SHA256SUMS.txt tidak ditemukan, lanjut tanpa cek checksum."
fi

SQL_GZ="$(find "${BACKUP_DIR}" -maxdepth 1 -name 'edunexa_db_*.sql.gz' | head -n 1)"
STORAGE_TGZ="$(find "${BACKUP_DIR}" -maxdepth 1 -name 'edunexa_storage_*.tar.gz' | head -n 1)"

if [[ -z "${SQL_GZ}" || -z "${STORAGE_TGZ}" ]]; then
  echo "[ERROR] Berkas .sql.gz atau .tar.gz tidak lengkap di ${BACKUP_DIR}" >&2
  exit 1
fi

if [[ "${VERIFY_ONLY}" == "--verify-only" ]]; then
  TEST_DB="edunexa_restore_verify"
  echo "=== [2/3] Uji Restore Non-Destruktif ke DB sementara (${TEST_DB}) ==="
  docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T mysql \
    sh -c "mysql -uroot -p\"\$MYSQL_ROOT_PASSWORD\" -e 'DROP DATABASE IF EXISTS ${TEST_DB}; CREATE DATABASE ${TEST_DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'"
  gzip -dc "${SQL_GZ}" | docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T mysql \
    sh -c "exec mysql -uroot -p\"\$MYSQL_ROOT_PASSWORD\" ${TEST_DB}"

  echo "=== [3/3] Verifikasi Jumlah Tabel & Isi Arsip Storage ==="
  docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T mysql \
    sh -c "mysql -uroot -p\"\$MYSQL_ROOT_PASSWORD\" -N -e 'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema=\"${TEST_DB}\"; SELECT (SELECT COUNT(*) FROM ${TEST_DB}.users) AS users, (SELECT COUNT(*) FROM ${TEST_DB}.programs) AS programs, (SELECT COUNT(*) FROM ${TEST_DB}.topics) AS topics, (SELECT COUNT(*) FROM ${TEST_DB}.questions) AS questions;'"
  tar -tzf "${STORAGE_TGZ}"
  docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T mysql \
    sh -c "mysql -uroot -p\"\$MYSQL_ROOT_PASSWORD\" -e 'DROP DATABASE IF EXISTS ${TEST_DB};'"
  echo "[OK] Uji restore non-destruktif LULUS 100% dan DB sementara telah dibersihkan."
  exit 0
fi

echo "=== [2/3] Restore MySQL ke database aktif (${MYSQL_DATABASE}) ==="
gzip -dc "${SQL_GZ}" | docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T mysql \
  sh -c 'exec mysql -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"'

echo "=== [3/3] Restore Volume Privat edunexa_storage ==="
docker compose --project-directory "${APP_DIR}" "${COMPOSE_ARGS[@]}" exec -T api \
  tar -xzf - -C /data < "${STORAGE_TGZ}"

echo "[OK] Restore produksi selesai. Disarankan cek /api/v1/health."
