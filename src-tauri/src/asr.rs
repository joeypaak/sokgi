use std::path::{Path, PathBuf};
use std::sync::Mutex;

use transcribe_cpp::{
    CancelToken, Model, RunOptions, TimestampKind, TranscriptStyle, VadOptions, VadSession,
};

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone)]
pub struct TranscribedChunk {
    pub start_sec: f64,
    pub end_sec: f64,
    pub text: String,
}

#[derive(Debug, Clone)]
pub struct TranscribeRequest {
    pub language: Option<String>,
    pub clean_mode: bool,
}

pub trait AsrEngine: Send + Sync {
    fn ensure_loaded(&self, model_id: &str, model_path: &Path) -> AppResult<()>;
    fn unload_if_matches(&self, model_id: &str);
    fn transcribe_pcm(
        &self,
        model_id: &str,
        model_path: &Path,
        pcm_16k: &[f32],
        req: &TranscribeRequest,
    ) -> AppResult<Vec<TranscribedChunk>> {
        self.transcribe_pcm_cancellable(model_id, model_path, pcm_16k, req, None)
    }

    fn transcribe_pcm_cancellable(
        &self,
        model_id: &str,
        model_path: &Path,
        pcm_16k: &[f32],
        req: &TranscribeRequest,
        cancel: Option<&CancelToken>,
    ) -> AppResult<Vec<TranscribedChunk>>;
}

struct LoadedModel {
    id: String,
    path: PathBuf,
    model: Model,
}

pub struct TranscribeCppEngine {
    loaded: Mutex<Option<LoadedModel>>,
}

impl TranscribeCppEngine {
    pub fn new() -> Self {
        let _ = transcribe_cpp::init_backends_default();
        Self {
            loaded: Mutex::new(None),
        }
    }

    fn map_language(lang: Option<&str>) -> Option<String> {
        let raw = lang?.trim();
        if raw.is_empty() || raw.eq_ignore_ascii_case("auto-detect") || raw.eq_ignore_ascii_case("auto") {
            return None;
        }
        let lower = raw.to_lowercase();
        let code = match lower.as_str() {
            "english" | "en" => "en",
            "korean" | "ko" => "ko",
            "japanese" | "ja" => "ja",
            "chinese" | "zh" => "zh",
            "spanish" | "es" => "es",
            "french" | "fr" => "fr",
            "german" | "de" => "de",
            other => other,
        };
        Some(code.to_string())
    }
}

impl Default for TranscribeCppEngine {
    fn default() -> Self {
        Self::new()
    }
}

impl AsrEngine for TranscribeCppEngine {
    fn ensure_loaded(&self, model_id: &str, model_path: &Path) -> AppResult<()> {
        let mut guard = self
            .loaded
            .lock()
            .map_err(|_| AppError::Asr("ASR engine lock poisoned".to_string()))?;

        if let Some(existing) = guard.as_ref() {
            if existing.id == model_id && existing.path == model_path {
                return Ok(());
            }
        }

        let model = Model::load(model_path)
            .map_err(|e| AppError::Asr(format!("Failed to load model {model_id}: {e}")))?;

        *guard = Some(LoadedModel {
            id: model_id.to_string(),
            path: model_path.to_path_buf(),
            model,
        });
        Ok(())
    }

    fn unload_if_matches(&self, model_id: &str) {
        if let Ok(mut guard) = self.loaded.lock() {
            if guard.as_ref().is_some_and(|m| m.id == model_id) {
                *guard = None;
            }
        }
    }

    fn transcribe_pcm_cancellable(
        &self,
        model_id: &str,
        model_path: &Path,
        pcm_16k: &[f32],
        req: &TranscribeRequest,
        cancel: Option<&CancelToken>,
    ) -> AppResult<Vec<TranscribedChunk>> {
        if cancel.is_some_and(CancelToken::is_cancelled) {
            return Err(AppError::Cancelled);
        }
        if pcm_16k.len() < 1600 {
            return Ok(Vec::new());
        }

        self.ensure_loaded(model_id, model_path)?;

        if cancel.is_some_and(CancelToken::is_cancelled) {
            return Err(AppError::Cancelled);
        }

        let model = {
            let guard = self
                .loaded
                .lock()
                .map_err(|_| AppError::Asr("ASR engine lock poisoned".to_string()))?;
            guard
                .as_ref()
                .map(|loaded| loaded.model.clone())
                .ok_or_else(|| AppError::Asr("Model not loaded".to_string()))?
        };

        let mut session = model
            .session()
            .map_err(|e| AppError::Asr(format!("Failed to create session: {e}")))?;

        if let Some(token) = cancel {
            session.set_cancel_token(token);
        }

        let options = RunOptions {
            language: Self::map_language(req.language.as_deref()),
            timestamps: TimestampKind::Segment,
            transcript_style: if req.clean_mode {
                TranscriptStyle::Clean
            } else {
                TranscriptStyle::Verbatim
            },
            ..Default::default()
        };

        let transcript = session.run(pcm_16k, &options).map_err(|e| match e {
            transcribe_cpp::Error::Aborted { .. } => AppError::Cancelled,
            other => AppError::Asr(format!("Inference failed: {other}")),
        })?;

        if cancel.is_some_and(CancelToken::is_cancelled) {
            return Err(AppError::Cancelled);
        }

        if !transcript.segments.is_empty() {
            let chunks = transcript
                .segments
                .into_iter()
                .filter_map(|seg| {
                    let text = seg.text.trim().to_string();
                    if text.is_empty() {
                        None
                    } else {
                        Some(TranscribedChunk {
                            start_sec: (seg.t0_ms.max(0) as f64) / 1000.0,
                            end_sec: (seg.t1_ms.max(seg.t0_ms) as f64) / 1000.0,
                            text,
                        })
                    }
                })
                .collect();
            return Ok(chunks);
        }

        let trimmed = transcript.text.trim().to_string();
        if trimmed.is_empty() {
            Ok(Vec::new())
        } else {
            Ok(vec![TranscribedChunk {
                start_sec: 0.0,
                end_sec: pcm_16k.len() as f64 / 16_000.0,
                text: trimmed,
            }])
        }
    }
}

/// Silero VAD wrapper backed by `transcribe-cpp`, with a lightweight RMS fallback
/// when the Silero VAD GGUF weights have not been downloaded yet.
pub struct VadProcessor {
    session: Option<VadSession>,
}

impl VadProcessor {
    pub fn load(vad_model_path: Option<&Path>) -> Self {
        let session = vad_model_path.and_then(|path| {
            let model = Model::load(path).ok()?;
            model.vad_session().ok()
        });
        Self { session }
    }

    /// Returns `true` if speech is detected in the given 16 kHz mono PCM slice.
    pub fn is_speech(&mut self, pcm_16k: &[f32]) -> bool {
        if pcm_16k.is_empty() {
            return false;
        }
        if let Some(session) = self.session.as_mut() {
            let options = VadOptions::default();
            if let Ok(result) = session.run(pcm_16k, &options) {
                if !result.segments.is_empty() {
                    return true;
                }
                if let Some(&max_p) = result
                    .probs
                    .iter()
                    .max_by(|a, b| a.total_cmp(b))
                {
                    return max_p >= 0.45;
                }
            }
        }
        // Fallback RMS energy gate
        let rms = compute_rms(pcm_16k);
        rms >= 0.012
    }
}

pub fn compute_rms(samples: &[f32]) -> f32 {
    if samples.is_empty() {
        return 0.0;
    }
    let sum_sq: f32 = samples.iter().map(|&s| s * s).sum();
    (sum_sq / samples.len() as f32).sqrt()
}
