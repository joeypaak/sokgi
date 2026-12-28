#!/usr/bin/env bash
# Works on Sokgi from WSL (Linux inside Windows), and opens it as a normal Windows
# app. Everything is built in WSL, the same way as on a Mac:
#
#   ./scripts/wsl.sh setup   once: installs the tools and builds the speech engine
#   ./scripts/wsl.sh dev     opens Sokgi, and reloads it when the code changes
#   ./scripts/wsl.sh test    runs the Go tests on Windows
set -euo pipefail
cd "$(dirname "$0")/.."

# The compiler and Wails read these: build for Windows, with MinGW-w64.
export GOOS=windows GOARCH=amd64 CGO_ENABLED=1
export CC=x86_64-w64-mingw32-gcc CXX=x86_64-w64-mingw32-g++

# Bun and Wails are in the home folder. This finds them in any terminal.
use_tools() {
  PATH="$HOME/.bun/bin:$PATH"
  if command -v go >/dev/null; then PATH="$(go env GOPATH)/bin:$PATH"; fi
}
use_tools

setup() {
  if ! grep -qs "^ID=ubuntu$" /etc/os-release || dpkg --compare-versions "$(. /etc/os-release; echo "$VERSION_ID")" lt 26.04; then
    echo "This needs Ubuntu 26.04 or later: the tools in older versions are too old." >&2
    exit 1
  fi
  sudo apt-get update
  sudo apt-get install -y golang-go g++ cmake ninja-build g++-mingw-w64-x86-64 glslc libvulkan-dev spirv-headers curl unzip rustup libdigest-sha-perl
  rustup default stable
  rustup target add x86_64-pc-windows-gnu
  if ! command -v bun >/dev/null; then # APT doesn't have it.
    curl -fsSL https://bun.sh/install | bash -s "bun-v1.4.5"
  fi
  use_tools
  # Wails itself runs here, in Linux.
  env -u GOOS -u GOARCH -u CC -u CXX CGO_ENABLED=0 go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
  ./scripts/build-native.sh
  echo "Ready. Run: ./scripts/wsl.sh dev"
}

# Windows loads programs best from its own disk, so they are copied there first.
windows_folder() {
  # shellcheck disable=SC2016 # $env is for PowerShell.
  wslpath "$(powershell.exe -NoProfile -Command \
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8; $env:LOCALAPPDATA + "\sokgi-dev"' | tr -d '\r')"
}

# Ending a Windows app from WSL isn't reliable, so Windows does it. The app has a
# name of its own here: this must never end the installed Sokgi.
stop_app() { taskkill.exe /F /IM Sokgi-dev.exe >/dev/null 2>&1 || true; }

dev() {
  if tasklist.exe /FI "IMAGENAME eq Sokgi.exe" 2>/dev/null | grep -q "Sokgi.exe"; then
    echo "The installed Sokgi is open, and only one can run. Quit it first, also in the tray." >&2
    exit 1
  fi
  trap stop_app EXIT
  wails3 dev -config ./build/config.yml
}

# `wails3 dev` calls this after each build.
run() {
  local folder
  folder="$(windows_folder)"
  stop_app
  mkdir -p "$folder"
  cp -u native/windows-amd64/bin/tinyasr.exe native/windows-amd64/bin/*.dll "$folder/"
  for _ in 1 2 3 4 5; do # Windows needs a moment to let go of a file it just ran.
    if cp bin/Sokgi.exe "$folder/Sokgi-dev.exe" 2>/dev/null; then break; fi
    sleep 1
  done
  cmp -s bin/Sokgi.exe "$folder/Sokgi-dev.exe" || { echo "Can't replace $folder/Sokgi-dev.exe" >&2; exit 1; }

  trap stop_app EXIT
  trap 'exit 130' HUP INT TERM
  export WSLENV="FRONTEND_DEVSERVER_URL/w:WAILS_VITE_PORT/w:${WSLENV:-}" # Windows only gets variables listed here.
  "$folder/Sokgi-dev.exe" & # In the background, so that the traps work while it runs.
  wait $!
}

run_tests() {
  local folder failed=0
  wails3 task windows:test
  folder="$(windows_folder)/tests"
  mkdir -p "$folder"
  cp bin/tests/* "$folder/"
  cd "$folder"
  for file in *.test.exe; do
    echo "== $file"
    "./$file" -test.timeout=5m || failed=1
  done
  return $failed
}

case "${1:-}" in
  setup) setup ;;
  dev) dev ;;
  run) run ;;
  test) run_tests ;;
  *) sed -n '2,7s/^# \{0,1\}//p' "$0"; exit 1 ;;
esac
