//! Test doubles shared by this crate's tests.

use std::path::Path;

use sokgi_core::{AsrEngine, CancelToken, CoreResult, TranscribeRequest, TranscribedChunk};

/// Returns one chunk spanning the whole input, so tests need no model.
pub struct StubAsr;

impl AsrEngine for StubAsr {
    fn ensure_loaded(&self, _: &str, _: &Path) -> CoreResult<()> {
        Ok(())
    }
    fn unload_if_matches(&self, _: &str) {}
    fn transcribe_pcm_cancellable(
        &self,
        _: &str,
        _: &Path,
        pcm: &[f32],
        _: &TranscribeRequest,
        _: Option<&CancelToken>,
    ) -> CoreResult<Vec<TranscribedChunk>> {
        let secs = pcm.len() as f64 / 16_000.0;
        Ok(vec![TranscribedChunk {
            start_sec: 0.0,
            end_sec: secs,
            text: format!("heard {} samples", pcm.len()),
        }])
    }
}

/// `ms` of 16 kHz audio: a 440 Hz tone counts as speech, zeros as silence.
pub fn chunk(speech: bool, ms: usize) -> Vec<f32> {
    let n = 16 * ms;
    (0..n)
        .map(|i| {
            if speech {
                0.2 * (i as f32 * 440.0 * std::f32::consts::TAU / 16_000.0).sin()
            } else {
                0.0
            }
        })
        .collect()
}
