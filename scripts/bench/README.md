# ASR benchmark

Measures accuracy, speed and memory for every **Model** and **Quant** in
`models.json`, on an Apple silicon Mac, through Sokgi's own transcription path
(`sokgi-core`'s `FileTranscriber`: Silero VAD, 15–30 s windows, the app's
default request of Auto-detect language and Clean mode).

Everything downloaded (datasets, models, results) lives in
`~/Library/Caches/sokgi-bench`, outside the repository. Override with
`SOKGI_BENCH_CACHE`. Every download is pinned to a Hugging Face commit and
checked against its size and SHA-256.

## Datasets

| Name | Language | Clips | Source |
| --- | --- | ---: | --- |
| `fleurs-ko` | Korean | 382 | FLEURS `ko_kr` test |
| `zeroth-ko` | Korean | 457 | Zeroth-Korean test |
| `fleurs-en` | English | 647 | FLEURS `en_us` test |
| `librispeech-clean` | English | 2,620 | LibriSpeech test-clean |
| `librispeech-other` | English | 2,939 | LibriSpeech test-other |

Zeroth-Korean references spell numbers out in Hangul (`삼 월`), while models
write digits (`3월`). That inflates every model's Zeroth CER by a similar
amount; compare Quants of one Model there, not Models against each other.

## Run

From the repository root (needs [uv](https://docs.astral.sh/uv/)):

```sh
cargo build --release --example asr_bench -p sokgi-core
PY="uv run -q --no-project --python 3.12"
$PY --with 'pyarrow>=17' -- python -I scripts/bench/prepare.py   # ~1.4 GB
$PY -- python -I scripts/bench/fetch_models.py                    # ~15 GB
$PY -- python -I scripts/bench/run.py                             # hours
$PY --with 'jiwer>=3.0' --with 'whisper-normalizer>=0.0.10' -- python -I scripts/bench/score.py
```

## Run on a rented Mac

The reference run uses a Scaleway Mac mini M1 (8 GB), the slowest Apple
silicon Sokgi supports, so speed results are a worst case. On a fresh machine:

```sh
# on your Mac, from the repository root
git archive --format=tar.gz -o /tmp/sokgi.tar.gz qwen3-asr
scp /tmp/sokgi.tar.gz USER@HOST:
ssh USER@HOST 'mkdir sokgi && tar -xzf sokgi.tar.gz -C sokgi'
ssh -t USER@HOST sokgi/scripts/bench/remote.sh   # asks for the password once
ssh USER@HOST sokgi/scripts/bench/status.sh      # any time later
scp USER@HOST:sokgi-bench-results.tar.gz .        # when status says COMPLETE
```

`remote.sh` installs the Command Line Tools, Rust, uv and CMake if missing,
builds the benchmark, runs a 3-clip smoke test, and starts the full run
detached from SSH. Re-running it resumes an interrupted run.

## Options

`run.py --limit 10 --live-runs 5` is a quick smoke test in a separate results
tree; `--only MODEL_ID[:QUANT]` restricts the run. Finished runs are skipped, so
an interrupted run can be restarted. `score.py` writes `report.md` and
`report.json` next to the results.

## What is measured

- **Accuracy**: English WER after the Whisper English text normalizer; Korean
  CER after NFKC, lowercasing, and removing punctuation, symbols and
  whitespace. Corpus-level, with a 95% bootstrap interval over clips.
- **RTFx**: seconds of audio transcribed per second of wall-clock compute,
  over all five sets.
- **Load**: time to load the model. Usually warm from the file cache, so this
  understates a first launch.
- **Memory**: Metal allocations right after load and at peak (sampled every
  20 ms), plus CPU resident memory from `/usr/bin/time -l`.
- **Live draft**: time to re-transcribe one 18 s buffer, the recorder's
  longest utterance, built from FLEURS clips. Live drafts are due every 900 ms.
