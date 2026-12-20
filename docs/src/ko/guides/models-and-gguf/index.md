---
title: 음성 인식 모델 선택
description: Sokgi의 음성 인식 모델을 비교하고 Standard와 Compact 중 하나를 골라 설치하거나 직접 준비한 GGUF 모델을 불러오세요.
---

# 음성 인식 모델 선택

한국어나 영어로 회의를 기록할 때는 **Cohere Transcribe 2 Nano**부터 써 보세요. 이름이나 전문 용어가 자주 틀린다면 같은 녹음을 더 큰 **Cohere Transcribe 2**로 [다시 받아써서 비교하세요](/ko/guides/transcribe-audio-files/). 다른 언어로 된 녹음이라면 **Qwen3-ASR**(30개 언어)이나 **Whisper Large v3 Turbo**(99개 언어)를 사용하세요.

## 모델 비교

| 모델 | Standard 용량 | Compact 용량 | Clean / Verbatim | 추천 용도 |
| --- | --- | --- | --- | --- |
| Cohere Transcribe 2 Nano | 503MB | 319MB | 지원 | 한국어나 영어로 진행하는 회의의 실시간 기록 |
| Cohere Transcribe 2 | 2.19GB | 1.31GB | 지원 | 긴 인터뷰에서 속도보다 정확도가 중요할 때 |
| Qwen3-ASR 0.6B | 811MB | 658MB | 미지원 | 다른 언어로 된 녹음을 적은 용량으로 처리할 때 |
| Qwen3-ASR 1.7B | 2.03GB | 1.23GB | 미지원 | 다른 언어로 된 녹음을 정확하게 받아쓸 때 |
| Whisper Large v3 Turbo | 845MB | — | 미지원 | 다른 모델이 지원하지 않는 언어 |

처음 모델을 설치할 때 말소리 구간을 감지하는 Silero VAD(약 1MB)도 함께 설치됩니다.

Qwen3-ASR은 문장마다 시간을 표시하지 않고 최대 30초 단위의 구간마다 한 번 표시합니다. 녹음에서 특정 문장의 위치를 정확히 찾아야 한다면 Cohere 모델을 사용하세요.

## Standard와 Compact 중 선택하기

대부분의 모델은 두 가지 버전으로 제공됩니다.

- **Standard**는 정확도를 최대한 살린 파일입니다.
- **Compact**는 같은 모델을 더 작게 줄인 파일입니다. 모델 배포처의 영어 테스트에서는 Standard와 정확도가 거의 같았지만 다른 언어에서는 아직 충분히 검증되지 않았습니다.

저장 공간이 부족하다면 Compact를 선택하세요. 주로 한국어처럼 영어가 아닌 언어를 받아쓰고 정확도가 가장 중요하다면 Standard를 유지하세요.

모델마다 한 가지 버전만 설치됩니다.

## 모델 설치, 버전 변경, 삭제

1. **Settings**(`⌘,`) → **Models**를 엽니다.
2. 사용할 모델에서 **Standard** 또는 **Compact**를 고른 뒤 **Download**를 클릭합니다. 다운로드 중에는 언제든 취소할 수 있습니다.
3. 설치한 모델의 버전을 바꾸려면 다른 버전을 고르고 **Switch to Compact**(또는 **Switch to Standard**)를 클릭합니다. 새 파일을 모두 받아 확인한 뒤에야 기존 파일을 지우므로 중간에 취소해도 지금 쓰는 모델은 그대로 남습니다. 세션과 기본 모델 설정도 바뀌지 않습니다.
4. 더 이상 쓰지 않는 모델은 **Delete**를 클릭해 삭제하면 저장 공간을 확보할 수 있습니다.

## 직접 준비한 모델 불러오기

**Settings** → **Models**에서 **Import local .gguf**를 클릭하고 호환되는 `.gguf` 파일을 선택하세요. Sokgi가 파일을 모델 폴더에 복사한 뒤 사용자 모델로 등록합니다.

확장자가 `.gguf`인 파일만 불러올 수 있습니다. 파일 이름에 `cohere`가 들어 있으면 **Clean / Verbatim** 선택 기능이 자동으로 켜집니다.
