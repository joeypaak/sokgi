---
title: Tauri 명령과 이벤트
description: Sokgi의 Tauri v2 IPC 명령, 매개변수, 반환값과 실시간 이벤트를 정리했습니다.
---

# Tauri 명령과 이벤트

프런트엔드와 Rust 백엔드는 Tauri v2 IPC로 통신합니다. 명령 호출과 응답에는 `invoke`를, 실시간 이벤트 수신에는 `listen`을 사용합니다. 명령 데이터와 이벤트 구조체의 키는 `camelCase`로 직렬화합니다.

## 명령

### 세션

| 명령 | 매개변수 | 반환값 | 설명 |
| --- | --- | --- | --- |
| `list_sessions` | — | `Session[]` | 각 세션의 `segments`를 포함해 전체 세션을 `pinned DESC, updated_at DESC` 순으로 반환합니다. |
| `get_session` | `id: string` | `Session` | 한 세션과 순서대로 정렬된 구간을 가져옵니다. |
| `create_session` | `title: string`, `kind?: string`, `language?: string`, `model?: string`, `transcriptMode?: string`, `audioSource?: string` | `Session` | 세션을 만듭니다. 생략한 값은 `AppSettings`의 기본값을 쓰며 `audioSource`의 기본값은 `"mic"`입니다. |
| `rename_session` | `id: string`, `title: string` | `void` | 세션 제목을 바꾸고 `sessions_fts`를 갱신합니다. |
| `toggle_pin_session` | `id: string` | `boolean` | 고정 상태를 전환하고 변경된 값을 반환합니다. |
| `delete_session` | `id: string` | `void` | 해당 세션의 녹음을 중지하고 세션, 검색 항목, 디스크에 저장된 녹음 파일을 삭제합니다. |
| `update_session_meta` | `id: string`, `language?: string`, `model?: string`, `transcriptMode?: string`, `audioSource?: string` | `void` | 지정한 메타데이터만 변경합니다. |
| `update_session_notes` | `id: string`, `notes: string` | `void` | 메모를 저장하고 `sessions_fts`를 갱신합니다. |
| `update_segment` | `sessionId: string`, `segmentId: string`, `text: string` | `void` | 한 구간의 텍스트를 수정하고 `segments_fts`를 갱신합니다. |
| `delete_segment` | `sessionId: string`, `segmentId: string` | `void` | `segments`와 `segments_fts`에서 해당 구간을 삭제합니다. |
| `search_sessions` | `query: string` | `SearchHit[]` | 제목, 메모, 구간 텍스트를 검색해 일치하는 부분과 함께 최대 30건을 반환합니다. 검색어가 비어 있으면 모든 세션을 반환합니다. |

### 녹음과 재생

| 명령 | 매개변수 | 반환값 | 설명 |
| --- | --- | --- | --- |
| `get_recording_status` | — | `RecordingStatus` | 현재 녹음 상태를 `{ isRecording, sessionId, elapsedSec }`로 반환합니다. |
| `start_recording` | `sessionId: string` | `RecordingStatus` | 세션 모델을 메모리에 올리고 녹음을 시작한 뒤 말소리 감지와 음성 인식을 담당할 작업 스레드를 실행합니다. |
| `stop_recording` | — | `string \| null` | 녹음 스레드에 종료를 요청하고 남은 발화를 처리한 뒤 오디오를 인코딩하고 `sessionId`를 반환합니다. |
| `delete_session_audio` | `sessionId: string` | `void` | 텍스트는 유지하고 SQLite의 `audio_path`, `audio_format`을 비운 뒤 파일을 삭제합니다. |
| `get_playable_audio_path` | `sessionId: string` | `string \| null` | WebView에서 재생할 파일 경로를 반환합니다. 필요한 경우 OGG를 WAV로 변환해 `cache/`에 저장합니다. |
| `retranscribe_session` | `sessionId: string` | `Session` | 저장된 오디오를 16kHz PCM으로 변환하고 현재 모델, 언어, 받아쓰기 설정으로 전체를 다시 인식해 모든 구간을 대체합니다. |
| `transcribe_audio_file` | `filePath: string`, `model?: string`, `language?: string`, `transcriptMode?: string` | `Session` | Symphonia로 파일을 읽고 지정한 설정이나 기본값으로 음성을 인식합니다. 새 세션을 만들고 오디오를 저장하며 `import-progress`를 보냅니다. |
| `cancel_import_transcription` | — | `void` | 진행 중인 파일의 음성 인식 작업에 취소를 요청합니다. |

### 모델

| 명령 | 매개변수 | 반환값 | 설명 |
| --- | --- | --- | --- |
| `list_models` | — | `ModelInfo[]` | 추천 음성 인식 모델, Silero VAD v6.2, 직접 불러온 `.gguf` 모델과 각각의 설치 상태를 반환합니다. 추천 모델에는 받을 수 있는 버전(`quants`)과 설치된 버전(`installedQuant`)이 포함됩니다. |
| `download_model` | `modelId: string`, `quant?: string` | `ModelInfo` | 모델의 한 버전을 Hugging Face에서 `models/`로 내려받으며 `model-download-progress`를 보냅니다. `quant`를 생략하면 Standard를, `"Q4_K_M"`처럼 지정하면 해당 버전을 받습니다. 파일 확인이 끝나면 같은 모델의 다른 버전 파일을 삭제합니다. |
| `cancel_model_download` | `modelId: string` | `void` | 진행 중인 다운로드를 취소하고 불완전한 파일을 삭제합니다. |
| `delete_model` | `modelId: string` | `void` | 사용 중인 모델이라면 메모리에서 내린 뒤 `.gguf` 파일을 삭제합니다. |
| `open_model_page` | `modelId: string`, `page: "original" \| "gguf"` | `void` | 추천 모델의 원본 모델 페이지나 GGUF 저장소를 기본 브라우저로 엽니다. 카탈로그에 있는 주소만 열 수 있습니다. |
| `import_local_model` | `path: string` | `ModelInfo` | 선택한 `.gguf` 파일을 `models/`에 복사하고 사용자 모델로 등록합니다. |

### 설정과 시스템

| 명령 | 매개변수 | 반환값 | 설명 |
| --- | --- | --- | --- |
| `get_settings` | — | `AppSettings` | `sokgi.db`의 `shared_settings`와 `desktop_settings`를 읽어 하나의 객체로 반환합니다. 저장되지 않은 값은 기본값을 씁니다. |
| `update_settings` | `settings: AppSettings` | `void` | `AppSettings`를 공용 설정과 데스크톱 설정으로 나눠 `settings` 테이블에 저장합니다. |
| `open_data_folder` | — | `void` | `tauri-plugin-opener`로 운영체제의 파일 관리자에서 데이터 폴더를 엽니다. |
| `set_global_shortcut` | `shortcut: string \| null` | `void` | 기존 전역 단축키를 해제하고 새 값이 비어 있지 않으면 등록합니다. 결과를 `AppSettings`에 저장합니다. |

## 실시간 이벤트

백엔드 작업 스레드가 다음 이벤트를 프런트엔드로 보냅니다. `sokgi-session`의 녹음 모듈은 `RecorderEvent` 값을 콜백으로 전달하고, 데스크톱 앱이 이를 `transcript-*`, `recording-level`, `recording-stopped` 이벤트로 바꿔 보냅니다.

| 이벤트 | 데이터 | 발생 시점 |
| --- | --- | --- |
| `transcript-draft` | `{ sessionId: string, timestampSec: number, text: string }` | 발화 중 약 900ms마다 미리보기를 갱신할 때 보냅니다. 결과 확정 후 미리보기를 지울 때는 `text: ""`를 보냅니다. |
| `transcript-committed` | `{ sessionId: string, segments: TranscriptSegment[], durationSec: number }` | 700ms 침묵, 18초 제한 도달 또는 녹음 종료로 발화를 확정해 SQLite에 저장했을 때 보냅니다. |
| `recording-level` | `{ sessionId: string, level: number, elapsedSec: number }` | 녹음 중 약 85ms마다 정규화한 RMS 크기(`0.0`~`1.0`)와 경과 시간(초)을 보냅니다. |
| `recording-stopped` | `{ sessionId: string, audioPath: string \| null, audioFormat: string \| null, durationSec: number }` | 마지막 발화 처리와 녹음 파일 인코딩이 끝났을 때 보냅니다. |
| `model-download-progress` | `{ modelId: string, downloadedBytes: number, totalBytes: number \| null, percent: number, status: string }` | `download_model`이 Hugging Face에서 모델을 받는 동안 주기적으로 보냅니다. |
| `import-progress` | `{ filename: string, percent: number, stage: string }` | `transcribe_audio_file`에서 디코딩(15%), 음성 인식(45%), 세션 저장(85%), 완료(100%) 단계마다 보냅니다. |
| `tray-toggle-recording` | `()` (empty) | 트레이 아이콘(macOS에서는 메뉴 막대)에서 녹음을 제어하거나 전역 녹음 단축키를 눌렀을 때 보냅니다. |
| `data-changed` | `()` (empty) | 다른 프로세스(예: 향후 출시할 터미널 앱)가 공유 데이터베이스를 수정했을 때 보냅니다. 데스크톱 앱은 세션, 설정, 모델 목록을 다시 불러옵니다. |
