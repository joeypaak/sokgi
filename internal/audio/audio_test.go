package audio

import (
	"errors"
	"math"
	"os"
	"path/filepath"
	"slices"
	"testing"
)

func TestFailedWritePreservesRecording(t *testing.T) {
	dir := t.TempDir()
	dest := filepath.Join(dir, "session.wav")
	if err := os.WriteFile(dest, []byte("original"), 0600); err != nil {
		t.Fatal(err)
	}
	stream := NewStream(dir, WAV)
	if err := stream.Write(sine(2)); err != nil {
		t.Fatal(err)
	}
	stream.Close() // Interrupted after writing a block.
	if err := stream.Save(dest); !errors.Is(err, os.ErrClosed) {
		t.Fatalf("save after cancellation: %v", err)
	}
	stream = NewStream(filepath.Join(dir, "missing"), WAV)
	if err := stream.Write(sine(2)); err == nil || stream.Save(dest) == nil {
		t.Fatal("encoder failure was lost")
	}
	stream.Close()
	if b, err := os.ReadFile(dest); err != nil || string(b) != "original" {
		t.Fatalf("original changed: %q, %v", b, err)
	}
	if files, err := os.ReadDir(dir); err != nil || len(files) != 1 {
		t.Fatalf("temporary file left behind: %v, %v", files, err)
	}
}

func TestStreamBoundaries(t *testing.T) {
	// Compare Windows AAC input with upsampling the whole recording at once.
	for _, n := range []int{1, SampleRate, SampleRate + reach - 1, SampleRate + reach, 3*SampleRate + 37} {
		pcm := sine(4)[:n]
		s := &Stream{blocks: make(chan block, 5)}
		for i := 0; i < n; i += 317 {
			if err := s.Write(pcm[i:min(i+317, n)]); err != nil {
				t.Fatal(err)
			}
		}
		if err := s.send(len(s.buf)); err != nil {
			t.Fatal(err)
		}
		close(s.blocks)
		var got []float32
		for b := range s.blocks {
			got = append(got, upsample(b.pcm, b.from, b.to, 3)...)
		}
		if !slices.Equal(got, upsample(pcm, 0, n, 3)) {
			t.Fatalf("changed samples for length %d", n)
		}
	}
}

// sine makes seconds of a 440 Hz tone at 16 kHz.
func sine(seconds float64) []float32 {
	n := int(seconds * SampleRate)
	out := make([]float32, n)
	for i := range out {
		out[i] = float32(0.5 * math.Sin(2*math.Pi*440*float64(i)/SampleRate))
	}
	return out
}

func rms(x []float32) float64 {
	var s float64
	for _, v := range x {
		s += float64(v) * float64(v)
	}
	return math.Sqrt(s / float64(len(x)))
}

func TestEncodeDecodeRoundTrip(t *testing.T) {
	tone := sine(3)
	for _, f := range []Format{WAV, FLAC, M4A} {
		t.Run(string(f), func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "tone."+string(f))
			if err := Encode(tone, f, path); err != nil {
				t.Fatal(err)
			}
			back, err := DecodeAll(path)
			if err != nil {
				t.Fatal(err)
			}
			// AAC adds a little padding; allow 0.2 s either way.
			if diff := math.Abs(float64(len(back)-len(tone))) / SampleRate; diff > 0.2 {
				t.Fatalf("length %d vs %d", len(back), len(tone))
			}
			// A 0.5-amplitude sine has RMS 0.354.
			if r := rms(back); math.Abs(r-0.354) > 0.05 {
				t.Fatalf("rms %.3f", r)
			}
		})
	}
}

func TestContinueStream(t *testing.T) {
	for _, format := range []Format{WAV, FLAC, M4A} {
		t.Run(string(format), func(t *testing.T) {
			dir := t.TempDir()
			path := filepath.Join(dir, "녹음."+string(format))
			if err := Encode(sine(3), format, path); err != nil {
				t.Fatal(err)
			}
			s := NewStream(dir, format)
			defer s.Close()
			if err := Decode(path, s.Write); err != nil {
				t.Fatal(err)
			}
			// Add silence in pieces shorter than one encoder block.
			for range 20 {
				if err := s.Write(make([]float32, SampleRate/10)); err != nil {
					t.Fatal(err)
				}
			}
			if err := s.Save(path); err != nil {
				t.Fatal(err)
			}
			pcm, err := DecodeAll(path)
			if err != nil || math.Abs(float64(len(pcm))/SampleRate-5) > 0.4 {
				t.Fatalf("continued audio: %d samples, %v", len(pcm), err)
			}
			if rms(pcm[SampleRate:2*SampleRate]) < 0.25 || rms(pcm[4*SampleRate:]) > 0.01 {
				t.Fatal("lost earlier sound or new silence")
			}
		})
	}
}

func TestResamplerHalvesAndDownmixes(t *testing.T) {
	// 32 kHz stereo, fed in uneven pieces, must come out as 16 kHz mono.
	r := NewResampler(32000, 2)
	in := make([]float32, 32000*2) // One second.
	for i := range in {
		in[i] = 0.25
	}
	var out []float32
	for _, cut := range [][2]int{{0, 1000}, {1000, 1002}, {1002, len(in)}} {
		out = append(out, r.Push(in[cut[0]:cut[1]])...)
	}
	if len(out) < 15990 || len(out) > 16000 {
		t.Fatalf("got %d samples", len(out))
	}
	for _, v := range out {
		if math.Abs(float64(v)-0.25) > 1e-6 {
			t.Fatalf("value %v", v)
		}
	}
}

func TestMixClamps(t *testing.T) {
	got := Mix([]float32{0.8, 0.1}, []float32{0.8})
	if got[0] != 1 || got[1] != 0.1 {
		t.Fatalf("%v", got)
	}
}

func TestResamplerTakesAnyRateInAnyPieces(t *testing.T) {
	for _, rate := range []int{8000, 22050, 44100, 48000, 96000} {
		for piece := 1; piece < 40; piece++ {
			r := NewResampler(rate, 1)
			in := make([]float32, rate/10)
			n := 0
			for start := 0; start < len(in); start += piece {
				n += len(r.Push(in[start:min(start+piece, len(in))]))
			}
			if n < SampleRate/10-2 || n > SampleRate/10+1 {
				t.Fatalf("%d Hz in pieces of %d: %d samples", rate, piece, n)
			}
		}
	}
}
