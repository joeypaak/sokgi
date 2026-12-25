package audio

import (
	"encoding/binary"
	"errors"
	"fmt"
	"math"
	"runtime"
	"strings"
	"sync"

	"github.com/gen2brain/malgo"
)

// Mic captures the default microphone through miniaudio (the malgo
// package), which talks to Core Audio on macOS, WASAPI on Windows and
// PulseAudio/ALSA on Linux. miniaudio converts to 16 kHz mono float for us.
type Mic struct {
	mu     sync.Mutex
	ctx    *malgo.AllocatedContext
	device *malgo.Device
}

// NewMic returns a microphone source; it opens nothing until Start.
func NewMic() *Mic { return &Mic{} }

// Start opens the microphone and sends audio chunks to out.
func (m *Mic) Start(out chan<- []float32) error {
	m.mu.Lock()
	defer m.mu.Unlock()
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

	ctx, err := malgo.InitContext(nil, malgo.ContextConfig{}, onLog)
	if err != nil {
		return fmt.Errorf("audio system: %w", err)
	}
	cfg := malgo.DefaultDeviceConfig(malgo.Capture)
	cfg.Capture.Format = malgo.FormatF32
	cfg.Capture.Channels = 1
	cfg.SampleRate = SampleRate
	cfg.PeriodSizeInMilliseconds = 20

	// miniaudio calls onData on its own audio thread with raw bytes:
	// 4 bytes per float32 sample, little-endian.
	onData := func(_, input []byte, frames uint32) {
		samples := make([]float32, frames)
		for i := range samples {
			samples[i] = math.Float32frombits(binary.LittleEndian.Uint32(input[i*4:]))
		}
		select {
		case out <- samples:
		default: // The consumer is far behind; drop rather than block the audio thread.
		}
	}
	dev, err := malgo.InitDevice(ctx.Context, cfg, malgo.DeviceCallbacks{Data: onData})
	if err != nil {
		// Windows returns an unmapped error ("Unknown error") when no microphone is
		// connected or enabled; check the device list so we can say so plainly.
		detail := logDetail()
		devs, devErr := ctx.Devices(malgo.Capture)
		ctx.Uninit()
		ctx.Free()
		if devErr == nil && len(devs) == 0 {
			return errors.New("no microphone found")
		}
		if detail != "" {
			return fmt.Errorf("open microphone: %w (%s)", err, detail)
		}
		return fmt.Errorf("open microphone: %w", err)
	}
	if err := dev.Start(); err != nil {
		detail := logDetail()
		dev.Uninit()
		ctx.Uninit()
		ctx.Free()
		if detail != "" {
			return fmt.Errorf("start microphone: %w (%s)", err, detail)
		}
		return fmt.Errorf("start microphone: %w", err)
	}
	ctx.SetLogProc(nil)
	m.ctx, m.device = ctx, dev
	return nil
}

// Stop closes the microphone.
func (m *Mic) Stop() {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.device != nil {
		m.device.Uninit()
		m.device = nil
	}
	if m.ctx != nil {
		m.ctx.Uninit()
		m.ctx.Free()
		m.ctx = nil
	}
}
