package desktop

/*
#cgo CFLAGS: -x objective-c
#cgo LDFLAGS: -framework Cocoa
#include <stdbool.h>
#import <Cocoa/Cocoa.h>

// Windows may only be changed on the main thread, so this hands the work over.
static void setTallTitleBar(void *window, bool tall) {
	NSWindow *w = (NSWindow *)window;
	dispatch_async(dispatch_get_main_queue(), ^{
		w.toolbarStyle = tall ? NSWindowToolbarStyleUnified : NSWindowToolbarStyleUnifiedCompact;
	});
}

// Wails makes the web page 1px larger than the inside of the window, so its
// upper and right edges were cut off. This makes them the same size.
static void fitWebPage(void *window) {
	NSWindow *w = (NSWindow *)window;
	dispatch_async(dispatch_get_main_queue(), ^{
		for (NSView *view in w.contentView.subviews) {
			view.frame = w.contentView.bounds;
		}
	});
}
*/
import "C"

import (
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// setupWindow: desktop.go already sets what macOS needs (see macTitleBar).
func setupWindow(o *application.WebviewWindowOptions) {}

// setTallTitleBar switches an open window between the two styles described at
// macTitleBar in desktop.go. Wails can only choose one when it makes the window.
//
// Go note: the comment above `import "C"` is Objective-C. cgo compiles it and
// lets Go call it as C.setTallTitleBar.
func setTallTitleBar(window unsafe.Pointer, tall bool) {
	if window != nil {
		C.setTallTitleBar(window, C.bool(tall))
	}
}

// windowReady makes 1px in our CSS mean 1px from the edge of the window, on
// every side. Later size changes keep it that way.
func windowReady(_ *application.App, win *application.WebviewWindow) {
	if window := win.NativeWindow(); window != nil {
		C.fitWebPage(window)
	}
}
