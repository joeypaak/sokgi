package desktop

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/w32"
)

func TestHitTest(t *testing.T) {
	tests := []struct {
		name      string
		x, y      int
		maximized bool
		want      uintptr
	}{
		{"minimize", 10, 20, false, w32.HTMINBUTTON},
		{"maximize", 60, 20, false, w32.HTMAXBUTTON},
		{"close", 137, 20, false, w32.HTCLOSE},
		{"upper edge", 60, 1, false, w32.HTTOP},
		{"corner", 137, 1, false, w32.HTTOPRIGHT},
		{"maximized: the buttons reach the corner", 137, 0, true, w32.HTCLOSE},
	}
	for _, tt := range tests {
		if got := hitTest(tt.x, tt.y, 138, 4, tt.maximized); got != tt.want {
			t.Errorf("%s: got %d, want %d", tt.name, got, tt.want)
		}
	}
}
