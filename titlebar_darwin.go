package main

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
*/
import "C"

import "unsafe"

// setTallTitleBar switches an open window between the two styles described at
// macTitleBar in main.go. Wails can only choose one when it makes the window.
//
// Go note: the comment above `import "C"` is Objective-C. cgo compiles it and
// lets Go call it as C.setTallTitleBar.
func setTallTitleBar(window unsafe.Pointer, tall bool) {
	if window != nil {
		C.setTallTitleBar(window, C.bool(tall))
	}
}
