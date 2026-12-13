use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use serde::Serialize;
use tauri::{AppHandle, Emitter};
use uuid::Uuid;

use crate::audio::codec::{decode_audio_to_pcm16k, encode_pcm16k};
use crate::audio::mic::start_mic_capture;
use crate::audio::{start_system_audio_capture, AudioFormat, AudioSource, CaptureHandle};
use crate::db::{Database, TranscriptSegment};
use crate::error::{AppError, AppResult};
use sokgi_core::{compute_rms, AsrEngine, TranscribeRequest, VadProcessor};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingStatus {
    pub is_recording: bool,
    pub session_id: Option<String>,
    pub elapsed_sec: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptDraftEvent {
    pub session_id: String,
    pub timestamp_sec: f64,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TranscriptCommittedEvent {
    pub session_id: String,
    pub segments: Vec<TranscriptSegment>,
    pub duration_sec: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingLevelEvent {
    pub session_id: String,
    pub level: f32,
    pub elapsed_sec: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecordingStoppedEvent {
    pub session_id: String,
    pub audio_path: Option<String>,
    pub audio_format: Option<String>,
    pub duration_sec: f64,
}

pub struct StartRecordingParams {
    pub session_id: String,
    pub source: AudioSource,
    pub model_id: String,
    pub model_path: PathBuf,
    pub vad_model_path: Option<PathBuf>,
    pub language: String,
    pub clean_mode: bool,
    pub audio_format: AudioFormat,
    pub existing_audio_path: Option<PathBuf>,
    pub initial_duration_sec: f64,
    pub audio_dir: PathBuf,
}

struct ActiveRecording {
    session_id: String,
    started_at: Instant,
    initial_duration_sec: f64,
    stop_flag: Arc<AtomicBool>,
    captures: Vec<Box<dyn CaptureHandle>>,
    worker: Option<JoinHandle<()>>,
}

pub struct RecordingManager {
    active: Mutex<Option<ActiveRecording>>,
}

impl RecordingManager {
    pub fn new() -> Self {
        Self {
            active: Mutex::new(None),
        }
    }

    pub fn status(&self) -> RecordingStatus {
        let guard = match self.active.lock() {
            Ok(g) => g,
            Err(_) => {
                return RecordingStatus {
                    is_recording: false,
                    session_id: None,
                    elapsed_sec: 0.0,
                };
            }
        };
        if let Some(rec) = guard.as_ref() {
            RecordingStatus {
                is_recording: true,
                session_id: Some(rec.session_id.clone()),
                elapsed_sec: rec.initial_duration_sec + rec.started_at.elapsed().as_secs_f64(),
            }
        } else {
            RecordingStatus {
                is_recording: false,
                session_id: None,
                elapsed_sec: 0.0,
            }
        }
    }

    pub fn start(
        &self,
        app: AppHandle,
        db: Arc<Mutex<Database>>,
        asr: Arc<dyn AsrEngine>,
        params: StartRecordingParams,
    ) -> AppResult<RecordingStatus> {
        let mut guard = self
            .active
            .lock()
            .map_err(|_| AppError::Audio("Recorder lock poisoned".to_string()))?;

        if guard.is_some() {
            return Err(AppError::Audio(
                "A recording is already active. Stop it before starting a new one.".to_string(),
            ));
        }

        // Pre-warm the ASR model before starting capture so live drafts are responsive.
        asr.ensure_loaded(&params.model_id, &params.model_path)?;

        let mut captures: Vec<Box<dyn CaptureHandle>> = Vec::new();
        let (mic_tx, mic_rx) = mpsc::channel::<Vec<f32>>();
        let (sys_tx, sys_rx) = mpsc::channel::<Vec<f32>>();

        match params.source {
            AudioSource::Mic => {
                captures.push(start_mic_capture(mic_tx)?);
            }
            AudioSource::System => {
                captures.push(start_system_audio_capture(sys_tx)?);
            }
            AudioSource::Both => {
                captures.push(start_mic_capture(mic_tx)?);
                captures.push(start_system_audio_capture(sys_tx)?);
            }
        }

        let stop_flag = Arc::new(AtomicBool::new(false));
        let worker_stop = Arc::clone(&stop_flag);
        let session_id = params.session_id.clone();
        let initial_duration_sec = params.initial_duration_sec;

        let worker = std::thread::spawn(move || {
            run_recording_worker(app, db, asr, params, mic_rx, sys_rx, worker_stop);
        });

        let started_at = Instant::now();
        *guard = Some(ActiveRecording {
            session_id: session_id.clone(),
            started_at,
            initial_duration_sec,
            stop_flag,
            captures,
            worker: Some(worker),
        });

        Ok(RecordingStatus {
            is_recording: true,
            session_id: Some(session_id),
            elapsed_sec: initial_duration_sec,
        })
    }

    pub fn stop(&self) -> AppResult<Option<String>> {
        let active = {
            let mut guard = self
                .active
                .lock()
                .map_err(|_| AppError::Audio("Recorder lock poisoned".to_string()))?;
            guard.take()
        };

        let Some(mut rec) = active else {
            return Ok(None);
        };

        rec.stop_flag.store(true, Ordering::SeqCst);
        for handle in rec.captures.drain(..) {
            handle.stop();
        }
        if let Some(worker) = rec.worker.take() {
            let _ = worker.join();
        }

        Ok(Some(rec.session_id))
    }
}

impl Default for RecordingManager {
    fn default() -> Self {
        Self::new()
    }
}

fn drain_channel(rx: &Receiver<Vec<f32>>) -> Vec<f32> {
    let mut out = Vec::new();
    while let Ok(chunk) = rx.try_recv() {
        out.extend_from_slice(&chunk);
    }
    out
}

fn mix_streams(a: &[f32], b: &[f32]) -> Vec<f32> {
    if a.is_empty() {
        return b.to_vec();
    }
    if b.is_empty() {
        return a.to_vec();
    }
    let len = a.len().max(b.len());
    let mut mixed = Vec::with_capacity(len);
    for i in 0..len {
        let sa = a.get(i).copied().unwrap_or(0.0);
        let sb = b.get(i).copied().unwrap_or(0.0);
        mixed.push((sa + sb).clamp(-1.0, 1.0));
    }
    mixed
}

fn run_recording_worker(
    app: AppHandle,
    db: Arc<Mutex<Database>>,
    asr: Arc<dyn AsrEngine>,
    params: StartRecordingParams,
    mic_rx: Receiver<Vec<f32>>,
    sys_rx: Receiver<Vec<f32>>,
    stop_flag: Arc<AtomicBool>,
) {
    let mut vad = VadProcessor::load(params.vad_model_path.as_deref());
    let req = TranscribeRequest {
        language: Some(params.language.clone()),
        clean_mode: params.clean_mode,
    };

    let mut full_pcm: Vec<f32> = params
        .existing_audio_path
        .as_deref()
        .and_then(|p| decode_audio_to_pcm16k(p).ok())
        .unwrap_or_default();

    let mut total_recorded_samples: usize = full_pcm.len();
    let mut utterance_buf: Vec<f32> = Vec::new();
    let mut utterance_start_sec: f64 = params.initial_duration_sec;
    let mut in_speech = false;
    let mut silence_since: Option<Instant> = None;
    let mut last_draft_at = Instant::now();
    let mut last_level_at = Instant::now();

    let commit_utterance = |buf: &mut Vec<f32>, start_sec: f64, total_sec: f64| {
        if buf.len() < 4_800 {
            buf.clear();
            return;
        }
        if let Ok(chunks) = asr.transcribe_pcm(&params.model_id, &params.model_path, buf, &req) {
            let new_segments: Vec<TranscriptSegment> = chunks
                .into_iter()
                .map(|c| TranscriptSegment {
                    id: Uuid::new_v4().to_string(),
                    timestamp_sec: start_sec + c.start_sec,
                    end_sec: Some(start_sec + c.end_sec),
                    speaker: None,
                    text: c.text,
                })
                .collect();

            if !new_segments.is_empty() {
                if let Ok(db_guard) = db.lock() {
                    let _ = db_guard.append_segments(&params.session_id, &new_segments, total_sec);
                }
                let _ = app.emit(
                    "transcript-committed",
                    TranscriptCommittedEvent {
                        session_id: params.session_id.clone(),
                        segments: new_segments,
                        duration_sec: total_sec,
                    },
                );
            }
        }
        buf.clear();
    };

    loop {
        let mic_chunk = drain_channel(&mic_rx);
        let sys_chunk = drain_channel(&sys_rx);
        let mixed = mix_streams(&mic_chunk, &sys_chunk);

        if !mixed.is_empty() {
            let chunk_rms = compute_rms(&mixed);
            let speech_now = vad.is_speech(&mixed);

            full_pcm.extend_from_slice(&mixed);
            total_recorded_samples += mixed.len();
            let elapsed_sec = total_recorded_samples as f64 / 16_000.0;

            if last_level_at.elapsed() >= Duration::from_millis(85) {
                last_level_at = Instant::now();
                let _ = app.emit(
                    "recording-level",
                    RecordingLevelEvent {
                        session_id: params.session_id.clone(),
                        level: (chunk_rms * 6.5).clamp(0.0, 1.0),
                        elapsed_sec,
                    },
                );
            }

            if speech_now {
                if !in_speech {
                    in_speech = true;
                    utterance_start_sec =
                        (total_recorded_samples.saturating_sub(mixed.len())) as f64 / 16_000.0;
                }
                silence_since = None;
                utterance_buf.extend_from_slice(&mixed);
            } else if in_speech {
                utterance_buf.extend_from_slice(&mixed);
                let sil_start = silence_since.get_or_insert_with(Instant::now);
                if sil_start.elapsed() >= Duration::from_millis(700) {
                    commit_utterance(&mut utterance_buf, utterance_start_sec, elapsed_sec);
                    in_speech = false;
                    silence_since = None;
                    let _ = app.emit(
                        "transcript-draft",
                        TranscriptDraftEvent {
                            session_id: params.session_id.clone(),
                            timestamp_sec: elapsed_sec,
                            text: String::new(),
                        },
                    );
                }
            }

            // Rolling draft every ~900 ms while speaking
            if in_speech && utterance_buf.len() >= 8_000 {
                if utterance_buf.len() >= 16_000 * 18 {
                    commit_utterance(&mut utterance_buf, utterance_start_sec, elapsed_sec);
                    utterance_start_sec = elapsed_sec;
                } else if last_draft_at.elapsed() >= Duration::from_millis(900) {
                    last_draft_at = Instant::now();
                    if let Ok(chunks) = asr.transcribe_pcm(
                        &params.model_id,
                        &params.model_path,
                        &utterance_buf,
                        &req,
                    ) {
                        let draft_text = chunks
                            .into_iter()
                            .map(|c| c.text)
                            .collect::<Vec<_>>()
                            .join(" ");
                        if !draft_text.is_empty() {
                            let _ = app.emit(
                                "transcript-draft",
                                TranscriptDraftEvent {
                                    session_id: params.session_id.clone(),
                                    timestamp_sec: utterance_start_sec,
                                    text: draft_text,
                                },
                            );
                        }
                    }
                }
            }
        }

        if stop_flag.load(Ordering::SeqCst) {
            break;
        }

        std::thread::sleep(Duration::from_millis(40));
    }

    // Flush any remaining utterance on stop
    let final_duration = total_recorded_samples as f64 / 16_000.0;
    if !utterance_buf.is_empty() {
        commit_utterance(&mut utterance_buf, utterance_start_sec, final_duration);
    }

    // Encode and persist recorded audio file
    let mut saved_audio_path: Option<String> = None;
    let mut saved_audio_format: Option<String> = None;
    if !full_pcm.is_empty() {
        let ext = params.audio_format.extension();
        let dest = params
            .audio_dir
            .join(format!("{}.{}", params.session_id, ext));
        if encode_pcm16k(&full_pcm, params.audio_format, &dest).is_ok() {
            let path_str = dest.to_string_lossy().into_owned();
            if let Ok(db_guard) = db.lock() {
                let _ = db_guard.set_session_audio(
                    &params.session_id,
                    Some(&path_str),
                    Some(ext),
                    Some(final_duration),
                );
            }
            saved_audio_path = Some(path_str);
            saved_audio_format = Some(ext.to_string());
        }
    }

    let _ = app.emit(
        "recording-stopped",
        RecordingStoppedEvent {
            session_id: params.session_id,
            audio_path: saved_audio_path,
            audio_format: saved_audio_format,
            duration_sec: final_duration,
        },
    );
}
