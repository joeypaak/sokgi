package main

import (
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/joeypaak/sokgi/internal/app"
)

// setupPlatform adds the operating-system features that differ between
// macOS, Windows and Linux (system audio, global shortcut). Filled in by
// later stages.
func setupPlatform(p *app.Platform) {}

// setupTray adds the menu-bar (tray) icon. Filled in by stage 5.
func setupTray(wails *application.App, win *application.WebviewWindow, svc *app.Service) {}
