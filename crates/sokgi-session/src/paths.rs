//! Where Sokgi keeps its data. Every app on this machine uses the same places.

use std::path::{Path, PathBuf};

/// The Desktop app's bundle identifier, which names the data folder.
pub const APP_IDENTIFIER: &str = "com.sokgi.app";

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DataDirs {
    /// Sessions database, saved audio and cache.
    pub data: PathBuf,
    /// Downloaded and imported models. Kept out of Windows' Roaming profile,
    /// which may be synced between machines.
    pub models: PathBuf,
}

impl DataDirs {
    /// The folders for this user, matching Tauri's `app_data_dir` and
    /// `app_local_data_dir` for [`APP_IDENTIFIER`].
    pub fn for_current_user() -> Option<Self> {
        Some(Self::under(&dirs::data_dir()?, &dirs::data_local_dir()?))
    }

    fn under(data_root: &Path, local_root: &Path) -> Self {
        Self {
            data: data_root.join(APP_IDENTIFIER),
            models: local_root.join(APP_IDENTIFIER).join("models"),
        }
    }

    pub fn database(&self) -> PathBuf {
        self.data.join("sokgi.db")
    }

    pub fn audio(&self) -> PathBuf {
        self.data.join("audio")
    }

    pub fn cache(&self) -> PathBuf {
        self.data.join("cache")
    }

    /// Create every folder that does not exist yet.
    pub fn create_all(&self) -> std::io::Result<()> {
        for dir in [&self.data, &self.models, &self.audio(), &self.cache()] {
            std::fs::create_dir_all(dir)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn models_live_under_local_app_data() {
        let dirs = DataDirs::under(Path::new("/roaming"), Path::new("/local"));
        assert_eq!(
            dirs.database(),
            Path::new("/roaming/com.sokgi.app/sokgi.db")
        );
        assert_eq!(dirs.audio(), Path::new("/roaming/com.sokgi.app/audio"));
        assert_eq!(dirs.models, Path::new("/local/com.sokgi.app/models"));
    }

    #[cfg(not(windows))]
    #[test]
    fn models_stay_next_to_the_database_outside_windows() {
        let dirs = DataDirs::for_current_user().unwrap();
        assert_eq!(dirs.models, dirs.data.join("models"));
    }
}
