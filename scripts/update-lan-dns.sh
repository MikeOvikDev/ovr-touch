#!/usr/bin/env bash
# Visar vilken A-post lan.<domän> ska ha. Torrkörning är standard.
# Inga nätverksanrop görs utan både --apply och en token.
# Skriver aldrig ut token eller andra hemligheter.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
# shellcheck disable=SC1091
source "$root/scripts/lib/private-ip.sh"

apply=0
for arg in "$@"; do
  if [[ "$arg" == "--apply" ]]; then
    apply=1
  fi
done

domain="${OVR_DOMAIN:-example.invalid}"
lan_ip="${OVR_LAN_IP:-}"
if [[ -z "$lan_ip" && -f certs/lan.env ]]; then
  lan_ip="$(awk -F= '/^OVR_LAN_IP=/{print $2}' certs/lan.env)"
fi
if [[ -z "$lan_ip" ]]; then
  echo "Sätt OVR_LAN_IP till MacBookens LAN-IP." >&2
  exit 1
fi
if ! is_private_ipv4 "$lan_ip"; then
  echo "LAN-IP måste vara en privat adress i 10.0.0.0/8, 172.16.0.0/12 eller 192.168.0.0/16." >&2
  exit 1
fi

host="lan.${domain}"
url="https://${host}/ovr-touch/"
echo "A-post som ska gälla: ${host} -> ${lan_ip}"
echo "Telefonerna öppnar: ${url}"

qr_png="${TMPDIR:-/tmp}/ovr-lan-qr.png"
if command -v qrencode >/dev/null 2>&1; then
  qrencode -t ANSIUTF8 "$url" || true
  qrencode -o "$qr_png" "$url"
  echo "QR-kod sparad som ${qr_png}"
else
  echo "qrencode saknas. QR-kod skrevs inte ut. Adressen ovan räcker för att öppna sidan."
fi

if [[ "$apply" -eq 0 ]]; then
  echo "Torrkörning. Ingen DNS-post ändrades. Live-uppdatering väntar på godkännande."
  exit 0
fi

token="${OVR_DNS_TOKEN:-}"
if [[ -z "$token" ]]; then
  echo "--apply kräver OVR_DNS_TOKEN. Inget nätverksanrop gjordes." >&2
  exit 1
fi

echo "Live-uppdatering av DNS är inte aktiverad. Den väntar på Mikaels godkännande." >&2
echo "Inget nätverksanrop gjordes." >&2
exit 1
