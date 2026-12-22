package desktop

import (
	"github.com/joeypaak/sokgi/internal/app"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/recorder"
)

// setupPlatform adds the features only macOS has here: system audio
// through ScreenCaptureKit.
func setupPlatform(p *app.Platform) {
	p.SystemAudio = func() (recorder.Source, error) { return audio.NewSystemAudio(), nil }
}
