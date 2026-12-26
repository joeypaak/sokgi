// Package transcribe turns whole audio files into Sessions: Import (a new
// Session from a file) and re-transcribe (new Segments for a saved Session).
package transcribe

import (
	"context"
	"errors"
	"path/filepath"
	"strings"

	"golang.org/x/text/unicode/norm"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/segmenter"
	"github.com/joeypaak/sokgi/internal/speakers"
	"github.com/joeypaak/sokgi/internal/store"
)

// File transcribes one audio file. Package segmenter cuts it into lines, the
// same way as while recording.
type File struct {
	Engine asr.Transcriber
	VAD    *asr.VAD
	Req    asr.Request
	// Copy receives decoded samples during import. Save reports any write
	// error separately so a failed audio copy never loses the transcript.
	Copy *audio.Stream
	// Speakers tells voices apart. nil means: don't recognize speakers.
	Speakers speakers.Model
	// Earlier are the lines from the last time this audio was transcribed, so
	// that everyone keeps their number, and with it their name.
	Earlier []speakers.Line
}

// Result is what File.Run produces.
type Result struct {
	Chunks      []asr.Chunk // Times are from the start of the file.
	Turns       []asr.Turn  // Who spoke when. Empty when speakers are off.
	DurationSec float64
}

// Run decodes path and transcribes it. progress is called with the number
// of seconds processed so far.
func (f *File) Run(ctx context.Context, path string, progress func(sec float64)) (Result, error) {
	var res Result
	if ctx.Err() != nil {
		return res, asr.ErrCancelled
	}
	lines := segmenter.New(f.Engine, f.VAD, f.Req, 0)
	samples, reported := 0, 0

	// The speaker model wants to hear the whole file first.
	var changes []float64
	var whole []float32
	if f.Speakers != nil {
		err := audio.Decode(path, func(chunk []float32) error {
			if ctx.Err() != nil {
				return asr.ErrCancelled
			}
			whole = append(whole, chunk...)
			return nil
		})
		if err != nil {
			return res, err
		}
		turns, err := f.Speakers.Turns(ctx, whole)
		if err != nil {
			return res, err
		}
		res.Turns = speakers.Match(turns, f.Earlier)
		changes = speakers.Changes(res.Turns)
		lines.Voices(res.Turns)
	}

	consume := func(pcm []float32) error {
		if err := ctx.Err(); err != nil {
			return asr.ErrCancelled
		}
		if f.Copy != nil {
			_ = f.Copy.Write(pcm)
		}
		samples += len(pcm)
		// Go from one change of speaker to the next, and end a line at each.
		for len(changes) > 0 {
			// Break needs to hear a little of the new voice.
			until := len(pcm) - (samples - int((changes[0]+0.4)*audio.SampleRate))
			if until > len(pcm) {
				break
			}
			finished, err := lines.Push(ctx, pcm[:max(until, 0)])
			res.Chunks = append(res.Chunks, finished...)
			if err != nil {
				return err
			}
			pcm = pcm[max(until, 0):]
			finished, _, err = lines.Break(ctx, changes[0])
			res.Chunks = append(res.Chunks, finished...)
			if err != nil {
				return err
			}
			changes = changes[1:]
		}
		finished, err := lines.Push(ctx, pcm)
		res.Chunks = append(res.Chunks, finished...)
		if sec := samples / audio.SampleRate; progress != nil && sec > reported {
			reported = sec
			progress(float64(sec))
		}
		return err
	}
	// Reuse the speaker model's samples instead of decoding the file twice.
	var err error
	if f.Speakers == nil {
		err = audio.Decode(path, consume)
	} else {
		for len(whole) > 0 {
			n := min(len(whole), audio.SampleRate)
			if err = consume(whole[:n]); err != nil {
				break
			}
			whole = whole[n:]
		}
	}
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

// Segments turns the result into Segments with fresh ids.
func (r Result) Segments() []store.Segment {
	out := make([]store.Segment, 0, len(r.Chunks))
	for _, c := range r.Chunks {
		end := c.EndSec
		out = append(out, store.Segment{ID: store.NewID(), TimestampSec: c.StartSec, EndSec: &end,
			Speaker: speakers.Label(speakers.At(r.Turns, c.StartSec, c.EndSec)), Text: c.Text})
	}
	return out
}

// TitleFromPath makes a Session title from a file name: "lecture 3.mp3" → "lecture 3".
// File names on a Mac often have Korean as separate letters (ㅎㅚ). NFC joins
// them into syllables (회), the way people type them.
func TitleFromPath(path string) string {
	base := filepath.Base(path)
	if t := strings.TrimSuffix(base, filepath.Ext(base)); t != "" {
		return norm.NFC.String(t)
	}
	return "Imported audio"
}

// IsCancelled reports whether err means the user cancelled.
func IsCancelled(err error) bool {
	return errors.Is(err, asr.ErrCancelled) || errors.Is(err, context.Canceled)
}
