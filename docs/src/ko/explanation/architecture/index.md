---
title: 음성 인식 처리 과정
description: Sokgi 2가 소리를 녹음하고, 말소리를 감지하고, transcribe.cpp로 문장을 만들어 컴퓨터에 저장하는 과정입니다.
---

# 음성 인식 처리 과정

Sokgi는 React와 TypeScript로 만든 화면과 Go 백엔드를 [Wails](https://wails.io)로 연결한 앱입니다. 녹음, 말소리 감지, 음성 인식, 인코딩, 저장을 모두 사용자 컴퓨터에서 처리하며 클라우드 서비스나 별도의 명령줄 도구가 필요하지 않습니다.

```text
마이크 / 시스템 오디오 (16kHz 모노)
    │
    ▼
Silero VAD v6.2: 말하고 있나? (모델이 없으면 소리 크기로 판단)
    ├─ 말하는 동안 약 900ms마다 → transcribe.cpp → transcript-draft
    └─ 말이 멈추면 → 문장이 끝났나? → SQLite → transcript-committed
    ▼ 녹음이 끝나면
M4A / FLAC / WAV → audio/<session_id>.<ext>
```

## 소리에서 문장까지

1. **녹음.** `internal/audio`가 마이크는 miniaudio로, 시스템 오디오는 ScreenCaptureKit(Windows에서는 WASAPI)으로 녹음해 16kHz 모노로 변환하고, 둘 다 선택했다면 하나로 합칩니다.
2. **말소리 감지.** `internal/segmenter`가 0.1초마다 Silero VAD로 말소리인지 확인합니다. 모델이 없으면 소리 크기로 판단합니다.
3. **미리보기.** 말하는 동안 아직 끝나지 않은 줄을 약 900ms마다(모델이 느리면 더 드물게) 인식해 `transcript-draft`로 보냅니다. 화면에만 표시하고 저장하지 않습니다.
4. **확정.** 끝난 줄을 저장한 뒤 `transcript-committed`로 보냅니다.

### 줄은 언제 끝나나요?

음성 인식 모델은 말하는 사람이 잠깐 생각하느라 멈춘 때에도 거의 항상 마침표를 찍습니다. 그래서 Sokgi는 0.7초 동안 말이 멈춰도 줄을 닫지 않고, 이어지는 말을 약 1.5초 더 들어 봅니다. 그때도 모델이 같은 자리에서 문장을 끝내면 줄을 저장하고, 그렇지 않으면 같은 줄을 이어 갑니다.

- 침묵이 3초 이어지면 줄을 끝냅니다.
- 줄이 10초를 넘으면 0.2초의 짧은 멈춤도 살펴보므로, 빠르게 말해도 줄이 나뉩니다.
- 모델이 한 번에 처리할 수 있는 길이인 30초 정도가 되면 가장 알맞은 자리에서 줄을 나눕니다.

파일을 가져오거나 다시 받아쓸 때도 같은 규칙을 쓰므로 실시간 녹음과 같은 방식으로 줄이 나뉩니다. 자세한 내용은 [결정 기록 0010(영어)](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0010-sentences-end-in-context.md)에 있습니다.

### 누가 말하고 있나요?

[대화 모드](/ko/guides/conversation-mode/)에서는 두 번째 모델인 Nemotron 3 Diarization이 같은 소리를 듣고 어떤 목소리가 언제 말하는지 알려 줍니다. `internal/speakers`가 이 결과를 따라갑니다.

- 다른 사람이 말하기 시작하면 열려 있던 줄을 끝내므로 한 줄에 두 화자가 섞이지 않습니다.
- 새 줄의 단어는 누가 말하는지 알 때까지 기다렸다가 표시합니다. 기다리는 시간은 최대 1.5초입니다.
- Silero VAD는 작은 목소리를 자주 놓칩니다. 이 모드에서는 두 모델 중 하나만 말소리를 들어도 받아씁니다.
- 녹음을 멈추면 전체를 한 번 더 듣고 잘못 표시한 줄을 고칩니다(`speakers-corrected`).

자세한 내용은 [결정 기록 0011(영어)](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0011-conversation-mode.md)에 있습니다.

## 음성 인식 엔진

`internal/asr`은 `ggml` 기반의 C++ 라이브러리인 [transcribe.cpp](https://github.com/handy-computer/transcribe.cpp)를 cgo(Go에서 C를 호출하는 기능)로 실행합니다. 모델은 [양자화된 GGUF 파일](/ko/guides/models-and-gguf/)이며 Metal을 통해 GPU에서 실행됩니다. Windows에서는 외장 그래픽 카드가 있으면 Vulkan으로 실행하고, 없으면 프로세서에서 실행합니다. [결정 기록 0013(영어)](https://github.com/joeypaak/sokgi/blob/main/docs/adr/0013-graphics-on-windows.md)을 참고하세요.

- 모델 하나를 메모리에 유지합니다. 첫마디가 늦어지지 않도록 녹음을 시작하기 전에 불러오고, 그 모델을 삭제하면 메모리에서 내립니다.
- **깔끔하게**와 **그대로** 설정은 지원하는 모델에만 전달합니다.
- 가져오기나 녹음을 멈추면 모델이 처리하던 작업도 바로 중단합니다.

## 오디오 파일 읽기와 저장

운영체제에 포함된 기능(macOS는 AudioToolbox, Windows는 Media Foundation)으로 오디오를 읽고 쓰므로 `ffmpeg`가 필요하지 않습니다. WAV와 Ogg는 Go로 작성한 작은 코드가 읽습니다. 녹음은 M4A, FLAC, WAV로 저장합니다.

## 코드 구성

| 패키지 | 역할 |
| --- | --- |
| `main.go`, `internal/desktop` | Wails 시작: 창, 제목 표시줄, 메뉴 막대·트레이 아이콘, 메뉴, 전역 단축키, 업데이트 |
| `internal/app` | 화면이 호출하는 [메서드](/ko/reference/methods-and-events/) |
| `internal/recorder` | 실시간 녹음 |
| `internal/transcribe` | 파일 가져오기와 다시 받아쓰기 |
| `internal/segmenter` | 줄이 끝나는 지점 판단 |
| `internal/speakers` | 누가 말하는지 구분 |
| `internal/words` | 내 단어: 모델에 줄 힌트와 표기 고치기 |
| `internal/asr` | 음성 인식 엔진, Silero VAD, 화자 구분 모델 |
| `internal/audio` | 녹음, 파일 읽기와 저장 |
| `internal/models` | 모델 목록과 다운로드 |
| `internal/search` | 검색 창: fzf 방식으로 세션과 명령 찾기 |
| `internal/paths` | 운영체제별 데이터·모델·캐시 폴더 |
| `internal/store` | [데이터베이스](/ko/reference/data-storage/) |

Wails를 사용하는 코드는 `internal/desktop`과 `internal/app`뿐입니다. `internal/app`은 창과 관련된 기능을 `Platform` 구조체로 전달받으므로 창 없이도 테스트할 수 있습니다.
