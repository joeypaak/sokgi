#!/bin/bash
# Set up a fresh rented Mac and start the full benchmark in the background.
#
# Run from the unpacked repository: scripts/bench/remote.sh
# It asks for your password once (to install Apple's Command Line Tools if
# missing), builds the benchmark, runs a 3-clip smoke test, then starts the
# full run detached from SSH. Check on it with scripts/bench/status.sh.
set -euo pipefail

cd "$(dirname "$0")/../.."
REPO=$(pwd)
CACHE="${SOKGI_BENCH_CACHE:-$HOME/Library/Caches/sokgi-bench}"
mkdir -p "$CACHE/logs"
export PATH="$HOME/.cargo/bin:$HOME/.local/bin:$PATH"

step() { printf '\n==> %s\n' "$*"; }

if pgrep -f 'bench/(run|fetch_models|score)\.py' >/dev/null; then
  echo "A benchmark is already running; see scripts/bench/status.sh" >&2
  exit 1
fi

step "Command Line Tools"
if ! xcode-select -p >/dev/null 2>&1; then
  # Headless install: this marker makes softwareupdate list the CLT package.
  sudo touch /tmp/.com.apple.dt.CommandLineTools.installondemand.in-progress
  label=$(softwareupdate -l 2>/dev/null | sed -n 's/^\* Label: \(Command Line Tools.*\)$/\1/p' | sort -V | tail -1)
  [ -n "$label" ] || { echo "No Command Line Tools package offered by softwareupdate" >&2; exit 1; }
  sudo softwareupdate -i "$label" --verbose
  sudo rm -f /tmp/.com.apple.dt.CommandLineTools.installondemand.in-progress
fi
xcode-select -p

step "Rust"
command -v cargo >/dev/null || curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
cargo --version

step "uv and CMake"
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | sh
command -v cmake >/dev/null || uv tool install cmake
uv --version && cmake --version | head -1

step "Build"
cargo build --release --locked --example asr_bench -p sokgi-core

PY=(uv run -q --no-project --python 3.12)

step "Datasets (~1.4 GB)"
"${PY[@]}" --with 'pyarrow>=17' -- python -I scripts/bench/prepare.py

step "Smoke test (3 clips per dataset, Nano Q8_0)"
"${PY[@]}" -- python -I scripts/bench/run.py --limit 3 --live-runs 2 --only cohere-transcribe-2-nano:Q8_0
"${PY[@]}" --with 'jiwer>=3.0' --with 'whisper-normalizer>=0.0.10' -- \
  python -I scripts/bench/score.py "$CACHE/results/limit-3" | tail -3

if [ "${1:-}" = "--setup-only" ]; then
  echo "Setup verified; not starting the full run (--setup-only)."
  exit 0
fi

step "Starting the full run in the background"
# caffeinate -s keeps the Mac awake on AC power; nohup survives SSH logout.
nohup caffeinate -s /bin/bash -c "
  cd '$REPO'
  ${PY[*]} -- python -I scripts/bench/fetch_models.py &&
  ${PY[*]} -- python -I scripts/bench/run.py &&
  ${PY[*]} --with 'jiwer>=3.0' --with 'whisper-normalizer>=0.0.10' -- python -I scripts/bench/score.py &&
  tar -czf '$HOME/sokgi-bench-results.tar.gz' -C '$CACHE/results' full &&
  echo BENCHMARK-COMPLETE
" >"$CACHE/logs/run.log" 2>&1 &

echo "Started. You can log out now."
echo "Check progress with: $REPO/scripts/bench/status.sh"
