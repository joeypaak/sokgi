package audio

import (
	"errors"
	"io"
	"os"

	"github.com/jfreymuth/oggvorbis"
)

// decodeOgg reads Ogg Vorbis files (Sokgi 1 could save these) with a
// pure-Go decoder, since macOS cannot open them natively.
func decodeOgg(path string, consume func([]float32) error) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	r, err := oggvorbis.NewReader(f)
	if err != nil {
		return ErrUnsupported
	}
	res := NewResampler(r.SampleRate(), r.Channels())
	buf := make([]float32, r.SampleRate()*r.Channels())
	for {
		n, err := r.Read(buf)
		if n > 0 {
			if out := res.Push(buf[:n]); len(out) > 0 {
				if cerr := consume(out); cerr != nil {
					return cerr
				}
			}
		}
		if errors.Is(err, io.EOF) {
			return nil
		}
		if err != nil {
			return err
		}
	}
}
