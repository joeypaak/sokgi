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
            // One Quant per Model is expected; if a switch was interrupted
            // after the new file landed, the newest file wins.
            let mut newest: Option<(std::time::SystemTime, usize, u64)> = None;
            for (index, quant) in item.quants.iter_mut().enumerate() {
                known_files.insert(quant.filename.clone());
                let Ok(meta) = std::fs::metadata(self.models_dir.join(&quant.filename)) else {
                    continue;
                };
                if !meta.is_file() || meta.len() != quant.size_bytes {
                    continue;
                }
                quant.installed = true;
                let modified = meta.modified().unwrap_or(std::time::UNIX_EPOCH);
                if newest.is_none_or(|(time, _, _)| modified > time) {
                    newest = Some((modified, index, meta.len()));
                }
            }
            if let Some((_, index, size)) = newest {
                let quant = item.quants[index].quant.clone();
                if let Some(chosen) = item.with_quant(Some(&quant)) {
                    *item = chosen;
                }
                let path = self.models_dir.join(&item.filename);
                item.installed = true;
                item.installed_quant = Some(quant);
                item.installed_size_bytes = Some(size);
                item.local_path = Some(path.to_string_lossy().into_owned());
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
                    quants: Vec::new(),
                    installed_quant: None,
                    source: None,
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
        let mut files = vec![found.filename.clone()];
        files.extend(found.quants.iter().map(|q| q.filename.clone()));
        for file in files {
            let path = self.models_dir.join(file);
            if path.exists() {
                std::fs::remove_file(path)?;
            }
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

    /// Download one Quant of a Model (Standard when `quant` is `None`).
    /// Once it is verified, any other Quant of that Model is deleted, so a
    /// failed or cancelled switch leaves the previous Quant in place.
    pub async fn download_model(
        &self,
        model_id: &str,
        quant: Option<&str>,
        mut report: impl FnMut(DownloadProgressEvent),
    ) -> CoreResult<ModelInfo> {
        let catalog = curated_catalog();
        let model = catalog
            .iter()
            .find(|m| m.id == model_id)
            .ok_or_else(|| Error::NotFound(format!("Model {model_id}")))?;
        let spec = model.with_quant(quant).ok_or_else(|| {
            Error::NotFound(format!("Quant {} of {model_id}", quant.unwrap_or("?")))
        })?;

        // Automatically ensure Silero VAD is downloaded when downloading any ASR model
        if !spec.is_vad && self.vad_model_path().is_none() {
            if let Some(vad_spec) = catalog.iter().find(|m| m.id == SILERO_VAD_ID) {
                let _ = self.download_single(vad_spec, &mut report).await;
            }
        }

        self.download_single(&spec, &mut report).await?;
        for other in spec.quants.iter().filter(|q| q.filename != spec.filename) {
            let path = self.models_dir.join(&other.filename);
            if path.exists() {
                std::fs::remove_file(path)?;
            }
        }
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::catalog::NANO_ID;

    fn fake_install(dir: &Path, model: &ModelInfo, quant: &str) {
        let q = model.quants.iter().find(|q| q.quant == quant).unwrap();
        let file = std::fs::File::create(dir.join(&q.filename)).unwrap();
        file.set_len(q.size_bytes).unwrap();
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("sokgi-models-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn lists_the_installed_quant() {
        let dir = temp_dir("list");
        let manager = ModelManager::new(dir.clone()).unwrap();
        let nano = curated_catalog()
            .into_iter()
            .find(|m| m.id == NANO_ID)
            .unwrap();
        fake_install(&dir, &nano, "Q4_K_M");

        let listed = manager.list_models().unwrap();
        let nano = listed.iter().find(|m| m.id == NANO_ID).unwrap();
        assert!(nano.installed);
        assert_eq!(nano.installed_quant.as_deref(), Some("Q4_K_M"));
        assert_eq!(nano.filename, "cohere-transcribe-2.0-nano-Q4_K_M.gguf");
        assert!(
            listed.iter().all(|m| !m.is_custom),
            "a Quant file must not look imported"
        );
        assert!(manager
            .resolve_model_path(NANO_ID)
            .unwrap()
            .ends_with(&nano.filename));

        manager.delete_model(NANO_ID).unwrap();
        assert!(!manager
            .list_models()
            .unwrap()
            .iter()
            .any(|m| m.id == NANO_ID && m.installed));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn standard_files_from_earlier_versions_still_count_as_installed() {
        let dir = temp_dir("legacy");
        let nano = curated_catalog()
            .into_iter()
            .find(|m| m.id == NANO_ID)
            .unwrap();
        fake_install(&dir, &nano, "Q8_0");
        assert!(nano.installed_in(&dir), "legacy Standard file counts as installed");
        let listed = ModelManager::new(dir.clone())
            .unwrap()
            .list_models()
            .unwrap();
        let nano = listed.iter().find(|m| m.id == NANO_ID).unwrap();
        assert_eq!(nano.installed_quant.as_deref(), Some("Q8_0"));
        let _ = std::fs::remove_dir_all(dir);
    }
}
