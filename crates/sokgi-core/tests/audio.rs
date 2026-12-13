use sokgi_core::{
    transcription::FileTranscriber, AsrEngine, CancelToken, CoreResult, TranscribeRequest,
    TranscribedChunk,
};
use std::path::{Path, PathBuf};

// 44.1 kHz stereo, left channel 0.5, right channel silent.
fn fixture(frames: u32) -> PathBuf {
    let mut wav = b"RIFF".to_vec();
    wav.extend((36 + 4 * frames).to_le_bytes());
    wav.extend(b"WAVEfmt \x10\0\0\0\x01\0\x02\0");
    wav.extend(44100u32.to_le_bytes());
    wav.extend(176400u32.to_le_bytes());
    wav.extend(b"\x04\0\x10\0data");
    wav.extend((4 * frames).to_le_bytes());
    wav.extend([0, 64, 0, 0].repeat(frames as usize));
    let path = std::env::temp_dir().join(format!("sokgi-{frames}-{}.wav", std::process::id()));
    std::fs::write(&path, wav).unwrap();
    path
}

#[test]
fn stereo_resampling_preserves_window_boundaries_and_tail() {
    let path = fixture(110250);
    let mut lengths = vec![];
    let result = sokgi_core::audio::decode(&path, |samples| {
        assert!(samples.iter().all(|&v| (v - 0.25).abs() < 0.0001));
        lengths.push(samples.len());
        Ok(())
    });
    std::fs::remove_file(path).unwrap();
    result.unwrap();
    assert_eq!(lengths, [16000, 16000, 8000]);
}

struct TestEngine;
impl AsrEngine for TestEngine {
    fn ensure_loaded(&self, _: &str, _: &Path) -> CoreResult<()> {
        Ok(())
    }
    fn unload_if_matches(&self, _: &str) {}
    fn transcribe_pcm_cancellable(
        &self,
        _: &str,
        _: &Path,
        samples: &[f32],
        _: &TranscribeRequest,
        _: Option<&CancelToken>,
    ) -> CoreResult<Vec<TranscribedChunk>> {
        Ok(vec![TranscribedChunk {
            start_sec: 0.25,
            end_sec: samples.len() as f64 / 16000.0,
            text: "speech".into(),
        }])
    }
}

#[test]
fn file_transcription_offsets_tail_and_preserves_the_session_audio() {
    let path = fixture(44100 * 31);
    let transcriber = FileTranscriber {
        engine: &TestEngine,
        model_id: "fixture",
        model_path: Path::new("unused"),
        vad_path: None,
        request: &TranscribeRequest {
            language: None,
            clean_mode: true,
        },
    };
    let mut audio = Vec::new();
    let result = transcriber.run(&path, &CancelToken::new(), Some(&mut audio), |_| {});
    std::fs::remove_file(path).unwrap();
    let transcript = result.unwrap();
    assert_eq!(transcript.duration_sec, 31.0);
    assert_eq!(audio.len(), 31 * 16000);
    assert_eq!(transcript.chunks.len(), 2);
    assert_eq!(transcript.chunks[1].start_sec, 30.25);
    assert_eq!(transcript.chunks[1].end_sec, 31.0);
}
