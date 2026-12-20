# /// script
# requires-python = ">=3.11"
# dependencies = ["jiwer>=3.0", "whisper-normalizer>=0.0.10"]
# ///
"""Score run.py results: English WER, Korean CER, speed and memory.

Usage: score.py [RESULTS_TREE]   (default: RESULTS/full)
Writes report.md and report.json into the results tree.

English: Whisper EnglishTextNormalizer on reference and hypothesis, then WER.
Korean: NFKC, lowercase, drop punctuation, symbols and all whitespace, then CER.
Errors are corpus-level (total edits / total reference units) with a 95%
bootstrap interval over clips.
"""

import json
import random
import unicodedata
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))  # works under python -I

import jiwer
from whisper_normalizer.english import EnglishTextNormalizer

from common import DATA, RESULTS, load_json

DATASETS = ["fleurs-ko", "zeroth-ko", "fleurs-en", "librispeech-clean", "librispeech-other"]
english = EnglishTextNormalizer()


def korean(text):
    text = unicodedata.normalize("NFKC", text).lower()
    return "".join(
        ch for ch in text
        if not ch.isspace() and unicodedata.category(ch)[0] not in "PS"
    )


def errors(language, ref, hyp):
    """Return (edits, reference units) for one clip."""
    if language == "ko":
        ref, hyp = korean(ref), korean(hyp)
        if not ref:
            return None
        if not hyp:
            return len(ref), len(ref)
        out = jiwer.process_characters(ref, hyp)
        return out.substitutions + out.deletions + out.insertions, len(ref)
    ref, hyp = english(ref).strip(), english(hyp).strip()
    if not ref:
        return None
    if not hyp:
        return len(ref.split()), len(ref.split())
    out = jiwer.process_words(ref, hyp)
    return out.substitutions + out.deletions + out.insertions, len(ref.split())


def corpus_rate(pairs, rounds=1000, seed=7):
    total_e = sum(e for e, _ in pairs)
    total_n = sum(n for _, n in pairs)
    rng = random.Random(seed)
    samples = []
    for _ in range(rounds):
        pick = [pairs[rng.randrange(len(pairs))] for _ in pairs]
        samples.append(sum(e for e, _ in pick) / max(1, sum(n for _, n in pick)))
    samples.sort()
    return {
        "rate": 100 * total_e / max(1, total_n),
        "ci_low": 100 * samples[int(0.025 * rounds)],
        "ci_high": 100 * samples[int(0.975 * rounds) - 1],
        "clips": len(pairs),
    }


def percentile(values, p):
    ordered = sorted(values)
    k = (len(ordered) - 1) * p
    lo, hi = int(k), min(int(k) + 1, len(ordered) - 1)
    return ordered[lo] + (ordered[hi] - ordered[lo]) * (k - lo)


def read_jsonl(path):
    return [json.loads(l) for l in Path(path).read_text().splitlines() if l.strip()]


def score_run(run_dir, refs):
    meta = json.loads((run_dir / "meta.json").read_text())
    rows = read_jsonl(run_dir / "files.jsonl")
    summary = rows[-1]
    clips = rows[:-1]
    result = {**meta, "failed": sum(1 for c in clips if c["error"]), "datasets": {}}
    by_dataset = {}
    for clip in clips:
        ref = refs.get(clip["id"])
        if ref is None:
            continue
        scored = errors(ref["language"], ref["ref"], clip["hyp"])
        if scored:
            by_dataset.setdefault(clip["dataset"], []).append(scored)
    for name, pairs in by_dataset.items():
        result["datasets"][name] = corpus_rate(pairs)
    result["rtfx"] = summary["rtfx"]
    result["load_sec"] = summary["backend_load_sec"]
    result["gpu_loaded_bytes"] = summary.get("gpu_loaded_bytes")
    result["gpu_peak_bytes"] = summary.get("gpu_peak_bytes")
    for lang in ("ko", "en"):
        live = run_dir / f"live-{lang}.jsonl"
        if live.exists():
            drafts = read_jsonl(live)[-1]["draft_ms"]
            result[f"draft_{lang}_p50_ms"] = percentile(drafts, 0.5)
            result[f"draft_{lang}_p95_ms"] = percentile(drafts, 0.95)
    return result


def fmt_rate(d):
    if not d:
        return "–"
    return f"{d['rate']:.2f} ({d['ci_low']:.2f}–{d['ci_high']:.2f})"


def main():
    tree = Path(sys.argv[1]) if len(sys.argv) > 1 else RESULTS / "full"
    refs = {}
    for name in DATASETS:
        manifest = DATA / name / "manifest.jsonl"
        if manifest.exists():
            for row in read_jsonl(manifest):
                refs[row["id"]] = row
    order = [(m["model_id"], m["quant"]) for m in load_json("models.json")["models"]]
    results = []
    for model_id, quant in order:
        run_dir = tree / f"{model_id}-{quant}"
        if (run_dir / "meta.json").exists():
            results.append(score_run(run_dir, refs))

    (tree / "report.json").write_text(json.dumps(results, indent=2) + "\n")

    lines = [
        "## Accuracy (lower is better; 95% bootstrap interval)",
        "",
        "Korean columns are CER %, English columns are WER %.",
        "",
        "| Model | Quant | Size | FLEURS ko | Zeroth ko | FLEURS en | LS clean | LS other | Failed |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    for r in results:
        d = r["datasets"]
        lines.append(
            f"| {r['model_id']} | {r['quant']} | {r['size'] / 1e6:.0f} MB | "
            + " | ".join(fmt_rate(d.get(n)) for n in DATASETS)
            + f" | {r['failed']} |"
        )
    lines += [
        "",
        "## Speed and memory",
        "",
        "RTFx is seconds of audio per second of compute over all five test sets.",
        "GPU columns are Metal allocations (model weights plus working buffers); CPU resident is the rest of the process.",
        "Live draft is one re-transcription of an 18 s buffer (the recorder's cap), with drafts due every 900 ms.",
        "",
        "| Model | Quant | RTFx | Load | GPU after load | GPU peak | CPU resident | Draft ko p50 / p95 | Draft en p50 / p95 |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    gb = lambda v: f"{v / 1e9:.2f} GB" if v else "–"
    for r in results:
        draft = lambda l: (
            f"{r[f'draft_{l}_p50_ms']:.0f} / {r[f'draft_{l}_p95_ms']:.0f} ms"
            if f"draft_{l}_p50_ms" in r else "–"
        )
        lines.append(
            f"| {r['model_id']} | {r['quant']} | {r['rtfx']:.1f}× | {r['load_sec']:.1f} s | "
            f"{gb(r.get('gpu_loaded_bytes'))} | {gb(r.get('gpu_peak_bytes'))} | {gb(r.get('files_rss_bytes'))} | "
            f"{draft('ko')} | {draft('en')} |"
        )
    (tree / "report.md").write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
