package desktop

import (
	"context"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/joeypaak/sokgi/internal/app"
	"github.com/joeypaak/sokgi/internal/paths"
)

// setupPlatform: system audio on Linux comes in a later stage.
func setupPlatform(p *app.Platform) {}

func setupOptions(*application.Options, paths.Dirs, func()) {}

func restartIntoUpdate(ctx context.Context, wails *application.App) error {
	return wails.Updater.Restart(ctx)
}
