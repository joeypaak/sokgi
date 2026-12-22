package desktop

import (
	_ "embed"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed tray.png
var trayIcon []byte

// setupTray adds the menu-bar (tray) icon with Sokgi's few global actions.
func setupTray(wails *application.App, win *application.WebviewWindow) {
	show := func() {
		win.Show()
		win.Focus()
	}
	menu := application.NewMenu()
	menu.Add("Show Sokgi").OnClick(func(*application.Context) { show() })
	menu.Add("Start / Stop Recording").OnClick(func(*application.Context) {
		wails.Event.Emit("tray-toggle-recording")
	})
	menu.AddSeparator()
	menu.Add("Quit Sokgi").OnClick(func(*application.Context) { wails.Quit() })

	tray := wails.SystemTray.New()
	tray.SetTemplateIcon(trayIcon)
	tray.SetTooltip("Sokgi — local live transcription")
	tray.SetMenu(menu)
	tray.OnClick(show)
}
