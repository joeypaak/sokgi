---
title: 소스 코드로 실행하기
description: Mac이나 WSL에서 Go, Wails, Bun으로 Sokgi 2를 빌드하고, 녹음이 마이크에서 데이터베이스까지 처리되는 과정을 확인합니다.
---

# 소스 코드로 실행하기

배포된 앱을 사용하려면 [Sokgi 설치하기](/ko/guides/install/)를 참고하세요. 앱을 개발하려면 Apple Silicon Mac이나 Intel 또는 AMD 프로세서를 쓰는 Windows PC가 필요합니다.

## Mac에서 앱 실행하기

[Go](https://go.dev) 1.26 이상, [Bun](https://bun.sh), CMake, Ninja, Xcode 26 이상과 명령어 라인 도구, [Rust](https://rustup.rs/)를 설치하세요. Rust는 TinyASR 보조 프로그램을 빌드할 때 필요합니다. 배포용 앱에는 이 프로그램이 들어 있습니다.

```bash
go install github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
git clone https://github.com/joeypaak/sokgi.git
cd sokgi
./scripts/build-native.sh   # 처음 한 번: 음성 인식 엔진을 native/에 빌드
wails3 dev
```

`wails3 dev`는 앱을 열고 파일이 바뀌면 다시 불러옵니다. `.go` 파일을 수정하면 앱이 다시 시작되므로 진행 중인 녹음은 끝납니다.

계속 쓸 앱을 만들려면 `wails3 package`를 실행하세요. `bin/Sokgi.app`이 만들어집니다.

## Windows에서 앱 실행하기

코드와 도구는 Windows 안의 Linux인 [WSL](https://learn.microsoft.com/ko-kr/windows/wsl/install)에 두고, Sokgi는 일반 Windows 앱으로 엽니다. WSL과 Ubuntu 26.04 이상을 설치한 뒤, Ubuntu 터미널에서 다음 명령을 실행하세요.

```bash
git clone https://github.com/joeypaak/sokgi.git ~/sokgi
cd ~/sokgi
./scripts/wsl.sh setup   # 처음 한 번: 도구를 설치하고 음성 인식 엔진을 빌드
./scripts/wsl.sh dev
```

프로젝트는 WSL의 홈 폴더에 두세요. `/mnt/c` 아래에서는 빌드가 느립니다. 처음 설정할 때는 APT로 도구를 설치하므로 Ubuntu 비밀번호를 입력해야 합니다. Windows에 Sokgi가 설치되어 있다면 먼저 종료하세요. 한 번에 하나만 실행할 수 있습니다. 두 앱에는 같은 세션이 보입니다.

## Windows 설치 파일 만들기

설치 파일은 Mac에서 빌드합니다.

```bash
brew install mingw-w64 makensis shaderc vulkan-headers spirv-headers
rustup target add x86_64-pc-windows-gnu
GOOS=windows GOARCH=amd64 ./scripts/build-native.sh   # 처음 한 번
wails3 task windows:package   # bin/Sokgi-setup.exe 생성
wails3 task windows:test      # PC에서 실행할 테스트를 bin/tests에 생성
```

## 녹음 처리 과정 확인하기

앱에서 기본 모델을 내려받고 **마이크**를 선택한 뒤 `⌘⇧R`을 누릅니다. 개발 중에는 macOS가 Sokgi 대신 터미널이나 편집기에 마이크와 시스템 오디오 권한을 요청할 수 있습니다. 두 문장을 말하고 잠시 쉬었다가 같은 단축키로 녹음을 끝냅니다.

| 확인할 동작 | 관련 코드 |
| --- | --- |
| 녹음이 시작됩니다. | `frontend/src/lib/backend.ts`가 `internal/app/transcription.go`의 `StartRecording`을 호출하고, 이 메서드가 `internal/recorder`를 시작합니다. |
| 말하는 동안 텍스트가 나타납니다. | 녹음 모듈이 소리를 `internal/segmenter`로 넘기면 이 패키지가 `internal/asr`에서 텍스트를 받아 `transcript-draft`를 보냅니다. |
| 끝난 문장이 남습니다. | 녹음 모듈이 `internal/store`를 통해 구간을 저장하고 `transcript-committed`를 보냅니다. |
| 세션을 다시 열어도 녹음이 재생됩니다. | `recording-stopped`와 `GetPlayableAudioURL`을 확인하세요. |

말할 때는 텍스트가 보이는데 세션을 다시 열면 사라진다면 구간을 확정하고 저장하는 단계부터 확인하세요. 미리보기는 화면에만 있습니다.

## 변경 사항 확인하기

```bash
go vet ./...
go test ./...
cd frontend && bun test && bun run build
```

WSL에서는 `go test ./...` 대신 `./scripts/wsl.sh test`를 실행하고, `go vet ./...` 앞에는 `GOOS=windows GOARCH=amd64 CGO_ENABLED=1 CC=x86_64-w64-mingw32-gcc CXX=x86_64-w64-mingw32-g++`를 붙이세요.

실제 모델이 필요한 테스트는 Sokgi의 모델 폴더나 `$SOKGI_MODELS_DIR`에 있는 Cohere Transcribe 2 Nano를 사용하며, 모델이 없으면 건너뜁니다. 오디오 관련 코드를 수정했다면 위의 녹음 테스트도 반복하세요.

## 구현 살펴보기

- [음성 인식 처리 과정](/ko/explanation/architecture/): 녹음, 말소리 감지, 문장 나누기
- [메서드와 이벤트](/ko/reference/methods-and-events/): 화면이 Go에 요청하는 것과 Go가 알려 주는 것
- [데이터 저장 위치와 SQLite 스키마](/ko/reference/data-storage/): 파일, 테이블, 검색 인덱스
- [결정 기록(영어)](https://github.com/joeypaak/sokgi/tree/main/docs/adr): 왜 이렇게 만들었는지
