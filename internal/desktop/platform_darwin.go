package desktop

import (
	"context"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/joeypaak/sokgi/internal/app"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/recorder"
)

// setupPlatform adds system audio, which each system records in its own way:
// here through ScreenCaptureKit.
func setupPlatform(p *app.Platform) {
	p.SystemAudio = func() (recorder.Source, error) { return audio.NewSystemAudio(), nil }
}

// setupOptions: macOS needs nothing extra. It never opens an app twice, for
// example.
func setupOptions(*application.Options, paths.Dirs, func()) {}

// restartIntoUpdate swaps the app for the downloaded one and opens it.
func restartIntoUpdate(ctx context.Context, wails *application.App) error {
	return wails.Updater.Restart(ctx)
}
