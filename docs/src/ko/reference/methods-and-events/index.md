---
title: 메서드와 이벤트
description: Sokgi의 화면이 호출하는 Go 메서드와 Go가 화면으로 보내는 이벤트입니다.
---

# 메서드와 이벤트

화면은 `internal/app`에 있는 `Service`의 공개 메서드를 호출합니다. Wails가 메서드마다 TypeScript 함수를 만들므로 Go의 `DeleteSession(id)`은 TypeScript에서도 `DeleteSession(id)`이고, Go의 오류는 거부된 Promise가 됩니다. 이 함수들을 호출하는 파일은 `frontend/src/lib/backend.ts`뿐입니다.

메서드를 바꾼 뒤 함수를 다시 만들려면 `wails3 generate bindings -clean=true -ts -i`를 실행하세요. `wails3 dev`를 쓰면 자동으로 만들어집니다.

## 메서드

### 세션

| 메서드 | 반환값 | 설명 |
| --- | --- | --- |
| `ListSessions()` | `Session[]` | 모든 세션과 구간을 반환합니다. |
| `CreateSession(input)` | `Session` | 세션을 만듭니다. 비어 있는 항목은 설정값을 씁니다. |
| `RenameSession(id, title)` | `void` | 제목을 바꿉니다. |
| `TogglePinSession(id)` | `boolean` | 고정하거나 해제하고 바뀐 상태를 반환합니다. |
| `DeleteSession(id)` | `void` | 세션과 녹음 파일을 삭제합니다. 녹음 중이면 먼저 멈춥니다. |
| `UpdateSessionMeta(id, patch)` | `void` | `language`, `model`, `transcriptMode`, `audioSource`, `conversation`(모드)을 바꿉니다. `null`인 항목은 그대로 둡니다. |
| `UpdateSessionNotes(id, notes)` | `void` | 메모를 저장합니다. |
| `UpdateSegment(sessionId, segmentId, text)` | `void` | 한 줄의 수정 내용을 저장합니다. |
| `DeleteSegment(sessionId, segmentId)` | `void` | 한 줄을 삭제합니다. |
| `RenameSpeaker(sessionId, speaker, name)` | `void` | 화자(`"1"`, `"2"` 등)에게 이름을 붙입니다. 이름이 비어 있으면 지웁니다. |
| `SetSpeaker(sessionId, segmentIds, speaker)` | `void` | 이 줄들을 말한 사람을 바꿉니다. |
| `RecognizeSpeakers(sessionId)` | `Session` | 아직 화자가 없는 줄을 누가 말했는지 찾습니다. 텍스트는 그대로 둡니다. |
| `ListWords(sessionId)` | `Word[]` | 세션에 적용되는 내 단어를 반환합니다. 그 세션의 단어가 먼저, 모든 세션에서 쓰는 단어가 다음입니다. |
| `SaveWord(word)` | `Word` | 단어를 추가하거나(`id`가 빈 값일 때) 바꿉니다. |
| `DeleteWord(id)` | `void` | 단어를 삭제합니다. |
| `CorrectSession(sessionId)` | `{id: text}` | 이미 있는 줄의 틀린 표기를 바꾸고, 바뀐 줄을 반환합니다. |
| `OpenSearch()` | `void` | `Search`에 쓸 모든 텍스트를 메모리로 읽습니다. 검색 창이 열릴 때 호출합니다. |
| `Search(query, commands)` | `SearchResults` | fzf처럼 세션과 명령을 찾아 가장 잘 맞는 것부터, 강조할 글자 위치와 함께 반환합니다. |

### 녹음, 파일, 재생

| 메서드 | 반환값 | 설명 |
| --- | --- | --- |
| `GetRecordingStatus()` | `Status` | 녹음 중인지, 어떤 세션인지, 얼마나 지났는지 반환합니다. |
| `StartSoundCheck(audioSource)` | `void` | 녹음하지 않고 듣기만 하면서 `sessionId`가 빈 `recording-level`을 보냅니다. 녹음을 시작하면 끝납니다. |
| `StopSoundCheck()` | `void` | 소리 확인을 끝냅니다. |
| `StartRecording(sessionId)` | `Status` | 모델을 불러오고 세션에 녹음을 시작합니다. 선택한 모델이 설치되어 있지 않으면 오디오 입력을 열기 전에 오류를 반환합니다. |
| `StopRecording()` | `string` | 녹음을 멈추고 오디오를 저장한 뒤 세션 ID를 반환합니다. |
| `TranscribeAudioFile(path, options)` | `Session` | 파일을 새 세션으로 가져옵니다. 선택한 모델을 내려받지 않았으면 오류를 반환합니다. |
| `CancelImportTranscription()` | `void` | 진행 중인 가져오기나 다시 받아쓰기를 멈춥니다. |
| `RetranscribeSession(sessionId)` | `Session` | 저장된 오디오를 다시 받아써 텍스트를 바꿉니다. 세션의 모델을 내려받지 않았으면 오류를 반환합니다. |
| `GetPlayableAudioURL(sessionId)` | `string` | 오디오 플레이어가 쓰는 주소를 반환합니다. 오디오가 없으면 `""`입니다. |
| `DeleteSessionAudio(sessionId)` | `void` | 녹음 파일만 삭제하고 텍스트는 남깁니다. |
| `ExportAudio(sessionId)` | `string` | 오디오의 사본을 저장하고 경로를 반환합니다. 취소하면 `""`입니다. |
| `PickAudioFiles()` | `string[]` | 파일 선택 창을 열고 고른 경로를 반환합니다. |

### 모델

| 메서드 | 반환값 | 설명 |
| --- | --- | --- |
| `ListModels()` | `Info[]` | 설치 상태, 고정 언어(`language`), 시스템 관리 여부(`system`), 성능 주의 표시(`caution`)를 포함한 모델 목록입니다. |
| `DownloadModel(modelId, quant)` | `Info` | 모델 파일을 내려받아 확인합니다(`""`이면 표준). Apple Speech는 macOS에 설치를 요청합니다. |
| `CancelModelDownload(modelId)` | `void` | 다운로드를 취소합니다. |
| `DeleteModel(modelId)` | `void` | 모델을 메모리에서 내리고 파일을 삭제합니다. 시스템 모델은 삭제할 수 없습니다. |
| `GetGraphics()` | `Graphics` | 모델을 실행할 수 있는 그래픽 장치 목록과, 그래픽 카드에 문제가 있었는지 알려 줍니다. |
| `OpenModelPage(modelId, page)` | `void` | 원본 모델(`original`)이나 GGUF 파일(`gguf`) 페이지를 브라우저로 엽니다. |

### 설정, 업데이트, 앱

| 메서드 | 반환값 | 설명 |
| --- | --- | --- |
| `GetSettings()` | `Settings` | 모든 설정을 반환합니다. |
| `UpdateSettings(settings)` | `void` | 모든 설정을 저장합니다. |
| `SetGlobalShortcut(shortcut)` | `void` | 전역 단축키를 설정하고 저장합니다. `null`이면 해제합니다. |
| `ExportText(title, ext, text)` | `string` | 받아쓴 텍스트를 `md`나 `srt` 파일로 저장하고 경로를 반환합니다. 취소하면 `""`입니다. |
| `ShowExport(path)` | `void` | 내보낸 파일을 Finder나 파일 탐색기에서 보여 줍니다. |
| `PickDownloadFolder()` | `string` | 내보낸 파일을 저장할 폴더를 묻습니다. |
| `OpenDataFolder()` | `void` | Finder나 파일 탐색기에서 데이터 폴더를 엽니다. |
| `ShowMenu(menu, labels, x, y)` | `void` | 운영체제의 오른쪽 클릭 메뉴를 엽니다. 빈 라벨은 구분선입니다. |
| `GetAppInfo()` | `AppInfo` | 버전, 운영체제, 데이터 폴더를 반환합니다. |
| `CheckForUpdate()` | `string` | 새 버전 번호를 반환합니다. 없으면 `""`입니다. |
| `InstallUpdate()` | `void` | 새 버전을 내려받고 SHA-256을 확인합니다. |
| `RestartToUpdate()` | `void` | 새 버전으로 다시 시작합니다. 녹음하거나 받아쓰는 중에는 실패합니다. |

## 이벤트

Go가 필요할 때마다 보냅니다. 필드 이름은 Go와 TypeScript에서 같습니다.

| 이벤트 | 데이터 | 발생 시점 |
| --- | --- | --- |
| `transcript-draft` | `sessionId, timestampSec, text, speaker` | 아직 끝나지 않은 줄이 바뀌었습니다. 말하는 동안 약 900ms마다 보냅니다. 누가 말하는지 모르면 `speaker`는 `null`입니다. |
| `transcript-committed` | `sessionId, segments, durationSec, draft` | 줄이 저장됐습니다. `draft`는 남아 있는 열린 줄이며, 화면이 한 번만 바뀌도록 함께 보냅니다. |
| `recording-level` | `sessionId, level, peaks, elapsedSec` | 소리 크기(0~1)를 약 85ms마다 보냅니다. |
| `recording-stopped` | `sessionId, audioPath, audioFormat, durationSec` | 녹음이 저장됐습니다. `speakers-corrected`를 제외하면 녹음의 마지막 이벤트입니다. |
| `speakers-corrected` | `sessionId, speakers` | 대화 모드로 녹음한 뒤 화자가 잘못 표시된 줄이 있으면 보냅니다. `speakers`는 줄 ID와 화자를 짝지은 값입니다. |
| `import-progress` | `filename, percent, stage` | `stage`는 `decoding`, `transcribing`, `saving`, `done`, `cancelled` 중 하나입니다. |
| `model-download-progress` | `modelId, downloadedBytes, totalBytes, percent, status` | `status`는 `downloading`, `completed`, `cancelled`, `failed` 중 하나입니다. |
| `files-dropped` | `string[]` | 창에 파일을 끌어다 놓았습니다. |
| `tray-toggle-recording` | — | 메뉴 막대나 트레이에서 녹음을 선택했거나 전역 단축키를 눌렀습니다. |
| `data-changed` | — | 다른 프로세스가 데이터베이스를 바꿔 화면이 다시 불러옵니다. |
| `menu-picked` | `menu, item` | 그 메뉴에서 항목을 골랐습니다. |
| `window-buttons` | `button, pressed` | Windows 전용. 화면이 직접 그리는 최소화, 최대화, 닫기 버튼 위에 마우스가 있습니다. |
| `title-bar-pressed` | — | Windows 전용. 제목 표시줄을 눌렀으므로 열린 메뉴를 닫습니다. |
