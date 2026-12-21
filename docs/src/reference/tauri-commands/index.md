---
title: Tauri Commands & Events
description: Complete IPC reference for Sokgi's Tauri v2 backend commands and real-time emitted events.
---

# Tauri Commands & Events

Sokgi's frontend communicates with the Rust backend over Tauri v2 IPC (`invoke` for request/response commands and `listen` for real-time backend events). All command payloads and event structs serialize with `camelCase` keys.

## Commands

### Sessions

| Command | Parameters | Returns | Description |
| --- | --- | --- | --- |
| `list_sessions` | — | `Session[]` | Lists all sessions ordered by `pinned DESC, updated_at DESC`, including each session's `segments`. |
| `get_session` | `id: string` | `Session` | Fetches a single session and its ordered transcript segments. |
| `create_session` | `title: string`, `kind?: string`, `language?: string`, `model?: string`, `transcriptMode?: string`, `audioSource?: string` | `Session` | Creates a new session, falling back to `AppSettings` defaults and `"mic"` for `audioSource`. |
| `rename_session` | `id: string`, `title: string` | `void` | Updates a session's title and syncs `sessions_fts`. |
| `toggle_pin_session` | `id: string` | `boolean` | Toggles a session's pinned state and returns the new boolean value. |
| `delete_session` | `id: string` | `void` | Stops recording if active on the session, deletes the session and its FTS entries, and removes the saved audio file on disk. |
| `update_session_meta` | `id: string`, `language?: string`, `model?: string`, `transcriptMode?: string`, `audioSource?: string` | `void` | Updates per-session metadata fields without affecting unset fields. |
| `update_session_notes` | `id: string`, `notes: string` | `void` | Saves session notes and syncs `sessions_fts`. |
| `update_segment` | `sessionId: string`, `segmentId: string`, `text: string` | `void` | Edits a single transcript segment's text and updates `segments_fts`. |
| `delete_segment` | `sessionId: string`, `segmentId: string` | `void` | Removes a transcript segment from `segments` and `segments_fts`. |
| `search_sessions` | `query: string` | `SearchHit[]` | Searches session titles, notes, and segment text (returns up to 30 hits with a matching snippet; empty query returns all sessions). |

### Recording & Playback

| Command | Parameters | Returns | Description |
| --- | --- | --- | --- |
| `get_recording_status` | — | `RecordingStatus` | Returns `{ isRecording, sessionId, elapsedSec }` for the current recording state. |
| `start_recording` | `sessionId: string` | `RecordingStatus` | Pre-warms the session's ASR model, starts mic/system capture, and spawns the live VAD + ASR worker thread. |
| `stop_recording` | — | `string \| null` | Signals the recording worker to stop, flushes any pending utterance, encodes the audio file, and returns the stopped `sessionId`. |
| `delete_session_audio` | `sessionId: string` | `void` | Clears `audio_path` and `audio_format` in SQLite and deletes the audio file from disk while keeping the transcript. |
| `get_playable_audio_path` | `sessionId: string` | `string \| null` | Returns a WebView-playable audio path (converting OGG to a cached WAV in `cache/` if needed). |
| `retranscribe_session` | `sessionId: string` | `Session` | Decodes the session's saved audio to 16 kHz PCM, runs full-file ASR with the session's current model/language/mode, and replaces all segments. |
| `transcribe_audio_file` | `filePath: string`, `model?: string`, `language?: string`, `transcriptMode?: string` | `Session` | Decodes an imported audio file via Symphonia, transcribes it using the supplied settings or defaults, creates a new session, saves the encoded audio, and emits `import-progress`. |
| `cancel_import_transcription` | — | `void` | Requests cancellation of the active file transcription. |

### Models

| Command | Parameters | Returns | Description |
| --- | --- | --- | --- |
| `list_models` | — | `ModelInfo[]` | Lists the curated model catalog (ASR models + Silero VAD v6.2) and any imported custom `.gguf` models with install status. Each catalog entry includes its `quants` and the `installedQuant`, if any. |
| `download_model` | `modelId: string`, `quant?: string` | `ModelInfo` | Streams one quant of a model (Standard when `quant` is omitted, or e.g. `"Q4_K_M"`) from Hugging Face into `models/`, emitting `model-download-progress` events. After the file is verified, other quants of the same model are deleted. |
| `cancel_model_download` | `modelId: string` | `void` | Signals an in-flight model download to cancel and clean up its partial file. |
| `delete_model` | `modelId: string` | `void` | Unloads the model from memory if currently loaded and deletes its `.gguf` files from disk. |
| `open_model_page` | `modelId: string`, `page: "original" \| "gguf"` | `void` | Opens a catalog model's original model page or its GGUF repository in the default browser. Only URLs from the catalog can be opened. |
| `import_local_model` | `path: string` | `ModelInfo` | Copies a user-selected local `.gguf` file into `models/` and registers it as a custom model. |

### Settings & System

| Command | Parameters | Returns | Description |
| --- | --- | --- | --- |
| `get_settings` | — | `AppSettings` | Reads the `shared_settings` and `desktop_settings` rows from `sokgi.db` and returns them as one flat object, with defaults for anything not saved. |
| `update_settings` | `settings: AppSettings` | `void` | Splits `AppSettings` into its shared and desktop fields and saves them to the `settings` table. |
| `open_data_folder` | — | `void` | Opens Sokgi's local data directory in the system file manager via `tauri-plugin-opener`. |
| `set_global_shortcut` | `shortcut: string \| null` | `void` | Unregisters previous global shortcuts, registers the new accelerator (if non-empty), and saves it in `AppSettings`. |

## Real-time events

Backend threads emit the following Tauri events to the frontend. The recorder in `sokgi-session` reports `RecorderEvent` values to a callback, and the desktop app forwards them as the `transcript-*`, `recording-level`, and `recording-stopped` events.

| Event | Payload | When emitted |
| --- | --- | --- |
| `transcript-draft` | `{ sessionId: string, timestampSec: number, text: string }` | Roughly every 900 ms while speech is active (rolling live hypothesis). Emitted with `text: ""` when a draft is cleared after commit. |
| `transcript-committed` | `{ sessionId: string, segments: TranscriptSegment[], durationSec: number }` | When an utterance is finalized (after 700 ms of silence, an 18-second cap, or recording stop) and persisted to SQLite. |
| `recording-level` | `{ sessionId: string, level: number, elapsedSec: number }` | Roughly every 85 ms during recording with normalized RMS level (`0.0`–`1.0`) and elapsed seconds. |
| `recording-stopped` | `{ sessionId: string, audioPath: string \| null, audioFormat: string \| null, durationSec: number }` | After the recording worker finishes flushing the final utterance and encoding the saved audio file. |
| `model-download-progress` | `{ modelId: string, downloadedBytes: number, totalBytes: number \| null, percent: number, status: string }` | Periodically while `download_model` streams weights from Hugging Face. |
| `import-progress` | `{ filename: string, percent: number, stage: string }` | During `transcribe_audio_file` at stages `15%` (*Decoding audio...*), `45%` (*Transcribing locally...*), `85%` (*Saving session...*), and `100%` (*Done*). |
| `tray-toggle-recording` | `()` (empty) | When the user triggers recording from the tray icon (the menu bar on macOS) or presses the registered global recording shortcut. |
| `data-changed` | `()` (empty) | When another process, such as a future Terminal app, writes to the shared database. The desktop app reloads sessions, settings, and models. |
