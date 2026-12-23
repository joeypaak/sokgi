---
title: Sokgi 설치하기
description: Apple Silicon Mac이나 Windows PC에 Sokgi 2를 설치하고, 서명되지 않은 빌드의 경고를 해결하고, Linux·Intel Mac용 Sokgi 1.2를 받는 방법입니다.
---

# Sokgi 설치하기

Sokgi 2는 macOS 13 이상을 사용하는 Apple Silicon Mac(M1 이후)과 Windows 10, 11 PC에서 실행됩니다. 다른 컴퓨터에서는 [Sokgi 1.2](#linux-intel-mac)를 사용하세요.

## Mac

1. [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest)에서 `Sokgi_<version>_aarch64.dmg`를 내려받습니다.
2. 디스크 이미지를 열고 **Sokgi**를 응용 프로그램 폴더로 드래그합니다.
3. 디스크 이미지를 추출한 뒤 응용 프로그램 폴더에서 **Sokgi**를 엽니다.

[Homebrew](https://brew.sh)로 설치할 수도 있습니다.

```sh
brew install --cask joeypaak/tap/sokgi
```

처음 실행하면 음성 인식 모델을 내려받고 마이크를 확인하는 짧은 온보딩이 나타납니다. 모델은 [음성 인식 모델 선택](/ko/guides/models-and-gguf/)을 참고하세요.

### “Sokgi”이(가) 손상되었다는 메시지가 나타나면

아직 Apple 개발자 인증서로 서명하지 않은 빌드이므로 macOS가 Sokgi가 손상되어 열 수 없다고 표시할 수 있습니다. 위의 배포 페이지에서 내려받았다면 앱을 휴지통으로 옮기지 말고 경고 창을 닫은 뒤 **터미널**에서 다음 명령을 실행하세요.

```sh
xattr -cr /Applications/Sokgi.app
```

그다음 Sokgi를 다시 여세요. Homebrew로 설치하면 이 과정이 자동으로 처리됩니다.

## Windows

1. [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest)에서 `Sokgi_<version>_x64-setup.exe`를 내려받습니다.
2. 파일을 엽니다. 아직 서명하지 않은 빌드이므로 Windows가 파란색 경고 창을 표시할 수 있습니다. **추가 정보** → **실행**을 선택하세요.
3. **마침**을 클릭하면 Sokgi가 열립니다. 다음부터는 시작 메뉴에서 열 수 있습니다.

Sokgi는 현재 사용자에게만 설치되므로 관리자 권한이 필요하지 않습니다. Arm 기반 PC에서도 실행되지만 더 느립니다. 창을 닫아도 Sokgi는 시계 옆 아이콘으로 계속 실행됩니다. 완전히 종료하려면 아이콘을 마우스 오른쪽 버튼으로 누르고 **Quit Sokgi**를 선택하세요.

Sokgi를 제거해도 녹음과 모델은 `%APPDATA%\sh.paak.sokgi`와 `%LOCALAPPDATA%\sh.paak.sokgi`에 그대로 남습니다.

## 업데이트

Sokgi는 앱을 열 때와 하루에 한 번 GitHub에서 새 버전을 확인하고, 설치하기 전에 먼저 물어봅니다. 직접 확인하려면 **설정**(`⌘,`, Windows에서는 `Ctrl+,`) → **일반** → **소프트웨어 업데이트**에서 **지금 확인**을 클릭하세요. 앱이 스스로 업데이트하므로 `brew upgrade`는 Sokgi를 업데이트하지 않습니다.

## Sokgi 1을 쓰고 있었다면

Apple Silicon Mac에서는 Sokgi 1이 Sokgi 2로 자동 업데이트됩니다. Windows에서는 Sokgi 2를 직접 설치한 다음 Sokgi 1을 제거하세요. Sokgi 2는 데이터 폴더를 따로 쓰는 새 앱이므로 다음 사항을 확인하세요.

- 세션 목록이 빈 상태로 시작합니다. Sokgi 1의 세션과 녹음은 `~/Library/Application Support/com.sokgi.app/`(Windows에서는 `%APPDATA%\com.sokgi.app`)에 그대로 남아 있습니다.
- 음성 인식 모델을 다시 내려받아야 합니다. Mac에서는 마이크 접근 권한도 다시 묻습니다.
- Whisper와 직접 불러온 `.gguf` 모델은 더 이상 지원하지 않습니다.

## Linux, Intel Mac {#linux-intel-mac}

아직 Sokgi 2를 지원하지 않습니다. [Sokgi 1.2.0](https://github.com/joeypaak/sokgi/releases/tag/v1.2.0)에서 컴퓨터에 맞는 파일을 내려받으세요. 이 사이트의 가이드는 Sokgi 2를 기준으로 하므로 일부 화면과 기능이 다릅니다.

| 컴퓨터 | 파일 | 설치 방법 |
| --- | --- | --- |
| Intel Mac | `Sokgi_1.2.0_x64.dmg` | **Sokgi**를 응용 프로그램 폴더로 드래그합니다. |
| 모든 Linux 배포판 | `.AppImage` | `chmod +x Sokgi_*.AppImage`로 실행 권한을 준 뒤 실행합니다. |
| Debian, Ubuntu | `.deb` | `sudo apt install ./Sokgi_1.2.0_amd64.deb`(Arm: `_arm64.deb`) |
| Fedora, openSUSE | `.rpm` | `sudo dnf install ./Sokgi-1.2.0-1.x86_64.rpm`(Arm: `.aarch64.rpm`) |

## 다음 단계

- [첫 녹음 시작하기](/ko/tutorials/first-live-session/)
- [음성 인식 모델 선택](/ko/guides/models-and-gguf/)
