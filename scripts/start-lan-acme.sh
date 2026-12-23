#!/usr/bin/env bash
# Startar LAN-läget med publikt ACME-certifikat. Loggar inga hemligheter.
# Standardläget med mkcert är scripts/start-lan-test.sh.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

env_file="certs/acme.env"
if [[ ! -f "$env_file" ]]; then
  echo "certs/acme.env saknas. Kopiera certs/acme.env.example och sätt chmod 600." >&2
  exit 1
fi

# shellcheck disable=SC1091
source "$root/scripts/lib/file-mode.sh"
if ! mode="$(file_mode "$env_file")"; then
  echo "Kunde inte läsa rättigheterna för certs/acme.env. Start vägras." >&2
  exit 1
fi
if [[ "$mode" != "600" ]]; then
  echo "certs/acme.env måste ha chmod 600." >&2
  exit 1
fi

if grep -q 'CHANGE_ME' "$env_file"; then
  echo "certs/acme.env innehåller fortfarande CHANGE_ME. Start vägras." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source "$env_file"
set +a

if [[ "${OVR_DNS_PROVIDER:-}" != "glesys" && "${OVR_DNS_PROVIDER:-}" != "inwx" ]]; then
  echo "OVR_DNS_PROVIDER måste vara glesys eller inwx." >&2
  exit 1
fi

if [[ ! -f certs/lan.env ]]; then
  echo "certs/lan.env saknas. Kör scripts/prepare-lan-tls.sh först så att LAN-IP finns." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source certs/lan.env
set +a

export OVR_HOST_DATA_DIR="${OVR_HOST_DATA_DIR:-$HOME/ovr-touch-hub-data}"
mkdir -p "$OVR_HOST_DATA_DIR"

acme_root="$OVR_HOST_DATA_DIR/caddy-acme"
acme_data="$acme_root/data"
acme_config="$acme_root/config"

for dir in "$acme_root" "$acme_data" "$acme_config"; do
  if [[ -d "$dir" ]]; then
    if ! mode="$(file_mode "$dir")"; then
      echo "Kunde inte läsa rättigheterna för ACME-katalogen. Start vägras." >&2
      exit 1
    fi
    if (( (8#$mode & 8#077) != 0 )); then
      echo "ACME-katalogen har bredare rättigheter än chmod 700. Start vägras." >&2
      exit 1
    fi
  fi
done

mkdir -p "$acme_data" "$acme_config"
chmod 700 "$acme_root" "$acme_data" "$acme_config"

for dir in "$acme_root" "$acme_data" "$acme_config"; do
  if ! mode="$(file_mode "$dir")"; then
    echo "Kunde inte läsa rättigheterna för ACME-katalogen. Start vägras." >&2
    exit 1
  fi
  if [[ "$mode" != "700" ]]; then
    echo "ACME-katalogen måste ha chmod 700. Start vägras." >&2
    exit 1
  fi
done

if [[ ! -d dist ]]; then
  echo "Bygget saknas. Kör npm run build först." >&2
  exit 1
fi

if [[ "$OVR_DNS_PROVIDER" == "inwx" ]]; then
  export OVR_CADDYFILE=/etc/caddy/Caddyfile.acme.inwx
else
  export OVR_CADDYFILE=/etc/caddy/Caddyfile.acme
fi

docker compose --env-file certs/lan.env --env-file certs/acme.env --profile lan-acme up --build -d
echo "ACME-läget är startat. Telefonerna öppnar https://${OVR_LAN_HOST}/ovr-touch/"
echo "Det här steget kräver en riktig domän och ett Actalis-konto och väntar på godkännande."
