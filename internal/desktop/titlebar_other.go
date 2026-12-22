//go:build !darwin && !windows

package desktop

import (
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// setTallTitleBar: only macOS draws its window buttons over our top bar.
func setTallTitleBar(window unsafe.Pointer, tall bool) {}

// setupWindow: this system keeps its own title bar.
func setupWindow(o *application.WebviewWindowOptions) {}

// windowReady: nothing to do here.
func windowReady(wails *application.App, win *application.WebviewWindow) {}
