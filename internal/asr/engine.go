package asr

/*
#include <stdlib.h>
#include "abort.h"
*/
import "C"

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"unsafe"
)

// SampleRate is the audio rate every model here expects: 16,000 samples
// per second, one channel, each sample a float32 between -1 and 1.
const SampleRate = 16000

// ErrCancelled is returned when the caller cancelled a run.
var ErrCancelled = errors.New("transcription cancelled")

// Request describes how to transcribe.
type Request struct {
	Language string // "Korean", "ko", "Auto-detect", ...
	Clean    bool   // Clean mode (drop fillers) when the model supports it.
}

// Chunk is one piece of transcribed text with its time range, in seconds
// from the start of the audio that was passed in.
type Chunk struct {
	StartSec, EndSec float64
	Text             string
}

// Transcriber is what the rest of Sokgi needs from an ASR engine. Tests use
// a fake one, so they run without a real model.
type Transcriber interface {
	Load(modelID, path string) error
	Transcribe(ctx context.Context, pcm []float32, req Request) ([]Chunk, error)
}

var initBackends sync.Once

// Engine keeps one model loaded and transcribes with it. transcribe.cpp
// sessions are single-threaded, so the mutex lets one Transcribe run at a
// time; others wait their turn.
type Engine struct {
	mu            sync.Mutex
	id, path      string
	model         *C.struct_transcribe_model
	session       *C.struct_transcribe_session
	abort         *C.atomic_bool
	timestamps    C.transcribe_timestamp_kind
	supportsStyle bool
}

// NewEngine creates an Engine with no model loaded.
func NewEngine() *Engine {
	initBackends.Do(func() {
		// Registers the compute backends (Metal, CPU, Vulkan) once per process.
		C.transcribe_init_backends_default()
	})
	return &Engine{abort: C.sokgi_flag_new()}
}

func statusError(op string, st C.transcribe_status) error {
	return fmt.Errorf("%s: %s", op, C.GoString(C.transcribe_status_string(C.int(st))))
}

// Load makes modelID (stored at path) the loaded model, unless it already is.
func (e *Engine) Load(modelID, path string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.loadLocked(modelID, path)
}

func (e *Engine) loadLocked(modelID, path string) error {
	if e.model != nil && e.id == modelID && e.path == path {
		return nil
	}
	e.freeLocked()

	cpath := C.CString(path)            // Copies the Go string into C memory...
	defer C.free(unsafe.Pointer(cpath)) // ...which we must free ourselves.

	var model *C.struct_transcribe_model
	if st := C.transcribe_model_load_file(cpath, nil, &model); st != C.TRANSCRIBE_OK {
		return statusError("load model "+modelID, st)
	}
	var session *C.struct_transcribe_session
	if st := C.transcribe_session_init(model, nil, &session); st != C.TRANSCRIBE_OK {
		C.transcribe_model_free(model)
		return statusError("start session", st)
	}

	var caps C.struct_transcribe_capabilities
	C.transcribe_capabilities_init(&caps)
	ts := C.transcribe_timestamp_kind(C.TRANSCRIBE_TIMESTAMPS_NONE)
	if C.transcribe_model_get_capabilities(model, &caps) == C.TRANSCRIBE_OK {
		// Ask for segment times only from models that can give them;
		// asking for more than a model offers fails the run.
		switch caps.max_timestamp_kind {
		case C.TRANSCRIBE_TIMESTAMPS_SEGMENT, C.TRANSCRIBE_TIMESTAMPS_WORD, C.TRANSCRIBE_TIMESTAMPS_TOKEN:
			ts = C.TRANSCRIBE_TIMESTAMPS_SEGMENT
		}
	}

	C.sokgi_set_abort(session, e.abort)
	e.id, e.path, e.model, e.session = modelID, path, model, session
	e.timestamps = ts
	e.supportsStyle = bool(C.transcribe_model_supports(model, C.TRANSCRIBE_FEATURE_TRANSCRIPT_STYLE))
	return nil
}

// Unload frees the model if it is modelID ("" unloads whatever is loaded),
// for example before its file is deleted.
func (e *Engine) Unload(modelID string) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if modelID == "" || e.id == modelID {
		e.freeLocked()
	}
}

func (e *Engine) freeLocked() {
	if e.session != nil {
		C.transcribe_session_free(e.session)
	}
	if e.model != nil {
		C.transcribe_model_free(e.model)
	}
	e.id, e.path, e.model, e.session = "", "", nil, nil
}

// Transcribe turns 16 kHz mono PCM into text with the loaded model.
// Cancelling ctx stops the run early and returns ErrCancelled.
func (e *Engine) Transcribe(ctx context.Context, pcm []float32, req Request) ([]Chunk, error) {
	if err := ctx.Err(); err != nil {
		return nil, ErrCancelled
	}
	if len(pcm) < SampleRate/10 { // Under 0.1 s: nothing worth running.
		return nil, nil
	}

	e.mu.Lock()
	defer e.mu.Unlock()
	if e.session == nil {
		return nil, errors.New("no model loaded")
	}

	// Watch ctx in a separate goroutine and raise the C abort flag if it is
	// cancelled. `done` tells the watcher to quit when the run finishes.
	C.sokgi_flag_set(e.abort, false)
	done := make(chan struct{})
	defer close(done)
	go func() {
		select {
		case <-ctx.Done():
			C.sokgi_flag_set(e.abort, true)
		case <-done:
		}
	}()

	var params C.struct_transcribe_run_params
	C.transcribe_run_params_init(&params)
	params.timestamps = e.timestamps
	if lang := languageCode(req.Language); lang != "" {
		clang := C.CString(lang)
		defer C.free(unsafe.Pointer(clang))
		params.language = clang
	}
	if e.supportsStyle {
		params.transcript_style = C.TRANSCRIBE_TRANSCRIPT_STYLE_VERBATIM
		if req.Clean {
			params.transcript_style = C.TRANSCRIBE_TRANSCRIPT_STYLE_CLEAN
		}
	}

	// &pcm[0] is a pointer to the first sample. Passing Go memory to C is
	// allowed for the duration of the call, as long as C does not keep it.
	st := C.transcribe_run(e.session, (*C.float)(unsafe.Pointer(&pcm[0])), C.int(len(pcm)), &params)
	if st == C.TRANSCRIBE_ERR_ABORTED || ctx.Err() != nil {
		return nil, ErrCancelled
	}
	if st != C.TRANSCRIBE_OK {
		return nil, statusError("transcribe", st)
	}

	var chunks []Chunk
	n := int(C.transcribe_n_segments(e.session))
	for i := 0; i < n; i++ {
		var seg C.struct_transcribe_segment
		C.transcribe_segment_init(&seg)
		if C.transcribe_get_segment(e.session, C.int(i), &seg) != C.TRANSCRIBE_OK || seg.text == nil {
			continue
		}
		text := strings.TrimSpace(C.GoString(seg.text))
		if text == "" {
			continue
		}
		t0 := max(int64(seg.t0_ms), 0)
		t1 := max(int64(seg.t1_ms), t0)
		chunks = append(chunks, Chunk{StartSec: float64(t0) / 1000, EndSec: float64(t1) / 1000, Text: text})
	}
	if len(chunks) > 0 {
		return chunks, nil
	}
	// Models without segment timestamps give only the full text.
	if full := strings.TrimSpace(C.GoString(C.transcribe_full_text(e.session))); full != "" {
		return []Chunk{{StartSec: 0, EndSec: float64(len(pcm)) / SampleRate, Text: full}}, nil
	}
	return nil, nil
}

// languageCode turns the UI's language names into ISO 639-1 codes.
// "" means: let the model detect the language.
func languageCode(name string) string {
	n := strings.ToLower(strings.TrimSpace(name))
	switch n {
	case "", "auto", "auto-detect":
		return ""
	case "english":
		return "en"
	case "korean":
		return "ko"
	case "japanese":
		return "ja"
	case "chinese":
		return "zh"
	case "spanish":
		return "es"
	case "french":
		return "fr"
	case "german":
		return "de"
	}
	return n
}
