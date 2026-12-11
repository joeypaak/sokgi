use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub description: String,
    pub filename: String,
    pub download_url: String,
    pub approx_size_mb: u64,
    pub installed: bool,
    pub installed_size_bytes: Option<u64>,
    pub local_path: Option<String>,
    pub supports_clean_mode: bool,
    pub is_vad: bool,
    pub is_custom: bool,
    pub recommended: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgressEvent {
    pub model_id: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: f64,
    pub status: String,
}

pub const SILERO_VAD_ID: &str = "silero-vad-v6.2";

pub fn curated_catalog() -> Vec<ModelInfo> {
    vec![
        ModelInfo {
            id: "cohere-transcribe-2-nano".to_string(),
            name: "Cohere Transcribe 2 Nano (Q8_0)".to_string(),
            description: "Fast 450M model with Korean & English support, word timestamps, and Clean/Verbatim mode.".to_string(),
            filename: "cohere-transcribe-2.0-nano-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf/resolve/main/cohere-transcribe-2.0-nano-Q8_0.gguf".to_string(),
            approx_size_mb: 500,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: true,
            is_vad: false,
            is_custom: false,
            recommended: true,
        },
        ModelInfo {
            id: "cohere-transcribe-2".to_string(),
            name: "Cohere Transcribe 2 (Q8_0)".to_string(),
            description: "High-accuracy 2B model for Korean, English, and 14 languages with Clean/Verbatim mode.".to_string(),
            filename: "cohere-transcribe-2.0-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf/resolve/main/cohere-transcribe-2.0-Q8_0.gguf".to_string(),
            approx_size_mb: 2350,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: true,
            is_vad: false,
            is_custom: false,
            recommended: false,
        },
        ModelInfo {
            id: "whisper-large-v3-turbo".to_string(),
            name: "Whisper Large v3 Turbo (Q8_0)".to_string(),
            description: "Multilingual 99-language Whisper model with fast Metal inference.".to_string(),
            filename: "whisper-large-v3-turbo-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/whisper-large-v3-turbo-gguf/resolve/main/whisper-large-v3-turbo-Q8_0.gguf".to_string(),
            approx_size_mb: 874,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: false,
            is_vad: false,
            is_custom: false,
            recommended: false,
        },
        ModelInfo {
            id: SILERO_VAD_ID.to_string(),
            name: "Silero VAD v6.2 (F32)".to_string(),
            description: "Lightweight voice activity detector for pause-aware live transcription.".to_string(),
            filename: "silero-vad-v6.2-F32.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/silero-vad-v6.2-gguf/resolve/main/silero-vad-v6.2-F32.gguf".to_string(),
            approx_size_mb: 2,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: false,
            is_vad: true,
            is_custom: false,
            recommended: false,
        },
    ]
}

pub struct ModelManager {
    models_dir: PathBuf,
    cancellations: Mutex<HashMap<String, Arc<AtomicBool>>>,
}

impl ModelManager {
    pub fn new(models_dir: PathBuf) -> AppResult<Self> {
        std::fs::create_dir_all(&models_dir)?;
        Ok(Self {
            models_dir,
            cancellations: Mutex::new(HashMap::new()),
        })
    }

    pub fn list_models(&self) -> AppResult<Vec<ModelInfo>> {
        let mut catalog = curated_catalog();
        let mut known_files = std::collections::HashSet::new();

        for item in &mut catalog {
            known_files.insert(item.filename.clone());
            let path = self.models_dir.join(&item.filename);
            if let Ok(meta) = std::fs::metadata(&path) {
                if meta.is_file() && meta.len() > 0 {
                    item.installed = true;
                    item.installed_size_bytes = Some(meta.len());
                    item.local_path = Some(path.to_string_lossy().into_owned());
                }
            }
        }

        if let Ok(entries) = std::fs::read_dir(&self.models_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) != Some("gguf") {
                    continue;
                }
                let Some(filename) = path.file_name().and_then(|n| n.to_str()) else {
                    continue;
                };
                if known_files.contains(filename) {
                    continue;
                }
                let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
                let stem = path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or(filename);
                catalog.push(ModelInfo {
                    id: format!("custom:{stem}"),
                    name: stem.to_string(),
                    description: "Imported local GGUF model".to_string(),
                    filename: filename.to_string(),
                    download_url: String::new(),
                    approx_size_mb: size / (1024 * 1024),
                    installed: true,
                    installed_size_bytes: Some(size),
                    local_path: Some(path.to_string_lossy().into_owned()),
                    supports_clean_mode: filename.to_lowercase().contains("cohere"),
                    is_vad: false,
                    is_custom: true,
                    recommended: false,
                });
            }
        }

        Ok(catalog)
    }

    pub fn resolve_model_path(&self, model_id: &str) -> AppResult<PathBuf> {
        let models = self.list_models()?;
        let found = models
            .into_iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| AppError::NotFound(format!("Unknown model: {model_id}")))?;
        if let Some(path) = found.local_path {
            Ok(PathBuf::from(path))
        } else {
            Err(AppError::Model(format!(
                "Model '{}' is not downloaded yet. Open Settings → Models to download it.",
                found.name
            )))
        }
    }

    pub fn vad_model_path(&self) -> Option<PathBuf> {
        self.resolve_model_path(SILERO_VAD_ID).ok()
    }

    pub fn cancel_download(&self, model_id: &str) {
        if let Ok(map) = self.cancellations.lock() {
            if let Some(flag) = map.get(model_id) {
                flag.store(true, Ordering::SeqCst);
            }
        }
    }

    pub fn delete_model(&self, model_id: &str) -> AppResult<()> {
        let models = self.list_models()?;
        let found = models
            .into_iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| AppError::NotFound(format!("Model {model_id}")))?;
        let path = self.models_dir.join(&found.filename);
        if path.exists() {
            std::fs::remove_file(path)?;
        }
        Ok(())
    }

    pub fn import_local_model(&self, source_path: &Path) -> AppResult<ModelInfo> {
        if source_path.extension().and_then(|e| e.to_str()) != Some("gguf") {
            return Err(AppError::InvalidInput(
                "Only .gguf model files can be imported.".to_string(),
            ));
        }
        let filename = source_path
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| AppError::InvalidInput("Invalid model filename".to_string()))?;
        let dest = self.models_dir.join(filename);
        std::fs::copy(source_path, &dest)?;

        let models = self.list_models()?;
        models
            .into_iter()
            .find(|m| m.filename == filename)
            .ok_or_else(|| AppError::Model("Imported model could not be indexed".to_string()))
    }

    pub async fn download_model(&self, app: &AppHandle, model_id: &str) -> AppResult<ModelInfo> {
        let catalog = curated_catalog();
        let spec = catalog
            .iter()
            .find(|m| m.id == model_id)
            .cloned()
            .ok_or_else(|| AppError::NotFound(format!("Model {model_id}")))?;

        // Automatically ensure Silero VAD is downloaded when downloading any ASR model
        if !spec.is_vad && self.vad_model_path().is_none() {
            if let Some(vad_spec) = catalog.iter().find(|m| m.id == SILERO_VAD_ID) {
                let _ = self.download_single(app, vad_spec).await;
            }
        }

        self.download_single(app, &spec).await?;
        let models = self.list_models()?;
        models
            .into_iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| AppError::Model("Downloaded model missing".to_string()))
    }

    async fn download_single(&self, app: &AppHandle, spec: &ModelInfo) -> AppResult<()> {
        let cancel_flag = Arc::new(AtomicBool::new(false));
        {
            let mut map = self
                .cancellations
                .lock()
                .map_err(|_| AppError::Model("Download state lock poisoned".to_string()))?;
            map.insert(spec.id.clone(), Arc::clone(&cancel_flag));
        }

        let part_path = self.models_dir.join(format!("{}.part", spec.filename));
        let final_path = self.models_dir.join(&spec.filename);

        let result = async {
            let client = reqwest::Client::builder()
                .user_agent("Sokgi/0.1")
                .build()?;
            let response = client.get(&spec.download_url).send().await?.error_for_status()?;
            let total_bytes = response.content_length();

            let mut file = tokio::fs::File::create(&part_path).await?;
            let mut stream = response.bytes_stream();
            let mut downloaded: u64 = 0;
            let mut last_emit: u64 = 0;

            let _ = app.emit(
                "model-download-progress",
                DownloadProgressEvent {
                    model_id: spec.id.clone(),
                    downloaded_bytes: 0,
                    total_bytes,
                    percent: 0.0,
                    status: "downloading".to_string(),
                },
            );

            while let Some(chunk) = stream.next().await {
                if cancel_flag.load(Ordering::SeqCst) {
                    let _ = tokio::fs::remove_file(&part_path).await;
                    let _ = app.emit(
                        "model-download-progress",
                        DownloadProgressEvent {
                            model_id: spec.id.clone(),
                            downloaded_bytes: downloaded,
                            total_bytes,
                            percent: 0.0,
                            status: "cancelled".to_string(),
                        },
                    );
                    return Err(AppError::Model("Download cancelled".to_string()));
                }

                let bytes = chunk?;
                file.write_all(&bytes).await?;
                downloaded += bytes.len() as u64;

                if downloaded - last_emit >= 256 * 1024 {
                    last_emit = downloaded;
                    let percent = total_bytes
                        .map(|t| (downloaded as f64 / t as f64) * 100.0)
                        .unwrap_or(0.0);
                    let _ = app.emit(
                        "model-download-progress",
                        DownloadProgressEvent {
                            model_id: spec.id.clone(),
                            downloaded_bytes: downloaded,
                            total_bytes,
                            percent,
                            status: "downloading".to_string(),
                        },
                    );
                }
            }

            file.flush().await?;
            drop(file);
            tokio::fs::rename(&part_path, &final_path).await?;

            let _ = app.emit(
                "model-download-progress",
                DownloadProgressEvent {
                    model_id: spec.id.clone(),
                    downloaded_bytes: downloaded,
                    total_bytes: Some(downloaded),
                    percent: 100.0,
                    status: "completed".to_string(),
                },
            );
            Ok(())
        }
        .await;

        if let Ok(mut map) = self.cancellations.lock() {
            map.remove(&spec.id);
        }

        if result.is_err() {
            let _ = std::fs::remove_file(&part_path);
        }

        result
    }
}
