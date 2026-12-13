use crate::{CancelToken, CoreResult, Error};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};
use transcribe_cpp::{Model, RunOptions, TimestampKind, TranscriptStyle};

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
    fn ensure_loaded(&self, model_id: &str, model_path: &Path) -> CoreResult<()>;
    fn unload_if_matches(&self, model_id: &str);
    fn transcribe_pcm(
        &self,
        model_id: &str,
        model_path: &Path,
        pcm_16k: &[f32],
        req: &TranscribeRequest,
    ) -> CoreResult<Vec<TranscribedChunk>> {
        self.transcribe_pcm_cancellable(model_id, model_path, pcm_16k, req, None)
    }

    fn transcribe_pcm_cancellable(
        &self,
        model_id: &str,
        model_path: &Path,
        pcm_16k: &[f32],
        req: &TranscribeRequest,
        cancel: Option<&CancelToken>,
    ) -> CoreResult<Vec<TranscribedChunk>>;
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
        if raw.is_empty()
            || raw.eq_ignore_ascii_case("auto-detect")
            || raw.eq_ignore_ascii_case("auto")
        {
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
    fn ensure_loaded(&self, model_id: &str, model_path: &Path) -> CoreResult<()> {
        let mut guard = self
            .loaded
            .lock()
            .map_err(|_| Error::Asr("ASR engine lock poisoned".to_string()))?;

        if let Some(existing) = guard.as_ref() {
            if existing.id == model_id && existing.path == model_path {
                return Ok(());
            }
        }

        let model = Model::load(model_path)
            .map_err(|e| Error::Asr(format!("Failed to load model {model_id}: {e}")))?;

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
    ) -> CoreResult<Vec<TranscribedChunk>> {
        if cancel.is_some_and(CancelToken::is_cancelled) {
            return Err(Error::Cancelled);
        }
        if pcm_16k.len() < 1600 {
            return Ok(Vec::new());
        }

        self.ensure_loaded(model_id, model_path)?;

        if cancel.is_some_and(CancelToken::is_cancelled) {
            return Err(Error::Cancelled);
        }

        let model = {
            let guard = self
                .loaded
                .lock()
                .map_err(|_| Error::Asr("ASR engine lock poisoned".to_string()))?;
            guard
                .as_ref()
                .map(|loaded| loaded.model.clone())
                .ok_or_else(|| Error::Asr("Model not loaded".to_string()))?
        };

        let mut session = model
            .session()
            .map_err(|e| Error::Asr(format!("Failed to create session: {e}")))?;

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
            transcribe_cpp::Error::Aborted { .. } => Error::Cancelled,
            other => Error::Asr(format!("Inference failed: {other}")),
        })?;

        if cancel.is_some_and(CancelToken::is_cancelled) {
            return Err(Error::Cancelled);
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
