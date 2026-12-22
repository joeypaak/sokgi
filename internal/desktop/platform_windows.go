package desktop

import (
	"context"
	"errors"
	"os/exec"
	"path/filepath"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/joeypaak/sokgi/internal/app"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/recorder"
)

// setupPlatform adds system audio, which each system records in its own way:
// here through WASAPI.
func setupPlatform(p *app.Platform) {
	p.SystemAudio = func() (recorder.Source, error) { return audio.NewSystemAudio(), nil }
}

// setupOptions sets what only Windows needs. show brings the window back.
func setupOptions(o *application.Options, dirs paths.Dirs, show func()) {
	// Closing the window only hides it. Opening Sokgi again from the Start menu
	// has to bring back that window, and not start a second Sokgi.
	o.SingleInstance = &application.SingleInstanceOptions{
		UniqueID:               paths.Identifier,
		OnSecondInstanceLaunch: func(application.SecondInstanceData) { show() },
	}
	// Edge, which shows our page, keeps its files here. They stay on this PC,
	// like the Models.
	o.Windows.WebviewUserDataPath = filepath.Join(filepath.Dir(dirs.Models), "webview")
	o.Windows.WndProcInterceptor = titleBar.watch
}

// restartIntoUpdate runs the downloaded installer and quits. The Updater itself
// could only swap Sokgi.exe, but the DLLs of the speech engine have to change
// with it. The installer waits until Sokgi has closed, and opens it at the end
// (see build/windows/nsis/project.nsi).
func restartIntoUpdate(_ context.Context, wails *application.App) error {
	installer := wails.Updater.DownloadedPath()
	if installer == "" {
		return errors.New("no update has been downloaded")
	}
	if err := exec.Command(installer, "/S", "/UPDATE").Start(); err != nil {
		return err
	}
	wails.Quit()
	return nil
}
