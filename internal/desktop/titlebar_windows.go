package desktop

import (
	"log"
	"sync/atomic"
	"syscall"
	"unsafe"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/w32"
)

// Sokgi has one bar at the top, like File Explorer and Windows Terminal: our
// buttons and Windows' minimize, maximize and close are in the same row. So we
// turn off Windows' own title bar, and WindowButtons.tsx draws the three
// buttons.
//
// But Windows has to know which button is "maximize", or it won't show its
// snap layouts when the mouse rests on it. A web page can't tell it that. So an
// invisible window lies on top of the drawn buttons. It answers Windows'
// questions, does what a click asks for, and tells the page where the mouse is,
// because the page can't feel it any more. Windows Terminal does the same.

// The size of the three buttons together, in CSS pixels. It has to match
// --window-buttons-width and --window-buttons-height in windows.css.
const (
	windowButtonsWidth  = 3 * 46
	windowButtonsHeight = 40
	resizeEdge          = 4 // The part at the top that resizes the window.
)

// windowButtonState goes to the page. Button is "minimize", "maximize",
// "close", or "" when the mouse is somewhere else.
type windowButtonState struct {
	Button  string `json:"button"`
	Pressed bool   `json:"pressed"`
}

// windowButtons is only used on the main thread, except for latest and changed.
type windowButtons struct {
	window  w32.HWND // Sokgi's window
	cover   w32.HWND // the invisible one, 0 until the page is ready
	hovered uintptr  // the button under the mouse, as one of Windows' HT… numbers
	pressed uintptr  // the button the mouse went down on

	latest  atomic.Pointer[windowButtonState]
	changed chan struct{}
	barDown chan struct{}
}

var titleBar = windowButtons{
	changed: make(chan struct{}, 1),
	barDown: make(chan struct{}, 1),
}

// setupWindow turns off Windows' title bar. NonClientRegionSupport lets the
// page mark the areas that move the window, with `app-region: drag` in CSS.
// Windows then does the rest: double-click, right-click, and snapping.
func setupWindow(o *application.WebviewWindowOptions) {
	o.Frameless = true
	o.Windows.NonClientRegionSupport = true
}

// windowReady runs when the page has loaded.
func windowReady(wails *application.App, win *application.WebviewWindow) {
	window := w32.HWND(uintptr(win.NativeWindow()))
	application.InvokeAsync(func() {
		if titleBar.cover == 0 {
			titleBar.create(window)
			go titleBar.tellPage(wails)
		}
	})
}

// setTallTitleBar: our buttons on Windows have the same height in every layout.
func setTallTitleBar(window unsafe.Pointer, tall bool) {}

func (b *windowButtons) create(window w32.HWND) {
	class := w32.MustStringToUTF16Ptr("SokgiWindowButtons")
	instance := w32.GetModuleHandle("")
	definition := w32.WNDCLASSEX{
		// Go note: NewCallback turns a Go function into one that Windows can call.
		WndProc:   syscall.NewCallback(b.handle),
		Instance:  instance,
		ClassName: class,
	}
	definition.Size = uint32(unsafe.Sizeof(definition))
	w32.RegisterClassEx(&definition)

	b.window = window
	b.cover = w32.CreateWindowEx(w32.WS_EX_LAYERED|w32.WS_EX_NOREDIRECTIONBITMAP,
		class, nil, w32.WS_CHILD, 0, 0, 0, 0, window, 0, instance, nil)
	if b.cover == 0 {
		// The page's own buttons still work, only without the snap layouts.
		log.Print("window buttons: Windows didn't make the window that covers them")
		return
	}
	w32.SetLayeredWindowAttributes(b.cover, 0, 255, w32.LWA_ALPHA)
	b.place()
}

// place keeps the cover in the upper right corner, above the web page.
func (b *windowButtons) place() {
	inside := w32.GetClientRect(b.window)
	if inside == nil {
		return
	}
	width, height := b.pixels(windowButtonsWidth), b.pixels(windowButtonsHeight)
	w32.SetWindowPos(b.cover, w32.HWND_TOP, int(inside.Right)-width, 0, width, height,
		w32.SWP_NOACTIVATE|w32.SWP_SHOWWINDOW)
}

// pixels turns CSS pixels into the screen's, which are smaller on a sharp one.
func (b *windowButtons) pixels(css int) int {
	return (css*int(w32.GetDpiForWindow(b.window)) + 48) / 96
}

// watch sees every message to Sokgi's window before Wails does. It never
// handles one itself, so it always returns false.
func (b *windowButtons) watch(hwnd uintptr, msg uint32, wParam, _ uintptr) (uintptr, bool) {
	if b.cover == 0 || w32.HWND(hwnd) != b.window {
		return 0, false
	}
	switch {
	case msg == w32.WM_SIZE && wParam != w32.SIZE_MINIMIZED:
		b.place()
	case msg == w32.WM_NCLBUTTONDOWN && wParam == w32.HTCAPTION:
		signal(b.barDown)
	}
	return 0, false
}

// handle answers Windows' messages to the cover. "NC" stands for non-client:
// the parts of a window that belong to Windows, like a title bar.
func (b *windowButtons) handle(hwnd w32.HWND, message, wParam, lParam uintptr) uintptr {
	msg := uint32(message)
	switch msg {
	case w32.WM_NCHITTEST: // "What is at this point?"
		return b.at(int(w32.GET_X_LPARAM(lParam)), int(w32.GET_Y_LPARAM(lParam)))

	case w32.WM_NCMOUSEMOVE:
		b.show(wParam, b.pressed)
		// Ask to hear about it when the mouse leaves.
		track := w32.TRACKMOUSEEVENT{DwFlags: w32.TME_LEAVE | w32.TME_NONCLIENT, HwndTrack: hwnd}
		track.CbSize = uint32(unsafe.Sizeof(track))
		w32.TrackMouseEvent(&track)

	case w32.WM_NCMOUSELEAVE:
		b.show(0, 0)

	case w32.WM_NCLBUTTONDOWN, w32.WM_NCLBUTTONDBLCLK:
		if buttonName(wParam) == "" { // the edge, which resizes Sokgi's window
			return w32.SendMessage(b.window, msg, wParam, lParam)
		}
		// Windows would now draw its own old buttons, so don't pass this on.
		b.show(wParam, wParam)
		return 0

	case w32.WM_NCLBUTTONUP:
		clicked := wParam == b.pressed
		b.show(wParam, 0)
		if clicked {
			b.click(wParam)
		}
		return 0
	}
	return w32.DefWindowProc(hwnd, msg, wParam, lParam)
}

// at says what is at a point on the screen.
func (b *windowButtons) at(screenX, screenY int) uintptr {
	x, y, _ := w32.ScreenToClient(b.cover, screenX, screenY)
	return hitTest(x, y, b.pixels(windowButtonsWidth), b.pixels(resizeEdge), w32.IsZoomed(b.window))
}

func hitTest(x, y, width, edge int, maximized bool) uintptr {
	if y < edge && !maximized { // A maximized window can't be resized.
		if x >= width-edge {
			return w32.HTTOPRIGHT
		}
		return w32.HTTOP
	}
	switch {
	case x < width/3:
		return w32.HTMINBUTTON
	case x < width*2/3:
		return w32.HTMAXBUTTON
	default:
		return w32.HTCLOSE
	}
}

func buttonName(hit uintptr) string {
	switch hit {
	case w32.HTMINBUTTON:
		return "minimize"
	case w32.HTMAXBUTTON:
		return "maximize"
	case w32.HTCLOSE:
		return "close"
	}
	return ""
}

func (b *windowButtons) click(button uintptr) {
	var command uintptr
	switch button {
	case w32.HTMINBUTTON:
		command = w32.SC_MINIMIZE
	case w32.HTMAXBUTTON:
		command = w32.SC_MAXIMIZE
		if w32.IsZoomed(b.window) {
			command = w32.SC_RESTORE
		}
	case w32.HTCLOSE:
		command = w32.SC_CLOSE
	default:
		return
	}
	b.show(0, 0) // The window may move away from under the mouse.
	w32.PostMessage(b.window, w32.WM_SYSCOMMAND, command, 0)
}

// show remembers the state of the buttons, and wakes up tellPage if it changed.
func (b *windowButtons) show(hovered, pressed uintptr) {
	if hovered == b.hovered && pressed == b.pressed {
		return
	}
	b.hovered, b.pressed = hovered, pressed
	b.latest.Store(&windowButtonState{
		Button:  buttonName(hovered),
		Pressed: pressed != 0 && pressed == hovered,
	})
	signal(b.changed)
}

// tellPage sends the page what it can't notice itself. It runs in its own
// goroutine, so Windows never has to wait for the page.
func (b *windowButtons) tellPage(wails *application.App) {
	for {
		select {
		case <-b.changed:
			wails.Event.Emit("window-buttons", *b.latest.Load())
		case <-b.barDown:
			wails.Event.Emit("title-bar-pressed", nil)
		}
	}
}

// signal wakes up the goroutine that reads ch. If it hasn't seen the last
// signal yet, one is enough.
func signal(ch chan struct{}) {
	select {
	case ch <- struct{}{}:
	default:
	}
}
