package desktop

/*
#cgo CFLAGS: -x objective-c
#cgo LDFLAGS: -framework Cocoa
#include <stdlib.h>
#import <Cocoa/Cocoa.h>

// A menu item reports to an object when it is chosen. This one remembers which.
@interface SokgiMenuTarget : NSObject
@property NSInteger picked;
@end
@implementation SokgiMenuTarget
- (void)pick:(NSMenuItem *)item { self.picked = item.tag; }
@end

static NSEvent *rightButton(NSWindow *w, NSEventType type, int x, int y) {
	return [NSEvent mouseEventWithType:type
	                          // macOS measures y from the bottom, web pages from the top.
	                          location:NSMakePoint(x, w.contentView.bounds.size.height - y)
	                     modifierFlags:0
	                         timestamp:NSProcessInfo.processInfo.systemUptime
	                      windowNumber:w.windowNumber
	                           context:nil
	                       eventNumber:0
	                        clickCount:1
	                          pressure:type == NSEventTypeRightMouseDown];
}

// Returns when the menu closes: the chosen line of labels, or -1.
static int openMenu(void *window, const char *labels, int x, int y) {
	@autoreleasepool {
		NSWindow *w = (NSWindow *)window;
		SokgiMenuTarget *target = [[[SokgiMenuTarget alloc] init] autorelease];
		target.picked = -1;

		NSMenu *menu = [[[NSMenu alloc] init] autorelease];
		NSArray<NSString *> *lines = [[NSString stringWithUTF8String:labels] componentsSeparatedByString:@"\n"];
		for (NSUInteger i = 0; i < lines.count; i++) {
			if (lines[i].length == 0) {
				[menu addItem:[NSMenuItem separatorItem]];
				continue;
			}
			NSMenuItem *item = [menu addItemWithTitle:lines[i] action:@selector(pick:) keyEquivalent:@""];
			item.target = target;
			item.tag = i;
		}

		[NSMenu popUpContextMenu:menu withEvent:rightButton(w, NSEventTypeRightMouseDown, x, y) forView:w.contentView];

		// The menu keeps the release of the button for itself. Without this, the
		// page thinks the button is still down, and takes the next click for two:
		// a menu of our own would open and close again.
		[w sendEvent:rightButton(w, NSEventTypeRightMouseUp, x, y)];
		return (int)target.picked;
	}
}
*/
import "C"

import (
	"strings"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// contextMenu opens the Mac's own right-click menus. The frontend sends the
// labels, in the app's language, and gets back which one was picked.
//
// Wails has menus too, but it doesn't tell macOS which click a menu belongs to.
// macOS then closed the second of two menus if the mouse moved a little during
// the click.
type contextMenu struct{}

// show returns when the menu closes, after calling picked if an item was
// chosen. An empty label is a line.
func (contextMenu) show(_ *application.App, win *application.WebviewWindow, labels []string, x, y int, picked func(item int)) {
	text := C.CString(strings.Join(labels, "\n"))
	defer C.free(unsafe.Pointer(text))

	item := -1
	application.InvokeSync(func() { // Menus may only be opened on the main thread.
		if window := win.NativeWindow(); window != nil {
			item = int(C.openMenu(window, text, C.int(x), C.int(y)))
		}
	})
	if item >= 0 {
		picked(item)
	}
}
