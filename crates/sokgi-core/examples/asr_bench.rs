//! Accuracy and speed benchmark through Sokgi's own transcription path.
//!
//! `files` runs every clip in one or more JSONL manifests through
//! `FileTranscriber` (VAD, windowing, app request options) and writes one JSON
//! line per clip. `live` measures Live draft latency: it re-transcribes
//! fixed-length buffers the way the recorder does while someone is speaking.
//!
//! Driven by `scripts/bench/run.py`; see `scripts/bench/README.md`.

use serde::{Deserialize, Serialize};
use sokgi_core::{
    transcription::FileTranscriber, AsrEngine, CancelToken, TranscribeCppEngine, TranscribeRequest,
};
use std::{
    fs::File,
    io::{BufRead, BufReader, BufWriter, Write},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc,
    },
    thread,
    time::{Duration, Instant},
};

#[derive(Deserialize)]
struct Clip {
    id: String,
    dataset: String,
    path: PathBuf,
}

#[derive(Serialize)]
struct ClipResult<'a> {
    id: &'a str,
    dataset: &'a str,
    hyp: String,
    audio_sec: f64,
    compute_sec: f64,
    error: Option<String>,
}

#[derive(Serialize)]
struct Summary {
    kind: &'static str,
    model_id: String,
    backend_load_sec: f64,
    audio_sec: f64,
    compute_sec: f64,
    rtfx: f64,
    draft_ms: Vec<f64>,
    /// Bytes this process holds on the Metal device right after loading.
    gpu_loaded_bytes: u64,
    /// Highest Metal allocation sampled every 20 ms over the whole run.
    gpu_peak_bytes: u64,
}

/// Metal's `currentAllocatedSize` for this process, via ggml's free/total.
/// Process RSS misses these allocations on Apple silicon.
fn gpu_allocated() -> u64 {
    transcribe_cpp::devices()
        .into_iter()
        .find(|d| d.kind == "metal")
        .map_or(0, |d| d.memory_total.saturating_sub(d.memory_free))
}

struct GpuSampler {
    peak: Arc<AtomicU64>,
    stop: Arc<AtomicBool>,
    handle: thread::JoinHandle<()>,
}

impl GpuSampler {
    fn start() -> Self {
        let peak = Arc::new(AtomicU64::new(gpu_allocated()));
        let stop = Arc::new(AtomicBool::new(false));
        let (p, s) = (peak.clone(), stop.clone());
        let handle = thread::spawn(move || {
            while !s.load(Ordering::Relaxed) {
                p.fetch_max(gpu_allocated(), Ordering::Relaxed);
                thread::sleep(Duration::from_millis(20));
            }
        });
        Self { peak, stop, handle }
    }

    fn finish(self) -> u64 {
        self.stop.store(true, Ordering::Relaxed);
        let _ = self.handle.join();
        self.peak.load(Ordering::Relaxed).max(gpu_allocated())
    }
}

struct Args {
    mode: String,
    model_id: String,
    model: PathBuf,
    vad: Option<PathBuf>,
    manifests: Vec<PathBuf>,
    out: PathBuf,
    seconds: f64,
    runs: usize,
    language: String,
    clean: bool,
}

fn parse_args() -> Args {
    let mut it = std::env::args().skip(1);
    let mode = it.next().unwrap_or_default();
    let mut args = Args {
        mode,
        model_id: String::new(),
        model: PathBuf::new(),
        vad: None,
        manifests: Vec::new(),
        out: PathBuf::from("bench.jsonl"),
        seconds: 18.0,
        runs: 30,
        language: "Auto-detect".into(),
        clean: true,
    };
    while let Some(flag) = it.next() {
        let mut value = || {
            it.next()
                .unwrap_or_else(|| usage(&format!("{flag} needs a value")))
        };
        match flag.as_str() {
            "--model-id" => args.model_id = value(),
            "--model" => args.model = value().into(),
            "--vad" => args.vad = Some(value().into()),
            "--manifest" => args.manifests.push(value().into()),
            "--out" => args.out = value().into(),
            "--seconds" => {
                args.seconds = value().parse().unwrap_or_else(|_| usage("bad --seconds"))
            }
            "--runs" => args.runs = value().parse().unwrap_or_else(|_| usage("bad --runs")),
            "--language" => args.language = value(),
            "--verbatim" => args.clean = false,
            other => usage(&format!("unknown flag {other}")),
        }
    }
    if !matches!(args.mode.as_str(), "files" | "live")
        || args.model_id.is_empty()
        || args.manifests.is_empty()
    {
        usage("missing mode, --model-id, --model or --manifest");
    }
    args
}

fn usage(msg: &str) -> ! {
    eprintln!(
        "{msg}\nusage: asr_bench <files|live> --model-id ID --model FILE.gguf --manifest M.jsonl \
         [--vad SILERO.gguf] [--out OUT.jsonl] [--seconds 18] [--runs 30] [--language Auto-detect] [--verbatim]"
    );
    std::process::exit(2)
}

fn read_manifest(path: &Path) -> Vec<Clip> {
    let file = File::open(path).unwrap_or_else(|e| usage(&format!("{}: {e}", path.display())));
    BufReader::new(file)
        .lines()
        .map_while(Result::ok)
        .filter(|l| !l.trim().is_empty())
        .map(|l| serde_json::from_str(&l).expect("manifest line"))
        .collect()
}

fn main() {
    let args = parse_args();
    let engine = TranscribeCppEngine::new();
    let request = TranscribeRequest {
        language: Some(args.language.clone()),
        clean_mode: args.clean,
    };

    let gpu_before = gpu_allocated();
    let sampler = GpuSampler::start();
    let started = Instant::now();
    engine
        .ensure_loaded(&args.model_id, &args.model)
        .expect("model loads");
    let load_sec = started.elapsed().as_secs_f64();
    let gpu_loaded = gpu_allocated().saturating_sub(gpu_before);

    let clips: Vec<Clip> = args
        .manifests
        .iter()
        .flat_map(|m| read_manifest(m))
        .collect();
    let mut out = BufWriter::new(File::create(&args.out).expect("create --out"));

    let mut summary = match args.mode.as_str() {
        "files" => run_files(&engine, &args, &request, &clips, load_sec, &mut out),
        _ => run_live(&engine, &args, &request, &clips, load_sec),
    };
    summary.gpu_loaded_bytes = gpu_loaded;
    summary.gpu_peak_bytes = sampler.finish().saturating_sub(gpu_before);
    writeln!(out, "{}", serde_json::to_string(&summary).unwrap()).unwrap();
    out.flush().unwrap();
    eprintln!(
        "{}: {} rtfx={:.1} load={:.2}s gpu={:.2}/{:.2} GB",
        args.model_id,
        summary.kind,
        summary.rtfx,
        summary.backend_load_sec,
        summary.gpu_loaded_bytes as f64 / 1e9,
        summary.gpu_peak_bytes as f64 / 1e9
    );
}

fn run_files(
    engine: &TranscribeCppEngine,
    args: &Args,
    request: &TranscribeRequest,
    clips: &[Clip],
    load_sec: f64,
    out: &mut impl Write,
) -> Summary {
    let cancel = CancelToken::new();
    let (mut audio_total, mut compute_total) = (0.0, 0.0);
    for (i, clip) in clips.iter().enumerate() {
        let transcriber = FileTranscriber {
            engine,
            model_id: &args.model_id,
            model_path: &args.model,
            vad_path: args.vad.as_deref(),
            request,
        };
        let started = Instant::now();
        let result = transcriber.run(&clip.path, &cancel, None, |_| {});
        let compute_sec = started.elapsed().as_secs_f64();
        let (hyp, audio_sec, error) = match result {
            Ok(t) => (
                t.chunks
                    .iter()
                    .map(|c| c.text.as_str())
                    .collect::<Vec<_>>()
                    .join(" "),
                t.duration_sec,
                None,
            ),
            Err(e) => (String::new(), 0.0, Some(e.to_string())),
        };
        audio_total += audio_sec;
        compute_total += compute_sec;
        let line = ClipResult {
            id: &clip.id,
            dataset: &clip.dataset,
            hyp,
            audio_sec,
            compute_sec,
            error,
        };
        writeln!(out, "{}", serde_json::to_string(&line).unwrap()).unwrap();
        if (i + 1) % 100 == 0 {
            eprintln!("{}: {}/{}", args.model_id, i + 1, clips.len());
        }
    }
    Summary {
        kind: "files",
        model_id: args.model_id.clone(),
        backend_load_sec: load_sec,
        audio_sec: audio_total,
        compute_sec: compute_total,
        rtfx: audio_total / compute_total.max(f64::EPSILON),
        draft_ms: Vec::new(),
        gpu_loaded_bytes: 0,
        gpu_peak_bytes: 0,
    }
}

/// Concatenate clips into `--seconds`-long buffers and time one draft each,
/// as the recorder does when an utterance reaches its 18 s cap.
fn run_live(
    engine: &TranscribeCppEngine,
    args: &Args,
    request: &TranscribeRequest,
    clips: &[Clip],
    load_sec: f64,
) -> Summary {
    let target = (args.seconds * 16_000.0) as usize;
    let mut buffers = Vec::new();
    let mut current = Vec::with_capacity(target);
    for clip in clips {
        if buffers.len() == args.runs {
            break;
        }
        let mut pcm = Vec::new();
        sokgi_core::audio::decode(&clip.path, |s: &[f32]| {
            pcm.extend_from_slice(s);
            Ok(())
        })
        .expect("decode clip");
        for sample in pcm {
            current.push(sample);
            if current.len() == target {
                buffers.push(std::mem::replace(&mut current, Vec::with_capacity(target)));
                if buffers.len() == args.runs {
                    break;
                }
            }
        }
    }
    // Warm up once so the first measured draft doesn't include graph setup.
    if let Some(first) = buffers.first() {
        let _ = engine.transcribe_pcm(&args.model_id, &args.model, first, request);
    }
    let mut draft_ms = Vec::with_capacity(buffers.len());
    for buf in &buffers {
        let started = Instant::now();
        engine
            .transcribe_pcm(&args.model_id, &args.model, buf, request)
            .expect("draft transcribes");
        draft_ms.push(started.elapsed().as_secs_f64() * 1000.0);
    }
    let compute: f64 = draft_ms.iter().sum::<f64>() / 1000.0;
    let audio = buffers.len() as f64 * args.seconds;
    Summary {
        kind: "live",
        model_id: args.model_id.clone(),
        backend_load_sec: load_sec,
        audio_sec: audio,
        compute_sec: compute,
        rtfx: audio / compute.max(f64::EPSILON),
        draft_ms,
        gpu_loaded_bytes: 0,
        gpu_peak_bytes: 0,
    }
}
