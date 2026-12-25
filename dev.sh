#!/usr/bin/env bash
# Dawn Company — the dev table in one terminal: game server, Vite (hot reload, for
# this machine) and `vite build --watch`, which keeps dist/ following the source.
# Phones get that build from the game server: far lighter than Vite's dev pages.
# Anything of these already up (from this repo) is stood down and restarted, and
# that includes a ./run.sh or `npm start` host: they share port 8080.
# Ctrl+C stops all three.
#
# Usage: ./dev.sh [server args, e.g. --timer 0]
#   DS_PORT=8080       game server port (the phones open this one)
#   DS_VITE_PORT=5199  Vite port (the one you open)
#   DS_KIT=lowpoly     kit in the printed links (default: none, so the game's own, diorama)
set -uo pipefail
cd "$(dirname "$0")"
here=$(pwd -P)

SERVER_PORT=${DS_PORT:-8080}
VITE_PORT=${DS_VITE_PORT:-5199}
KIT=${DS_KIT-}

amber=$'\e[38;5;214m'; khaki=$'\e[38;5;180m'; moss=$'\e[38;5;108m'; slate=$'\e[38;5;109m'; rust=$'\e[38;5;131m'
dim=$'\e[2m'; off=$'\e[0m'
say()  { printf '%s%s%s  %s\n' "$dim" "$(date +%H:%M:%S)" "$off" "$*"; }
ok()   { say "${khaki}$*${off}"; }
warn() { say "${rust}$*${off}"; }
fail() { warn "$*"; exit 1; }

printf '%s' "$amber"
cat <<'BANNER'

   ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·
        D A W N   C O M P A N Y
        mist on the fields. stand to.
   ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·

BANNER
printf '%s' "$off"

command -v node >/dev/null || fail "No node on this machine. Nothing moves without it."
if [ ! -d node_modules ]; then
  say "Kit not issued. Drawing stores..."
  npm install --no-fund --no-audit >/dev/null || fail "Stores came up short. Run 'npm install' and read what it says."
fi

# ---- clear the ground: stand down whatever of ours holds a port

holders() { ss -ltnpH "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u; }
ours()    { [ "$(readlink -f "/proc/$1/cwd" 2>/dev/null)" = "$here" ]; }

clear_port() {  # port, name
  local pids pid
  pids=$(holders "$1")
  [ -z "$pids" ] && return 0
  for pid in $pids; do
    ours "$pid" || fail "Port $1 is held by something else (pid $pid: $(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null | cut -c1-80)). Pick another with DS_PORT / DS_VITE_PORT."
  done
  say "$2 already up on $1. Standing it down..."
  kill $pids 2>/dev/null
  for _ in $(seq 50); do [ -z "$(holders "$1")" ] && { ok "$2 stood down."; return 0; }; sleep 0.1; done
  kill -9 $(holders "$1") 2>/dev/null; sleep 0.3
  [ -z "$(holders "$1")" ] || fail "$2 on $1 won't stand down."
  ok "$2 stood down (the hard way)."
}

# The build watcher holds no port, so it is known by its command line. There is one dist/, so one press.
presses() {
  local pid
  for pid in $(pgrep -f '^([^ ]*/)?node node_modules/\.bin/vite build --watch'); do ours "$pid" && echo "$pid"; done
}

clear_press() {
  local pids
  pids=$(presses)
  [ -z "$pids" ] && return 0
  say "Press already running. Standing it down..."
  kill $pids 2>/dev/null
  for _ in $(seq 50); do [ -z "$(presses)" ] && { ok "Press stood down."; return 0; }; sleep 0.1; done
  kill -9 $(presses) 2>/dev/null; sleep 0.3
  [ -z "$(presses)" ] || fail "The press won't stand down."
  ok "Press stood down (the hard way)."
}

clear_port "$SERVER_PORT" "Radio"
clear_port "$VITE_PORT" "Map table"
clear_press

# ---- the three voices, tagged

tag() {  # name, colour
  local name=$1 colour=$2 line
  while IFS= read -r line; do
    line=${line%$'\r'}
    case $line in
      ''|'Players open:'|'Only if that one '*|'  http://'*|*'➜'*|*[█▄▀]*) continue ;;   # the links and QR below replace these
    esac
    line=$(sed -E 's/^[0-9]{1,2}:[0-9]{2}:[0-9]{2} [AP]M //; s/^\[vite\] //; s/^\(client\) //' <<<"$line")
    case $line in
      *rror*|*ERR*|*uncaught*|*unhandled*|*'already in use'*) line="${rust}${line}${off}" ;;
      'Match log: '*) line="${moss}new match on the books: ${line#Match log: $here/}${off}" ;;
      'page reload '*) line="${dim}fresh orders: ${line#page reload }${off}" ;;
      'hmr update '*) line="${dim}touched up: ${line#hmr update }${off}" ;;
    esac
    printf '%s%s%s  %s%-5s%s │ %s\n' "$dim" "$(date +%H:%M:%S)" "$off" "$colour" "$name" "$off" "$line"
  done
}

# Cuts the build's chatter to one line a rebuild, and errors in full, in rust.
# On the first finished build it leaves word, and clears out what earlier runs left in dist/assets.
brief() {
  local line failing=
  while IFS= read -r line; do
    line=$(sed 's/\x1b\[[0-9;]*m//g' <<<"$line")   # its own colours would cover the rust
    case $line in
      'build started'*) failing= ;;
      'built in '*)
        if [ ! -e "$mark/built" ]; then
          find dist/assets -type f ! -newer "$mark/start" -delete
          : > "$mark/built"
        fi
        line=${line#built in }
        echo "fresh prints for the phones (${line%.})" ;;
      *'Build failed'*|*'error during build'*) failing=1; echo "${rust}${line}${off}" ;;
      *) [ -n "$failing" ] && [ -n "$line" ] && echo "${rust}${line}${off}" ;;
    esac
  done
}

mark=$(mktemp -d) || fail "Nowhere to leave a note (mktemp failed)."
: > "$mark/start"

say "Radio warming up on $SERVER_PORT..."
node_modules/.bin/tsx src/server/main.ts --port "$SERVER_PORT" "$@" > >(tag radio "$khaki") 2>&1 &
spid=$!

say "Laying out the map table on $VITE_PORT..."
DS_SERVER_PORT=$SERVER_PORT node_modules/.bin/vite --port "$VITE_PORT" --strictPort --clearScreen false \
  > >(tag map "$moss") 2>&1 &
vpid=$!

# Old files stay until the new ones are written (--emptyOutDir false), so a phone never finds the page missing.
say "Inking the press for the phones..."
node_modules/.bin/vite build --watch --emptyOutDir false --clearScreen false \
  > >(brief | tag press "$slate") 2>&1 &
bpid=$!

stop() {
  trap - INT TERM EXIT
  echo
  say "Striking camp..."
  kill "$spid" "$vpid" "$bpid" 2>/dev/null
  wait "$spid" "$vpid" "$bpid" 2>/dev/null
  rm -rf "$mark"
  ok "Fires out. Gone before the light."
  exit 0
}
trap stop INT TERM EXIT

# ---- wait for all three, then hand out the links

alive() { kill -0 "$spid" 2>/dev/null && kill -0 "$vpid" 2>/dev/null && kill -0 "$bpid" 2>/dev/null; }
ready() { [ -n "$(holders "$SERVER_PORT")" ] && [ -n "$(holders "$VITE_PORT")" ] && [ -e "$mark/built" ]; }

# No time limit: if the first build fails, the links follow the fix.
until ready || ! alive; do sleep 0.1; done
if ready; then
  q=${KIT:+?kit=$KIT}
  lan=$(hostname -I 2>/dev/null | awk '{print $1}')
  echo
  ok "Stand to. The table is set."
  say "  this machine  ${amber}http://localhost:$VITE_PORT/$q${off}"
  say "  all seats     ${amber}http://localhost:$VITE_PORT/dev.html$q${off}"
  if [ -n "$lan" ]; then
    say "  phones        ${amber}http://$lan:$SERVER_PORT/$q${off}"
    say "${dim}                after a change, reload the phone by hand for the new build${off}"
    node -e "require('qrcode-terminal').generate(process.argv[1], { small: true })" "http://$lan:$SERVER_PORT/$q" 2>/dev/null
  fi
  say "${dim}Ctrl+C strikes camp.${off}"
  echo
fi

wait -n "$spid" "$vpid" "$bpid"
kill -0 "$spid" 2>/dev/null || warn "The radio's gone quiet (server stopped)."
kill -0 "$vpid" 2>/dev/null || warn "The map table's gone over (Vite stopped)."
kill -0 "$bpid" 2>/dev/null || warn "The press has jammed (build watcher stopped)."
