---
title: Methods and events
description: The Go methods Sokgi's screen can call and the events Go sends back.
---

# Methods and events

The screen calls the exported methods of `Service` in `internal/app`. Wails generates a TypeScript function for each one, so `DeleteSession(id)` in Go is `DeleteSession(id)` in TypeScript, and an error in Go is a rejected promise. `frontend/src/lib/backend.ts` is the only file that calls them.

To generate the functions again after changing a method, run `wails3 generate bindings -clean=true -ts -i`. `wails3 dev` does it for you.

## Methods

### Sessions

| Method | Returns | What it does |
| --- | --- | --- |
| `ListSessions()` | `Session[]` | All sessions with their segments. |
| `CreateSession(input)` | `Session` | Makes a session. Empty fields use the settings. |
| `RenameSession(id, title)` | `void` | Changes the title. |
| `TogglePinSession(id)` | `boolean` | Pins or unpins, and returns the new state. |
| `DeleteSession(id)` | `void` | Deletes the session and its audio file. Stops it first if it is recording. |
| `UpdateSessionMeta(id, patch)` | `void` | Changes `language`, `model`, `transcriptMode`, `audioSource`, or `conversation` (the mode); `null` leaves a field as it is. |
| `UpdateSessionNotes(id, notes)` | `void` | Saves the notes. |
| `UpdateSegment(sessionId, segmentId, text)` | `void` | Saves a correction to one line. |
| `DeleteSegment(sessionId, segmentId)` | `void` | Deletes one line. |
| `RenameSpeaker(sessionId, speaker, name)` | `void` | Names a speaker (`"1"`, `"2"`, …). An empty name removes it. |
| `SetSpeaker(sessionId, segmentIds, speaker)` | `void` | Says that these lines were spoken by someone else. |
| `RecognizeSpeakers(sessionId)` | `Session` | Finds out who said the lines that have no speaker yet. Keeps the text. |
| `ListWords(sessionId)` | `Word[]` | The user's words that count for a session: its own, then those for all sessions. |
| `SaveWord(word)` | `Word` | Adds a word (with an empty `id`) or changes one. |
| `DeleteWord(id)` | `void` | Deletes a word. |
| `CorrectSession(sessionId)` | `{id: text}` | Replaces the wrong spellings in existing lines and returns the changed ones. |
| `OpenSearch()` | `void` | Loads all text into memory for `Search`. Called when the search window opens. |
| `Search(query, commands)` | `SearchResults` | Finds sessions and commands like fzf, best first, with the letters to highlight. |

### Recording, files, and playback

| Method | Returns | What it does |
| --- | --- | --- |
| `GetRecordingStatus()` | `Status` | Whether something is recording, which session, and for how long. |
| `StartSoundCheck(audioSource)` | `void` | Listens without recording and sends `recording-level` with an empty `sessionId`. Starting a recording ends it. |
| `StopSoundCheck()` | `void` | Ends the sound check. |
| `StartRecording(sessionId)` | `Status` | Loads the model and starts recording into the session. If an explicitly selected model is missing, it returns an error before opening the audio input. |
| `StopRecording()` | `string` | Stops, saves the audio, and returns the session ID. |
| `TranscribeAudioFile(path, options)` | `Session` | Imports a file as a new session. Fails if the chosen model isn't downloaded. |
| `CancelImportTranscription()` | `void` | Stops the running import or re-transcription. |
| `RetranscribeSession(sessionId)` | `Session` | Transcribes the saved audio again and replaces the text. Fails if the session's model isn't downloaded. |
| `GetPlayableAudioURL(sessionId)` | `string` | The address the audio player uses, or `""` if there is no audio. |
| `DeleteSessionAudio(sessionId)` | `void` | Deletes the audio file and keeps the text. |
| `ExportAudio(sessionId)` | `string` | Saves a copy of the audio and returns its path, or `""` if the user cancelled. |
| `PickAudioFiles()` | `string[]` | Shows the open dialog and returns the chosen paths. |

### Models

| Method | Returns | What it does |
| --- | --- | --- |
| `ListModels()` | `Info[]` | Catalog and installation state, including fixed `language`, system management (`system`) and performance advice (`caution`). |
| `DownloadModel(modelId, quant)` | `Info` | Downloads and verifies a model file (`""` for Standard), or requests a system pack from macOS. |
| `CancelModelDownload(modelId)` | `void` | Stops a download. |
| `DeleteModel(modelId)` | `void` | Unloads the model and deletes its file. System packs cannot be deleted here. |
| `GetGraphics()` | `Graphics` | The graphics chips that models can run on, and whether one had a problem. |
| `OpenModelPage(modelId, page)` | `void` | Opens the page of the `original` model or of the `gguf` files in the browser. |

### Settings, updates, and the app

| Method | Returns | What it does |
| --- | --- | --- |
| `GetSettings()` | `Settings` | All settings. |
| `UpdateSettings(settings)` | `void` | Saves all settings. |
| `SetGlobalShortcut(shortcut)` | `void` | Sets the global shortcut and saves it; `null` turns it off. |
| `ExportText(title, ext, text)` | `string` | Saves a transcript as `md` or `srt` and returns its path, or `""` if the user cancelled. |
| `ShowExport(path)` | `void` | Shows an exported file in Finder or Explorer. |
| `PickDownloadFolder()` | `string` | Asks for the folder that exports go to. |
| `OpenDataFolder()` | `void` | Opens the data folder in Finder or Explorer. |
| `ShowMenu(menu, labels, x, y)` | `void` | Opens the system’s right-click menu. An empty label is a line. |
| `GetAppInfo()` | `AppInfo` | Version, platform, and data folder. |
| `CheckForUpdate()` | `string` | The version of a newer Sokgi, or `""`. |
| `InstallUpdate()` | `void` | Downloads that version and checks its SHA-256. |
| `RestartToUpdate()` | `void` | Restarts into the new version. Fails while Sokgi is recording or transcribing. |

## Events

Go sends these at any time. Field names are the same in Go and TypeScript.

| Event | Data | When |
| --- | --- | --- |
| `transcript-draft` | `sessionId, timestampSec, text, speaker` | The open line changed. About every 900 ms of speech. `speaker` is `null` if it isn't known. |
| `transcript-committed` | `sessionId, segments, durationSec, draft` | Lines were saved. `draft` is what is left of the open line, so the screen changes only once. |
| `recording-level` | `sessionId, level, peaks, elapsedSec` | Loudness from 0 to 1, about every 85 ms. |
| `recording-stopped` | `sessionId, audioPath, audioFormat, durationSec` | The recording is saved. The last event of a recording, except for `speakers-corrected`. |
| `speakers-corrected` | `sessionId, speakers` | Follows a recording in conversation mode if some lines had the wrong speaker. `speakers` goes from line ID to speaker. |
| `import-progress` | `filename, percent, stage` | `stage` is `decoding`, `transcribing`, `saving`, `done`, or `cancelled`. |
| `model-download-progress` | `modelId, downloadedBytes, totalBytes, percent, status` | `status` is `downloading`, `completed`, `cancelled`, or `failed`. |
| `files-dropped` | `string[]` | Files were dropped onto the window. |
| `tray-toggle-recording` | — | Someone chose record in the menu bar or tray, or pressed the global shortcut. |
| `data-changed` | — | Another process wrote to the database, so the screen reloads. |
| `menu-picked` | `menu, item` | Someone chose an item from that menu. |
| `window-buttons` | `button, pressed` | Windows only: the mouse is on minimize, maximize, or close, which the screen draws itself. |
| `title-bar-pressed` | — | Windows only: someone pressed the title bar, so open menus close. |
