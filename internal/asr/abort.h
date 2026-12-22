// Cancellation flag shared between Go and transcribe.cpp. See cgo.go.
#pragma once
#include <stdatomic.h>
#include <stdbool.h>
#include "transcribe.h"
#include "transcribe/diarize.h"

atomic_bool *sokgi_flag_new(void);
void sokgi_flag_set(atomic_bool *f, bool v);
void sokgi_set_abort(struct transcribe_session *s, atomic_bool *f);
void sokgi_set_diarize_abort(struct transcribe_diarize_session *s, atomic_bool *f);

// Turns off what the graphics part of the engine should not use. See graphics.go.
void sokgi_limit_graphics(void);
