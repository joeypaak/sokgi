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
	"log"
	"os"
	"strings"
	"sync"
	"unsafe"

	"github.com/joeypaak/sokgi/internal/speechcmd"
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
	// Words are names and terms that may be said. Models that can take hints
	// prefer these spellings; the others ignore them.
	Words []string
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

// Engine keeps one model loaded and transcribes with it. transcribe.cpp
// sessions are single-threaded, so the mutex lets one Transcribe run at a
// time; others wait their turn.
type Engine struct {
	helper        *helper
	mu            sync.Mutex
	id, path      string
	model         *C.struct_transcribe_model
	session       *C.struct_transcribe_session
	abort         *C.atomic_bool
	timestamps    C.transcribe_timestamp_kind
	supportsStyle bool
	takesWords    bool

	placed   string // The choice that the loaded model was loaded with.
	graphics bool   // The loaded model is on a graphics card.
	proven   bool   // It has worked there once.

	// These have their own mutex, because mu is locked for as long as a
	// Transcribe takes, and Settings shouldn't have to wait for that.
	choiceMu sync.Mutex
	choice   string // Where the user wants models to run, see Automatic.
	gaveUp   bool   // The graphics card failed, so don't use it for now.
}

// NewEngine creates an Engine with no model loaded.
func NewEngine() *Engine {
	return &Engine{}
}

// SetDevice says where models should run: Automatic, Processor or the ID of a
// GraphicsDevice. It counts from the next Load.
func (e *Engine) SetDevice(choice string) {
	e.choiceMu.Lock()
	defer e.choiceMu.Unlock()
	if choice != e.choice {
		e.choice, e.gaveUp = choice, false
	}
}

func (e *Engine) device() (choice string, gaveUp bool) {
	e.choiceMu.Lock()
	defer e.choiceMu.Unlock()
	return e.choice, e.gaveUp
}

// giveUp stops using the graphics card because of err.
func (e *Engine) giveUp(err error) {
	log.Printf("graphics card: %v. Using the processor instead", err)
	e.choiceMu.Lock()
	defer e.choiceMu.Unlock()
	e.gaveUp = true
}

// GraphicsFailed says if the graphics card had a problem, so that the processor
// does its work until SetDevice is called or Sokgi starts again.
func (e *Engine) GraphicsFailed() bool {
	_, gaveUp := e.device()
	return gaveUp
}

// engineError is an error that transcribe.cpp reported.
type engineError struct {
	op     string // What went wrong, e.g. "transcribe".
	status C.transcribe_status
}

func (e engineError) Error() string {
	return fmt.Sprintf("%s: %s", e.op, C.GoString(C.transcribe_status_string(C.int(e.status))))
}

func statusError(op string, st C.transcribe_status) error { return engineError{op, st} }

// hardwareFailed says if err is about the graphics card or its driver, and not
// about what we asked for. The processor may still manage it.
func hardwareFailed(err error) bool {
	var e engineError
	return errors.As(err, &e) && (e.status == C.TRANSCRIBE_ERR_OOM || e.status == C.TRANSCRIBE_ERR_BACKEND)
}

// Load makes modelID (stored at path) the loaded model, unless it already is.
func (e *Engine) Load(modelID, path string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.loadLocked(modelID, path)
}

func (e *Engine) loadLocked(modelID, path string) error {
	choice, gaveUp := e.device()
	if (e.model != nil || e.helper != nil) && e.id == modelID && e.path == path && e.placed == choice {
		return nil
	}
	e.freeLocked()
	e.placed = choice
	if name, lang := speechcmd.Pack(modelID); name != "" {
		h, err := startHelper(name, lang, path)
		if err != nil {
			return err
		}
		e.id, e.path, e.helper = modelID, path, h
		return nil
	}

	var device *GraphicsDevice
	if info, err := os.Stat(path); err == nil && !gaveUp {
		device = pickDevice(choice, GraphicsDevices(), uint64(info.Size()))
	}
	if device != nil {
		mark.set()
		err := e.loadOnLocked(device, modelID, path)
		mark.clear()
		if err == nil {
			return nil
		}
		if !hardwareFailed(err) {
			return err
		}
		e.giveUp(err)
	}
	return e.loadOnLocked(nil, modelID, path)
}

func (e *Engine) loadOnLocked(device *GraphicsDevice, modelID, path string) error {
	model, st := loadOn(device, path)
	if st != C.TRANSCRIBE_OK {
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

	// The callback keeps this pointer for the lifetime of the session.
	e.abort = C.sokgi_flag_new()
	C.sokgi_set_abort(session, e.abort)
	e.id, e.path, e.model, e.session = modelID, path, model, session
	e.graphics, e.proven = device != nil, false
	e.timestamps = ts
	e.supportsStyle = bool(C.transcribe_model_supports(model, C.TRANSCRIBE_FEATURE_TRANSCRIPT_STYLE))
	e.takesWords = bool(C.transcribe_model_supports(model, C.TRANSCRIBE_FEATURE_VOCABULARY))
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
	if e.helper != nil {
		e.helper.close()
		e.helper = nil
	}
	if e.session != nil {
		C.transcribe_session_free(e.session)
		C.free(unsafe.Pointer(e.abort))
		e.abort = nil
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
	if e.helper != nil {
		chunks, err := e.helper.recognize(ctx, pcm)
		if err != nil || ctx.Err() != nil {
			e.freeLocked()
			if ctx.Err() != nil {
				return nil, ErrCancelled
			}
			return nil, fmt.Errorf("speech recognition: %w", err)
		}
		return chunks, nil
	}
	if e.session == nil {
		return nil, errors.New("no model loaded")
	}
	if !e.graphics {
		return e.runLocked(ctx, pcm, req)
	}

	if !e.proven {
		mark.set()
	}
	chunks, err := e.runLocked(ctx, pcm, req)
	mark.clear()
	if err == nil {
		e.proven = true
	}
	if !hardwareFailed(err) {
		return chunks, err // Also when err is nil: it worked.
	}
	// The card ran out of memory, or its driver gave up. These words must not get
	// lost, so do them again on the processor.
	e.giveUp(err)
	if err := e.reloadLocked(); err != nil {
		return nil, err
	}
	return e.runLocked(ctx, pcm, req)
}

// reloadLocked loads the same model again.
func (e *Engine) reloadLocked() error {
	id, path := e.id, e.path
	e.freeLocked()
	return e.loadLocked(id, path)
}

// AfterFunc's stop does not wait for a callback that has already started.
// Join it before the next run resets the shared native abort flag.
func watchAbort(ctx context.Context, abort func()) func() {
	if ctx.Done() == nil {
		return func() {}
	}
	done := make(chan struct{})
	stop := context.AfterFunc(ctx, func() {
		defer close(done)
		abort()
	})
	return func() {
		if !stop() {
			<-done
		}
	}
}

func (e *Engine) runLocked(ctx context.Context, pcm []float32, req Request) ([]Chunk, error) {
	if ctx.Err() != nil {
		return nil, ErrCancelled
	}
	C.sokgi_flag_set(e.abort, false)
	stop := watchAbort(ctx, func() { C.sokgi_flag_set(e.abort, true) })
	defer stop()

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

	if e.takesWords && len(req.Words) > 0 {
		// C wants an array of pointers to texts, all in memory that Go doesn't
		// manage.
		list := (**C.char)(C.malloc(C.size_t(len(req.Words)) * C.size_t(unsafe.Sizeof((*C.char)(nil)))))
		defer C.free(unsafe.Pointer(list))
		pointers := unsafe.Slice(list, len(req.Words))
		for i, word := range req.Words {
			pointers[i] = C.CString(word)
			defer C.free(unsafe.Pointer(pointers[i]))
		}
		params.vocabulary = list
		params.n_vocabulary = C.int32_t(len(req.Words))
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
