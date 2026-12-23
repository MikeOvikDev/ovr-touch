# RFC 1918. Delas av LAN-skripten.
# Varje oktett läses med bas 10 och får vara högst 255.
# Ledande nollor stoppas, så 010.0.0.1 och 10.999.0.1 godtas inte.
is_private_ipv4() {
  local ip="$1"
  local a b c d octet
  [[ "$ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]] || return 1
  IFS=. read -r a b c d <<<"$ip"
  for octet in "$a" "$b" "$c" "$d"; do
    [[ "$octet" =~ ^(0|[1-9][0-9]{0,2})$ ]] || return 1
    (( 10#$octet <= 255 )) || return 1
  done
  a=$((10#$a))
  b=$((10#$b))
  c=$((10#$c))
  d=$((10#$d))
  if (( a == 10 )); then return 0; fi
  if (( a == 192 && b == 168 )); then return 0; fi
  if (( a == 172 && b >= 16 && b <= 31 )); then return 0; fi
  return 1
}
