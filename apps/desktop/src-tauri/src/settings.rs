//! Desktop settings: the shared settings plus the desktop app's own.

use serde::{Deserialize, Serialize};
use sokgi_session::db::{Database, SharedSettings};
use sokgi_session::error::AppResult;

const DESKTOP_SETTINGS_KEY: &str = "desktop_settings";

/// Settings only the Desktop app uses.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct DesktopSettings {
    pub theme: String,
    pub show_timestamps: bool,
    pub auto_scroll: bool,
    pub font_size: String,
    pub global_shortcut: Option<String>,
}

impl Default for DesktopSettings {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            show_timestamps: true,
            auto_scroll: true,
            font_size: "default".to_string(),
            global_shortcut: None,
        }
    }
}

/// The flat settings object the webview reads and writes.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
pub struct AppSettings {
    #[serde(flatten)]
    pub shared: SharedSettings,
    #[serde(flatten)]
    pub desktop: DesktopSettings,
}

pub fn load_desktop(db: &Database) -> AppResult<DesktopSettings> {
    db.get_setting(DESKTOP_SETTINGS_KEY)
}

pub fn save_desktop(db: &Database, settings: &DesktopSettings) -> AppResult<()> {
    db.save_setting(DESKTOP_SETTINGS_KEY, settings)
}

pub fn load(db: &Database) -> AppResult<AppSettings> {
    Ok(AppSettings {
        shared: db.get_shared_settings()?,
        desktop: load_desktop(db)?,
    })
}

pub fn save(db: &Database, settings: &AppSettings) -> AppResult<()> {
    db.save_shared_settings(&settings.shared)?;
    save_desktop(db, &settings.desktop)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The webview's settings object, as 1.1 sent it.
    const WEBVIEW_JSON: &str = r#"{"theme":"light","showTimestamps":false,"autoScroll":true,"fontSize":"large","defaultModel":"whisper-large-v3-turbo","defaultLanguage":"Korean","defaultTranscriptMode":"verbatim","audioFormat":"flac","globalShortcut":"CmdOrCtrl+Shift+R","autoCheckUpdates":false}"#;

    #[test]
    fn webview_sees_the_same_flat_settings_object() {
        let parsed: AppSettings = serde_json::from_str(WEBVIEW_JSON).unwrap();
        assert_eq!(parsed.desktop.font_size, "large");
        assert_eq!(parsed.shared.default_language, "Korean");
        assert!(!parsed.shared.auto_check_updates);

        let round: serde_json::Value = serde_json::to_value(&parsed).unwrap();
        let original: serde_json::Value = serde_json::from_str(WEBVIEW_JSON).unwrap();
        assert_eq!(round, original);
    }

    #[test]
    fn settings_round_trip_through_both_keys() {
        let path = std::env::temp_dir().join(format!("sokgi-settings-{}.db", std::process::id()));
        let _ = std::fs::remove_file(&path);
        let db = Database::open(&path).unwrap();
        let settings: AppSettings = serde_json::from_str(WEBVIEW_JSON).unwrap();
        save(&db, &settings).unwrap();
        assert_eq!(load(&db).unwrap(), settings);
        drop(db);
        let _ = std::fs::remove_file(&path);
    }
}
