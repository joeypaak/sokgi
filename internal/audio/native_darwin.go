package audio

/*
#cgo CFLAGS: -mmacosx-version-min=13.0
#cgo LDFLAGS: -mmacosx-version-min=13.0 -framework AudioToolbox -framework CoreFoundation
#include <stdlib.h>
#include "native_darwin.h"
*/
import "C"

import (
	"fmt"
	"io"
	"unsafe"
)

var nativeExtensions = []string{"mp3", "m4a", "aac", "flac", "aif", "aiff", "caf", "mp4", "mov"}

// decodeNative uses macOS's own decoders: MP3, AAC/M4A, FLAC, WAV, AIFF, CAF...
func decodeNative(path string, consume func([]float32) error) error {
	cpath := C.CString(path)
	defer C.free(unsafe.Pointer(cpath))

	var f C.ExtAudioFileRef
	var channels C.int
	var expected, decoded C.SInt64
	if st := C.sokgi_decoder_open(cpath, &f, &channels, &expected); st != 0 {
		return fmt.Errorf("%w (%s, OSStatus %d)", ErrUnsupported, path, int(st))
	}
	defer C.sokgi_audiofile_close(f)

	// AudioToolbox already converted to 16 kHz; the Resampler only downmixes.
	res := NewResampler(SampleRate, int(channels))
	frames := SampleRate // One second per read.
	buf := make([]float32, frames*int(channels))
	for {
		n := C.sokgi_decoder_read(f, (*C.float)(unsafe.Pointer(&buf[0])), C.int(frames), channels)
		if n < 0 {
			return fmt.Errorf("decode %s: read failed", path)
		}
		if n == 0 {
			if decoded < expected {
				return fmt.Errorf("decode %s: %w", path, io.ErrUnexpectedEOF)
			}
			return nil
		}
		decoded += C.SInt64(n)
		out := res.Push(buf[:int(n)*int(channels)])
		// Push may return part of buf itself; copy so the next read
		// cannot overwrite what consume holds on to.
		if err := consume(append([]float32(nil), out...)); err != nil {
			return err
		}
	}
}

// encodeNative writes M4A (AAC) or FLAC with macOS's encoders.
func encodeNative(blocks <-chan block, format Format, dest string) error {
	kind := C.int(0)
	if format == FLAC {
		kind = 1
	}
	ctmp := C.CString(dest)
	defer C.free(unsafe.Pointer(ctmp))

	var f C.ExtAudioFileRef
	if st := C.sokgi_encoder_create(ctmp, kind, &f); st != 0 {
		return fmt.Errorf("create %s: OSStatus %d", format, int(st))
	}
	for b := range blocks {
		part := b.pcm[b.from:b.to]
		if st := C.sokgi_encoder_write(f, (*C.float)(unsafe.Pointer(&part[0])), C.int(len(part))); st != 0 {
			C.sokgi_audiofile_close(f)
			return fmt.Errorf("encode %s: OSStatus %d", format, int(st))
		}
	}
	if st := C.sokgi_audiofile_close(f); st != 0 {
		return fmt.Errorf("finish %s: OSStatus %d", format, int(st))
	}
	return nil
}

func durationNative(path string) (float64, error) {
	cpath := C.CString(path)
	defer C.free(unsafe.Pointer(cpath))
	d := float64(C.sokgi_file_duration(cpath))
	if d < 0 {
		return 0, ErrUnsupported
	}
	return d, nil
}
