package audio

import (
	"bufio"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
)

// encodeWAV writes 16-bit PCM WAV. A WAV file is a 44-byte header that
// describes the audio, followed by the raw samples as little-endian integers.
func encodeWAV(blocks <-chan block, dest string) (err error) {
	f, err := os.Create(dest)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, f.Close()) }()
	// The length isn't known until Stop. Leave space for the header.
	if _, err := f.Seek(44, io.SeekStart); err != nil {
		return err
	}
	var dataBytes uint32
	for b := range blocks {
		n := 2 * (b.to - b.from)
		if int64(dataBytes)+int64(n)+36 > math.MaxUint32 {
			return errors.New("recording exceeds WAV size limit")
		}
		if err := binary.Write(f, binary.LittleEndian, toInt16(b.pcm[b.from:b.to])); err != nil {
			return err
		}
		dataBytes += uint32(n)
	}
	if _, err := f.Seek(0, io.SeekStart); err != nil {
		return err
	}
	w := bufio.NewWriter(f)
	header := []any{
		[4]byte{'R', 'I', 'F', 'F'}, 36 + dataBytes, [4]byte{'W', 'A', 'V', 'E'},
		[4]byte{'f', 'm', 't', ' '}, uint32(16), uint16(1), uint16(1), // PCM, mono
		uint32(SampleRate), uint32(SampleRate * 2), uint16(2), uint16(16),
		[4]byte{'d', 'a', 't', 'a'}, dataBytes,
	}
	for _, v := range header {
		if err := binary.Write(w, binary.LittleEndian, v); err != nil {
			return err
		}
	}
	return w.Flush()
}

// decodeWAV reads 16-bit integer or 32-bit float PCM WAV files. Anything
// else returns ErrUnsupported so the platform decoder can try.
func decodeWAV(path string, consume func([]float32) error) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	r := bufio.NewReader(f)

	var riff [12]byte
	if _, err := io.ReadFull(r, riff[:]); err != nil || string(riff[0:4]) != "RIFF" || string(riff[8:12]) != "WAVE" {
		return ErrUnsupported
	}
	var format, channels, bits uint16
	var rate uint32
	for {
		var id [4]byte
		var size uint32
		if _, err := io.ReadFull(r, id[:]); err != nil {
			return ErrUnsupported
		}
		if err := binary.Read(r, binary.LittleEndian, &size); err != nil {
			return ErrUnsupported
		}
		switch string(id[:]) {
		case "fmt ":
			chunk := make([]byte, size)
			if _, err := io.ReadFull(r, chunk); err != nil || size < 16 {
				return ErrUnsupported
			}
			format = binary.LittleEndian.Uint16(chunk[0:])
			channels = binary.LittleEndian.Uint16(chunk[2:])
			rate = binary.LittleEndian.Uint32(chunk[4:])
			bits = binary.LittleEndian.Uint16(chunk[14:])
			if format == 0xFFFE && size >= 26 { // WAVE_FORMAT_EXTENSIBLE: real format in the GUID.
				format = binary.LittleEndian.Uint16(chunk[24:])
			}
		case "data":
			ok := (format == 1 && bits == 16) || (format == 3 && bits == 32)
			if !ok || channels == 0 || rate == 0 {
				return ErrUnsupported
			}
			data := &io.LimitedReader{R: r, N: int64(size)}
			if err := readWAVData(data, int(channels), int(rate), format == 3, consume); err != nil {
				return err
			}
			if data.N != 0 {
				return io.ErrUnexpectedEOF
			}
			return nil
		default:
			if _, err := io.CopyN(io.Discard, r, int64(size+size%2)); err != nil {
				return ErrUnsupported
			}
		}
	}
}

func readWAVData(r io.Reader, channels, rate int, float bool, consume func([]float32) error) error {
	res := NewResampler(rate, channels)
	bytesPer := 2
	if float {
		bytesPer = 4
	}
	buf := make([]byte, rate*channels*bytesPer) // One second per read.
	for {
		n, err := io.ReadFull(r, buf)
		n -= n % (channels * bytesPer)
		if n > 0 {
			samples := make([]float32, n/bytesPer)
			for i := range samples {
				if float {
					samples[i] = math.Float32frombits(binary.LittleEndian.Uint32(buf[i*4:]))
				} else {
					samples[i] = float32(int16(binary.LittleEndian.Uint16(buf[i*2:]))) / 32768
				}
			}
			if out := res.Push(samples); len(out) > 0 {
				if cerr := consume(out); cerr != nil {
					return cerr
				}
			}
		}
		if errors.Is(err, io.EOF) || errors.Is(err, io.ErrUnexpectedEOF) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("read wav: %w", err)
		}
	}
}
