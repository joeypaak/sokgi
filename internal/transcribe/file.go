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
	"github.com/joeypaak/sokgi/internal/segmenter"
	"github.com/joeypaak/sokgi/internal/store"
)

// File transcribes one audio file. Package segmenter cuts it into lines, the
// same way as while recording.
type File struct {
	Engine asr.Transcriber
	VAD    *asr.VAD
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
	lines := segmenter.New(f.Engine, f.VAD, f.Req, 0)
	samples, reported := 0, 0
	err := audio.Decode(path, func(pcm []float32) error {
		if err := ctx.Err(); err != nil {
			return asr.ErrCancelled
		}
		if f.KeepPCM {
			f.PCM = append(f.PCM, pcm...)
		}
		finished, err := lines.Push(ctx, pcm)
		res.Chunks = append(res.Chunks, finished...)
		samples += len(pcm)
		if sec := samples / audio.SampleRate; progress != nil && sec > reported {
			reported = sec
			progress(float64(sec))
		}
		return err
	})
	if err != nil {
		return res, err
	}
	finished, err := lines.Finish(ctx)
	if err != nil {
		return res, err
	}
	res.Chunks = append(res.Chunks, finished...)
	res.DurationSec = float64(samples) / audio.SampleRate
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
