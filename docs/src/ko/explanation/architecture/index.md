---
title: 로컬 처리 구조
description: Sokgi가 Silero VAD와 transcribe.cpp로 말소리를 감지하고 인식한 뒤 녹음과 텍스트를 기기에 저장하는 과정입니다.
---

# 로컬 처리 구조

Sokgi는 Tauri v2, React, TypeScript로 만든 화면과 Rust 백엔드로 구성됩니다. 녹음부터 말소리 감지, 음성 인식, 오디오 인코딩, 저장까지 모두 사용자 기기에서 처리합니다. 클라우드 API나 별도의 명령줄 도구가 필요하지 않습니다.

## 오디오 처리 흐름

```text
마이크 / 시스템 오디오 (16kHz 모노 f32 PCM)
    │
    ▼
Silero VAD v6.2 (모델이 없으면 RMS 사용)
    ├─ 발화 중 약 900ms마다 → transcribe.cpp → transcript-draft
    ├─ 700ms 침묵 / 18초 경과 / 녹음 종료 → transcribe.cpp
    │                                     → SQLite + transcript-committed
    ▼ 녹음 종료
오디오 인코더 (MP3 / OGG / FLAC / WAV) → audio/<session_id>.<ext>
```

## 음성 인식 엔진

Rust 바인딩을 통해 앱 프로세스 안에서 `ggml` 기반의 `transcribe.cpp`를 실행합니다. Cohere Transcribe 2, Qwen3-ASR, Whisper Large v3 Turbo 같은 [양자화 GGUF 모델](/ko/guides/models-and-gguf/)은 사용할 수 있는 연산 장치에서 실행됩니다.

- **macOS**: Metal 백엔드가 함께 컴파일되어 Apple Silicon Mac과 Intel Mac 모두 GPU에서 실행합니다.
- **Linux와 Windows**: `transcribe.cpp`를 공유 라이브러리로 빌드하고 백엔드를 모듈로 불러옵니다. x86 명령어 집합 수준별 CPU 모듈과 Vulkan 모듈이 있습니다. `crates/sokgi-core/src/backends.rs`가 첫 모델을 불러오기 전에 프로세스당 한 번 `transcribe_cpp::init_backends_default()`를 호출합니다. Vulkan 드라이버가 있으면 GPU에서, 없으면 가장 적합한 CPU 모듈로 실행합니다. 설치 프로그램은 이 모듈을 Linux에서는 `/usr/lib/Sokgi`에, Windows에서는 `sokgi.exe`와 같은 폴더에 설치합니다.
모델별로 받을 수 있는 버전은 `crates/sokgi-core/src/catalog.rs`에 정의되어 있습니다. 기본은 Standard 파일(`Q8_0`)이고 대부분의 모델에는 더 작은 Compact 파일도 있습니다. 모든 다운로드 주소는 Hugging Face의 특정 커밋에 고정되어 있으며 받은 파일은 크기와 SHA-256으로 확인합니다. 디스크에는 모델마다 한 버전만 남깁니다. 버전을 바꾸면 새 파일을 받아 확인한 뒤에 기존 파일을 지우므로 모델 ID와 그 모델을 쓰는 세션은 그대로 유지됩니다.

녹음을 시작할 때 지연을 줄이기 위해 다음 두 가지 방법으로 모델을 관리합니다.

- `RecordingManager::start`는 오디오 스트림을 열기 전에 `asr.ensure_loaded(...)`를 호출해 사용할 모델을 미리 메모리에 올립니다.
- `TranscribeCppEngine`은 `LoadedModel` 하나를 캐시하고 `Mutex`로 접근을 제어합니다. 요청한 `model_id`나 경로가 달라질 때만 모델을 다시 읽습니다. 사용자가 해당 모델을 삭제하면 즉시 메모리에서 내립니다.

모델을 불러올 때 `transcribe.cpp`에서 모델이 지원하는 기능을 확인하고 지원하는 옵션만 요청합니다.

- **타임스탬프**: 모델이 구간별 시간을 제공할 때만 요청합니다. Qwen3-ASR은 시간을 제공하지 않으므로 처리한 구간 전체가 하나의 세그먼트가 됩니다.
- **받아쓰기 방식**: 이를 지원하는 Cohere 모델에서는 세션의 `transcript_mode`에 따라 `clean`은 `TranscriptStyle::Clean`으로, `verbatim`은 `TranscriptStyle::Verbatim`으로 전달합니다. 다른 모델은 기본 방식으로 실행합니다.

## 실시간 미리보기와 확정

1. **오디오 합치기**: 녹음 작업 스레드는 40ms마다 마이크와 시스템 오디오 채널을 확인합니다. 각 입력을 16kHz 모노 `f32` PCM으로 변환하고 `AudioSource::Both`를 선택했다면 두 입력을 합칩니다.
2. **말소리 감지**: `VadProcessor`가 `transcribe.cpp`로 Silero VAD v6.2(`silero-vad-v6.2-F32.gguf`)를 실행합니다. 음성 구간이 하나라도 있거나 최대 음성 확률이 0.45 이상이면 말소리로 판단합니다. 모델이 없으면 `rms >= 0.012`를 기준으로 삼습니다.
3. **미리보기**: 발화 버퍼에 0.5초 분량(8,000개 샘플) 이상이 쌓이면 말하는 동안 약 900ms마다 음성을 인식해 `transcript-draft` 이벤트를 보냅니다. 화면에는 표시하지만 SQLite에는 저장하지 않습니다.
4. **결과 확정**: 침묵이 700ms 이어지거나 연속 발화가 18초(`16,000 * 18`개 샘플)에 이르거나 녹음이 끝나면 버퍼의 음성을 마지막으로 인식합니다. 결과를 `sokgi.db`에 저장하고 `transcript-committed` 이벤트를 보낸 뒤 미리보기를 지웁니다.

## 오디오 파일 변환과 재생

Sokgi는 `ffmpeg` 없이 오디오 파일을 처리합니다.

- **디코딩**: `decode_audio_to_pcm16k`는 Rust 라이브러리 **Symphonia**로 WAV, MP3, M4A/AAC, FLAC, OGG 파일을 읽어 16kHz 모노 `f32` PCM으로 변환합니다. 파일을 불러오거나 다시 받아쓸 때, 기존 세션에 소리를 추가할 때 사용합니다.
- **인코딩**: 16kHz PCM을 `mp3lame-encoder`(MP3), `vorbis-rs`(OGG), `flacenc`(FLAC), `hound`(WAV)로 인코딩합니다.
- **재생**: 운영체제에 따라 WebView의 `<audio>` 요소에서 OGG를 재생할 수 없으므로 `get_playable_audio_path`가 OGG 녹음의 WAV 사본을 `cache/`에 만듭니다.

## 코드 구성과 운영체제별 구현

향후 터미널 앱이 화면을 제외한 모든 코드를 공유할 수 있도록 백엔드를 나눴습니다.

- **`crates/sokgi-core`**: 모델 관리, 음성 인식 엔진, 말소리 감지, 오디오 디코딩
- **`crates/sokgi-session`**: 세션 데이터베이스(`db.rs`), 실시간 녹음(`recorder.rs`), 오디오 입력(`audio/`), 파일 불러오기와 다시 받아쓰기(`transcribe.rs`), 공용 데이터 경로(`paths.rs`), 다른 프로세스가 데이터베이스를 수정했는지 감지하는 기능(`watch.rs`). Tauri에 의존하지 않습니다. 녹음 모듈은 미리보기, 확정, 소리 크기, 녹음 종료를 각각 `RecorderEvent`로 콜백에 전달합니다.
- **`apps/desktop/src-tauri`**: 얇은 Tauri 계층입니다. `commands.rs`는 [명령](/ko/reference/tauri-commands/)을 제공하고 녹음 이벤트를 웹뷰로 전달합니다. `lib.rs`는 외부에서 데이터베이스를 수정하면 `data-changed` 이벤트를 보냅니다.

운영체제와 엔진에 따라 달라지는 코드는 Rust 트레이트로 분리했습니다.

- **`AsrEngine`**(`crates/sokgi-core/src/asr.rs`): 모델 관리(`ensure_loaded`, `unload_if_matches`)와 PCM 추론(`transcribe_pcm`)을 정의합니다. 기본 구현은 `TranscribeCppEngine`입니다. 녹음 모듈을 수정하지 않고도 테스트용 엔진으로 교체할 수 있습니다.
- **`CaptureHandle`**(`crates/sokgi-session/src/audio/mod.rs`): `stop(self: Box<Self>)`으로 녹음 스트림을 종료합니다. 마이크는 모든 운영체제에서 `cpal`로 녹음하고 시스템 오디오는 운영체제별로 다른 코드를 컴파일합니다.

  | 운영체제 | 시스템 오디오 | 모듈 |
  | --- | --- | --- |
  | macOS | ScreenCaptureKit | `system_macos.rs` |
  | Windows | 기본 출력 장치의 WASAPI 루프백 | `system_windows.rs` |
  | Linux | PulseAudio(또는 `pipewire-pulse`를 사용하는 PipeWire)로 기본 출력 장치의 모니터 소스 | `system_linux.rs` |