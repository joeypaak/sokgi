uniffi::setup_scaffolding!();

use serde_json::json;
use sokgi_core::{models::defaults_ready, transcription::transcribe_default, CancelToken};
use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
};

fn local_path(uri: &str) -> Result<PathBuf, String> {
    url::Url::parse(uri)
        .ok()
        .and_then(|url| url.to_file_path().ok())
        .ok_or_else(|| "Expected a local file URL".into())
}

#[uniffi::export]
pub fn models_ready(directory: String) -> bool {
    local_path(&directory).is_ok_and(|dir| defaults_ready(&dir))
}

#[uniffi::export(callback_interface)]
pub trait Progress: Send + Sync {
    fn update(&self, message: String);
}

#[derive(Debug, thiserror::Error, uniffi::Error)]
pub enum Failure {
    #[error("{reason}")]
    Transcription { reason: String },
}

#[derive(uniffi::Object)]
pub struct Transcriber {
    active: Mutex<Option<CancelToken>>,
}

#[uniffi::export]
impl Transcriber {
    #[uniffi::constructor]
    pub fn new() -> Arc<Self> {
        Arc::new(Self {
            active: Mutex::new(None),
        })
    }

    // Reserve synchronously so cancellation also reaches work queued by Expo.
    pub fn prepare(&self) -> bool {
        let Ok(mut slot) = self.active.lock() else {
            return false;
        };
        if slot.is_some() {
            return false;
        }
        *slot = Some(CancelToken::new());
        true
    }

    pub fn cancel(&self) {
        if let Ok(slot) = self.active.lock() {
            if let Some(token) = slot.as_ref() {
                token.cancel()
            }
        }
    }

    pub fn run(
        &self,
        directory: String,
        audio_uri: String,
        duration: f64,
        progress: Box<dyn Progress>,
    ) -> Result<String, Failure> {
        let token = self
            .active
            .lock()
            .ok()
            .and_then(|slot| slot.clone())
            .ok_or_else(|| Failure::Transcription {
                reason: "No active job".into(),
            })?;
        let result = (|| {
            let transcript = transcribe_default(
                &local_path(&directory)?,
                &local_path(&audio_uri)?,
                duration,
                &token,
                |message| progress.update(message),
            )
            .map_err(|error| error.to_string())?;
            let segments: Vec<_> = transcript
                .chunks
                .into_iter()
                .enumerate()
                .map(|(id, chunk)| {
                    json!({
                        "id": id.to_string(),
                        "timestampSec": chunk.start_sec,
                        "endSec": chunk.end_sec,
                        "text": chunk.text,
                    })
                })
                .collect();
            serde_json::to_string(&segments).map_err(|error| error.to_string())
        })();
        if let Ok(mut slot) = self.active.lock() {
            *slot = None;
        }
        result.map_err(|reason| Failure::Transcription { reason })
    }
}
