#!/usr/bin/env bash
# ==============================================================================
# Edunexa Home — VPS Hardening & Bootstrap Script (Ubuntu 24.04 LTS)
# Target: Hostinger KVM VPS (1 vCPU, 4 GB RAM, 50 GB Disk) — Fase 1 & Fase 2
# Referensi: architecture.md (§7.1, §7.2, ADR-008) & TASK-024
#
# Penggunaan (jalankan sebagai root / sudo):
#   sudo bash infra/scripts/vps-harden-ubuntu24.sh
# ==============================================================================
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "[ERROR] Jalankan skrip ini sebagai root atau dengan sudo." >&2
  exit 1
fi

echo "=== [1/6] Update paket & instal utilitas dasar ==="
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y ca-certificates curl gnupg ufw git cron gzip tar

echo "=== [2/6] Aktivasi Swap 2 GB (bantalan build Docker pada 1 vCPU) ==="
if swapon --show | grep -q '/swapfile'; then
  echo "[SKIP] /swapfile sudah aktif."
else
  if [[ ! -f /swapfile ]]; then
    fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
    chmod 600 /swapfile
    mkswap /swapfile
  fi
  swapon /swapfile
  if ! grep -q '^/swapfile ' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  echo "[OK] Swap 2 GB aktif dan permanen di /etc/fstab."
fi

cat <<'EOF' > /etc/sysctl.d/99-edunexa-swap.conf
vm.swappiness=10
vm.vfs_cache_pressure=50
EOF
sysctl --system >/dev/null
free -h

echo "=== [3/6] Konfigurasi Firewall UFW (hanya port 22, 80, 443) ==="
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP Caddy'
ufw allow 443/tcp comment 'HTTPS Caddy'
ufw --force enable
ufw status verbose

echo "=== [4/6] Instalasi Docker Engine & Docker Compose Plugin ==="
if ! command -v docker >/dev/null 2>&1; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu ${VERSION_CODENAME} stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update -y
  apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
  echo "[OK] Docker Engine & Compose v2 terinstal."
else
  echo "[SKIP] Docker sudah terinstal: $(docker --version)"
fi

echo "=== [5/6] Konfigurasi Docker Log Rotation (max-size: 10m, max-file: 3) ==="
mkdir -p /etc/docker
cat <<'EOF' > /etc/docker/daemon.json
{
  "dns": ["1.1.1.1", "8.8.8.8"],
  "log-driver": "json-file",
  "log-opts": {
    "max-size": "10m",
    "max-file": "3"
  }
}
EOF
systemctl restart docker
docker info --format 'Logging Driver: {{.LoggingDriver}}'

echo "=== [6/6] Pengaturan Zona Waktu Host & Direktori Backup ==="
# Set host ke Asia/Makassar (WITA, UTC+8) agar cron `0 2 * * *` tepat 02:00 WITA.
# Container MySQL & API tetap menjalankan TZ=UTC secara eksplisit di docker-compose.yml.
timedatectl set-timezone Asia/Makassar || true
mkdir -p /opt/edunexa/backups
chmod 700 /opt/edunexa/backups
systemctl enable --now cron

echo ""
echo "======================================================================"
echo "HARDENING VPS UBUNTU 24.04 SELESAI"
echo "  - Swap 2 GB   : Aktif"
echo "  - UFW         : Hanya port 22, 80, 443 terbuka"
echo "  - Docker      : $(docker --version) | $(docker compose version)"
echo "  - Log Rotate  : json-file (10m x 3)"
echo "  - Zona Waktu  : $(date '+%Y-%m-%d %H:%M:%S %Z')"
echo "======================================================================"
