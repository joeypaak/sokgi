package speakers

import (
	"reflect"
	"testing"

	"github.com/joeypaak/sokgi/internal/asr"
)

func turn(start, end float64, speaker int) asr.Turn {
	return asr.Turn{StartSec: start, EndSec: end, Speaker: speaker}
}

func TestChanges(t *testing.T) {
	tests := []struct {
		name  string
		turns []asr.Turn
		want  []float64
	}{
		{"one voice with pauses", []asr.Turn{turn(0, 3, 1), turn(3.4, 6, 1), turn(9, 12, 1)}, nil},
		{"two people take turns", []asr.Turn{turn(0, 3, 1), turn(4, 6, 2), turn(6.2, 9, 1)}, []float64{3.5, 6.1}},
		{"mhm while the other speaks", []asr.Turn{turn(0, 10, 1), turn(4, 4.8, 2)}, nil},
		{"a cough between sentences", []asr.Turn{turn(0, 3, 1), turn(3.2, 3.5, 2), turn(5, 9, 1)}, nil},
		{"cutting in", []asr.Turn{turn(0, 5, 1), turn(4.5, 9, 2)}, []float64{4.5}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := Changes(tt.turns); !reflect.DeepEqual(got, tt.want) {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}

func TestAt(t *testing.T) {
	turns := []asr.Turn{turn(0, 5, 1), turn(4, 9, 2), turn(12, 13, 3)}
	for _, tt := range []struct {
		start, end float64
		want       int
	}{{0, 4.5, 1}, {4, 9, 2}, {9.2, 9.6, 2}, {10, 11, 0}, {11.2, 11.8, 3}} {
		if got := At(turns, tt.start, tt.end); got != tt.want {
			t.Errorf("At(%v, %v) = %d, want %d", tt.start, tt.end, got, tt.want)
		}
	}
}

func TestMatchKeepsNumbers(t *testing.T) {
	// The model now calls the voices 1, 2 and 3. In the Session, the first was
	// speaker 2 and the second speaker 1. The third is new.
	turns := []asr.Turn{turn(0, 5, 1), turn(5, 9, 2), turn(9, 12, 3), turn(12, 14, 1)}
	lines := []Line{{0, 5, 2}, {5, 8, 1}, {8, 9, 2}}
	want := []asr.Turn{turn(0, 5, 2), turn(5, 9, 1), turn(9, 12, 3), turn(12, 14, 2)}
	if got := Match(turns, lines); !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
	// Speaker 1 is known, but not heard this time.
	if got := Match(turns, []Line{{100, 105, 1}})[0].Speaker; got != 2 {
		t.Errorf("a new voice got number %d, want 2", got)
	}
}
