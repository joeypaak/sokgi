//go:build !windows

package desktop

import (
	_ "embed"

	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed tray.png
var trayIcon []byte

// setTrayIcon: a "template" icon is only a shape. macOS paints it black or
// white, to fit the menu bar.
func setTrayIcon(tray *application.SystemTray) { tray.SetTemplateIcon(trayIcon) }
