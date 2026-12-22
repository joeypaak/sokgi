---
title: 오디오 파일 받아쓰기
description: WAV, MP3, M4A, FLAC, OGG 파일을 내 컴퓨터에서 텍스트로 변환하고 저장한 세션을 다시 처리하세요.
---

# 오디오 파일 받아쓰기

Sokgi는 컴퓨터에서 직접 오디오 파일을 읽고 음성을 인식합니다. 아래 단축키는 macOS 기준이며 Windows와 Linux에서는 `⌘` 대신 `Ctrl`을 누르세요.

## 파일을 텍스트로 변환하기

1. `⌘2`를 눌러 **Import audio files** 화면을 엽니다.
2. **Choose audio file**을 클릭합니다.
3. 컴퓨터에 저장된 WAV(`.wav`), MP3(`.mp3`), M4A(`.m4a`), FLAC(`.flac`), OGG(`.ogg`) 파일 중 하나를 선택합니다.
4. 파일을 읽는 동안에는 **Decoding audio...**, 현재 모델로 음성을 인식하는 동안에는 **Transcribing locally...**가 표시됩니다.

작업이 끝나면 새 세션이 열립니다. 시간별로 나뉜 텍스트를 검색하거나 수정하고 `⌘E`로 내보낼 수 있습니다.

## 기존 세션 다시 받아쓰기

녹음 파일이 남아 있다면 모델이나 언어, 받아쓰기 방식을 바꿔 다시 처리할 수 있습니다.

새 결과가 기존 텍스트를 대체합니다. 수정한 내용을 보관하려면 먼저 `⌘E`로 내보내세요.

1. 원하는 세션을 열고 상단의 **Session settings**를 클릭합니다.
2. **Model**에서 모델을 바꾸거나 **Language**에서 자동 감지(**Auto-detect**), 한국어, 영어, 일본어 중 하나를 선택합니다. Cohere 모델이라면 **Transcript mode**에서 **Clean** 또는 **Verbatim**을 선택할 수도 있습니다.
3. **Re-transcribe audio**를 클릭합니다. 기존 내용을 바꿀지 묻는 창이 뜨면 **Confirm**을 선택하세요.
