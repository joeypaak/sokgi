package recorder

import (
	"context"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/store"
)

// fakeSource lets a test push audio as if from a microphone.
type fakeSource struct{ out chan<- []float32 }

func (f *fakeSource) Start(out chan<- []float32) error { f.out = out; return nil }
func (f *fakeSource) Stop()                            {}

// fakeEngine "transcribes" by reporting how much audio it heard.
type fakeEngine struct{}

func (fakeEngine) Load(string, string) error { return nil }
func (fakeEngine) Transcribe(_ context.Context, pcm []float32, _ asr.Request) ([]asr.Chunk, error) {
	sec := float64(len(pcm)) / audio.SampleRate
	return []asr.Chunk{{StartSec: 0, EndSec: sec, Text: fmt.Sprintf("heard %.1fs", sec)}}, nil
}

type event struct {
	name string
	data any
}

type harness struct {
	t       *testing.T
	st      *store.Store
	rec     *Recorder
	src     *fakeSource
	sessID  string
	mu      sync.Mutex
	events  []event
	onStop  func()
	commits chan CommittedEvent
}

func start(t *testing.T, change ...func(*Params)) *harness {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "t.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	sess, _ := st.CreateSession(store.NewSession{Title: "t", Kind: "live", AudioSource: "mic"})
	h := &harness{t: t, st: st, src: &fakeSource{}, sessID: sess.ID}
	h.commits = make(chan CommittedEvent, 1)
	h.rec = New(st, func(name string, data any) {
		if c, ok := data.(CommittedEvent); ok {
			select {
			case h.commits <- c:
			default:
			}
		}
		h.mu.Lock()
		h.events = append(h.events, event{name, data})
		h.mu.Unlock()
		if name == EventStopped && h.onStop != nil {
			h.onStop()
		}
	})
	p := Params{SessionID: sess.ID, Sources: []Source{h.src}, Engine: fakeEngine{},
		Format: audio.WAV, AudioDir: t.TempDir()}
	for _, f := range change {
		f(&p)
	}
	_, err = h.rec.Start(p)
	if err != nil {
		t.Fatal(err)
	}
	return h
}

// feed sends audio in real time, 100 ms at a time.
func (h *harness) feed(speech bool, ms int) {
	for i := 0; i < ms/100; i++ {
		chunk := make([]float32, audio.SampleRate/10)
		if speech {
			for j := range chunk {
				chunk[j] = float32(0.2 * math.Sin(float64(j)/5))
			}
		}
		h.src.out <- chunk
		time.Sleep(100 * time.Millisecond)
	}
}

// names lists events without level updates; an empty draft is "cleared".
func (h *harness) names() []string {
	h.mu.Lock()
	defer h.mu.Unlock()
	var out []string
	for _, e := range h.events {
		switch d := e.data.(type) {
		case LevelEvent:
			continue
		case DraftEvent:
			if d.Text == "" {
				out = append(out, "cleared")
				continue
			}
		}
		out = append(out, e.name)
	}
	return out
}

func TestShortPauseKeepsTheLineOpenAndStopSavesIt(t *testing.T) {
	h := start(t)
	h.feed(true, 1500)
	h.feed(false, 1200)
	for _, n := range h.names() {
		if n != EventDraft {
			t.Fatalf("only drafts may come before the sentence is finished: %v", h.names())
		}
	}
	h.rec.Stop()

	names := h.names()
	tail := names[max(0, len(names)-3):]
	want := []string{EventDraft, EventCommitted, EventStopped}
	if fmt.Sprint(tail) != fmt.Sprint(want) {
		t.Fatalf("tail %v, want %v", tail, want)
	}

	h.mu.Lock()
	stopped := h.events[len(h.events)-1].data.(StoppedEvent)
	h.mu.Unlock()
	if stopped.AudioPath == nil {
		t.Fatal("audio not saved")
	}
	if _, err := os.Stat(*stopped.AudioPath); err != nil {
		t.Fatal(err)
	}
	if stopped.DurationSec < 2.4 || stopped.DurationSec > 3.0 {
		t.Fatalf("duration %.2f", stopped.DurationSec)
	}
	sess, _ := h.st.GetSession(h.sessID)
	if len(sess.Segments) != 1 || sess.AudioFormat == nil || *sess.AudioFormat != "wav" {
		t.Fatalf("session after stop: %+v", sess)
	}
	if sess.Segments[0].TimestampSec > 0.2 {
		t.Fatalf("segment should start near 0, got %.2f", sess.Segments[0].TimestampSec)
	}
}

func TestStopMidSpeechCommitsBeforeStopped(t *testing.T) {
	h := start(t)
	h.feed(true, 1200)
	h.rec.Stop()
	names := h.names()
	if len(names) < 2 || names[len(names)-2] != EventCommitted || names[len(names)-1] != EventStopped {
		t.Fatalf("got %v", names)
	}
}

// tone makes audio that counts as speech.
func tone(seconds int) []float32 {
	pcm := make([]float32, audio.SampleRate*seconds)
	for i := range pcm {
		pcm[i] = float32(0.2 * math.Sin(float64(i)/5))
	}
	return pcm
}

func (h *harness) committed(timeout time.Duration) (CommittedEvent, bool) {
	select {
	case c := <-h.commits:
		return c, true
	case <-time.After(timeout):
		return CommittedEvent{}, false
	}
}

func TestLongSilenceCommits(t *testing.T) {
	h := start(t)
	defer h.rec.Stop()
	h.src.out <- tone(2)
	h.src.out <- make([]float32, audio.SampleRate*2)
	if c, ok := h.committed(400 * time.Millisecond); ok {
		t.Fatalf("committed after only 2 s of silence: %+v", c)
	}
	h.src.out <- make([]float32, audio.SampleRate*3/2)
	c, ok := h.committed(5 * time.Second)
	if !ok || len(c.Segments) != 1 || c.Draft.Text != "" {
		t.Fatalf("got %+v, %v", c, ok)
	}
}

func TestLongSpeechCommitsAtCap(t *testing.T) {
	h := start(t)
	defer h.rec.Stop()
	h.src.out <- tone(31)
	if _, ok := h.committed(5 * time.Second); !ok {
		t.Fatal("expected a commit at the 30 s cap without a pause")
	}
	h.rec.Stop()
	if st := h.rec.Status(); st.IsRecording {
		t.Fatal("still recording after Stop")
	}
}

func TestOnlyOneRecordingAtATime(t *testing.T) {
	h := start(t)
	defer h.rec.Stop()
	_, err := h.rec.Start(Params{SessionID: "other", Sources: []Source{&fakeSource{}}, Engine: fakeEngine{}})
	if err == nil {
		t.Fatal("second Start should fail")
	}
}

func TestStartWaitsForPreviousSave(t *testing.T) {
	h := start(t)
	saving, release := make(chan struct{}), make(chan struct{})
	h.onStop = func() {
		close(saving)
		<-release
	}
	done := make(chan string, 1)
	go func() { done <- h.rec.Stop() }()
	<-saving
	_, err := h.rec.Start(Params{SessionID: h.sessID, Sources: []Source{&fakeSource{}}, Engine: fakeEngine{}})
	close(release)
	if <-done != h.sessID || err == nil || h.rec.Status().IsRecording {
		t.Fatal("recording did not stay busy until the save finished")
	}
}

func TestCannotContinueTruncatedAudio(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "test.wav")
	if err := audio.Encode(tone(1), audio.WAV, path); err != nil {
		t.Fatal(err)
	}
	if err := os.Truncate(path, 1024); err != nil {
		t.Fatal(err)
	}
	src := &fakeSource{}
	rec := New(nil, func(string, any) {})
	_, err := rec.Start(Params{SessionID: "test", AudioDir: dir, Format: audio.WAV,
		ExistingAudio: path, Sources: []Source{src}, Engine: fakeEngine{}})
	if err == nil || src.out != nil || rec.Status().IsRecording {
		t.Fatal("started despite truncated audio")
	}
}

func TestRecordAndContinue(t *testing.T) {
	for _, format := range []audio.Format{audio.M4A, audio.FLAC, audio.WAV} {
		t.Run(string(format), func(t *testing.T) {
			var p Params
			h := start(t, func(params *Params) {
				params.Format = format
				p = *params
			})
			h.src.out <- tone(2)
			h.rec.Stop()
			sess, err := h.st.GetSession(h.sessID)
			if err != nil || sess.AudioPath == nil || sess.DurationSec != 2 {
				t.Fatalf("first recording: %+v, %v", sess, err)
			}
			p.ExistingAudio, p.InitialDuration = *sess.AudioPath, sess.DurationSec
			if _, err := h.rec.Start(p); err != nil {
				t.Fatal(err)
			}
			h.src.out <- make([]float32, 2*audio.SampleRate)
			h.rec.Stop()
			pcm, err := audio.DecodeAll(p.ExistingAudio)
			if err != nil || math.Abs(float64(len(pcm))/audio.SampleRate-4) > 0.4 {
				t.Fatalf("continued recording: %d samples, %v", len(pcm), err)
			}
			var before, after float64
			for i := audio.SampleRate / 2; i < audio.SampleRate; i++ {
				before += math.Abs(float64(pcm[i]))
				after += math.Abs(float64(pcm[i+2*audio.SampleRate]))
			}
			if before < 400 || after > 40 {
				t.Fatalf("expected tone then silence: %f, %f", before, after)
			}
		})
	}
}

func TestContinueKeepsEarlierAudio(t *testing.T) {
	dir := t.TempDir()
	h := start(t, func(p *Params) {
		p.AudioDir = dir
		p.ExistingAudio = filepath.Join(dir, p.SessionID+".wav")
		p.InitialDuration = 1
		if err := audio.Encode(tone(1), audio.WAV, p.ExistingAudio); err != nil {
			t.Fatal(err)
		}
	})
	h.src.out <- make([]float32, audio.SampleRate)
	h.rec.Stop()
	pcm, err := audio.DecodeAll(filepath.Join(dir, h.sessID+".wav"))
	if err != nil || len(pcm) != 2*audio.SampleRate || pcm[5] == 0 || pcm[audio.SampleRate+5] != 0 {
		t.Fatalf("continued audio: %d samples, %v", len(pcm), err)
	}
}

type failingStore struct {
	Store
	failures  int
	linkFails bool
}

func (s *failingStore) AppendSegments(id string, lines []store.Segment, duration float64) error {
	if s.failures > 0 {
		s.failures--
		return errors.New("database busy")
	}
	return s.Store.AppendSegments(id, lines, duration)
}

func (s *failingStore) SetAudio(id string, path, format *string, duration float64) error {
	if s.linkFails {
		return errors.New("cannot link")
	}
	return s.Store.SetAudio(id, path, format, duration)
}

func TestRecordingSaveErrors(t *testing.T) {
	for _, tc := range []struct {
		name     string
		failures int
		want     string
	}{
		{"retry", 1, "[transcript]"},
		{"persistent", 10, "[transcript unsaved]"},
		{"encode", 0, "[audio]"},
		{"link", 0, "[link]"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := start(t, func(p *Params) {
				if tc.name == "encode" {
					p.AudioDir = filepath.Join(p.AudioDir, "missing")
				}
			})
			h.rec.store = &failingStore{Store: h.st, failures: tc.failures, linkFails: tc.name == "link"}
			h.src.out <- tone(1)
			h.rec.Stop()
			var issues []string
			for _, e := range h.events {
				if issue, ok := e.data.(ErrorEvent); ok {
					issues = append(issues, issue.Kind)
					if issue.Kind == "link" {
						if _, err := audio.DecodeAll(issue.Path); err != nil {
							t.Fatal(err)
						}
					}
				}
			}
			if fmt.Sprint(issues) != tc.want {
				t.Fatalf("issues %v, want %s", issues, tc.want)
			}
			sess, err := h.st.GetSession(h.sessID)
			if err != nil || (len(sess.Segments) == 1) != (tc.name != "persistent") ||
				(sess.AudioPath != nil) != (tc.failures > 0) {
				t.Fatalf("session: %+v, %v", sess, err)
			}
		})
	}
}

// fakeSpeakers hears speaker 1 for the first 2 s and then speaker 2. When it
// hears everything again, it says what is in again.
type fakeSpeakers struct {
	heard int
	again []asr.Turn
}

func (f *fakeSpeakers) Begin() error { return nil }
func (f *fakeSpeakers) End()         {}
func (f *fakeSpeakers) Feed(pcm []float32) ([]asr.Turn, float64, error) {
	f.heard += len(pcm)
	now := float64(f.heard) / audio.SampleRate
	turns := []asr.Turn{{StartSec: 0, EndSec: min(now, 2), Speaker: 1}}
	if now > 2 {
		turns = append(turns, asr.Turn{StartSec: 2, EndSec: now, Speaker: 2})
	}
	return turns, now, nil
}
func (f *fakeSpeakers) Turns(context.Context, []float32) ([]asr.Turn, error) { return f.again, nil }

func turn(start, end float64, speaker int) asr.Turn {
	return asr.Turn{StartSec: start, EndSec: end, Speaker: speaker}
}

func TestConversation(t *testing.T) {
	for _, tt := range []struct {
		name   string
		again  []asr.Turn
		meddle func(h *harness, second store.Segment) // What the user does meanwhile.
		want   string
	}{
		{"nothing to correct", []asr.Turn{turn(0, 2, 1), turn(2, 3, 2)}, nil, "1 2"},
		{"it was one person", []asr.Turn{turn(0, 3, 1)}, nil, "1 1"},
		{"but the user knows better", []asr.Turn{turn(0, 3, 1)}, func(h *harness, s store.Segment) {
			h.st.SetSpeakers(h.sessID, map[string]string{s.ID: "4"})
		}, "1 4"},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			h := start(t, func(p *Params) { p.Speakers = &fakeSpeakers{again: tt.again} })
			h.feed(true, 3000)

			h.mu.Lock()
			var drafts []string
			for _, e := range h.events {
				var d DraftEvent
				switch data := e.data.(type) {
				case DraftEvent:
					d = data
				case CommittedEvent:
					d = data.Draft
				}
				if d.Text == "" {
					continue
				}
				if d.Speaker == nil {
					t.Error("words without a speaker on screen")
				} else if n := len(drafts); n == 0 || drafts[n-1] != *d.Speaker {
					drafts = append(drafts, *d.Speaker)
				}
			}
			h.mu.Unlock()
			if fmt.Sprint(drafts) != "[1 2]" {
				t.Errorf("speakers on screen: %v", drafts)
			}

			if tt.meddle != nil {
				// The second line is saved when the recording stops. The user
				// can only change it after that, so do it from the event.
				h.onStop = func() {
					sess, _ := h.st.GetSession(h.sessID)
					tt.meddle(h, sess.Segments[len(sess.Segments)-1])
				}
			}
			h.rec.Stop()
			time.Sleep(200 * time.Millisecond) // The correction comes after Stop.
			sess, _ := h.st.GetSession(h.sessID)
			var got []string
			for _, s := range sess.Segments {
				got = append(got, *s.Speaker)
			}
			if len(got) != 2 || got[0]+" "+got[1] != tt.want {
				t.Errorf("speakers %v, want %s", got, tt.want)
			}
			if first := sess.Segments[0]; *first.EndSec < 1.6 || *first.EndSec > 2.4 {
				t.Errorf("the first line ends at %.2f, want 2", *first.EndSec)
			}
		})
	}
}
