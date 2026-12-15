#!/usr/bin/env bash
# Local (non-Docker) runner for a phone used as an IP camera on the same Wi-Fi.
# Works on macOS and Linux. For the full stack, prefer `docker compose up` from
# the repo root (see README).
#
# Required:  VISION_SHARED_SECRET   (same value as in the web app's .env.local)
# Optional:  CAM_IP, CAM_PORT (8081), CAM_USER / CAM_PASS, CAM_PATH (/video),
#            ROTATION, ALLOWED_ORIGINS
set -euo pipefail
cd "$(dirname "$0")"

if [ -z "${VISION_SHARED_SECRET:-}" ] && [ "${VISION_AUTH_DISABLED:-0}" != "1" ]; then
  echo "Set VISION_SHARED_SECRET (same value as the web app). Generate one: openssl rand -hex 32"
  exit 1
fi

[ -f .venv/bin/activate ] && source .venv/bin/activate

CAM_PORT=${CAM_PORT:-8081}
CAM_PATH=${CAM_PATH:-/video}

local_ip() {
  if command -v ipconfig >/dev/null 2>&1; then
    ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true
  else
    hostname -I 2>/dev/null | awk '{print $1}'
  fi
}

port_open() {
  if nc -h 2>&1 | grep -q -- "-G"; then nc -z -G 1 "$1" "$2" 2>/dev/null   # BSD/macOS nc
  else nc -z -w 1 "$1" "$2" 2>/dev/null; fi                               # GNU/Linux nc
}

if [ -z "${CAM_IP:-}" ]; then
  MY_IP=$(local_ip)
  if [ -z "$MY_IP" ]; then
    echo "Not connected to a network. Set CAM_IP=<ip shown in the camera app> by hand."
    exit 1
  fi
  PREFIX=${MY_IP%.*}
  echo "This machine is $MY_IP - looking for an IP camera on $PREFIX.x:$CAM_PORT ..."
  FOUND=$(for i in $(seq 1 254); do
    [ "$PREFIX.$i" = "$MY_IP" ] && continue
    (port_open "$PREFIX.$i" "$CAM_PORT" && echo "$PREFIX.$i") &
  done; wait)
  CAM_IP=$(echo "$FOUND" | head -1)
fi

if [ -z "${CAM_IP:-}" ]; then
  echo "Camera not found. Check the phone is on the same Wi-Fi, the camera app's server is on"
  echo "and the screen is unlocked - or set it by hand: CAM_IP=<ip> ./start.sh"
  exit 1
fi

CREDS=""
if [ -n "${CAM_USER:-}" ]; then CREDS="${CAM_USER}:${CAM_PASS:-}@"; fi
echo "Camera found at $CAM_IP"

export ROTATION=${ROTATION:-270}
export CAMERAS="cam1=http://${CREDS}${CAM_IP}:${CAM_PORT}${CAM_PATH}"
export ALLOWED_ORIGINS=${ALLOWED_ORIGINS:-http://localhost:3000}
exec uvicorn app:app --host 0.0.0.0 --port 8000
