---
title: 음성 인식 모델 선택
description: Sokgi의 음성 인식 모델을 비교하고 표준과 경량 중 하나를 골라 설치하세요.
---

# 음성 인식 모델 선택

앱 언어나 받아쓰기 언어가 한국어이면 **KoASR Nano 450M**이 목록 맨 위에 표시됩니다. 그 외에는 **Cohere Transcribe 2 Nano**가 먼저 나옵니다. 이름이나 전문 용어가 자주 틀린다면 같은 녹음을 더 큰 **Cohere Transcribe 2**로 [다시 받아써서 비교하세요](/ko/guides/transcribe-audio-files/). 다른 언어로 된 녹음이라면 30개 언어를 지원하는 **Qwen3-ASR**을 사용하세요.

같은 이름이나 용어가 계속 틀린다면 [내 단어에 추가하세요](/ko/guides/my-words/). 모든 모델에서 쓸 수 있습니다.

## 컴퓨터가 느리다면

모델을 쓰면 컴퓨터가 느려질 수 있다는 안내가 뜨면 **TinyASR**을 써 보세요. 다른 앱을 닫거나 **경량** 버전이 있는 모델로 바꿔도 좋습니다. 예상 성능을 바탕으로 한 안내이므로 그대로 사용해도 됩니다.

Sokgi는 컴퓨터에서 지금 쓸 수 있는 메모리를 확인합니다. Windows에서는 프로세서와 모델 실행에 사용할 그래픽 카드도 고려합니다. 모델의 버전을 바꾸거나 다른 앱을 닫고 Sokgi로 돌아오면 안내가 달라질 수 있습니다.

- **[TinyASR](https://huggingface.co/TelegramMessenger/TinyASR)**은 Mac과 Windows에서 프로세서로 실행합니다. 한국어와 영어를 한 번에 내려받습니다(총 약 68MB). 그래픽 카드 설정은 적용되지 않습니다.
- **Apple Speech**는 macOS 26 이상을 쓰는 Mac 중 이 기능을 지원하는 기기에 표시됩니다. 원하는 언어가 설치되어 있지 않으면 **내려받기**를 누르세요. macOS가 파일을 관리하고 다른 앱도 함께 쓰므로 Sokgi에는 삭제 버튼이 없습니다.

**설정 → 모델**에서 TinyASR이나 Apple Speech를 한 번만 내려받으면 한국어와 영어를 모두 쓸 수 있습니다. Apple Speech는 Mac에서 지원하는 언어만 설치합니다. 세션 설정이나 가져오기 설정의 **언어**에서 한국어나 영어를 고르세요. 두 모델 모두 설치 후 인터넷 없이 선택한 언어로 받아씁니다. 언어를 자동으로 감지하려면 다른 모델을 고르세요.

## 모델 비교

| 모델 | 표준 용량 | 경량 용량 | 깔끔하게 / 그대로 | 추천 용도 |
| --- | --- | --- | --- | --- |
| TinyASR | 약 68MB | — | 미지원 | 외장 그래픽 카드가 없는 컴퓨터 |
| Apple Speech | macOS에서 관리 | — | 미지원 | macOS 26 이상에서 시스템 언어 파일 사용 |
| Cohere Transcribe 2 Nano | 503MB | 319MB | 지원 | 한국어나 영어로 진행하는 회의의 실시간 기록 |
| Cohere Transcribe 2 | 2.19GB | 1.31GB | 지원 | 긴 인터뷰에서 속도보다 정확도가 중요할 때 |
| KoASR Nano 450M | 503MB | — | 지원 | 영어 용어가 섞인 한국어 강의나 회의 |
| Qwen3-ASR 0.6B | 811MB | 658MB | 미지원 | 다른 언어로 된 녹음을 적은 용량으로 처리할 때 |
| Qwen3-ASR 1.7B | 2.03GB | 1.23GB | 미지원 | 다른 언어로 된 녹음을 정확하게 받아쓸 때 |

Hugging Face에서 처음 모델을 내려받을 때 말소리 구간을 감지하는 Silero VAD(약 1MB)도 함께 설치됩니다.

[대화 모드](/ko/guides/conversation-mode/)에서는 화자를 구분하는 Nemotron 3 Diarization(104MB) 모델도 사용합니다. 이 모드를 처음 선택할 때 내려받습니다.

## 표준과 경량 중 선택하기

Cohere와 Qwen3-ASR은 두 가지 버전 중에서 고를 수 있습니다.

- **표준**은 정확도를 최대한 살린 파일입니다.
- **경량**은 같은 모델을 더 작게 줄인 파일입니다. 모델 배포처의 영어 테스트에서는 표준과 정확도가 거의 같았지만 다른 언어에서는 아직 충분히 검증되지 않았습니다.

저장 공간이 부족하다면 경량을 선택하세요. 주로 한국어처럼 영어가 아닌 언어를 받아쓰고 정확도가 가장 중요하다면 표준을 유지하세요.

모델마다 한 가지 버전만 설치됩니다.

## 모델 설치, 버전 변경, 삭제

1. **설정**(`⌘,`, Windows에서는 `Ctrl+,`) → **모델**을 엽니다.
2. 사용할 모델에 **표준**과 **경량**이 있다면 하나를 고르고 **내려받기**를 클릭합니다. 다운로드 중에는 언제든 취소할 수 있습니다.
3. 설치한 모델의 버전을 바꾸려면 다른 버전을 고르고 **경량 버전으로 바꾸기**(또는 **표준 버전으로 바꾸기**)를 클릭합니다. 새 파일을 모두 받아 확인한 뒤에야 기존 파일을 지우므로 중간에 취소해도 지금 쓰는 모델은 그대로 남습니다. 세션과 기본 모델 설정도 바뀌지 않습니다.
4. Sokgi가 내려받은 모델은 **삭제**를 눌러 저장 공간을 확보할 수 있습니다. Apple Speech는 macOS에서 관리합니다.

### 선택한 모델을 내려받지 않았다면

컴퓨터에 없는 모델로 파일을 받아쓰거나 세션을 다시 받아쓰려고 하면, 그 모델을 내려받을지 이미 있는 모델을 쓸지 묻습니다. 내려받는 동안 창을 열어 두면 끝난 뒤 바로 이어서 진행합니다.

대신 쓸 수 있는 모델이 있으면 녹음을 바로 시작하고 어떤 모델을 쓰는지 알려 줍니다. 예를 들어 한국어용 TinyASR이 없다면 한국어용 Apple Speech를 대신 쓸 수 있습니다.

## Windows에서 그래픽 카드 사용하기

Cohere, KoASR, Qwen3-ASR은 그래픽 카드를 쓰면 더 빨라질 수 있습니다. Vulkan을 지원하는 NVIDIA, AMD, Intel 그래픽 카드와 최신 드라이버가 필요합니다. TinyASR은 항상 프로세서를 씁니다.

**설정**(`Ctrl+,`) → **모델** → **모델을 실행할 장치**에서 선택하세요.

- **자동**: 메모리가 충분한 외장 그래픽 카드가 있으면 그것을 쓰고, 없으면 프로세서를 씁니다.
- **그래픽 장치 이름**: 프로세서에 내장된 그래픽도 고를 수 있습니다. 최신 제품은 프로세서보다 빠를 수 있지만, 오래된 제품은 더 느린 경우가 많습니다.
- **프로세서**: 텍스트가 이상하게 나오거나 그래픽 카드에 문제가 있을 때 선택하세요.

그래픽 카드에 문제가 생기면 Sokgi가 알아서 프로세서로 이어서 처리합니다. 쓸 수 있는 그래픽 장치가 없으면 이 설정이 나타나지 않습니다. Mac에서는 이 설정이 없습니다.

## 모델 출처

TinyASR은 [Telegram의 언어 파일](https://huggingface.co/TelegramMessenger/TinyASR/tree/7a22af6ecb5b28aab96afb92be6b528b079a4d7d/models)을 사용합니다(`.tzf.gz`, GPL-3.0). Apple Speech는 Apple에서 언어 파일을 받습니다.

KoASR Nano의 GGUF 파일은 모델 개발자인 [minpeter](https://huggingface.co/minpeter)가 제공합니다. 다른 모델의 GGUF 파일은 `transcribe.cpp` 개발팀인 [handy-computer](https://huggingface.co/handy-computer)가 제공합니다. Sokgi는 Hugging Face에서 정해진 버전만 내려받고 설치 전에 파일 크기와 SHA-256을 확인합니다.

| 모델 | 원본 모델 | GGUF 파일(고정 커밋) | 표준 | 경량 | 라이선스 |
| --- | --- | --- | --- | --- | --- |
| Cohere Transcribe 2 Nano | [CohereLabs/cohere-transcribe-2.0-nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano) | [handy-computer/cohere-transcribe-2.0-nano-gguf](https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf) (`e964315`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| Cohere Transcribe 2 | [CohereLabs/cohere-transcribe-2.0](https://huggingface.co/CohereLabs/cohere-transcribe-2.0) | [handy-computer/cohere-transcribe-2.0-gguf](https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf) (`c5ee570`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| KoASR Nano 450M | [minpeter/koasr-nano-450m](https://huggingface.co/minpeter/koasr-nano-450m) | [minpeter/koasr-nano-450m-gguf](https://huggingface.co/minpeter/koasr-nano-450m-gguf) (`f052263`) | `Q8_0` | — | Apache-2.0 |
| Qwen3-ASR 0.6B | [Qwen/Qwen3-ASR-0.6B](https://huggingface.co/Qwen/Qwen3-ASR-0.6B) | [handy-computer/Qwen3-ASR-0.6B-gguf](https://huggingface.co/handy-computer/Qwen3-ASR-0.6B-gguf) (`7e7c69a`) | `Q8_0` | `Q6_K` | Apache-2.0 |
| Qwen3-ASR 1.7B | [Qwen/Qwen3-ASR-1.7B](https://huggingface.co/Qwen/Qwen3-ASR-1.7B) | [handy-computer/Qwen3-ASR-1.7B-gguf](https://huggingface.co/handy-computer/Qwen3-ASR-1.7B-gguf) (`0e0a596`) | `Q8_0` | `Q4_K_M` | Apache-2.0 |
| Silero VAD v6.2 | [snakers4/silero-vad](https://github.com/snakers4/silero-vad) | [handy-computer/silero-vad-v6.2-gguf](https://huggingface.co/handy-computer/silero-vad-v6.2-gguf) (`a9b2d61`) | `F32` | — | MIT |
| Nemotron 3 Diarization | [nvidia/Nemotron-3-Diarization](https://huggingface.co/nvidia/Nemotron-3-Diarization) | [handy-computer/Nemotron-3-Diarization-gguf](https://huggingface.co/handy-computer/Nemotron-3-Diarization-gguf) (`dfb4385`) | `Q8_0` | — | OpenMDW-1.1 |

파일 이름에는 모델 이름과 양자화 방식이 들어갑니다(예: `Qwen3-ASR-1.7B-Q4_K_M.gguf`). `Q8_0`은 가중치 하나를 약 8비트로, `Q6_K`와 `Q4_K_M`은 각각 약 6비트와 4비트로 저장합니다. **설정** → **모델**에서 **모델 카드**를 누르면 원본 모델 페이지가, **GGUF 파일**을 누르면 Sokgi가 파일을 받는 저장소가 열립니다.
