---
title: Sokgi 설치하기
description: macOS, Windows, Linux에 Sokgi를 설치하고 서명되지 않은 빌드에서 표시되는 경고를 해결하는 방법입니다.
---

# Sokgi 설치하기

[Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest)에서 사용하는 컴퓨터에 맞는 파일을 내려받아 설치한 뒤 Sokgi를 실행하세요. 처음 실행하면 음성 인식 모델을 내려받으라는 안내가 나타납니다. 모델은 [음성 인식 모델 선택](/ko/guides/models-and-gguf/)을 참고하세요.

## macOS

macOS 13 이상에서 실행됩니다.

1. Mac에 맞는 `.dmg` 파일을 내려받습니다. Apple Silicon Mac은 `aarch64`, Intel Mac은 `x64`입니다.
2. 디스크 이미지를 열고 **Sokgi**를 응용 프로그램 폴더로 드래그합니다.
3. 디스크 이미지를 추출한 뒤 응용 프로그램 폴더에서 **Sokgi**를 엽니다.

[Homebrew](https://brew.sh)로 설치할 수도 있습니다.

```sh
brew install --cask joeypaak/tap/sokgi
```

Sokgi가 직접 업데이트하므로 `brew upgrade`는 Sokgi를 업데이트하지 않습니다.

### “Sokgi”이(가) 손상되었다는 메시지가 나타나면

아직 서명하지 않은 빌드이므로 macOS가 Sokgi가 손상되어 열 수 없다고 표시할 수 있습니다. 위의 배포 페이지에서 내려받았다면 앱을 휴지통으로 옮기지 말고 경고 창을 닫은 뒤 **터미널**에서 다음 명령을 실행하세요.

```sh
xattr -cr /Applications/Sokgi.app
```

그다음 Sokgi를 다시 여세요. Homebrew로 설치하면 이 과정이 자동으로 처리됩니다.

## Windows

Windows 10과 11에서 실행됩니다.

1. `Sokgi_<version>_x64-setup.exe`를 내려받습니다. Arm 기반 PC라면 `Sokgi_<version>_arm64-setup.exe`를 받으세요.
2. 설치 프로그램을 실행한 뒤 시작 메뉴에서 **Sokgi**를 엽니다.

아직 서명하지 않은 빌드이므로 Microsoft Defender SmartScreen 경고가 나타날 수 있습니다. 이때는 **추가 정보** → **실행**을 선택하세요.

## Linux

배포판에 맞는 패키지를 선택하세요. Arm 컴퓨터용 파일은 이름이 `arm64` 또는 `aarch64`로 끝납니다.

| 패키지 | 설치 방법 |
| --- | --- |
| AppImage(모든 배포판) | `chmod +x Sokgi_*.AppImage`로 실행 권한을 준 뒤 파일을 실행합니다. |
| `.deb`(Debian, Ubuntu) | `sudo apt install ./Sokgi_<version>_amd64.deb`(Arm: `_arm64.deb`) |
| `.rpm`(Fedora, openSUSE) | `sudo dnf install ./Sokgi-<version>-1.x86_64.rpm`(Arm: `.aarch64.rpm`) |

Sokgi를 실행하려면 WebKitGTK 4.1이 필요하며, `.deb`와 `.rpm` 패키지가 함께 설치합니다. GPU를 쓰려면 Vulkan 로더(`libvulkan1` 또는 `vulkan-loader`)도 필요한데, 이 역시 패키지가 함께 설치합니다. Vulkan 로더가 없어도 Sokgi는 CPU로 음성을 인식합니다.

## 업데이트

모든 운영체제와 패키지에서 Sokgi가 업데이트를 확인하고 직접 설치합니다. Linux에서 `.deb`나 `.rpm`으로 설치했다면 업데이트할 때 비밀번호를 물을 수 있습니다.

## 처리 속도

macOS에서는 Metal로 GPU를 사용해 음성을 인식합니다. Windows와 Linux에서는 그래픽 드라이버가 Vulkan을 지원하면 GPU를, 그렇지 않으면 CPU를 자동으로 사용합니다. 따로 설정할 필요가 없습니다.

## 다음 단계

- [첫 녹음 시작하기](/ko/tutorials/first-live-session/)
- [음성 인식 모델 선택](/ko/guides/models-and-gguf/)