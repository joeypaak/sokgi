use crate::{
    catalog::{curated_catalog, ModelInfo, SILERO_VAD_ID},
    download::download,
    CancelToken, CoreResult, Error,
};
use serde::Serialize;
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Mutex,
};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadProgressEvent {
    pub model_id: String,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: f64,
    pub status: String,
}

pub struct ModelManager {
    models_dir: PathBuf,
    cancellations: Mutex<HashMap<String, CancelToken>>,
}

impl ModelManager {
    pub fn new(models_dir: PathBuf) -> CoreResult<Self> {
        std::fs::create_dir_all(&models_dir)?;
        Ok(Self {
            models_dir,
            cancellations: Mutex::new(HashMap::new()),
        })
    }

    pub fn list_models(&self) -> CoreResult<Vec<ModelInfo>> {
        let mut catalog = curated_catalog();
        let mut known_files = std::collections::HashSet::new();

        for item in &mut catalog {
            known_files.insert(item.filename.clone());
            let path = self.models_dir.join(&item.filename);
            if let Ok(meta) = std::fs::metadata(&path) {
                if meta.is_file() && item.valid_size(meta.len()) {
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

    pub fn resolve_model_path(&self, model_id: &str) -> CoreResult<PathBuf> {
        let models = self.list_models()?;
        let found = models
            .into_iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| Error::NotFound(format!("Unknown model: {model_id}")))?;
        if let Some(path) = found.local_path {
            Ok(PathBuf::from(path))
        } else {
            Err(Error::Model(format!(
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
                flag.cancel();
            }
        }
    }

    pub fn delete_model(&self, model_id: &str) -> CoreResult<()> {
        let models = self.list_models()?;
        let found = models
            .into_iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| Error::NotFound(format!("Model {model_id}")))?;
        let path = self.models_dir.join(&found.filename);
        if path.exists() {
            std::fs::remove_file(path)?;
        }
        Ok(())
    }

    pub fn import_local_model(&self, source_path: &Path) -> CoreResult<ModelInfo> {
        if source_path.extension().and_then(|e| e.to_str()) != Some("gguf") {
            return Err(Error::InvalidInput(
                "Only .gguf model files can be imported.".to_string(),
            ));
        }
        let filename = source_path
            .file_name()
            .and_then(|n| n.to_str())
            .ok_or_else(|| Error::InvalidInput("Invalid model filename".to_string()))?;
        let dest = self.models_dir.join(filename);
        std::fs::copy(source_path, &dest)?;

        let models = self.list_models()?;
        models
            .into_iter()
            .find(|m| m.filename == filename)
            .ok_or_else(|| Error::Model("Imported model could not be indexed".to_string()))
    }

    pub async fn download_model(
        &self,
        model_id: &str,
        mut report: impl FnMut(DownloadProgressEvent),
    ) -> CoreResult<ModelInfo> {
        let catalog = curated_catalog();
        let spec = catalog
            .iter()
            .find(|m| m.id == model_id)
            .cloned()
            .ok_or_else(|| Error::NotFound(format!("Model {model_id}")))?;

        // Automatically ensure Silero VAD is downloaded when downloading any ASR model
        if !spec.is_vad && self.vad_model_path().is_none() {
            if let Some(vad_spec) = catalog.iter().find(|m| m.id == SILERO_VAD_ID) {
                let _ = self.download_single(vad_spec, &mut report).await;
            }
        }

        self.download_single(&spec, &mut report).await?;
        let models = self.list_models()?;
        models
            .into_iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| Error::Model("Downloaded model missing".to_string()))
    }

    async fn download_single(
        &self,
        spec: &ModelInfo,
        report: &mut impl FnMut(DownloadProgressEvent),
    ) -> CoreResult<()> {
        let token = CancelToken::new();
        {
            let mut map = self
                .cancellations
                .lock()
                .map_err(|_| Error::Model("Download state lock poisoned".into()))?;
            if map.contains_key(&spec.id) {
                return Err(Error::Model("Download already in progress".into()));
            }
            map.insert(spec.id.clone(), token.clone());
        }
        let result = download(&self.models_dir, spec, &token, report).await;
        if let Ok(mut map) = self.cancellations.lock() {
            map.remove(&spec.id);
        }
        result
    }
}

fn defaults() -> CoreResult<[ModelInfo; 2]> {
    let catalog = curated_catalog();
    let take = |id: &str| {
        catalog
            .iter()
            .find(|item| item.id == id)
            .cloned()
            .ok_or_else(|| Error::Model(format!("Missing catalog entry for {id}")))
    };
    Ok([take(crate::catalog::NANO_ID)?, take(SILERO_VAD_ID)?])
}

pub fn defaults_ready(dir: &Path) -> bool {
    defaults().is_ok_and(|items| items.iter().all(|model| model.installed_in(dir)))
}

pub(crate) fn ensure_defaults(
    dir: &Path,
    token: &CancelToken,
    progress: &mut impl FnMut(String),
) -> CoreResult<(ModelInfo, PathBuf)> {
    let [nano, silero] = defaults()?;
    std::fs::create_dir_all(dir)?;
    for model in [&nano, &silero] {
        if token.is_cancelled() {
            return Err(Error::Cancelled);
        }
        if model.installed_in(dir) {
            continue;
        }
        progress(format!("Downloading {}…", model.name));
        let mut last = 0;
        tokio::runtime::Builder::new_current_thread()
            .enable_all()
            .build()?
            .block_on(download(dir, model, token, &mut |event| {
                let percent = event.percent as u32;
                if percent != last {
                    progress(format!("Downloading {} · {percent}%", model.name));
                    last = percent;
                }
            }))?;
    }
    Ok((nano, dir.join(silero.filename)))
}
