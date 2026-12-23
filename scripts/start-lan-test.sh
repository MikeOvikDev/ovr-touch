#!/usr/bin/env bash
# Startar hubben på localhost och Caddy mot LAN-IP:t.
# Loggar inga nycklar.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if [[ ! -f certs/lan.env || ! -f certs/lan.pem || ! -f certs/lan-key.pem ]]; then
  echo "Certifikat saknas. Kör scripts/prepare-lan-tls.sh först." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source certs/lan.env
set +a

if [[ ! -d dist ]]; then
  echo "Bygget saknas. Kör npm run build först." >&2
  exit 1
fi

export OVR_HOST_DATA_DIR="${OVR_HOST_DATA_DIR:-$HOME/ovr-touch-hub-data}"
mkdir -p "$OVR_HOST_DATA_DIR"

docker compose --env-file certs/lan.env up --build -d hub
docker compose --env-file certs/lan.env --profile lan up -d caddy

for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  if curl -fsS --max-time 2 http://127.0.0.1:8787/api/health >/dev/null \
    && curl -fsS --max-time 2 --cacert certs/rootCA.pem "https://${OVR_LAN_IP}/api/health" >/dev/null; then
    break
  fi
  sleep 1
done
curl -fsS --max-time 2 http://127.0.0.1:8787/api/health >/dev/null
curl -fsS --max-time 2 --cacert certs/rootCA.pem "https://${OVR_LAN_IP}/api/health" >/dev/null

echo "Hubben lyssnar bara lokalt. Telefonerna öppnar: ${OVR_PHONE_URL}"
echo "Namnet ${OVR_PHONE_URL_LOCAL} fungerar om telefonen slår upp .local."
