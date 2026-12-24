#!/usr/bin/env bash
# For windows-dev.yml: opens Sokgi on Windows with `wsl.sh dev`, changes a file,
# and checks that Sokgi opens again and closes at the end.
set -euo pipefail

app() { tasklist.exe /FI "IMAGENAME eq Sokgi-dev.exe" /FO CSV /NH | tr -d '\r' | sed -n 's/^"Sokgi-dev.exe","\([0-9]*\)".*/\1/p'; }
fail() { echo "$1" >&2; cat dev.log >&2; exit 1; }

# Waits for a Sokgi other than $1, and puts its process number into id.
wait_for_app() {
  for _ in $(seq 180); do
    id="$(app)"
    if [ -n "$id" ] && [ "$id" != "$1" ]; then return; fi
    sleep 1
  done
  fail "Sokgi did not open"
}

./scripts/wsl.sh dev > dev.log 2>&1 &
dev=$!
wait_for_app ""
first="$id"
sleep 15 # Long enough to notice when it closes by itself.
[ "$(app)" = "$first" ] || fail "Sokgi closed by itself"
curl.exe -sf http://localhost:9245 > page.html || fail "Windows can't reach the page"

echo "// A change, to see if Sokgi opens again." >> main.go
wait_for_app "$first"
echo "Opened as process $first, and after a change as $id."
sleep 5
[ "$(app)" = "$id" ] || fail "Sokgi closed after the change"

pkill -INT -f "wails3 dev" # What Ctrl+C does.
wait "$dev" || true
[ -z "$(app)" ] || fail "Sokgi is still open"
cat dev.log
