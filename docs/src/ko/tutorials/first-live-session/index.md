---
title: 첫 녹음 시작하기
description: Sokgi에서 음성 인식 모델을 설치하고 처음 녹음한 내용을 편집해 Markdown이나 SRT로 내보내세요.
---

# 첫 녹음 시작하기

짧은 음성 메모를 녹음하면서 말한 내용이 화면에 나타나는지 확인해 보세요. 녹음이 끝나면 잘못 인식된 부분을 고치고 문서나 자막으로 저장할 수 있습니다.

## 1. Sokgi 설치하기

Apple Silicon Mac(macOS 13 이상)에서 [최신 버전](https://github.com/joeypaak/sokgi/releases/latest)의 `.dmg` 파일을 열고 Sokgi를 응용 프로그램 폴더로 드래그한 다음 실행하세요. 마이크도 준비해 주세요.

## 2. 음성 인식 모델 설치하기

첫 화면에서 **Download Cohere Transcribe 2 Nano**를 클릭하세요. 기본 모델(약 500MB)과 함께 말소리가 끊기는 지점을 감지하는 작은 모델도 설치됩니다.

**Ready to transcribe locally**가 표시되면 인터넷 연결 없이도 녹음하고 받아쓸 수 있습니다. 이미 녹음한 파일이 있다면 [파일을 불러오세요](/ko/guides/transcribe-audio-files/).

## 3. 녹음하기

1. `⌘1`을 눌러 **Live transcribe** 화면을 엽니다.
2. 하단에서 **Microphone**를 선택합니다.
3. **Start recording**를 클릭하거나 `⌘⇧R`을 누릅니다.
4. macOS에서 마이크 접근 권한을 요청하면 **허용**을 클릭합니다.
5. 몇 문장을 자연스럽게 말하고 문장 사이에 잠시 쉬어 보세요. 말을 멈출 때마다 화면에 시간 표시와 함께 받아쓴 내용이 한 구간씩 추가됩니다.
6. `⌘⇧R`을 다시 누릅니다. 녹음 파일과 텍스트가 Mac에 저장됩니다.

## 4. 텍스트 수정하기

시간 표시를 클릭하면 해당 부분부터 들을 수 있습니다. 수정할 구간의 텍스트를 클릭하고 내용을 고치세요. 구간 밖을 클릭하면 수정한 내용이 로컬 데이터베이스에 저장됩니다.

## 5. 내보내기

상단의 **Export**를 클릭하거나 `⌘E`를 누르세요. 다음 중 원하는 형식을 선택한 뒤 저장할 폴더를 지정합니다.

- **Export as Markdown (.md)**: 시간 표시와 세션 메모를 포함한 문서로 저장합니다.
- **Export as Subtitles (.srt)**: 영상 편집기에 불러올 수 있는 SubRip 자막으로 저장합니다. 시간은 `HH:MM:SS,000` 형식입니다.

## 다음 단계

- [온라인 회의에서 내 목소리와 상대방 목소리 함께 녹음하기](/ko/guides/system-audio-macos/)
- [이미 녹음한 파일을 텍스트로 변환하기](/ko/guides/transcribe-audio-files/)
- [모델 비교 및 GGUF 파일 불러오기](/ko/guides/models-and-gguf/)
