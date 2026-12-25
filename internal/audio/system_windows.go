package audio

import (
	"encoding/binary"
	"errors"
	"fmt"
	"math"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/gen2brain/malgo"
)

// SystemAudio records what the PC plays (videos, calls, lectures). Windows
// calls this "loopback": it opens the speakers as if they were a microphone.
type SystemAudio struct {
	mu     sync.Mutex
	ctx    *malgo.AllocatedContext
	device *malgo.Device
	stop   chan struct{}
}

// NewSystemAudio returns a system audio source; it captures nothing until Start.
func NewSystemAudio() *SystemAudio { return &SystemAudio{} }

// Start begins to send what the PC plays to out.
func (s *SystemAudio) Start(out chan<- []float32) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	// Windows audio (COM/WASAPI) expects InitContext and InitDevice to run on
	// the same OS thread; without this, Go may move the goroutine in between.
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	var logMu sync.Mutex
	var lastLog string
	onLog := func(msg string) {
		if msg = strings.TrimSpace(msg); msg != "" {
			logMu.Lock()
			lastLog = msg
			logMu.Unlock()
		}
	}
	logDetail := func() string {
		logMu.Lock()
		defer logMu.Unlock()
		return lastLog
	}

	ctx, err := malgo.InitContext([]malgo.Backend{malgo.BackendWasapi}, malgo.ContextConfig{}, onLog)
	if err != nil {
		return fmt.Errorf("audio system: %w", err)
	}
	cfg := malgo.DefaultDeviceConfig(malgo.Loopback)
	cfg.Capture.Format = malgo.FormatF32
	cfg.Capture.Channels = 1
	cfg.SampleRate = SampleRate
	cfg.PeriodSizeInMilliseconds = 20

	clock := &silenceFiller{started: time.Now(), out: out}
	dev, err := malgo.InitDevice(ctx.Context, cfg, malgo.DeviceCallbacks{
		Data: func(_, input []byte, frames uint32) {
			samples := make([]float32, frames)
			for i := range samples {
				samples[i] = math.Float32frombits(binary.LittleEndian.Uint32(input[i*4:]))
			}
			clock.send(samples)
		},
	})
	if err != nil {
		detail := logDetail()
		devs, devErr := ctx.Devices(malgo.Playback)
		ctx.Uninit()
		ctx.Free()
		if devErr == nil && len(devs) == 0 {
			return errors.New("no output device found")
		}
		if detail != "" {
			return fmt.Errorf("open system audio: %w (%s)", err, detail)
		}
		return fmt.Errorf("open system audio: %w", err)
	}
	if err := dev.Start(); err != nil {
		detail := logDetail()
		dev.Uninit()
		ctx.Uninit()
		ctx.Free()
		if detail != "" {
			return fmt.Errorf("start system audio: %w (%s)", err, detail)
		}
		return fmt.Errorf("start system audio: %w", err)
	}
	ctx.SetLogProc(nil)
	s.ctx, s.device, s.stop = ctx, dev, make(chan struct{})
	go clock.run(s.stop)
	return nil
}

// Stop ends the capture.
func (s *SystemAudio) Stop() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.device == nil {
		return
	}
	close(s.stop)
	s.device.Uninit()
	s.ctx.Uninit()
	s.ctx.Free()
	s.device, s.ctx = nil, nil
}
