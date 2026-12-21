# /// script
# requires-python = ">=3.11"
# ///
"""Run asr_bench for every model and quant in models.json.

Usage: run.py [--limit N] [--only MODEL_ID[:QUANT] ...] [--live-runs 30]

Results land in RESULTS/<model>-<quant>/. A finished run is skipped, so the
script can be interrupted and restarted. --limit writes a separate results
tree (RESULTS/limit-N) for smoke tests.
"""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # works under python -I

from common import DATA, MODELS, RESULTS, fetch, load_json

REPO = Path(__file__).resolve().parents[2]
BIN = REPO / "target/release/examples/asr_bench"
FILE_DATASETS = ["fleurs-ko", "zeroth-ko", "fleurs-en", "librispeech-clean", "librispeech-other"]
LIVE_DATASETS = {"ko": "fleurs-ko", "en": "fleurs-en"}


def manifest(name, limit, results):
    src = DATA / name / "manifest.jsonl"
    if not src.exists():
        raise SystemExit(f"{name} is not prepared; run prepare.py first")
    if not limit:
        return src
    dest = results / "manifests" / f"{name}.jsonl"
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text("".join(src.read_text().splitlines(keepends=True)[:limit]))
    return dest


def timed(cmd, log):
    """Run under /usr/bin/time -l; return (peak footprint, max resident) in bytes.

    The footprint excludes memory-mapped model weights; resident size includes them.
    """
    with open(log, "w") as err:
        proc = subprocess.run(["/usr/bin/time", "-l", *cmd], stderr=err)
    text = Path(log).read_text()
    if proc.returncode != 0:
        raise SystemExit(f"{' '.join(cmd)} failed; see {log}")
    def grab(label):
        found = re.search(r"(\d+)\s+" + label, text)
        return int(found.group(1)) if found else None

    return grab("peak memory footprint"), grab("maximum resident set size")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--only", nargs="*", default=[])
    ap.add_argument("--live-runs", type=int, default=30)
    args = ap.parse_args()

    if not BIN.exists():
        raise SystemExit("build first: cargo build --release --example asr_bench -p sokgi-core")
    spec = load_json("models.json")
    vad = spec["vad"]
    vad_path = fetch(vad["url"], MODELS / vad["file"], vad["size"], vad["sha256"])
    root = RESULTS / (f"limit-{args.limit}" if args.limit else "full")

    for m in spec["models"]:
        key = f"{m['model_id']}:{m['quant']}"
        if args.only and m["model_id"] not in args.only and key not in args.only:
            continue
        out = root / f"{m['model_id']}-{m['quant']}"
        meta_path = out / "meta.json"
        if meta_path.exists():
            print(f"{key}: done, skipping", file=sys.stderr)
            continue
        out.mkdir(parents=True, exist_ok=True)
        model_path = fetch(m["url"], MODELS / m["file"], m["size"], m["sha256"])
        base = [str(BIN), None, "--model-id", m["model_id"], "--model", str(model_path)]

        print(f"{key}: files", file=sys.stderr)
        cmd = base.copy()
        cmd[1] = "files"
        cmd += ["--vad", str(vad_path), "--out", str(out / "files.jsonl")]
        for name in FILE_DATASETS:
            cmd += ["--manifest", str(manifest(name, args.limit, root))]
        meta = {"model_id": m["model_id"], "quant": m["quant"], "size": m["size"]}
        meta["files_peak_bytes"], meta["files_rss_bytes"] = timed(cmd, out / "files.log")

        for lang, name in LIVE_DATASETS.items():
            print(f"{key}: live {lang}", file=sys.stderr)
            cmd = base.copy()
            cmd[1] = "live"
            cmd += [
                "--manifest", str(DATA / name / "manifest.jsonl"),
                "--out", str(out / f"live-{lang}.jsonl"),
                "--seconds", "18",
                "--runs", str(args.live_runs),
            ]
            meta[f"live_{lang}_peak_bytes"], meta[f"live_{lang}_rss_bytes"] = timed(
                cmd, out / f"live-{lang}.log"
            )

        meta_path.write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    main()
