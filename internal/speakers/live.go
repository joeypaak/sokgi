package speakers

import (
	"context"
	"errors"
	"sort"
	"strconv"

	"github.com/joeypaak/sokgi/internal/asr"
)

// Model is the part of asr.Diarizer used here. Tests use a fake one.
type Model interface {
	Turns(ctx context.Context, pcm []float32) ([]asr.Turn, error)
	Begin() error
	Feed(pcm []float32) (turns []asr.Turn, untilSec float64, err error)
	End()
}

const (
	introduction = 8.0                 // Seconds of each known voice to play first.
	breath       = asr.SampleRate / 2  // Silence between them.
	atLeast      = asr.SampleRate / 10 // The model gets audio in pieces of this size.
)

// Live follows who is speaking during a recording.
type Live struct {
	model   Model
	known   []Line  // Where each known voice is in the introduction.
	from    float64 // The Session time at which the recording begins.
	shift   float64 // Add this to the model's time to get Session time.
	turns   []asr.Turn
	handled float64 // Changes up to this moment are done.
	begun   bool
	waiting []float32 // Audio that the model hasn't heard yet.
}

// Listen starts following a recording that begins at fromSec.
//
// The model numbers voices in the order in which it hears them, and remembers
// nothing from last time. So when a Session is continued, it first hears a few
// seconds of everyone who spoke before, taken from the earlier audio.
func Listen(model Model, earlier []float32, lines []Line, fromSec float64) *Live {
	l := &Live{model: model, from: fromSec, handled: fromSec}

	lines = append([]Line(nil), lines...) // A copy, because sorting changes it.
	sort.SliceStable(lines, func(i, j int) bool {
		return lines[i].EndSec-lines[i].StartSec > lines[j].EndSec-lines[j].StartSec
	})
	var intro []float32
	heard := map[int]float64{}
	for _, line := range lines { // The longest first.
		start := int(line.StartSec * asr.SampleRate)
		end := min(int(line.EndSec*asr.SampleRate), len(earlier))
		if line.Speaker == 0 || heard[line.Speaker] >= introduction || start >= end {
			// An empty Line, so that nobody new gets this number.
			l.known = append(l.known, Line{Speaker: line.Speaker})
			continue
		}
		at := float64(len(intro)) / asr.SampleRate
		intro = append(intro, earlier[start:end]...)
		length := float64(end-start) / asr.SampleRate
		l.known = append(l.known, Line{StartSec: at, EndSec: at + length, Speaker: line.Speaker})
		heard[line.Speaker] += length
		intro = append(intro, make([]float32, breath)...)
	}
	l.shift = fromSec - float64(len(intro))/asr.SampleRate
	l.waiting = intro
	return l
}

// Feed gives the model the next audio. While the model is busy with a file, the
// audio waits here.
func (l *Live) Feed(pcm []float32) error {
	l.waiting = append(l.waiting, pcm...)
	if len(l.waiting) < atLeast {
		return nil
	}
	if !l.begun {
		if err := l.model.Begin(); errors.Is(err, asr.ErrBusy) {
			return nil
		} else if err != nil {
			return err
		}
		l.begun = true
	}
	turns, _, err := l.model.Feed(l.waiting)
	if errors.Is(err, asr.ErrBusy) {
		return nil
	}
	l.waiting = l.waiting[:0]
	if err != nil {
		return err
	}
	l.turns = l.turns[:0]
	for _, t := range Match(turns, l.known) {
		t.StartSec = max(t.StartSec+l.shift, l.from)
		t.EndSec += l.shift
		if t.EndSec > t.StartSec { // Otherwise it was in the introduction.
			l.turns = append(l.turns, t)
		}
	}
	return nil
}

// Turns returns who spoke when, in Session time. The newest second is missing,
// because the model has not decided about it yet.
func (l *Live) Turns() []asr.Turn { return l.turns }

// NextChange returns the next moment at which someone else began to speak.
func (l *Live) NextChange() (sec float64, ok bool) {
	for _, at := range Changes(l.turns) {
		if at > l.handled {
			return at, true
		}
	}
	return 0, false
}

// ChangeHandled makes NextChange go on to the change after sec.
func (l *Live) ChangeHandled(sec float64) { l.handled = sec }

// Close stops listening.
func (l *Live) Close() {
	if l.begun {
		l.model.End()
	}
}

// Label turns a speaker number into what a store.Segment holds: nil for 0.
func Label(speaker int) *string {
	if speaker == 0 {
		return nil
	}
	s := strconv.Itoa(speaker)
	return &s
}

// Number is the opposite of Label.
func Number(label *string) int {
	if label == nil {
		return 0
	}
	n, _ := strconv.Atoi(*label)
	return n
}
