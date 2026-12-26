// Package audio reads, converts, saves and captures sound.
//
// Everything inside Sokgi uses one shape of audio: 16,000 samples per
// second, one channel (mono), each sample a float32 between -1 and 1.
// That is what the speech models expect, so files and microphones are
// converted to it as early as possible.
package audio

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
)

// SampleRate is Sokgi's internal sample rate in Hz.
const SampleRate = 16000

// Format is a file format Sokgi can save recordings in.
type Format string

const (
	M4A  Format = "m4a"  // AAC in an MP4 container: small, plays everywhere. Default.
	FLAC Format = "flac" // Lossless and compressed.
	WAV  Format = "wav"  // Uncompressed.
)

// ParseFormat reads a setting value. Anything Sokgi does not write, such as
// "mp3", becomes M4A (docs/adr/0008-audio-formats.md).
func ParseFormat(s string) Format {
	switch Format(strings.ToLower(s)) {
	case FLAC:
		return FLAC
	case WAV:
		return WAV
	}
	return M4A
}

// SupportedImportExtensions are the file types Import accepts. Sokgi reads the
// first two itself; the system reads the others.
var SupportedImportExtensions = append([]string{"wav", "ogg"}, nativeExtensions...)

// ErrUnsupported is returned for files we cannot decode.
var ErrUnsupported = errors.New("unsupported audio format")

// Decode reads an audio file and calls consume with 16 kHz mono PCM, about
// one second at a time, so even a three-hour lecture never has to fit in
// memory at once. Returning an error from consume stops decoding.
func Decode(path string, consume func(pcm []float32) error) error {
	ext := strings.ToLower(strings.TrimPrefix(filepath.Ext(path), "."))
	if ext == "ogg" || ext == "oga" {
		return decodeOgg(path, consume)
	}
	if ext == "wav" {
		if err := decodeWAV(path, consume); !errors.Is(err, ErrUnsupported) {
			return err
		}
	}
	return decodeNative(path, consume)
}

// DecodeAll decodes a whole file into memory.
func DecodeAll(path string) ([]float32, error) {
	var all []float32
	err := Decode(path, func(pcm []float32) error {
		all = append(all, pcm...)
		return nil
	})
	return all, err
}

// Encode saves 16 kHz mono PCM to dest in the given format.
func Encode(pcm []float32, format Format, dest string) error {
	return replaceFile(dest, func(path string) error {
		if format == WAV {
			return encodeWAV(pcm, path)
		}
		return encodeNative(pcm, format, path)
	})
}

// Keep the previous recording until the encoder has finished and closed
// the new one. A sibling file lets Rename stay on the same filesystem.
func replaceFile(dest string, write func(string) error) error {
	f, err := os.CreateTemp(filepath.Dir(dest), ".sokgi-*.part")
	if err != nil {
		return err
	}
	tmp := f.Name()
	defer os.Remove(tmp)
	if err := f.Close(); err != nil {
		return err
	}
	if err := write(tmp); err != nil {
		return err
	}
	return os.Rename(tmp, dest)
}

// Mix adds two streams sample by sample, as when recording the microphone
// and system audio together. The shorter one is treated as silence at the end.
func Mix(a, b []float32) []float32 {
	if len(a) == 0 {
		return b
	}
	if len(b) == 0 {
		return a
	}
	out := make([]float32, max(len(a), len(b)))
	for i := range out {
		var s float32
		if i < len(a) {
			s += a[i]
		}
		if i < len(b) {
			s += b[i]
		}
		out[i] = min(max(s, -1), 1) // Clamp, so loud moments don't wrap around.
	}
	return out
}

// Duration returns a file's length in seconds without decoding all of it,
// where the platform allows. It returns 0 and an error when unknown.
func Duration(path string) (float64, error) {
	return durationNative(path)
}
