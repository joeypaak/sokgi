package asr

import (
	"bufio"
	"compress/gzip"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"time"

	"github.com/joeypaak/sokgi/internal/speechcmd"
)

// A helper stays alive for the loaded model. Only the engine mutex owner
// reads and writes its pipes. Audio never goes to a temporary file.
type helper struct {
	cmd *exec.Cmd
	in  io.WriteCloser
	out *bufio.Reader
}

func startHelper(id, path string) (*helper, error) {
	name, args := "apple-speech", []string{"serve", strings.TrimPrefix(id, "apple-speech-")}
	if lang, ok := strings.CutPrefix(id, "tinyasr-"); ok {
		name, args = "tinyasr", []string{lang}
	}
	cmd, err := speechcmd.Command(context.Background(), name, args...)
	if err != nil {
		return nil, err
	}
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		in.Close()
		return nil, err
	}
	if err = cmd.Start(); err != nil {
		return nil, err
	}
	h := &helper{cmd, in, bufio.NewReader(out)}
	timer := time.AfterFunc(30*time.Second, h.kill)
	defer timer.Stop()
	if name == "tinyasr" {
		if err = h.sendModel(path); err != nil {
			h.close()
			return nil, err
		}
	}
	if line, err := h.out.ReadString('\n'); err != nil || line != "ready\n" {
		h.close()
		return nil, fmt.Errorf("cannot start %s", name)
	}
	return h, nil
}

func (h *helper) sendModel(path string) error {
	file, err := os.Open(path)
	if err != nil {
		return err
	}
	defer file.Close()
	// The last four bytes of a single-member gzip pack give its unpacked
	// length. Stream straight to the helper to avoid a second model in RAM.
	stat, err := file.Stat()
	if err != nil {
		return err
	}
	var trailer [4]byte
	if _, err = file.ReadAt(trailer[:], stat.Size()-4); err != nil {
		return err
	}
	size := binary.LittleEndian.Uint32(trailer[:])
	if size == 0 || size > 96<<20 {
		return errors.New("invalid TinyASR model size")
	}
	r, err := gzip.NewReader(file)
	if err != nil {
		return err
	}
	defer r.Close()
	if _, err = h.in.Write(trailer[:]); err != nil {
		return err
	}
	written, err := io.Copy(h.in, io.LimitReader(r, int64(size)+1))
	if err != nil {
		return err
	}
	if written != int64(size) {
		return errors.New("incomplete TinyASR model")
	}
	return nil
}

func (h *helper) kill() { _ = h.cmd.Process.Kill() }
func (h *helper) close() {
	h.in.Close()
	h.kill()
	h.cmd.Wait()
}

func (h *helper) recognize(ctx context.Context, pcm []float32) ([]Chunk, error) {
	// Interrupt both a blocked pipe and native inference on cancellation.
	// A stalled system speech service must not hold up Stop indefinitely.
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	stop := watchAbort(ctx, h.kill)
	defer stop()
	if err := binary.Write(h.in, binary.LittleEndian, uint32(len(pcm)*4)); err != nil {
		return nil, err
	}
	if err := binary.Write(h.in, binary.LittleEndian, pcm); err != nil {
		return nil, err
	}
	line, err := h.out.ReadString('\n')
	if err != nil {
		return nil, err
	}
	text := strings.TrimSpace(line)
	if text == "" {
		return nil, nil
	}
	return []Chunk{{Text: text, EndSec: float64(len(pcm)) / SampleRate}}, nil
}
