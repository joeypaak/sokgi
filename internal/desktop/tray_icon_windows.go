package desktop

import (
	_ "embed"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed tray_windows.png
var trayIcon []byte

// setTrayIcon: Windows shows the icon as it is, on a light or a dark taskbar.
// So it is the colored app icon.
func setTrayIcon(tray *application.SystemTray) { tray.SetIcon(trayIcon) }
