# No Whisper Models

Sokgi 2 offers Cohere Transcribe 2 (Nano and full) as the main Models and Qwen3-ASR (0.6B and 1.7B) as the second family, with Silero VAD for speech detection. Whisper is not in the catalog, and Whisper files are not brought over from Sokgi 1. On Korean, Whisper is clearly less accurate than these Models and tends to make up text during silence. Supporting it would also mean keeping its separate decoding code path.

## Considered Options

- **Keep Whisper as an option**: familiar to many users and covers 99 languages, but it would be the worst choice for this app's main users.
