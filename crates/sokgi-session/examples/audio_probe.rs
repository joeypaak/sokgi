//! Record a few seconds from an Audio source and print the input level, to
//! check capture on a new machine without the app.
//!
//!     cargo run -p sokgi-session --example audio_probe -- system 3

use std::sync::mpsc;
use std::time::{Duration, Instant};

use sokgi_core::compute_rms;
use sokgi_session::audio::{mic::start_mic_capture, start_system_audio_capture};

fn main() {
    let mut args = std::env::args().skip(1);
    let source = args.next().unwrap_or_else(|| "mic".into());
    let seconds: u64 = args.next().and_then(|s| s.parse().ok()).unwrap_or(3);

    let (tx, rx) = mpsc::channel();
    let capture = match source.as_str() {
        "mic" => start_mic_capture(tx),
        "system" => start_system_audio_capture(tx),
        other => panic!("unknown source {other:?}; use mic or system"),
    }
    .unwrap_or_else(|e| {
        eprintln!("{e}");
        std::process::exit(1);
    });

    let deadline = Instant::now() + Duration::from_secs(seconds);
    let mut samples = Vec::new();
    while Instant::now() < deadline {
        if let Ok(chunk) = rx.recv_timeout(Duration::from_millis(100)) {
            samples.extend(chunk);
        }
    }
    capture.stop();

    let secs = samples.len() as f64 / 16_000.0;
    println!("{source}: {secs:.2} s of 16 kHz audio, RMS {:.4}", compute_rms(&samples));
}
