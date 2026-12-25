package asr

/*
#include <stdlib.h>
#include "abort.h"
#include "transcribe/diarize.h"
#include "transcribe/nemotron3_diar.h"
*/
import "C"

import (
	"context"
	"errors"
	"runtime"
	"sort"
	"sync"
	"unsafe"
)

// Turn is a stretch of time in which one person speaks. Turns of different
// people can overlap.
type Turn struct {
	StartSec, EndSec float64
	Speaker          int // 1 for the first voice that is heard, 2 for the next.
}

// ErrBusy means that the speaker model is working on a file. Try again soon.
var ErrBusy = errors.New("the speaker model is busy")

// Diarizer finds out who spoke when. That is called diarization, from "diary".
// It knows voices, not words, so it works for every language.
//
// It can follow one recording (Begin, Feed, End) and still work on files. The
// two take turns: mu lets only one of them compute at a time. A long file takes
// seconds, which a recording can't wait for, so Begin and Feed return ErrBusy.
type Diarizer struct {
	mu      sync.Mutex
	model   *C.struct_transcribe_model
	live    *C.struct_transcribe_diarize_session // The stream, or nil.
	abortMu sync.Mutex                           // Guards abort against racing with Close.
	abort   *C.atomic_bool                       // Stops Turns.
}

// LoadDiarizer loads the speaker model stored at path.
func LoadDiarizer(path string) (*Diarizer, error) {
	model, st := loadFile(path)
	if st != C.TRANSCRIBE_OK {
		return nil, statusError("load speaker model", st)
	}
	return &Diarizer{model: model, abort: C.sokgi_flag_new()}, nil
}

func (d *Diarizer) newSession() (*C.struct_transcribe_diarize_session, error) {
	if d.model == nil {
		return nil, errors.New("the speaker model is closed")
	}
	var session *C.struct_transcribe_diarize_session
	if st := C.transcribe_diarize_session_init(d.model, nil, &session); st != C.TRANSCRIBE_OK {
		return nil, statusError("start speaker session", st)
	}
	return session, nil
}

func (d *Diarizer) setAbort(v bool) {
	d.abortMu.Lock()
	if d.abort != nil {
		C.sokgi_flag_set(d.abort, C.bool(v))
	}
	d.abortMu.Unlock()
}

// Close frees the model.
func (d *Diarizer) Close() {
	d.setAbort(true) // Don't wait for Turns to finish.
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.model == nil {
		return
	}
	if d.live != nil {
		C.transcribe_diarize_session_free(d.live)
	}
	C.transcribe_model_free(d.model)
	d.abortMu.Lock()
	C.free(unsafe.Pointer(d.abort))
	d.abort = nil
	d.abortMu.Unlock()
	d.live, d.model = nil, nil
}

// Turns listens to a whole recording at once. This is more accurate than a
// stream, because the model can also hear what comes later.
func (d *Diarizer) Turns(ctx context.Context, pcm []float32) ([]Turn, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	session, err := d.newSession()
	if err != nil {
		return nil, err
	}
	defer C.transcribe_diarize_session_free(session)
	if len(pcm) < SampleRate/10 {
		return nil, nil
	}
	C.sokgi_set_diarize_abort(session, d.abort)
	d.setAbort(false)
	stop := context.AfterFunc(ctx, func() { d.setAbort(true) })
	defer stop()
	st := C.transcribe_diarize_run(session, (*C.float)(unsafe.Pointer(&pcm[0])), C.int(len(pcm)), nil)
	if ctx.Err() != nil {
		return nil, ErrCancelled
	}
	if st != C.TRANSCRIBE_OK {
		return nil, statusError("recognize speakers", st)
	}
	return turnsOf(session), nil
}

// Begin starts listening to live audio. End it with End.
func (d *Diarizer) Begin() error {
	if !d.mu.TryLock() {
		return ErrBusy
	}
	defer d.mu.Unlock()
	if d.live != nil {
		return errors.New("the speaker model is already listening")
	}
	session, err := d.newSession()
	if err != nil {
		return err
	}
	// The preset sets how long the model waits before it decides: 0.6 s here.
	var preset C.struct_transcribe_nemotron3_diar_diarize_ext
	C.transcribe_nemotron3_diar_diarize_ext_init(&preset)
	preset.preset = C.TRANSCRIBE_NEMOTRON3_DIAR_PRESET_VERY_LOW_LATENCY
	// params holds a pointer to preset. Go's rules for cgo ask us to pin such
	// memory, so that the garbage collector doesn't move it during the call.
	var pin runtime.Pinner
	defer pin.Unpin()
	pin.Pin(&preset)
	var params C.struct_transcribe_diarize_params
	C.transcribe_diarize_params_init(&params)
	params.family = &preset.ext

	if st := C.transcribe_diarize_stream_begin(session, &params); st != C.TRANSCRIBE_OK {
		C.transcribe_diarize_session_free(session)
		return statusError("recognize speakers", st)
	}
	d.live = session
	return nil
}

// Feed gives the stream the next audio, and returns every Turn since Begin.
// untilSec is how far the model has decided. A Turn that ends there can still
// grow; the others don't change any more.
func (d *Diarizer) Feed(pcm []float32) (turns []Turn, untilSec float64, err error) {
	if !d.mu.TryLock() {
		return nil, 0, ErrBusy
	}
	defer d.mu.Unlock()
	if d.live == nil || len(pcm) == 0 {
		return nil, 0, errors.New("the speaker model is not listening")
	}
	st := C.transcribe_diarize_stream_feed(d.live, (*C.float)(unsafe.Pointer(&pcm[0])), C.int(len(pcm)))
	if st != C.TRANSCRIBE_OK {
		return nil, 0, statusError("recognize speakers", st)
	}
	var res C.struct_transcribe_diarize_result
	C.transcribe_diarize_result_init(&res)
	C.transcribe_diarize_get_result(d.live, &res)
	return turnsOf(d.live), float64(res.processed_ms) / 1000, nil
}

// End stops the stream.
func (d *Diarizer) End() {
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.live != nil {
		C.transcribe_diarize_session_free(d.live)
		d.live = nil
	}
}

func turnsOf(session *C.struct_transcribe_diarize_session) []Turn {
	n := int(C.transcribe_diarize_n_segments(session))
	out := make([]Turn, 0, n)
	for i := 0; i < n; i++ {
		var seg C.struct_transcribe_speaker_segment
		C.transcribe_speaker_segment_init(&seg)
		if C.transcribe_diarize_get_segment(session, C.int(i), &seg) == C.TRANSCRIBE_OK {
			out = append(out, Turn{StartSec: float64(seg.t0_ms) / 1000, EndSec: float64(seg.t1_ms) / 1000, Speaker: int(seg.speaker_id)})
		}
	}
	// The C library groups them by speaker; time order is easier to use.
	sort.SliceStable(out, func(i, j int) bool { return out[i].StartSec < out[j].StartSec })
	return out
}
