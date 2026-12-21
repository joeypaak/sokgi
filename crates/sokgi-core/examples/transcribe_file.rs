//! Transcribe one audio file and list the compute devices that loaded, to
//! check a build (and its backend modules) on a new machine.
//!
//!     cargo run -p sokgi-core --example transcribe_file -- model.gguf audio.mp3 [vad.gguf]
//!     cargo run -p sokgi-core --example transcribe_file -- --devices

use std::path::PathBuf;

use sokgi_core::{
    transcription::FileTranscriber, CancelToken, TranscribeCppEngine, TranscribeRequest,
};

fn main() {
    if std::env::args().nth(1).as_deref() == Some("--devices") {
        let _engine = TranscribeCppEngine::new();
        let devices = transcribe_cpp::devices();
        for device in &devices {
            println!("device: {} ({:?}) {}", device.name, device.kind, device.description);
        }
        // No device means no backend module loaded: a broken package.
        std::process::exit(if devices.is_empty() { 1 } else { 0 });
    }

    let mut args = std::env::args().skip(1).map(PathBuf::from);
    let (Some(model), Some(audio)) = (args.next(), args.next()) else {
        eprintln!("usage: transcribe_file <model.gguf> <audio> [vad.gguf]");
        std::process::exit(2);
    };
    let vad = args.next();

    let engine = TranscribeCppEngine::new();
    for device in transcribe_cpp::devices() {
        println!(
            "device: {} ({:?}) {}",
            device.name, device.kind, device.description
        );
    }

    let started = std::time::Instant::now();
    let transcript = FileTranscriber {
        engine: &engine,
        model_id: "probe",
        model_path: &model,
        vad_path: vad.as_deref(),
        request: &TranscribeRequest {
            language: None,
            clean_mode: true,
        },
    }
    .run(&audio, &CancelToken::new(), None, |_| {})
    .unwrap_or_else(|e| {
        eprintln!("{e}");
        std::process::exit(1);
    });

    for chunk in &transcript.chunks {
        println!("[{:6.1}s] {}", chunk.start_sec, chunk.text);
    }
    println!(
        "{:.1} s of audio in {:.1} s",
        transcript.duration_sec,
        started.elapsed().as_secs_f64()
    );
}
