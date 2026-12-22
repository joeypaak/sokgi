// Package desktop is Sokgi as an app on your computer: the window, the menu bar
// icon, the right-click menus, the global shortcut and updates. It connects the
// Go Service (internal/app) to the web frontend through Wails.
//
// Go note: files that end in _darwin.go are only built for macOS, and those in
// _windows.go for Windows. The _other.go files stand in for them elsewhere.
package desktop

import (
	"context"
	"errors"
	"io/fs"
	"log"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/updater"

	"github.com/joeypaak/sokgi/internal/app"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/store"
)

// Run opens Sokgi's data and its window, and returns when the user quits.
// frontend holds the files of the built web UI.
func Run(frontend fs.FS) error {
	dirs, err := paths.ForCurrentUser()
	if err != nil {
		return err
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
		PickFiles: func(title, filterName string, patterns []string) ([]string, error) {
			return wails.Dialog.OpenFile().SetTitle(title).CanChooseFiles(true).
				AddFilter(filterName, strings.Join(patterns, ";")).PromptForMultipleSelection()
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
			Restart: func(ctx context.Context) error { return restartIntoUpdate(ctx, wails) },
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
		return err
	}

	options := application.Options{
		Name:        "Sokgi",
		Description: "Local-first live transcription",
		Services:    []application.Service{application.NewService(svc)},
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(frontend),
			Middleware: app.AudioMiddleware(svc),
		},
		Mac: application.MacOptions{
			// Closing the window hides it; Sokgi keeps running (and recording)
			// until you quit from the menu or tray.
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	}
	setupOptions(&options, dirs, func() {
		if win != nil {
			win.Show()
			win.Focus()
		}
	})
	wails = application.New(options)

	// If the settings can't be read, these are the default ones.
	settings, _ := svc.GetSettings()
	window := application.WebviewWindowOptions{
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
	}
	setupWindow(&window)
	win = wails.Window.NewWithOptions(window)

	// By now the window exists and its page is loading.
	win.OnWindowEvent(events.Common.WindowRuntimeReady, func(*application.WindowEvent) {
		windowReady(wails, win)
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

	return wails.Run()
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
