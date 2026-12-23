# Läser fil- eller katalogrättigheter. Fail-closed vid okänt OS eller fel.
# Darwin: stat -f %Lp. Linux: stat -c %a.
# På GNU/Linux betyder stat -f filsystemsstatus och får inte användas här.
file_mode() {
  local path="$1"
  local os mode
  os="$(uname -s)" || return 1
  case "$os" in
    Darwin)
      mode="$(stat -f %Lp "$path")" || return 1
      ;;
    Linux)
      mode="$(stat -c %a "$path")" || return 1
      ;;
    *)
      return 1
      ;;
  esac
  [[ "$mode" =~ ^[0-7]{3,4}$ ]] || return 1
  printf '%s\n' "$mode"
}
