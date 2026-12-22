// Go may not hand C a pointer to Go memory that C keeps, so the "please
// stop" flag lives in C memory (malloc). Go flips it with sokgi_flag_set,
// and transcribe.cpp polls sokgi_should_abort between computation steps.
#include <stdlib.h>
#include "abort.h"

atomic_bool *sokgi_flag_new(void) {
	atomic_bool *f = malloc(sizeof(atomic_bool));
	atomic_init(f, false);
	return f;
}

void sokgi_flag_set(atomic_bool *f, bool v) { atomic_store(f, v); }

static bool sokgi_should_abort(void *f) { return atomic_load((atomic_bool *)f); }

void sokgi_set_abort(struct transcribe_session *s, atomic_bool *f) {
	transcribe_set_abort_callback(s, sokgi_should_abort, f);
}

void sokgi_set_diarize_abort(struct transcribe_diarize_session *s, atomic_bool *f) {
	transcribe_diarize_set_abort_callback(s, sokgi_should_abort, f);
}

static void turn_on(const char *name) {
#ifdef _WIN32
	_putenv_s(name, "1");
#else
	setenv(name, "1", 1);
#endif
}

void sokgi_limit_graphics(void) {
	turn_on("GGML_VK_DISABLE_COOPMAT");
	turn_on("GGML_VK_DISABLE_COOPMAT2");
}
