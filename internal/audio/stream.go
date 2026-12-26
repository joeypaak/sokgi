package audio

import (
	"errors"
	"os"
)

// A block includes a few neighbours on both sides for Windows AAC's
// interpolation. Only pcm[from:to] belongs to this second of sound.
type block struct {
	pcm      []float32
	from, to int
}

// Stream encodes into a temporary sibling of the destination. One caller
// feeds it, optionally saves it, and always calls Close, even on cancellation.
type Stream struct {
	path   string
	blocks chan block
	done   chan struct{}
	err    error // Read only after done closes.
	buf    []float32
	from   int
}

// NewStream starts one encoder. Its goroutine owns the native handles from
// creation to close, including Windows' thread-local Media Foundation setup.
// Write and Save report startup failures so imports can still keep the text.
func NewStream(dir string, format Format) *Stream {
	s := &Stream{blocks: make(chan block), done: make(chan struct{})}
	go func() {
		defer close(s.done)
		s.err = s.encode(dir, format)
	}()
	return s
}

func (s *Stream) encode(dir string, format Format) error {
	f, err := os.CreateTemp(dir, ".sokgi-*.part")
	if err != nil {
		return err
	}
	s.path = f.Name()
	if err := f.Close(); err != nil {
		return err
	}
	if format == WAV {
		return encodeWAV(s.blocks, s.path)
	}
	return encodeNative(s.blocks, format, s.path)
}

// Write copies the samples so the decoder can reuse its input buffer.
func (s *Stream) Write(pcm []float32) error {
	if s.blocks == nil {
		return os.ErrClosed
	}
	for len(pcm) > 0 {
		end := s.from + SampleRate
		if s.buf == nil {
			s.buf = make([]float32, 0, SampleRate+2*reach)
		}
		n := min(len(pcm), end+reach-len(s.buf))
		s.buf = append(s.buf, pcm[:n]...)
		pcm = pcm[n:]
		if len(s.buf) == end+reach {
			if err := s.send(end); err != nil {
				return err
			}
			next := make([]float32, 2*reach, SampleRate+2*reach)
			copy(next, s.buf[end-reach:])
			s.buf, s.from = next, reach
		}
	}
	return nil
}

func (s *Stream) send(end int) error {
	select {
	case s.blocks <- block{s.buf, s.from, end}:
		return nil
	case <-s.done:
		return s.err
	}
}

func (s *Stream) finish() {
	if s.blocks != nil {
		close(s.blocks)
		<-s.done
		s.blocks = nil
	}
}

// Save replaces the destination only after the encoder has closed cleanly.
func (s *Stream) Save(dest string) error {
	if s.blocks == nil {
		return os.ErrClosed
	}
	if len(s.buf) <= s.from {
		return errors.New("empty audio")
	}
	if err := s.send(len(s.buf)); err != nil {
		return err
	}
	s.finish()
	if s.err != nil {
		return s.err
	}
	if err := os.Rename(s.path, dest); err != nil {
		return err
	}
	s.path = ""
	return nil
}

// Close waits for native resources to be released before removing unfinished audio.
func (s *Stream) Close() {
	s.finish()
	if s.path != "" {
		os.Remove(s.path)
	}
}
