---
title: 데이터 저장 위치와 SQLite 스키마
description: macOS에서 Sokgi가 녹음, 모델, 설정을 저장하는 위치와 SQLite 테이블 구조를 설명합니다.
---

# 데이터 저장 위치와 SQLite 스키마

Sokgi는 모든 사용자 데이터를 기기에 저장합니다. 받아쓴 내용, 오디오 파일, 설정을 외부 서버로 보내지 않습니다.

## 폴더 구조

macOS에서 Tauri의 `app_data_dir()`이 가리키는 폴더입니다. **Settings**(`⌘,`) → **General** → **Open in Finder**를 선택하면 바로 열립니다.

```text
~/Library/Application Support/com.sokgi.app/
├── sokgi.db        # SQLite 데이터베이스
├── audio/          # 세션 녹음 파일 (<session_id>.<mp3|ogg|flac|wav>)
├── models/         # 내려받거나 불러온 GGUF 모델 (음성 인식 및 Silero VAD v6.2)
└── cache/          # WebView에서 재생하기 위한 임시 WAV 파일
```

## SQLite 스키마

`sokgi.db`를 초기화할 때 `PRAGMA journal_mode = WAL;`과 `PRAGMA foreign_keys = ON;`을 적용합니다.

### `sessions`

세션마다 한 행을 저장합니다.

| 열 | 자료형 | 제약 조건 및 기본값 | 설명 |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | 세션 ID(UUID v4) |
| `kind` | `TEXT` | `NOT NULL DEFAULT 'live'` | 실시간 녹음(`live`) 또는 파일 가져오기(`upload`) |
| `title` | `TEXT` | `NOT NULL` | 화면에 표시할 세션 제목 |
| `pinned` | `INTEGER` | `NOT NULL DEFAULT 0` | 사이드바 상단에 고정하면 `1`, 아니면 `0` |
| `created_at` | `TEXT` | `NOT NULL` | 생성 시각(RFC 3339, UTC) |
| `updated_at` | `TEXT` | `NOT NULL` | 마지막 수정 시각(RFC 3339, UTC). 편집하거나 내용을 추가할 때 갱신 |
| `duration_sec` | `REAL` | `NOT NULL DEFAULT 0` | 녹음하거나 불러온 오디오의 전체 길이(초) |
| `language` | `TEXT` | `NOT NULL DEFAULT 'Auto-detect'` | 언어 설정(예: `Auto-detect`, `Korean`, `English`) |
| `model` | `TEXT` | `NOT NULL DEFAULT 'cohere-transcribe-2-nano'` | 음성 인식에 사용한 모델 ID |
| `transcript_mode` | `TEXT` | `NOT NULL DEFAULT 'clean'` | 받아쓰기 방식(`clean` 또는 `verbatim`) |
| `audio_source` | `TEXT` | `NOT NULL DEFAULT 'mic'` | 오디오 입력(`mic`, `system`, `both`) |
| `audio_path` | `TEXT` | NULL 허용 | `audio/`에 저장된 파일의 절대 경로 |
| `audio_format` | `TEXT` | NULL 허용 | 파일 확장자(`mp3`, `ogg`, `flac`, `wav`) |
| `notes` | `TEXT` | `NOT NULL DEFAULT ''` | 세션에 작성한 메모 |

### `segments`

세션별로 받아쓴 구간과 그 순서를 저장합니다.

| 열 | 자료형 | 제약 조건 및 기본값 | 설명 |
| --- | --- | --- | --- |
| `id` | `TEXT` | `PRIMARY KEY` | 구간 ID(UUID v4) |
| `session_id` | `TEXT` | `NOT NULL REFERENCES sessions(id) ON DELETE CASCADE` | 상위 세션 ID |
| `position` | `INTEGER` | `NOT NULL` | 세션 내 순서(0부터 시작) |
| `timestamp_sec` | `REAL` | `NOT NULL` | 구간 시작 시점(초) |
| `end_sec` | `REAL` | NULL 허용 | 구간 종료 시점(초) |
| `speaker` | `TEXT` | NULL 허용 | 화자 이름. 현재는 `NULL`이며 향후 화자 구분에 사용 |
| `text` | `TEXT` | `NOT NULL` | 인식한 텍스트 또는 사용자가 수정한 텍스트 |

`segments(session_id, position)`에 `idx_segments_session_pos` 인덱스가 있습니다.

### `sessions_fts`와 `segments_fts`

전체 텍스트 검색을 위한 SQLite FTS5 가상 테이블입니다. 세션 생성·삭제, 제목이나 메모 변경, 구간 추가·수정·삭제 시 `sessions`와 `segments`에 맞춰 갱신됩니다.

```sql
CREATE VIRTUAL TABLE IF NOT EXISTS sessions_fts USING fts5(
    session_id UNINDEXED,
    title,
    notes
);

CREATE VIRTUAL TABLE IF NOT EXISTS segments_fts USING fts5(
    segment_id UNINDEXED,
    session_id UNINDEXED,
    text
);
```

### `settings`

앱 설정을 키와 값으로 저장합니다.

| 열 | 자료형 | 제약 조건 | 설명 |
| --- | --- | --- | --- |
| `key` | `TEXT` | `PRIMARY KEY` | 설정 키. 앱 설정은 `'app_settings'`에 저장 |
| `value` | `TEXT` | `NOT NULL` | JSON으로 직렬화한 `AppSettings` 객체(`theme`, `showTimestamps`, `autoScroll`, `fontSize`, `defaultModel`, `defaultLanguage`, `defaultTranscriptMode`, `audioFormat`, `globalShortcut`) |
