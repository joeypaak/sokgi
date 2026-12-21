use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use serde::Serialize;
use sokgi_core::{
    catalog::{ModelInfo, SourcePage},
    models::ModelManager,
    transcription::FileTranscriber,
    AsrEngine, CancelToken, TranscribeRequest, TranscribedChunk,
};
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tauri_plugin_opener::OpenerExt;
use uuid::Uuid;

use crate::audio::codec::{encode_pcm16k, ensure_playable_audio};
use crate::audio::{AudioFormat, AudioSource};
use crate::db::{AppSettings, Database, SearchHit, Session, TranscriptSegment};
use crate::error::{AppError, AppResult};
use crate::recorder::{
    RecorderEvent, RecorderEvents, RecordingManager, RecordingStatus, StartRecordingParams,
};

fn session_segments(chunks: Vec<TranscribedChunk>) -> Vec<TranscriptSegment> {
    chunks
        .into_iter()
        .map(|chunk| TranscriptSegment {
            id: Uuid::new_v4().to_string(),
            timestamp_sec: chunk.start_sec,
            end_sec: Some(chunk.end_sec),
            speaker: None,
            text: chunk.text,
        })
        .collect()
}

pub struct AppState {
    pub db: Arc<Mutex<Database>>,
    pub models: Arc<ModelManager>,
    pub asr: Arc<dyn AsrEngine>,
    pub recorder: Arc<RecordingManager>,
    pub import_cancel: Arc<Mutex<Option<CancelToken>>>,
    pub data_dir: PathBuf,
    pub audio_dir: PathBuf,
    pub cache_dir: PathBuf,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportProgressEvent {
    pub filename: String,
    pub percent: u32,
    pub stage: String,
}

#[tauri::command]
pub fn list_sessions(state: State<'_, AppState>) -> AppResult<Vec<Session>> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.list_sessions()
}

#[tauri::command]
pub fn get_session(state: State<'_, AppState>, id: String) -> AppResult<Session> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.get_session(&id)
}

#[tauri::command]
pub fn create_session(
    state: State<'_, AppState>,
    title: String,
    kind: Option<String>,
    language: Option<String>,
    model: Option<String>,
    transcript_mode: Option<String>,
    audio_source: Option<String>,
) -> AppResult<Session> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    let settings = db.get_settings()?;
    db.create_session(
        &title,
        kind.as_deref().unwrap_or("live"),
        language.as_deref().unwrap_or(&settings.default_language),
        model.as_deref().unwrap_or(&settings.default_model),
        transcript_mode
            .as_deref()
            .unwrap_or(&settings.default_transcript_mode),
        audio_source.as_deref().unwrap_or("mic"),
    )
}

#[tauri::command]
pub fn rename_session(state: State<'_, AppState>, id: String, title: String) -> AppResult<()> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.rename_session(&id, &title)
}

#[tauri::command]
pub fn toggle_pin_session(state: State<'_, AppState>, id: String) -> AppResult<bool> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.toggle_pin_session(&id)
}

#[tauri::command]
pub fn delete_session(state: State<'_, AppState>, id: String) -> AppResult<()> {
    if state.recorder.status().session_id.as_deref() == Some(id.as_str()) {
        let _ = state.recorder.stop();
    }
    let audio_path = {
        let db = state
            .db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        db.delete_session(&id)?
    };
    if let Some(path) = audio_path {
        let _ = std::fs::remove_file(path);
    }
    Ok(())
}

#[tauri::command]
pub fn update_session_meta(
    state: State<'_, AppState>,
    id: String,
    language: Option<String>,
    model: Option<String>,
    transcript_mode: Option<String>,
    audio_source: Option<String>,
) -> AppResult<()> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.update_session_meta(
        &id,
        language.as_deref(),
        model.as_deref(),
        transcript_mode.as_deref(),
        audio_source.as_deref(),
    )
}

#[tauri::command]
pub fn update_session_notes(
    state: State<'_, AppState>,
    id: String,
    notes: String,
) -> AppResult<()> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.update_session_notes(&id, &notes)
}

#[tauri::command]
pub fn update_segment(
    state: State<'_, AppState>,
    session_id: String,
    segment_id: String,
    text: String,
) -> AppResult<()> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.update_segment(&session_id, &segment_id, &text)
}

#[tauri::command]
pub fn delete_segment(
    state: State<'_, AppState>,
    session_id: String,
    segment_id: String,
) -> AppResult<()> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.delete_segment(&session_id, &segment_id)
}

#[tauri::command]
pub fn search_sessions(state: State<'_, AppState>, query: String) -> AppResult<Vec<SearchHit>> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.search_sessions(&query)
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> AppResult<AppSettings> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.get_settings()
}

#[tauri::command]
pub fn update_settings(state: State<'_, AppState>, settings: AppSettings) -> AppResult<()> {
    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    db.save_settings(&settings)
}

#[tauri::command]
pub fn open_data_folder(app: AppHandle, state: State<'_, AppState>) -> AppResult<()> {
    let path_str = state.data_dir.to_string_lossy().into_owned();
    app.opener()
        .open_path(path_str, None::<&str>)
        .map_err(|e| AppError::Io(std::io::Error::other(e.to_string())))
}

/// Open a catalog model's original or GGUF page. Only catalog URLs can be
/// opened, never one supplied by the webview.
#[tauri::command]
pub fn open_model_page(
    app: AppHandle,
    state: State<'_, AppState>,
    model_id: String,
    page: SourcePage,
) -> AppResult<()> {
    let url = state
        .models
        .list_models()?
        .into_iter()
        .find(|m| m.id == model_id)
        .and_then(|m| m.source)
        .map(|source| source.url(page).to_string())
        .ok_or_else(|| sokgi_core::Error::NotFound(format!("No page for model {model_id}")))?;
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| AppError::Io(std::io::Error::other(e.to_string())))
}

#[tauri::command]
pub fn set_global_shortcut(
    app: AppHandle,
    state: State<'_, AppState>,
    shortcut: Option<String>,
) -> AppResult<()> {
    let _ = app.global_shortcut().unregister_all();

    if let Some(ref key) = shortcut {
        let trimmed = key.trim();
        if !trimmed.is_empty() {
            app.global_shortcut()
                .on_shortcut(trimmed, |app_handle, _shortcut, event| {
                    if event.state == ShortcutState::Pressed {
                        let _ = app_handle.emit("tray-toggle-recording", ());
                    }
                })
                .map_err(|e| {
                    AppError::InvalidInput(format!("Invalid shortcut '{trimmed}': {e}"))
                })?;
        }
    }

    let db = state
        .db
        .lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
    let mut settings = db.get_settings()?;
    settings.global_shortcut = shortcut.filter(|s| !s.trim().is_empty());
    db.save_settings(&settings)
}

#[tauri::command]
pub fn list_models(state: State<'_, AppState>) -> AppResult<Vec<ModelInfo>> {
    state.models.list_models().map_err(Into::into)
}

#[tauri::command]
pub async fn download_model(
    app: AppHandle,
    state: State<'_, AppState>,
    model_id: String,
    quant: Option<String>,
) -> AppResult<ModelInfo> {
    let models = Arc::clone(&state.models);
    models
        .download_model(&model_id, quant.as_deref(), |event| {
            let _ = app.emit("model-download-progress", event);
        })
        .await
        .map_err(Into::into)
}

#[tauri::command]
pub fn cancel_model_download(state: State<'_, AppState>, model_id: String) {
    state.models.cancel_download(&model_id);
}

#[tauri::command]
pub fn delete_model(state: State<'_, AppState>, model_id: String) -> AppResult<()> {
    state.asr.unload_if_matches(&model_id);
    state.models.delete_model(&model_id).map_err(Into::into)
}

#[tauri::command]
pub fn import_local_model(state: State<'_, AppState>, path: String) -> AppResult<ModelInfo> {
    state
        .models
        .import_local_model(Path::new(&path))
        .map_err(Into::into)
}

#[tauri::command]
pub fn get_recording_status(state: State<'_, AppState>) -> RecordingStatus {
    state.recorder.status()
}

#[tauri::command]
pub fn start_recording(
    app: AppHandle,
    state: State<'_, AppState>,
    session_id: String,
) -> AppResult<RecordingStatus> {
    let (session, settings) = {
        let db = state
            .db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        (db.get_session(&session_id)?, db.get_settings()?)
    };

    let model_path = state.models.resolve_model_path(&session.model)?;
    let vad_model_path = state.models.vad_model_path();

    let params = StartRecordingParams {
        session_id: session.id.clone(),
        source: AudioSource::parse(&session.audio_source),
        model_id: session.model.clone(),
        model_path,
        vad_model_path,
        language: session.language.clone(),
        clean_mode: session.transcript_mode != "verbatim",
        audio_format: AudioFormat::parse(&settings.audio_format),
        existing_audio_path: session.audio_path.map(PathBuf::from),
        initial_duration_sec: session.duration_sec,
        audio_dir: state.audio_dir.clone(),
    };

    state.recorder.start(
        recorder_events(app),
        Arc::clone(&state.db),
        Arc::clone(&state.asr),
        params,
    )
}

/// Forward recorder events to the webview under their established event names.
fn recorder_events(app: AppHandle) -> RecorderEvents {
    Box::new(move |event| {
        let _ = match event {
            RecorderEvent::Draft(e) => app.emit("transcript-draft", e),
            RecorderEvent::Committed(e) => app.emit("transcript-committed", e),
            RecorderEvent::Level(e) => app.emit("recording-level", e),
            RecorderEvent::Stopped(e) => app.emit("recording-stopped", e),
        };
    })
}

#[tauri::command]
pub fn stop_recording(state: State<'_, AppState>) -> AppResult<Option<String>> {
    state.recorder.stop()
}

#[tauri::command]
pub fn delete_session_audio(state: State<'_, AppState>, session_id: String) -> AppResult<()> {
    let audio_path = {
        let db = state
            .db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        let session = db.get_session(&session_id)?;
        db.set_session_audio(&session_id, None, None, None)?;
        session.audio_path
    };
    if let Some(path) = audio_path {
        let _ = std::fs::remove_file(path);
    }
    Ok(())
}

#[tauri::command]
pub fn get_playable_audio_path(
    state: State<'_, AppState>,
    session_id: String,
) -> AppResult<Option<String>> {
    let audio_path = {
        let db = state
            .db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        db.get_session(&session_id)?.audio_path
    };

    let Some(path) = audio_path else {
        return Ok(None);
    };
    let playable = ensure_playable_audio(Path::new(&path), &state.cache_dir)?;
    Ok(Some(playable.to_string_lossy().into_owned()))
}

#[tauri::command]
pub async fn retranscribe_session(
    state: State<'_, AppState>,
    session_id: String,
) -> AppResult<Session> {
    let session = {
        let db = state
            .db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        db.get_session(&session_id)?
    };

    let audio_path = session.audio_path.clone().ok_or_else(|| {
        AppError::NotFound("This session has no saved audio file to re-transcribe.".into())
    })?;
    let model_path = state.models.resolve_model_path(&session.model)?;
    let vad_path = state.models.vad_model_path();
    let asr = Arc::clone(&state.asr);
    let db = Arc::clone(&state.db);
    let model_id = session.model.clone();
    let req = TranscribeRequest {
        language: Some(session.language.clone()),
        clean_mode: session.transcript_mode != "verbatim",
    };

    tokio::task::spawn_blocking(move || {
        let transcript = FileTranscriber {
            engine: asr.as_ref(),
            model_id: &model_id,
            model_path: &model_path,
            vad_path: vad_path.as_deref(),
            request: &req,
        }
        .run(Path::new(&audio_path), &CancelToken::new(), None, |_| {})?;
        let duration_sec = transcript.duration_sec;
        let segments = session_segments(transcript.chunks);

        let db_guard = db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        db_guard.replace_segments(&session_id, &segments, duration_sec)?;
        db_guard.get_session(&session_id)
    })
    .await
    .map_err(|e| AppError::Asr(format!("Re-transcription task failed: {e}")))?
}

#[tauri::command]
pub fn cancel_import_transcription(state: State<'_, AppState>) {
    if let Ok(guard) = state.import_cancel.lock() {
        if let Some(token) = guard.as_ref() {
            token.cancel();
        }
    }
}

#[tauri::command]
pub async fn transcribe_audio_file(
    app: AppHandle,
    state: State<'_, AppState>,
    file_path: String,
    model: Option<String>,
    language: Option<String>,
    transcript_mode: Option<String>,
) -> AppResult<Session> {
    let settings = {
        let db = state
            .db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        db.get_settings()?
    };

    let chosen_model = model
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| settings.default_model.clone());
    let chosen_language = language
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| settings.default_language.clone());
    let chosen_mode = transcript_mode
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| settings.default_transcript_mode.clone());

    let model_path = state.models.resolve_model_path(&chosen_model)?;
    let vad_path = state.models.vad_model_path();
    let asr = Arc::clone(&state.asr);
    let db = Arc::clone(&state.db);
    let audio_dir = state.audio_dir.clone();
    let format = AudioFormat::parse(&settings.audio_format);
    let cancel = CancelToken::new();
    let import_cancel = Arc::clone(&state.import_cancel);
    if let Ok(mut guard) = import_cancel.lock() {
        *guard = Some(cancel.clone());
    }

    let result = tokio::task::spawn_blocking(move || {
        let path = Path::new(&file_path);
        let filename = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("Imported Audio")
            .to_string();
        let title = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("Imported Audio")
            .to_string();

        let emit_cancelled = || {
            let _ = app.emit(
                "import-progress",
                ImportProgressEvent {
                    filename: filename.clone(),
                    percent: 100,
                    stage: "Cancelled".to_string(),
                },
            );
        };

        if cancel.is_cancelled() {
            emit_cancelled();
            return Err(AppError::Cancelled);
        }

        let _ = app.emit(
            "import-progress",
            ImportProgressEvent {
                filename: filename.clone(),
                percent: 15,
                stage: "Decoding audio...".to_string(),
            },
        );

        let mut pcm = Vec::new();
        let req = TranscribeRequest {
            language: Some(chosen_language.clone()),
            clean_mode: chosen_mode != "verbatim",
        };
        let transcriber = FileTranscriber {
            engine: asr.as_ref(),
            model_id: &chosen_model,
            model_path: &model_path,
            vad_path: vad_path.as_deref(),
            request: &req,
        };
        let transcript = match transcriber.run(path, &cancel, Some(&mut pcm), |seconds| {
            if seconds == 0.0 {
                let _ = app.emit(
                    "import-progress",
                    ImportProgressEvent {
                        filename: filename.clone(),
                        percent: 45,
                        stage: "Transcribing locally...".to_string(),
                    },
                );
            }
        }) {
            Ok(transcript) => transcript,
            Err(sokgi_core::Error::Cancelled) => {
                emit_cancelled();
                return Err(AppError::Cancelled);
            }
            Err(err) => return Err(err.into()),
        };

        if cancel.is_cancelled() {
            emit_cancelled();
            return Err(AppError::Cancelled);
        }

        let _ = app.emit(
            "import-progress",
            ImportProgressEvent {
                filename: filename.clone(),
                percent: 85,
                stage: "Saving session...".to_string(),
            },
        );

        let duration_sec = transcript.duration_sec;
        let segments = session_segments(transcript.chunks);

        let session = {
            let db_guard = db
                .lock()
                .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
            let created = db_guard.create_session(
                &title,
                "import",
                &chosen_language,
                &chosen_model,
                &chosen_mode,
                "mic",
            )?;
            db_guard.append_segments(&created.id, &segments, duration_sec)?;
            created
        };

        let dest = audio_dir.join(format!("{}.{}", session.id, format.extension()));
        if encode_pcm16k(&pcm, format, &dest).is_ok() {
            let path_str = dest.to_string_lossy().into_owned();
            if let Ok(db_guard) = db.lock() {
                let _ = db_guard.set_session_audio(
                    &session.id,
                    Some(&path_str),
                    Some(format.extension()),
                    Some(duration_sec),
                );
            }
        }

        let _ = app.emit(
            "import-progress",
            ImportProgressEvent {
                filename,
                percent: 100,
                stage: "Done".to_string(),
            },
        );

        let db_guard = db
            .lock()
            .map_err(|_| AppError::Audio("DB lock poisoned".into()))?;
        db_guard.get_session(&session.id)
    })
    .await
    .map_err(|e| AppError::Asr(format!("File transcription failed: {e}")))?;

    if let Ok(mut guard) = import_cancel.lock() {
        *guard = None;
    }

    result
}
