#!/usr/bin/env bash
# Skapar ett mkcert-certifikat för LAN-IP och <värdnamn>.local.
# Skriver aldrig ut nyckelinnehåll eller sökvägen till CA-nyckeln.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if ! command -v mkcert >/dev/null 2>&1; then
  echo "mkcert saknas. Installera mkcert och kör skriptet igen." >&2
  exit 1
fi

lan_ip="${OVR_LAN_IP:-}"
if [[ -z "$lan_ip" ]]; then
  lan_ip="$(ipconfig getifaddr en0 2>/dev/null || true)"
fi
if [[ -z "$lan_ip" ]]; then
  lan_ip="$(ipconfig getifaddr en1 2>/dev/null || true)"
fi
if [[ -z "$lan_ip" ]]; then
  lan_ip="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
fi
if [[ -z "$lan_ip" ]]; then
  echo "Hittade ingen LAN-IP. Sätt OVR_LAN_IP och kör igen." >&2
  exit 1
fi

host_name="${OVR_LAN_HOSTNAME:-}"
if [[ -z "$host_name" ]]; then
  host_name="$(scutil --get LocalHostName 2>/dev/null || hostname -s)"
fi
host_name="${host_name%.local}"

mkdir -p certs
chmod 700 certs

# Installerar den lokala CA:n i MacBookens förtroendelager. Nyckeln lämnar inte datorn.
mkcert -install >/dev/null 2>&1

mkcert -cert-file certs/lan.pem -key-file certs/lan-key.pem \
  "$lan_ip" "${host_name}.local" localhost 127.0.0.1 >/dev/null 2>&1
chmod 600 certs/lan-key.pem
chmod 644 certs/lan.pem

# Bara den publika rotcertifikatet kopieras dit telefonerna kan hämta den.
# CA-nyckeln kopieras inte.
caroot="$(mkcert -CAROOT)"
cp "$caroot/rootCA.pem" certs/rootCA.pem
chmod 644 certs/rootCA.pem

hosts="https://${lan_ip}:443, https://${host_name}.local:443, https://localhost:443"
{
  printf 'OVR_LAN_BIND=%s\n' "$lan_ip"
  printf 'OVR_LAN_IP=%s\n' "$lan_ip"
  printf 'OVR_TLS_HOSTS="%s"\n' "$hosts"
  printf 'OVR_PHONE_URL=https://%s/ovr-touch/\n' "$lan_ip"
  printf 'OVR_PHONE_URL_LOCAL=https://%s.local/ovr-touch/\n' "$host_name"
} > certs/lan.env
chmod 600 certs/lan.env

echo "Certifikatet är skapat för ${lan_ip} och ${host_name}.local."
echo "Telefonerna öppnar: https://${lan_ip}/ovr-touch/"
echo "eller: https://${host_name}.local/ovr-touch/"
echo "Installera bara certs/rootCA.pem på telefonerna. Kopiera aldrig en privat nyckel."
