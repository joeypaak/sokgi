"""Shared paths and download helper for the Sokgi ASR benchmark."""

import hashlib
import json
import os
import shutil
import sys
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
CACHE = Path(os.environ.get("SOKGI_BENCH_CACHE", Path.home() / "Library/Caches/sokgi-bench"))
DOWNLOADS = CACHE / "downloads"  # untrusted parquet files, nothing executed from here
DATA = CACHE / "data"
MODELS = CACHE / "models"
RESULTS = CACHE / "results"


def load_json(name):
    return json.loads((HERE / name).read_text())


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def fetch(url, dest, size, digest):
    """Download to dest unless an intact copy exists; verify size and SHA-256."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size == size and sha256(dest) == digest:
        return dest
    part = dest.with_name(dest.name + ".part")
    print(f"downloading {dest.name} ({size / 1e6:.0f} MB)", file=sys.stderr)
    with urllib.request.urlopen(url) as resp, open(part, "wb") as out:
        shutil.copyfileobj(resp, out, 1 << 20)
    if part.stat().st_size != size or sha256(part) != digest:
        part.unlink()
        raise SystemExit(f"{dest.name}: size or SHA-256 mismatch")
    part.rename(dest)
    return dest
