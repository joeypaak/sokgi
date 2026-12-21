---
title: 소스 코드로 실행하기
description: macOS, Linux, Windows에서 데스크톱 개발 환경을 준비하고 React, Tauri, Rust 음성 인식 엔진에서 녹음이 처리되는 과정을 확인합니다.
---

# 소스 코드로 실행하기

배포된 앱을 사용하려면 [Sokgi 설치하기](/ko/guides/install/)를 참고하세요. 데스크톱 앱을 개발할 때는 녹음과 음성 인식을 함께 확인할 수 있도록 Tauri로 실행합니다.

## 데스크톱 앱 실행하기

모든 운영체제에 [Bun](https://bun.sh) 1.4 이상, Rust 안정 버전, CMake를 설치하세요. 그다음 운영체제별 도구를 추가로 설치합니다.

- **macOS**: Xcode 명령어 라인 도구
- **Linux**(Ubuntu 24.04):

  ```bash
  sudo apt install build-essential pkg-config cmake clang libwebkit2gtk-4.1-dev \
    libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev \
    libasound2-dev libvulkan-dev glslc spirv-headers
  ```

- **Windows**: C++ 워크로드를 포함한 Visual Studio Build Tools, WebView2(Windows 11에는 기본 설치), `VULKAN_SDK`를 설정하는 [LunarG Vulkan SDK](https://vulkan.lunarg.com/sdk/home)

자세한 준비 과정은 [Tauri의 개발 환경 안내](https://v2.tauri.app/start/prerequisites/)를 참고하세요.

```bash
git clone https://github.com/joeypaak/sokgi.git
cd sokgi
bun install
bun run tauri dev
```

저장소 최상위 폴더에서 `bun run tauri dev`를 실행하면 Tauri CLI가 Vite를 시작하고 Rust 앱을 컴파일합니다. `bun run dev`만 실행하면 네이티브 백엔드 없이 프런트엔드만 열립니다.

## 새 컴퓨터에서 확인하기

앱 없이 녹음과 음성 인식 엔진을 확인할 수 있는 예제 두 가지가 있습니다.

```bash
# 마이크(mic)나 시스템 오디오(system)를 3초 동안 녹음하고 소리 크기를 출력
cargo run -p sokgi-session --example audio_probe -- system 3

# 불러온 연산 장치(CPU, Vulkan, Metal) 목록 출력
cargo run -p sokgi-core --example transcribe_file -- --devices

# 파일 받아쓰기
cargo run -p sokgi-core --example transcribe_file -- <model.gguf> <audio>
```

GPU가 있는데 `--devices`에 CPU만 표시된다면 Vulkan 드라이버를 확인하세요(Linux와 Windows).

## 녹음 처리 과정 확인하기

앱에서 기본 모델을 내려받고 **Microphone**을 선택한 뒤 `⌘⇧R`(Windows와 Linux는 `Ctrl+Shift+R`)을 누릅니다. 권한을 요청하면 표시된 프로세스에 마이크 접근을 허용하세요. macOS에서 시스템 오디오도 테스트하려면 **시스템 설정 → 개인정보 보호 및 보안 → 화면 및 시스템 오디오 녹음**에서 터미널이나 IDE에 권한을 부여하세요. 한 문장을 말하고 잠시 쉬었다가 같은 단축키로 녹음을 끝냅니다.

| 확인할 동작 | 관련 코드 |
| --- | --- |
| 녹음이 시작됩니다. | `apps/desktop/src/lib/backend.ts`에서 `apps/desktop/src-tauri/src/commands.rs`의 `start_recording`을 호출하고, 이 명령이 `crates/sokgi-session/src/recorder.rs`의 녹음 모듈을 시작합니다. |
| 말하는 동안 텍스트가 나타납니다. | 녹음 모듈이 `crates/sokgi-core/src/asr.rs`로 오디오를 전달하고 미리보기 `RecorderEvent`를 보냅니다. `commands.rs`가 이를 `transcript-draft`로 웹뷰에 전달합니다. |
| 말을 멈춰도 텍스트가 남습니다. | 녹음 모듈이 구간을 저장한 뒤 알리고 웹뷰는 `transcript-committed`를 받습니다. 저장 코드는 `crates/sokgi-session/src/db.rs`에 있습니다. |
| 세션을 다시 열어도 녹음이 재생됩니다. | `recording-stopped`와 `get_playable_audio_path`를 확인하세요. |
말할 때는 텍스트가 보이는데 세션을 다시 열면 사라진다면 구간을 확정하고 데이터베이스에 저장하는 단계부터 확인하세요. 미리보기는 화면에만 표시됩니다.

## 변경 사항 확인하기

저장소 최상위 폴더에서 수정한 부분에 맞는 명령을 실행하세요.

```bash
bun run build
cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml
```

첫 명령은 데스크톱 프런트엔드의 타입을 검사하고 빌드합니다. 두 번째 명령은 네이티브 앱과 Rust 의존성을 검사합니다. 오디오 관련 코드를 수정했다면 위의 녹음 테스트도 반복하세요.

## 모델 성능 측정하기

모델과 버전별로 정확도(한국어 CER, 영어 WER), 속도, 메모리, 실시간 미리보기 지연 시간을 비교하려면 `scripts/bench/`의 벤치마크를 사용하세요. 공개 테스트 데이터를 Sokgi의 실제 받아쓰기 과정으로 처리합니다. 전체 측정에는 여러 시간이 걸리므로 팬이 없는 노트북보다는 팬이 있는 Mac이나 임대한 Mac mini에서 실행하세요. 준비 방법은 `scripts/bench/README.md`에 있습니다.

## 구현 살펴보기

- [음성 인식 처리 과정](/ko/explanation/architecture/): 녹음, 말소리 감지, 추론과 인코딩
- [Tauri 명령과 이벤트](/ko/reference/tauri-commands/): 매개변수, 반환값과 이벤트 데이터
- [데이터 저장 위치와 SQLite 스키마](/ko/reference/data-storage/): 파일, 테이블과 검색 인덱스
