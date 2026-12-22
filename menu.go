package main

import (
	"sync"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// contextMenu opens the system's own right-click menus. The frontend sends the
// labels, in the app's language, and gets back which one was picked.
type contextMenu struct {
	mu   sync.Mutex
	last *application.ContextMenu
}

// show returns when the menu is closed (on a Mac), and picked is called a
// moment later, only if an item was chosen. An empty label is a line.
func (m *contextMenu) show(wails *application.App, win *application.WebviewWindow, labels []string, x, y int, picked func(item int)) {
	m.mu.Lock()
	defer m.mu.Unlock()

	// Clean up the menu before this one. Not right after it closes: its click
	// may still be on the way then, and would get lost.
	if m.last != nil {
		m.last.Menu.Destroy()
	}
	m.last = wails.ContextMenu.New()
	for i, label := range labels {
		if label == "" {
			m.last.AddSeparator()
			continue
		}
		m.last.Add(label).OnClick(func(*application.Context) { picked(i) })
	}

	const id = "sokgi"
	wails.ContextMenu.Add(id, m.last)
	win.OpenContextMenu(&application.ContextMenuData{Id: id, X: x, Y: y})
}
