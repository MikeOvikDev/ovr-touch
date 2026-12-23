#!/usr/bin/env bash
# Skapar ett mkcert-certifikat för LAN-IP och <värdnamn>.local.
# Skriver aldrig ut nyckelinnehåll eller sökvägen till CA-nyckeln.
# Systemförtroende på Macen är avstängt som standard. Telefonerna litar på
# certifikatet när rootCA.pem är installerad på telefonen.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if ! command -v mkcert >/dev/null 2>&1; then
  echo "mkcert saknas. Installera mkcert och kör skriptet igen." >&2
  exit 1
fi

is_private_ipv4() {
  local ip="$1"
  local a b
  [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
  IFS=. read -r a b _ _ <<<"$ip"
  if (( a == 10 )); then return 0; fi
  if (( a == 192 && b == 168 )); then return 0; fi
  if (( a == 172 && b >= 16 && b <= 31 )); then return 0; fi
  return 1
}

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
if ! is_private_ipv4 "$lan_ip"; then
  echo "LAN-IP måste vara en privat adress i 10.0.0.0/8, 172.16.0.0/12 eller 192.168.0.0/16." >&2
  exit 1
fi

host_name="${OVR_LAN_HOSTNAME:-}"
if [[ -z "$host_name" ]]; then
  host_name="$(scutil --get LocalHostName 2>/dev/null || hostname -s)"
fi
host_name="${host_name%.local}"

mkdir -p certs
chmod 700 certs

# Skapar CA:n om den saknas. Skriver inte ut CAROOT, eftersom katalogen innehåller CA-nyckeln.
mkcert -CAROOT >/dev/null

if [[ "${OVR_TRUST_MAC:-}" == "1" ]]; then
  # Valfritt. Kräver lösenord till nyckelringen. Telefonerna behöver inte detta.
  install_err=""
  if ! install_err="$(mkcert -install 2>&1 >/dev/null)"; then
    echo "mkcert -install misslyckades. Macen litar inte på CA:n. Telefonerna kan ändå lita på certs/rootCA.pem." >&2
    # Visa felet utan sökvägar till nycklar.
    printf '%s\n' "$install_err" | sed -E 's#/[^[:space:]]+#-#g' >&2
    exit 1
  fi
fi

mkcert -cert-file certs/lan.pem -key-file certs/lan-key.pem \
  "$lan_ip" "${host_name}.local" localhost 127.0.0.1 >/dev/null 2>&1
chmod 600 certs/lan-key.pem
chmod 644 certs/lan.pem

# Bara den publika rotcertifikatet kopieras dit telefonerna kan hämta den.
# CA-nyckeln kopieras inte.
caroot="$(mkcert -CAROOT)"
cp "$caroot/rootCA.pem" certs/rootCA.pem
chmod 644 certs/rootCA.pem

{
  printf 'OVR_LAN_BIND=%s\n' "$lan_ip"
  printf 'OVR_LAN_IP=%s\n' "$lan_ip"
  printf 'OVR_PHONE_URL=https://%s/ovr-touch/\n' "$lan_ip"
  printf 'OVR_PHONE_URL_LOCAL=https://%s.local/ovr-touch/\n' "$host_name"
} > certs/lan.env
chmod 600 certs/lan.env

echo "Certifikatet är skapat för ${lan_ip} och ${host_name}.local."
echo "Telefonerna öppnar: https://${lan_ip}/ovr-touch/"
echo "eller: https://${host_name}.local/ovr-touch/"
echo "Macens systemförtroende ändrades inte. Sätt OVR_TRUST_MAC=1 om Macen själv ska lita på CA:n."
echo "Installera bara certs/rootCA.pem på telefonerna. Kopiera aldrig en privat nyckel."
