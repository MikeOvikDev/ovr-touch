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

echo "Hubben lyssnar bara lokalt. Telefonerna öppnar: ${OVR_PHONE_URL}"
echo "Namnet ${OVR_PHONE_URL_LOCAL} fungerar om telefonen slår upp .local."
