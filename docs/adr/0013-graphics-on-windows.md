# Dedicated graphics cards first, with the processor as a safety net

On Windows, the speech model can run on a graphics card through Vulkan, which the drivers of NVIDIA, AMD and Intel all include. The card is much faster for the larger models. But there are thousands of combinations of cards and drivers, and we can't try them. So Sokgi has to choose well and survive failures.

- **Automatic** (the default) uses a dedicated card with enough memory for the model plus 1 GB, and otherwise the processor. Graphics chips inside a processor share its memory, and older ones are slower than the processor itself. Settings → Models lists every chip by name, so people can still choose one.
- **If the card fails** (out of memory, driver error), the engine loads the model again on the processor and repeats the piece of audio. No words are lost. The card isn't used again until the setting changes or Sokgi restarts.
- **If a driver crashes Sokgi**, nothing can catch that. So a file, `graphics-in-use`, exists while Sokgi opens the driver, loads a model or uses it for the first time. If the file is there at the next start, Sokgi changes the setting to the processor and doesn't open the driver at all.
- **Matrix cores stay off** (`GGML_VK_DISABLE_COOPMAT`). Newer cards have these units for fast matrix math. With Mesa's lavapipe, the engine used them and dropped the last words of a sentence, every time: "checked her blood pressure" became "checked". Without them, the text was complete. It may be a mistake in lavapipe alone, but we can't check that on real cards, and missing words are worse than waiting a little longer. Try again after an update of transcribe.cpp or Mesa.
- Only the speech model uses the card. The models for pauses and speakers are small and stay on the processor.

A Mac has one graphics chip, and it is always the best choice (Metal), so there is no setting.

## Considered Options

- **The processor only**: safe, but slow with the larger models. On an M4, Cohere Transcribe 2 took 2.9 s for 6 s of speech on the processor and 1.2 s with Vulkan.
- **CUDA**: faster on NVIDIA cards, but only there, and it adds hundreds of megabytes.
- **Trying everything and measuring which is fastest**: takes long at the first start, and a crash is still possible.

## Consequences

- If someone ends Sokgi by force in one of those moments, Sokgi thinks it was a crash and uses the processor. Settings says so, and they can turn the card on again.
- GitHub tests the Vulkan files with a graphics driver made of software (Mesa's lavapipe). That shows that they work, not that they are fast or that every driver is fine.
