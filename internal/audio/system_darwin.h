// System audio capture on macOS through ScreenCaptureKit (macOS 13+).
#pragma once
#include <stdint.h>

// Starts capturing everything the Mac plays (except Sokgi itself).
// Audio arrives through the Go function sokgiSystemAudio as mono float32
// at 48 kHz. Returns an opaque stream reference, or NULL with *err set
// (free it with free()).
void *sokgi_system_start(uintptr_t handle, char **err);
void sokgi_system_stop(void *ref);
