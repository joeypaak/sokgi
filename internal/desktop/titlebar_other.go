//go:build !darwin

package desktop

import "unsafe"

// setTallTitleBar: only macOS draws its window buttons over our top bar.
func setTallTitleBar(window unsafe.Pointer, tall bool) {}

// fitWebPage: only needed on macOS.
func fitWebPage(window unsafe.Pointer) {}
