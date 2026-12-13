---
title: 음성 인식 모델 선택
description: Sokgi에서 추천 음성 인식 모델을 다운로드하거나 직접 준비한 GGUF 모델을 불러오세요.
---

# 음성 인식 모델 선택

한국어나 영어로 회의를 기록할 때는 **Cohere Transcribe 2 Nano**부터 써 보세요. 이름이나 전문 용어가 자주 틀린다면 같은 녹음을 더 큰 **Cohere Transcribe 2**로 [다시 받아써서 비교하세요](/ko/guides/transcribe-audio-files/). 지원 언어가 더 다양해야 한다면 **Whisper Large v3 Turbo**를 사용하세요.

## 모델 비교

| 모델 | 다운로드 용량 | Clean / Verbatim | 추천 용도 |
| --- | --- | --- | --- |
| Cohere Transcribe 2 Nano | 약 530MB | 지원 | 한국어나 영어로 진행하는 회의의 실시간 기록 |
| Cohere Transcribe 2 | 약 2.35GB | 지원 | 긴 인터뷰에서 속도보다 정확도가 중요할 때 |
| Whisper Large v3 Turbo | 약 874MB | 미지원 | 여러 언어로 된 녹음 처리(99개 언어 지원) |

처음 모델을 설치할 때 말소리 구간을 감지하는 Silero VAD(약 2MB)도 자동으로 설치됩니다.

## 모델 설치 및 삭제

1. **Settings**(`⌘,`) → **Models**를 엽니다.
2. 사용할 모델 옆의 **Download**를 클릭합니다. 다운로드 중에는 언제든 취소할 수 있습니다.
3. 더 이상 쓰지 않는 모델은 **Delete**를 클릭해 삭제하면 저장 공간을 확보할 수 있습니다.

## 직접 준비한 모델 불러오기

**Settings** → **Models**에서 **Import local .gguf**를 클릭하고 호환되는 `.gguf` 파일을 선택하세요. Sokgi가 파일을 모델 폴더에 복사한 뒤 사용자 모델로 등록합니다.

확장자가 `.gguf`인 파일만 불러올 수 있습니다. 파일 이름에 `cohere`가 들어 있으면 **Clean / Verbatim** 선택 기능이 자동으로 켜집니다.
