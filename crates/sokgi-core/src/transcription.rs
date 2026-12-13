use crate::{
    audio, models, AsrEngine, CancelToken, CoreResult, Error, TranscribeCppEngine,
    TranscribeRequest, TranscribedChunk, VadProcessor,
};
use std::path::Path;

pub struct FileTranscript {
    pub chunks: Vec<TranscribedChunk>,
    pub duration_sec: f64,
}

pub struct FileTranscriber<'a> {
    pub engine: &'a dyn AsrEngine,
    pub model_id: &'a str,
    pub model_path: &'a Path,
    pub vad_path: Option<&'a Path>,
    pub request: &'a TranscribeRequest,
}

impl FileTranscriber<'_> {
    /// Decode once. Only retain PCM when the caller needs to encode a session copy.
    pub fn run(
        &self,
        path: &Path,
        cancel: &CancelToken,
        mut capture: Option<&mut Vec<f32>>,
        mut processed: impl FnMut(f64),
    ) -> CoreResult<FileTranscript> {
        if cancel.is_cancelled() {
            return Err(Error::Cancelled);
        }
        let mut vad = self.vad_path.map(|path| VadProcessor::load(Some(path)));
        let mut segments = Vec::new();
        let mut start = 0.0;
        let mut window = Vec::new();
        let rate = audio::TARGET_SAMPLE_RATE as usize;

        // Bound memory even for multi-hour imports. Prefer breaks in speech.
        let mut feed = |samples: &[f32]| -> CoreResult<()> {
            if cancel.is_cancelled() {
                return Err(Error::Cancelled);
            }
            if let Some(pcm) = &mut capture {
                pcm.extend_from_slice(samples);
            }
            window.extend_from_slice(samples);
            if !samples.is_empty()
                && window.len() < 30 * rate
                && (window.len() < 15 * rate || vad.as_mut().is_none_or(|v| v.is_speech(samples)))
            {
                return Ok(());
            }
            if window.is_empty() {
                return Ok(());
            }
            if start == 0.0 {
                processed(0.0);
            }
            let end = start + window.len() as f64 / rate as f64;
            let speech = match &mut vad {
                Some(vad) => vad.speech_range(&window),
                None => Some(0..window.len()),
            };
            if let Some(range) = speech {
                let speech_start = start + range.start as f64 / rate as f64;
                let speech_end = start + range.end as f64 / rate as f64;
                for chunk in self.engine.transcribe_pcm_cancellable(
                    self.model_id,
                    self.model_path,
                    &window[range],
                    self.request,
                    Some(cancel),
                )? {
                    segments.push(TranscribedChunk {
                        start_sec: (speech_start + chunk.start_sec).min(speech_end),
                        end_sec: (speech_start + chunk.end_sec).min(speech_end),
                        text: chunk.text,
                    });
                }
            }
            start = end;
            window.clear();
            processed(end);
            Ok(())
        };
        audio::decode(path, &mut feed)?;
        feed(&[])?;
        Ok(FileTranscript {
            chunks: segments,
            duration_sec: start,
        })
    }
}

/// Blocking entry point for callers that use the default local model pair.
pub fn transcribe_default(
    dir: &Path,
    path: &Path,
    duration: f64,
    token: &CancelToken,
    mut progress: impl FnMut(String),
) -> CoreResult<FileTranscript> {
    let (model, vad_path) = models::ensure_defaults(dir, token, &mut progress)?;
    progress("Loading Cohere Transcribe…".into());
    let engine = TranscribeCppEngine::new();
    let model_path = dir.join(&model.filename);
    engine.ensure_loaded(&model.id, &model_path)?;
    let mut last_percent = None;
    progress("Transcribing…".into());
    let result = FileTranscriber {
        engine: &engine,
        model_id: &model.id,
        model_path: &model_path,
        vad_path: Some(&vad_path),
        request: &TranscribeRequest {
            language: None,
            clean_mode: true,
        },
    }
    .run(path, token, None, |end| {
        if end > 0.0 && duration > 0.0 {
            let percent = ((end / duration * 100.0) as u32).min(100);
            if last_percent != Some(percent) {
                progress(format!("Transcribing · {percent}%"));
                last_percent = Some(percent);
            }
        }
    })?;
    if last_percent != Some(100) {
        progress("Transcribing · 100%".into());
    }
    Ok(result)
}
