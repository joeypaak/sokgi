---
title: 데이터 저장 위치와 SQLite 스키마
description: Sokgi 2가 데이터베이스, 녹음, 모델을 저장하는 위치와 SQLite 테이블의 내용을 설명합니다.
---

# 데이터 저장 위치와 SQLite 스키마

Sokgi는 모든 데이터를 사용자 컴퓨터에 저장합니다. 받아쓴 내용, 녹음, 설정을 외부로 보내지 않습니다.

## 파일

데이터 폴더를 열려면 **설정**(`⌘,`, Windows에서는 `Ctrl+,`) → **일반** → **로컬 데이터 폴더**로 이동하세요.

```text
~/Library/Application Support/sh.paak.sokgi/
├── sokgi.db    # SQLite 데이터베이스
├── audio/      # 녹음 파일 (<session_id>.<m4a|flac|wav>)
├── models/     # 내려받은 모델
└── cache/      # 임시 파일
```

Windows에서는 모두 `%APPDATA%\sh.paak.sokgi`에 있고, 모델만 `%LOCALAPPDATA%\sh.paak.sokgi\models`에 있습니다.

`models/`에는 GGUF 파일과 TinyASR 언어 파일(`.tzf.gz`)이 있습니다. Apple Speech 언어 파일은 macOS가 별도로 관리합니다.

Sokgi 1은 `~/Library/Application Support/com.sokgi.app/`(Windows에서는 `%APPDATA%\com.sokgi.app`)을 사용했습니다. Sokgi 2는 이 폴더를 바꾸지 않습니다.

## 테이블

데이터베이스는 WAL 모드와 외래 키를 사용합니다. `PRAGMA user_version`에는 실행한 마이그레이션 수가 들어 있습니다. `internal/store/migrations.go`를 참고하세요.

### `sessions`

세션마다 한 행을 저장합니다.

| 열 | 자료형 | 설명 |
| --- | --- | --- |
| `id` | `TEXT` | 기본 키 |
| `kind` | `TEXT` | 실시간 녹음(`live`) 또는 가져온 파일(`import`) |
| `title` | `TEXT` | 사이드바에 표시하는 이름 |
| `pinned` | `INTEGER` | 고정했으면 `1`, 아니면 `0` |
| `created_at`, `updated_at` | `TEXT` | 생성·수정 시각(RFC 3339, UTC) |
| `duration_sec` | `REAL` | 오디오 길이(초) |
| `language` | `TEXT` | 언어(예: `Auto-detect`, `Korean`) |
| `model` | `TEXT` | 모델 ID(예: `cohere-transcribe-2-nano`) |
| `transcript_mode` | `TEXT` | `clean` 또는 `verbatim` |
| `audio_source` | `TEXT` | `mic`, `system`, `both` |
| `audio_path`, `audio_format` | `TEXT` | 저장된 오디오. 없으면 `NULL` |
| `notes` | `TEXT` | 세션 메모 |

### `segments`

받아쓴 내용을 한 줄에 한 행씩 저장합니다. 세션을 삭제하면 함께 삭제됩니다.

| 열 | 자료형 | 설명 |
| --- | --- | --- |
| `id` | `TEXT` | 기본 키 |
| `session_id` | `TEXT` | 속한 세션 |
| `position` | `INTEGER` | 세션 안의 순서(0부터) |
| `timestamp_sec`, `end_sec` | `REAL` | 시작과 끝 시점(초). `end_sec`은 `NULL`일 수 있음 |
| `speaker` | `TEXT` | 말한 사람(`1`, `2` 등). 알 수 없으면 `NULL` |
| `text` | `TEXT` | 받아쓴 텍스트(수정한 내용 포함) |

### `session_speakers`

세션의 모드와 화자 이름을 저장합니다. 받아쓰기 모드만 쓴 세션에는 행이 없습니다. 2.1에서 추가했습니다.

| 열 | 자료형 | 설명 |
| --- | --- | --- |
| `session_id` | `TEXT` | 기본 키이자 속한 세션 |
| `conversation` | `INTEGER` | 대화 모드면 `1`, 받아쓰기 모드면 `0` |
| `names` | `TEXT` | 이름을 담은 JSON(예: `{"1": "김 선생님"}`). 이름이 없는 화자는 빠짐 |

### `words`

**내 단어**에 추가한 이름과 용어를 저장합니다. 2.2에서 추가했습니다.

| 열 | 자료형 | 설명 |
| --- | --- | --- |
| `id` | `TEXT` | 기본 키 |
| `session_id` | `TEXT` | 속한 세션. 모든 세션에서 쓰면 `NULL` |
| `text` | `TEXT` | 올바른 표기 |
| `heard_as` | `TEXT` | 틀린 표기 목록(JSON) |

### `search_index`

제목, 메모, 받아쓴 내용을 검색하는 전체 텍스트 인덱스(FTS5)입니다. 트리거가 항상 최신 상태로 유지합니다. 세 글자씩 잘라 색인하는 `trigram` 방식을 쓰므로 한국어에서도 단어의 일부만으로 검색할 수 있습니다. 검색 창은 이제 이 인덱스를 쓰지 않습니다. [결정 기록 0012(영어)](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0012-search-like-fzf.md)를 참고하세요.

```sql
CREATE VIRTUAL TABLE search_index USING fts5(
    session_id UNINDEXED,
    segment_id UNINDEXED,   -- 세션 제목과 메모는 NULL
    text,
    tokenize = 'trigram'
);
```

### `settings`

`key`와 `value`를 저장합니다. 모든 설정은 하나의 JSON 객체에 들어 있습니다: `theme`, `design`, `layout`, `animations`, `uiLanguage`, `showTimestamps`, `autoScroll`, `fontSize`, `defaultModel`, `defaultLanguage`, `defaultTranscriptMode`, `defaultConversation`, `defaultAudioSource`, `audioFormat`, `globalShortcut`, `autoCheckUpdates`, `downloadLocation`, `device`(모델을 실행할 장치), `onboarded`, `seenTips`.
