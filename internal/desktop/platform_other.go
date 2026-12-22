//go:build !darwin

package desktop

import (
	"unsafe"

	"github.com/joeypaak/sokgi/internal/app"
)

// setupPlatform: system audio on Windows and Linux comes in a later stage.
func setupPlatform(p *app.Platform) {}

// setTallTitleBar: only macOS draws its window buttons over our top bar.
func setTallTitleBar(window unsafe.Pointer, tall bool) {}

// fitWebPage: only needed on macOS.
func fitWebPage(window unsafe.Pointer) {}
