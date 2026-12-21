package audio

/*
#cgo CFLAGS: -fobjc-arc -mmacosx-version-min=13.0
#cgo LDFLAGS: -framework ScreenCaptureKit -framework CoreMedia -framework Foundation
#include <stdlib.h>
#include "system_darwin.h"
*/
import "C"

import (
	"errors"
	"fmt"
	"runtime/cgo"
	"sync"
	"unsafe"
)

// SystemAudio records what the Mac plays (videos, calls, lectures) through
// ScreenCaptureKit. The first time, macOS asks for "Screen & System Audio
// Recording" permission.
//
// Go note: C code cannot hold a Go pointer, so we give it a cgo.Handle,
// a small number that maps back to our *SystemAudio when C calls us.
type SystemAudio struct {
	mu        sync.Mutex
	ref       unsafe.Pointer
	handle    cgo.Handle
	out       chan<- []float32
	resampler *Resampler
}

// NewSystemAudio returns a system audio source; it captures nothing until Start.
func NewSystemAudio() *SystemAudio { return &SystemAudio{} }

func (s *SystemAudio) Start(out chan<- []float32) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.out = out
	s.resampler = NewResampler(48000, 1)
	s.handle = cgo.NewHandle(s)
	var cerr *C.char
	ref := C.sokgi_system_start(C.uintptr_t(s.handle), &cerr)
	if ref == nil {
		s.handle.Delete()
		msg := "unknown error"
		if cerr != nil {
			msg = C.GoString(cerr)
			C.free(unsafe.Pointer(cerr))
		}
		return fmt.Errorf("%w (%s). Allow Sokgi in System Settings → Privacy & Security → Screen & System Audio Recording, or switch to Microphone", ErrSystemAudioPermission, msg)
	}
	s.ref = ref
	return nil
}

// ErrSystemAudioPermission means macOS did not let Sokgi record system audio.
var ErrSystemAudioPermission = errors.New("could not record system audio")

func (s *SystemAudio) Stop() {
	s.mu.Lock()
	ref := s.ref
	s.ref = nil
	s.mu.Unlock()
	if ref == nil {
		return
	}
	C.sokgi_system_stop(ref)
	s.handle.Delete()
}

//export sokgiSystemAudio
func sokgiSystemAudio(handle C.uintptr_t, samples *C.float, count C.int) {
	s, ok := cgo.Handle(handle).Value().(*SystemAudio)
	if !ok || count <= 0 {
		return
	}
	// View the C array as a Go slice without copying, then resample (which copies).
	in := unsafe.Slice((*float32)(unsafe.Pointer(samples)), int(count))
	pcm := s.resampler.Push(in)
	if len(pcm) == 0 {
		return
	}
	select {
	case s.out <- pcm:
	default: // Never block ScreenCaptureKit's queue.
	}
}
