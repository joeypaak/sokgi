package audio

/*
#cgo LDFLAGS: -lmfreadwrite -lmfplat -lmfuuid -lole32 -luuid -lpropsys
#include "native_windows.h"
*/
import "C"

import (
	"fmt"
	"os"
	"runtime"
	"unsafe"

	"golang.org/x/sys/windows"
)

// aacRate: Windows only writes AAC at 44.1 or 48 kHz. 48 is 3 × 16, which makes
// it easy to get there from our 16 kHz.
const aacRate = 3 * SampleRate

// withMediaFoundation runs f while Media Foundation is on.
//
// Go note: Go moves goroutines between threads as it likes, but Windows sets
// this up per thread. LockOSThread makes this goroutine stay on its thread.
func withMediaFoundation(f func() error) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	if hr := C.sokgi_mf_start(); hr < 0 {
		return failed("start Media Foundation", hr)
	}
	defer C.sokgi_mf_stop()
	return f()
}

// failed turns a Windows error code (a negative number) into a Go error.
func failed(what string, hr C.HRESULT) error {
	return fmt.Errorf("%s: Windows error 0x%08X", what, uint32(hr))
}

// openReader opens an audio or video file for reading.
func openReader(path string) (r *C.IMFSourceReader, rate, channels C.int, err error) {
	wide, err := windows.UTF16PtrFromString(path) // Windows paths are UTF-16.
	if err != nil {
		return nil, 0, 0, err
	}
	if hr := C.sokgi_reader_open((*C.wchar_t)(unsafe.Pointer(wide)), &r, &rate, &channels); hr < 0 {
		return nil, 0, 0, fmt.Errorf("%w (%s, Windows error 0x%08X)", ErrUnsupported, path, uint32(hr))
	}
	return r, rate, channels, nil
}

var nativeExtensions = []string{"mp3", "m4a", "aac", "flac", "mp4", "mov"}

// decodeNative uses Windows' own decoders: MP3, AAC/M4A, FLAC, WAV, MP4...
func decodeNative(path string, consume func([]float32) error) error {
	return withMediaFoundation(func() error {
		r, rate, channels, err := openReader(path)
		if err != nil {
			return err
		}
		defer C.sokgi_reader_close(r)

		res := NewResampler(int(rate), int(channels))
		var second []float32 // Windows gives short pieces; collect about a second.
		for {
			var buf *C.float
			var count, done C.int
			if hr := C.sokgi_reader_next(r, &buf, &count, &done); hr < 0 {
				return failed("decode "+path, hr)
			}
			if buf != nil {
				second = append(second, res.Push(unsafe.Slice((*float32)(unsafe.Pointer(buf)), int(count)))...)
				C.CoTaskMemFree(C.LPVOID(unsafe.Pointer(buf)))
			}
			if len(second) >= SampleRate || (done != 0 && len(second) > 0) {
				if err := consume(second); err != nil {
					return err
				}
				second = nil // consume may keep the old one, so start a new one.
			}
			if done != 0 {
				return nil
			}
		}
	})
}

// encodeNative writes M4A (AAC) or FLAC with Windows' encoders. It writes to a
// temporary name first and renames at the end, so a crash never leaves a
// half-written file under the real name.
func encodeNative(pcm []float32, format Format, dest string) error {
	tmp := dest + ".part"
	err := withMediaFoundation(func() error { return writeFile(pcm, format, tmp) })
	if err != nil {
		os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, dest)
}

func writeFile(pcm []float32, format Format, path string) error {
	wide, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return err
	}
	rate, flac, times := aacRate, C.int(0), 3
	if format == FLAC {
		rate, flac, times = SampleRate, 1, 1
	}
	var w *C.IMFSinkWriter
	if hr := C.sokgi_writer_create((*C.wchar_t)(unsafe.Pointer(wide)), flac, C.int(rate), &w); hr < 0 {
		return failed("create "+string(format), hr)
	}
	for start := 0; start < len(pcm); start += SampleRate {
		end := min(start+SampleRate, len(pcm))
		part := toInt16(upsample(pcm, start, end, times))
		hr := C.sokgi_writer_write(w, (*C.short)(unsafe.Pointer(&part[0])), C.int(len(part)), C.longlong(start*times), C.int(rate))
		if hr < 0 {
			C.sokgi_writer_close(w, 0)
			return failed("encode "+string(format), hr)
		}
	}
	if hr := C.sokgi_writer_close(w, 1); hr < 0 {
		return failed("finish "+string(format), hr)
	}
	return nil
}

func durationNative(path string) (sec float64, err error) {
	err = withMediaFoundation(func() error {
		r, _, _, err := openReader(path)
		if err != nil {
			return err
		}
		defer C.sokgi_reader_close(r)
		if sec = float64(C.sokgi_reader_duration(r)); sec < 0 {
			sec = 0
			return ErrUnsupported
		}
		return nil
	})
	return sec, err
}
