# RFC 1918. Delas av LAN-skripten.
is_private_ipv4() {
  local ip="$1"
  local a b c d
  [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
  IFS=. read -r a b c d <<<"$ip"
  (( a <= 255 && b <= 255 && c <= 255 && d <= 255 )) || return 1
  if (( a == 10 )); then return 0; fi
  if (( a == 192 && b == 168 )); then return 0; fi
  if (( a == 172 && b >= 16 && b <= 31 )); then return 0; fi
  return 1
}
