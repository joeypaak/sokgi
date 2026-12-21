mod commands;
mod settings;
mod tray;

use sokgi_session::{audio, db, error, recorder};

use std::sync::{Arc, Mutex};
use std::time::Duration;

#[cfg(target_os = "macos")]
use tauri::WindowEvent;
use tauri::{Emitter, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::commands::AppState;
use crate::db::Database;
use crate::recorder::RecordingManager;
use sokgi_core::{models::ModelManager, TranscribeCppEngine};
use sokgi_session::paths::DataDirs;
use sokgi_session::watch::watch_external_changes;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            // Shared with the Terminal app (docs/adr/0002-shared-data-store.md).
            let dirs = DataDirs::for_current_user().ok_or("No data folder for this user")?;
            dirs.create_all()?;
            let (data_dir, models_dir) = (dirs.data.clone(), dirs.models.clone());
            let (audio_dir, cache_dir) = (dirs.audio(), dirs.cache());

            let database = Database::open(&dirs.database())?;
            let initial_settings = settings::load_desktop(&database)?;

            if let Some(ref shortcut) = initial_settings.global_shortcut {
                let trimmed = shortcut.trim();
                if !trimmed.is_empty() {
                    let _ = app.global_shortcut().on_shortcut(
                        trimmed,
                        |app_handle, _shortcut, event| {
                            if event.state == ShortcutState::Pressed {
                                let _ = app_handle.emit("tray-toggle-recording", ());
                            }
                        },
                    );
                }
            }

            let state = AppState {
                db: Arc::new(Mutex::new(database)),
                models: Arc::new(ModelManager::new(models_dir)?),
                asr: Arc::new(TranscribeCppEngine::new()),
                recorder: Arc::new(RecordingManager::new()),
                import_cancel: Arc::new(Mutex::new(None)),
                data_dir,
                audio_dir,
                cache_dir,
            };

            // Refresh the UI when the Terminal app writes to the shared store.
            let handle = app.handle().clone();
            let watcher =
                watch_external_changes(Arc::clone(&state.db), Duration::from_secs(1), move || {
                    let _ = handle.emit("data-changed", ());
                });
            app.manage(watcher);

            app.manage(state);
            tray::setup_tray(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            #[cfg(target_os = "macos")]
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (window, event);
        })
        .invoke_handler(tauri::generate_handler![
            commands::list_sessions,
            commands::get_session,
            commands::create_session,
            commands::rename_session,
            commands::toggle_pin_session,
            commands::delete_session,
            commands::update_session_meta,
            commands::update_session_notes,
            commands::update_segment,
            commands::delete_segment,
            commands::search_sessions,
            commands::get_settings,
            commands::update_settings,
            commands::open_data_folder,
            commands::open_model_page,
            commands::set_global_shortcut,
            commands::list_models,
            commands::download_model,
            commands::cancel_model_download,
            commands::delete_model,
            commands::import_local_model,
            commands::get_recording_status,
            commands::start_recording,
            commands::stop_recording,
            commands::delete_session_audio,
            commands::get_playable_audio_path,
            commands::retranscribe_session,
            commands::transcribe_audio_file,
            commands::cancel_import_transcription,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Sokgi")
        .run(|app_handle, event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen {
                has_visible_windows,
                ..
            } = event
            {
                if !has_visible_windows {
                    if let Some(window) = app_handle.get_webview_window("main") {
                        let _ = window.show();
                        let _ = window.unminimize();
                        let _ = window.set_focus();
                    }
                }
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}
