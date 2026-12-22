// Sokgi turns speech into text on your own computer.
//
// This file starts the app: it opens Sokgi's data, creates the window,
// and connects the Go Service to the web frontend through Wails.
package main

import (
	"context"
	"embed"
	"errors"
	"log"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/updater"

	"github.com/joeypaak/sokgi/internal/app"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/store"
)

// The built frontend (frontend/dist) is embedded into the program file, so
// Sokgi ships as one binary with its web UI inside.
//
//go:embed all:frontend/dist
var assets embed.FS

func main() {
	dirs, err := paths.ForCurrentUser()
	if err != nil {
		log.Fatal(err)
	}

	// The Service needs the Wails app (to emit events, open dialogs), and
	// Wails needs the Service (to bind its methods). We break the circle by
	// filling in the Platform hooks after the app exists; they are only
	// called once the app is running.
	var wails *application.App
	platform := app.Platform{
		Emit: func(name string, data any) {
			if wails != nil {
				wails.Event.Emit(name, data)
			}
		},
		OpenURL:    func(url string) error { return wails.Browser.OpenURL(url) },
		OpenFolder: func(path string) error { return wails.Env.OpenFileManager(path, false) },
		PickFiles: func(title, filterName string, patterns []string, multiple bool) ([]string, error) {
			d := wails.Dialog.OpenFile().SetTitle(title).CanChooseFiles(true).
				AddFilter(filterName, strings.Join(patterns, ";"))
			if multiple {
				return d.PromptForMultipleSelection()
			}
			one, err := d.PromptForSingleSelection()
			if one == "" {
				return nil, err
			}
			return []string{one}, err
		},
		PickFolder: func() (string, error) {
			return wails.Dialog.OpenFile().CanChooseFiles(false).CanChooseDirectories(true).
				CanCreateDirectories(true).PromptForSingleSelection()
		},
		SaveFile: func(dir, name string) (string, error) {
			return wails.Dialog.SaveFile().SetDirectory(dir).SetFilename(name).
				CanCreateDirectories(true).PromptForSingleSelection()
		},
		ShowFile: func(path string) error { return wails.Env.OpenFileManager(path, true) },
		Updates: app.Updates{
			Check: func(ctx context.Context) (string, error) {
				release, err := wails.Updater.Check(ctx)
				if errors.Is(err, updater.ErrNotConfigured) {
					return "", errors.New("updates only work in the released app")
				}
				if err != nil || release == nil {
					return "", err
				}
				return release.Version, nil
			},
			Install: func(ctx context.Context) error { return wails.Updater.DownloadAndInstall(ctx) },
			Restart: func(ctx context.Context) error { return wails.Updater.Restart(ctx) },
		},
	}
	var win *application.WebviewWindow
	platform.SetTallBar = func(tall bool) {
		if win != nil {
			setTallTitleBar(win.NativeWindow(), tall)
		}
	}
	var menu contextMenu
	platform.ShowMenu = func(labels []string, x, y int, picked func(int)) {
		if win != nil {
			menu.show(wails, win, labels, x, y, picked)
		}
	}
	setupPlatform(&platform)
	setupShortcut(&wails, &platform)

	svc, err := app.New(dirs, platform)
	if err != nil {
		log.Fatal(err)
	}

	wails = application.New(application.Options{
		Name:        "Sokgi",
		Description: "Local-first live transcription",
		Services:    []application.Service{application.NewService(svc)},
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(assets),
			Middleware: app.AudioMiddleware(svc),
		},
		Mac: application.MacOptions{
			// Closing the window hides it; Sokgi keeps running (and recording)
			// until you quit from the menu or tray.
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	})

	// If the settings can't be read, these are the default ones.
	settings, _ := svc.GetSettings()
	win = wails.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:           "main",
		Title:          "Sokgi",
		Width:          1280,
		Height:         820,
		MinWidth:       420,
		MinHeight:      560,
		EnableFileDrop: true,
		Mac: application.MacWindow{
			InvisibleTitleBarHeight: 52,
			Backdrop:                application.MacBackdropTranslucent,
			TitleBar:                macTitleBar(settings.Layout == store.LayoutLargePaper),
		},
		BackgroundColour: application.NewRGB(20, 20, 22),
		URL:              "/",
	})

	// By now the window exists and its page is loading.
	win.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) {
		fitWebPage(win.NativeWindow())
	})

	// Dropped files go to the frontend, which decides what to Import.
	win.OnWindowEvent(events.Common.WindowFilesDropped, func(e *application.WindowEvent) {
		wails.Event.Emit("files-dropped", e.Context().DroppedFiles())
	})

	// Closing the window hides it instead of quitting, on every platform.
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		e.Cancel()
		win.Hide()
	})
	// Clicking the Dock icon brings the window back.
	wails.Event.OnApplicationEvent(events.Mac.ApplicationShouldHandleReopen, func(*application.ApplicationEvent) {
		win.Show()
		win.Focus()
	})

	setupTray(wails, win)
	if err := setupUpdater(wails); err != nil {
		log.Printf("updates are off: %v", err)
	}

	if err := wails.Run(); err != nil {
		log.Fatal(err)
	}
}

// macTitleBar hides the title bar but keeps the window buttons. macOS has two
// styles for them. The compact one puts their center 20px from the top, the
// tall one 26px. --topbar-height in tokens.css (compact) and layout.css (tall)
// is chosen so our own buttons line up with them.
func macTitleBar(tall bool) application.MacTitleBar {
	bar := application.MacTitleBarHiddenInsetUnified // A copy: structs are values in Go.
	if !tall {
		bar.ToolbarStyle = application.MacToolbarStyleUnifiedCompact
	}
	return bar
}
