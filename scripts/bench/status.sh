#!/bin/bash
# Show benchmark progress: finished runs out of 13, and the latest log lines.
CACHE="${SOKGI_BENCH_CACHE:-$HOME/Library/Caches/sokgi-bench}"
LOG="$CACHE/logs/run.log"
done_runs=$(ls "$CACHE"/results/full/*/meta.json 2>/dev/null | wc -l | tr -d ' ')
total=$(grep -c '"quant"' "$(dirname "$0")/models.json")

if grep -q BENCHMARK-COMPLETE "$LOG" 2>/dev/null; then
  echo "COMPLETE: $done_runs/$total runs. Results: $HOME/sokgi-bench-results.tar.gz"
elif pgrep -f 'bench/(run|fetch_models|score)\.py' >/dev/null; then
  echo "RUNNING: $done_runs/$total runs finished"
else
  echo "STOPPED before finishing: $done_runs/$total runs. Re-run scripts/bench/remote.sh to resume."
fi
echo "--- last log lines ---"
tail -n 5 "$LOG" 2>/dev/null
