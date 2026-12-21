# /// script
# requires-python = ">=3.11"
# dependencies = ["pyarrow>=17"]
# ///
"""Download the pinned test splits and write per-clip audio plus manifests.

Each dataset becomes DATA/<name>/clips/*.<ext> (original audio bytes, decoded
later by Sokgi itself) and DATA/<name>/manifest.jsonl with id, dataset,
language, path and reference text.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # works under python -I

import pyarrow.parquet as pq

from common import DATA, DOWNLOADS, fetch, load_json


def prepare(name, spec):
    out_dir = DATA / name
    manifest = out_dir / "manifest.jsonl"
    if manifest.exists():
        print(f"{name}: already prepared", file=sys.stderr)
        return
    parquet = fetch(spec["url"], DOWNLOADS / f"{name}.parquet", spec["size"], spec["sha256"])
    table = pq.read_table(parquet)
    clips = out_dir / "clips"
    clips.mkdir(parents=True, exist_ok=True)
    lines = []
    seen = set()
    for i, row in enumerate(table.to_pylist()):
        audio = row["audio"]
        ext = (audio.get("path") or "x.wav").rsplit(".", 1)[-1].lower()
        if ext not in {"wav", "flac", "mp3", "ogg"}:
            ext = "wav"
        raw_id = row.get(spec["id_column"]) if spec["id_column"] else None
        clip_id = f"{name}-{raw_id if raw_id is not None else i}"
        # FLEURS repeats a sentence id across speakers; keep each recording.
        if clip_id in seen:
            clip_id = f"{clip_id}-{i}"
        seen.add(clip_id)
        path = clips / f"{clip_id}.{ext}"
        path.write_bytes(audio["bytes"])
        lines.append(
            json.dumps(
                {
                    "id": clip_id,
                    "dataset": name,
                    "language": spec["language"],
                    "path": str(path),
                    "ref": row[spec["reference_column"]],
                },
                ensure_ascii=False,
            )
        )
    manifest.write_text("\n".join(lines) + "\n")
    print(f"{name}: {len(lines)} clips", file=sys.stderr)


def main():
    specs = load_json("datasets.json")
    wanted = sys.argv[1:] or list(specs)
    for name in wanted:
        prepare(name, specs[name])


if __name__ == "__main__":
    main()
