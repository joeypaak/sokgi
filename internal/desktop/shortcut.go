package desktop

import (
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/joeypaak/sokgi/internal/app"
)

// setupShortcut lets the Service register one system-wide key combination
// that starts or stops recording (Settings → General → Global shortcut).
// Pressing it sends "tray-toggle-recording" to the frontend, which knows
// which Session is open.
//
// Go note: wails is a pointer to a pointer (**) because the App does not
// exist yet when this runs; the closures read it later, once it does.
func setupShortcut(wails **application.App, p *app.Platform) {
	current := ""
	p.SetShortcut = func(accel string) error {
		if current != "" {
			_ = (*wails).GlobalShortcut.Unregister(current)
			current = ""
		}
		if accel == "" {
			return nil
		}
		if err := (*wails).GlobalShortcut.Register(accel, func() {
			(*wails).Event.Emit("tray-toggle-recording")
		}); err != nil {
			return err
		}
		current = accel
		return nil
	}
}
