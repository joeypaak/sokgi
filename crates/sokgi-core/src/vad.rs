use crate::audio;
use std::path::Path;
use transcribe_cpp::{Model, VadOptions, VadSession};

/// Silero VAD wrapper backed by `transcribe-cpp`, with a lightweight RMS fallback
/// when the Silero VAD GGUF weights have not been downloaded yet.
pub struct VadProcessor {
    session: Option<VadSession>,
}

impl VadProcessor {
    pub fn load(vad_model_path: Option<&Path>) -> Self {
        let session = vad_model_path.and_then(|path| {
            crate::backends::ensure_loaded();
            let model = Model::load(path).ok()?;
            model.vad_session().ok()
        });
        Self { session }
    }

    /// Returns `true` if speech is detected in the given 16 kHz mono PCM slice.
    pub fn is_speech(&mut self, pcm_16k: &[f32]) -> bool {
        self.speech_range(pcm_16k).is_some()
    }

    /// Keep short margins around speech to preserve consonants at the boundaries.
    pub fn speech_range(&mut self, pcm_16k: &[f32]) -> Option<std::ops::Range<usize>> {
        if pcm_16k.is_empty() {
            return None;
        }
        if let Some(session) = self.session.as_mut() {
            let options = VadOptions::default();
            if let Ok(result) = session.run(pcm_16k, &options) {
                if let (Some(first), Some(last)) = (result.segments.first(), result.segments.last())
                {
                    let margin = audio::TARGET_SAMPLE_RATE as i64 / 5;
                    let start = (first.start_sample - margin).max(0) as usize;
                    let end = (last.end_sample + margin).min(pcm_16k.len() as i64) as usize;
                    if start < end {
                        return Some(start..end);
                    }
                }
                if let Some(&max_p) = result.probs.iter().max_by(|a, b| a.total_cmp(b)) {
                    return (max_p >= 0.45).then_some(0..pcm_16k.len());
                }
            }
        }
        // Fallback RMS energy gate
        let rms = compute_rms(pcm_16k);
        (rms >= 0.012).then_some(0..pcm_16k.len())
    }
}

pub fn compute_rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f32 = samples.iter().map(|&s| s * s).sum();
    (sum_sq / samples.len() as f32).sqrt()
}
