package asr

import "testing"

func TestMemoryTight(t *testing.T) {
	const gb = 1 << 30
	card := &GraphicsDevice{Dedicated: true, memory: 4 * gb}
	for _, tc := range []struct {
		name                   string
		size, total, available uint64
		device                 *GraphicsDevice
		warn                   bool
	}{
		{"small laptop", 2 * gb, 4 * gb, 3 * gb, nil, true},
		{"busy laptop", 2 * gb, 8 * gb, 2 * gb, nil, true},
		{"smaller model", gb / 2, 8 * gb, 2 * gb, nil, false},
		{"integrated shares memory", 2 * gb, 8 * gb, 2 * gb, &GraphicsDevice{memory: 8 * gb}, true},
		{"dedicated fits", 2 * gb, 8 * gb, 2 * gb, card, false},
		{"dedicated too small", 4 * gb, 16 * gb, 10 * gb, card, true},
		{"unknown graphics memory", 2 * gb, 8 * gb, 2 * gb, &GraphicsDevice{Dedicated: true}, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := memoryTight(tc.size, tc.total, tc.available, tc.device); got != tc.warn {
				t.Errorf("warning = %v, want %v", got, tc.warn)
			}
		})
	}
}

func TestSlowProcessor(t *testing.T) {
	const gb = 1 << 30
	if !slowProcessor(2*gb, 8*gb, 8, nil) || !slowProcessor(2*gb, 16*gb, 4, nil) {
		t.Fatal("missed entry-level PC")
	}
	if slowProcessor(2*gb, 8*gb, 4, &GraphicsDevice{Dedicated: true}) || slowProcessor(gb/2, 4*gb, 2, nil) {
		t.Fatal("unexpected warning")
	}
}
