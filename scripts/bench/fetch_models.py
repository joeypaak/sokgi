# /// script
# requires-python = ">=3.11"
# ///
"""Download every pinned benchmark model (and Silero VAD) ahead of run.py."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # works under python -I

from common import MODELS, fetch, load_json

spec = load_json("models.json")
for m in [spec["vad"], *spec["models"]]:
    fetch(m["url"], MODELS / m["file"], m["size"], m["sha256"])
