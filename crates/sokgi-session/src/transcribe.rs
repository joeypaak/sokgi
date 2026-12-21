//! Whole-file transcription into Sessions: Import and retranscribe.

use std::path::Path;
use std::sync::Mutex;

use sokgi_core::{
    models::ModelManager, transcription::FileTranscriber, AsrEngine, CancelToken,
    TranscribeRequest, TranscribedChunk,
};
use uuid::Uuid;

use crate::audio::codec::encode_pcm16k;
use crate::audio::AudioFormat;
use crate::db::{Database, Session, TranscriptSegment};
use crate::error::{AppError, AppResult};

/// Turn ASR chunks into Segments with fresh ids.
pub fn session_segments(chunks: Vec<TranscribedChunk>) -> Vec<TranscriptSegment> {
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

/// How far an Import has got.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ImportStage {
    Decoding,
    Transcribing,
    Saving,
    Done,
    Cancelled,
}

impl ImportStage {
    /// Rough overall progress, for a progress bar.
    pub fn percent(self) -> u32 {
        match self {
            Self::Decoding => 15,
            Self::Transcribing => 45,
            Self::Saving => 85,
            Self::Done | Self::Cancelled => 100,
        }
    }
}

/// Settings for one Import, already resolved from the user's defaults.
pub struct ImportOptions {
    pub model: String,
    pub language: String,
    pub transcript_mode: String,
    pub audio_format: AudioFormat,
}

fn lock(db: &Mutex<Database>) -> AppResult<std::sync::MutexGuard<'_, Database>> {
    db.lock()
        .map_err(|_| AppError::Audio("DB lock poisoned".into()))
}

/// Transcribe an audio file into a new Session of kind `import`, saving a
/// copy of its audio in `audio_dir`. Blocks until done; run it off the UI thread.
#[allow(clippy::too_many_arguments)]
pub fn import_file(
    db: &Mutex<Database>,
    models: &ModelManager,
    asr: &dyn AsrEngine,
    audio_dir: &Path,
    path: &Path,
    options: &ImportOptions,
    cancel: &CancelToken,
    mut progress: impl FnMut(ImportStage),
) -> AppResult<Session> {
    let model_path = models.resolve_model_path(&options.model)?;
    let vad_path = models.vad_model_path();
    let title = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Imported Audio")
        .to_string();

    if cancel.is_cancelled() {
        progress(ImportStage::Cancelled);
        return Err(AppError::Cancelled);
    }
    progress(ImportStage::Decoding);

    let mut pcm = Vec::new();
    let req = TranscribeRequest {
        language: Some(options.language.clone()),
        clean_mode: options.transcript_mode != "verbatim",
    };
    let transcriber = FileTranscriber {
        engine: asr,
        model_id: &options.model,
        model_path: &model_path,
        vad_path: vad_path.as_deref(),
        request: &req,
    };
    let transcript = match transcriber.run(path, cancel, Some(&mut pcm), |seconds| {
        if seconds == 0.0 {
            progress(ImportStage::Transcribing);
        }
    }) {
        Ok(transcript) => transcript,
        Err(sokgi_core::Error::Cancelled) => {
            progress(ImportStage::Cancelled);
            return Err(AppError::Cancelled);
        }
        Err(err) => return Err(err.into()),
    };

    if cancel.is_cancelled() {
        progress(ImportStage::Cancelled);
        return Err(AppError::Cancelled);
    }
    progress(ImportStage::Saving);

    let duration_sec = transcript.duration_sec;
    let segments = session_segments(transcript.chunks);
    let session = {
        let db = lock(db)?;
        let created = db.create_session(
            &title,
            "import",
            &options.language,
            &options.model,
            &options.transcript_mode,
            "mic",
        )?;
        db.append_segments(&created.id, &segments, duration_sec)?;
        created
    };

    let format = options.audio_format;
    let dest = audio_dir.join(format!("{}.{}", session.id, format.extension()));
    if encode_pcm16k(&pcm, format, &dest).is_ok() {
        let path_str = dest.to_string_lossy().into_owned();
        if let Ok(db) = db.lock() {
            let _ = db.set_session_audio(
                &session.id,
                Some(&path_str),
                Some(format.extension()),
                Some(duration_sec),
            );
        }
    }

    progress(ImportStage::Done);
    lock(db)?.get_session(&session.id)
}

/// Transcribe a Session's saved audio again with its current settings,
/// replacing all of its Segments.
pub fn retranscribe(
    db: &Mutex<Database>,
    models: &ModelManager,
    asr: &dyn AsrEngine,
    session_id: &str,
) -> AppResult<Session> {
    let session = lock(db)?.get_session(session_id)?;
    let audio_path = session.audio_path.clone().ok_or_else(|| {
        AppError::NotFound("This session has no saved audio file to re-transcribe.".into())
    })?;
    let model_path = models.resolve_model_path(&session.model)?;
    let vad_path = models.vad_model_path();
    let req = TranscribeRequest {
        language: Some(session.language.clone()),
        clean_mode: session.transcript_mode != "verbatim",
    };

    let transcript = FileTranscriber {
        engine: asr,
        model_id: &session.model,
        model_path: &model_path,
        vad_path: vad_path.as_deref(),
        request: &req,
    }
    .run(Path::new(&audio_path), &CancelToken::new(), None, |_| {})?;
    let duration_sec = transcript.duration_sec;
    let segments = session_segments(transcript.chunks);

    let db = lock(db)?;
    db.replace_segments(session_id, &segments, duration_sec)?;
    db.get_session(session_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{chunk, StubAsr};
    use std::path::PathBuf;

    struct Fixture {
        dir: PathBuf,
        db: Mutex<Database>,
        models: ModelManager,
    }

    impl Fixture {
        fn new() -> Self {
            let dir = std::env::temp_dir().join(format!("sokgi-test-{}", Uuid::new_v4()));
            std::fs::create_dir_all(dir.join("models")).unwrap();
            std::fs::write(dir.join("models/stub.gguf"), b"").unwrap();
            let models = ModelManager::new(dir.join("models")).unwrap();
            Self {
                db: Mutex::new(Database::open_in_memory().unwrap()),
                models,
                dir,
            }
        }

        /// A WAV file with 1.5 s of tone between silences.
        fn audio_file(&self) -> PathBuf {
            let mut pcm = chunk(false, 500);
            pcm.extend(chunk(true, 1_500));
            pcm.extend(chunk(false, 500));
            let path = self.dir.join("lecture notes.wav");
            encode_pcm16k(&pcm, AudioFormat::Wav, &path).unwrap();
            path
        }

        fn options(&self) -> ImportOptions {
            ImportOptions {
                model: "custom:stub".into(),
                language: "Korean".into(),
                transcript_mode: "verbatim".into(),
                audio_format: AudioFormat::Flac,
            }
        }
    }

    #[test]
    fn import_creates_a_session_with_segments_and_saved_audio() {
        let f = Fixture::new();
        let mut stages = Vec::new();
        let session = import_file(
            &f.db,
            &f.models,
            &StubAsr,
            &f.dir,
            &f.audio_file(),
            &f.options(),
            &CancelToken::new(),
            |stage| stages.push(stage),
        )
        .unwrap();

        use ImportStage::*;
        assert_eq!(stages, [Decoding, Transcribing, Saving, Done]);
        assert_eq!(session.kind, "import");
        assert_eq!(session.title, "lecture notes");
        assert_eq!(
            (
                session.language.as_str(),
                session.model.as_str(),
                session.transcript_mode.as_str()
            ),
            ("Korean", "custom:stub", "verbatim")
        );
        assert!(!session.segments.is_empty());
        assert!(
            (session.duration_sec - 2.5).abs() < 0.05,
            "{}",
            session.duration_sec
        );
        assert_eq!(session.audio_format.as_deref(), Some("flac"));
        assert!(Path::new(session.audio_path.as_deref().unwrap()).exists());
    }

    #[test]
    fn cancelled_import_creates_no_session() {
        let f = Fixture::new();
        let cancel = CancelToken::new();
        cancel.cancel();
        let mut stages = Vec::new();
        let result = import_file(
            &f.db,
            &f.models,
            &StubAsr,
            &f.dir,
            &f.audio_file(),
            &f.options(),
            &cancel,
            |stage| stages.push(stage),
        );
        assert!(matches!(result, Err(AppError::Cancelled)));
        assert_eq!(stages, [ImportStage::Cancelled]);
        assert!(f.db.lock().unwrap().list_sessions().unwrap().is_empty());
    }

    #[test]
    fn retranscribe_replaces_segments_from_saved_audio() {
        let f = Fixture::new();
        let session = import_file(
            &f.db,
            &f.models,
            &StubAsr,
            &f.dir,
            &f.audio_file(),
            &f.options(),
            &CancelToken::new(),
            |_| {},
        )
        .unwrap();
        let old_ids: Vec<_> = session.segments.iter().map(|s| s.id.clone()).collect();

        let again = retranscribe(&f.db, &f.models, &StubAsr, &session.id).unwrap();
        assert_eq!(again.segments.len(), old_ids.len());
        assert!(again.segments.iter().all(|s| !old_ids.contains(&s.id)));
    }

    #[test]
    fn retranscribe_without_audio_is_not_found() {
        let f = Fixture::new();
        let session =
            f.db.lock()
                .unwrap()
                .create_session("Live", "live", "English", "custom:stub", "clean", "mic")
                .unwrap();
        let result = retranscribe(&f.db, &f.models, &StubAsr, &session.id);
        assert!(matches!(result, Err(AppError::NotFound(_))));
    }
}
