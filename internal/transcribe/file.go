// Package transcribe turns whole audio files into Sessions: Import (a new
// Session from a file) and re-transcribe (new Segments for a saved Session).
package transcribe

import (
	"context"
	"errors"
	"path/filepath"
	"strings"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/store"
)

// Window limits how much audio goes to the model at once. Speech models
// have a maximum input length, and shorter pieces keep memory small.
// We cut at a pause when possible: after MinWindow seconds, at the first
// silent second; and always by MaxWindow seconds.
const (
	MinWindow = 15
	MaxWindow = 30
)

// File transcribes one audio file in windows.
type File struct {
	Engine asr.Transcriber
	VAD    *asr.VAD // May be nil: then every window is transcribed whole.
	Req    asr.Request
	// KeepPCM, when true, collects the decoded audio in PCM so the caller
	// can save a copy of it.
	KeepPCM bool
	PCM     []float32
}

// Result is what File.Run produces.
type Result struct {
	Chunks      []asr.Chunk // Times are from the start of the file.
	DurationSec float64
}

// Run decodes path and transcribes it. progress is called with the number
// of seconds processed so far.
func (f *File) Run(ctx context.Context, path string, progress func(sec float64)) (Result, error) {
	var res Result
	var window []float32
	start := 0.0 // Where the current window begins, in seconds.

	flush := func() error {
		if len(window) == 0 {
			return nil
		}
		end := start + float64(len(window))/audio.SampleRate
		lo, hi, speech := 0, len(window), true
		if f.VAD != nil {
			lo, hi, speech = f.VAD.SpeechRange(window)
		}
		if speech {
			chunks, err := f.Engine.Transcribe(ctx, window[lo:hi], f.Req)
			if err != nil {
				return err
			}
			offset := start + float64(lo)/audio.SampleRate
			limit := start + float64(hi)/audio.SampleRate
			for _, c := range chunks {
				res.Chunks = append(res.Chunks, asr.Chunk{
					StartSec: min(offset+c.StartSec, limit),
					EndSec:   min(offset+c.EndSec, limit),
					Text:     c.Text,
				})
			}
		}
		start = end
		window = window[:0]
		if progress != nil {
			progress(end)
		}
		return nil
	}

	err := audio.Decode(path, func(pcm []float32) error {
		if err := ctx.Err(); err != nil {
			return asr.ErrCancelled
		}
		if f.KeepPCM {
			f.PCM = append(f.PCM, pcm...)
		}
		window = append(window, pcm...)
		secs := len(window) / audio.SampleRate
		pause := f.VAD != nil && !f.VAD.IsSpeech(pcm)
		if secs >= MaxWindow || (secs >= MinWindow && (f.VAD == nil || pause)) {
			return flush()
		}
		return nil
	})
	if err != nil {
		return res, err
	}
	if err := flush(); err != nil {
		return res, err
	}
	res.DurationSec = start
	return res, nil
}

// Segments turns Chunks into Segments with fresh ids.
func Segments(chunks []asr.Chunk) []store.Segment {
	out := make([]store.Segment, 0, len(chunks))
	for _, c := range chunks {
		end := c.EndSec
		out = append(out, store.Segment{ID: store.NewID(), TimestampSec: c.StartSec, EndSec: &end, Text: c.Text})
	}
	return out
}

// TitleFromPath makes a Session title from a file name: "lecture 3.mp3" → "lecture 3".
func TitleFromPath(path string) string {
	base := filepath.Base(path)
	if t := strings.TrimSuffix(base, filepath.Ext(base)); t != "" {
		return t
	}
	return "Imported audio"
}

// IsCancelled reports whether err means the user cancelled.
func IsCancelled(err error) bool {
	return errors.Is(err, asr.ErrCancelled) || errors.Is(err, context.Canceled)
}
