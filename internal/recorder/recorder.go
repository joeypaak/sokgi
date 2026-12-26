// Package recorder runs live transcription: it listens to audio sources,
// shows a Live draft while someone speaks, and commits Segments when their
// sentence is finished. Package segmenter decides when that is.
//
// The shape of a recording, as a timeline:
//
//	speech ──► every ~0.9 s: transcribe the open line ──► "transcript-draft"
//	a sentence turns out to be finished ──► save ──► "transcript-committed"
//	stop ──► commit what is left ──► save the audio file ──► "recording-stopped"
package recorder

import (
	"context"
	"errors"
	"fmt"
	"log"
	"path/filepath"
	"strconv"
	"sync"
	"time"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/segmenter"
	"github.com/joeypaak/sokgi/internal/speakers"
	"github.com/joeypaak/sokgi/internal/store"
)

// Event names, as the frontend listens for them.
const (
	EventDraft     = "transcript-draft"
	EventCommitted = "transcript-committed"
	EventLevel     = "recording-level"
	EventStopped   = "recording-stopped"
	EventError     = "recording-error"
	EventSpeakers  = "speakers-corrected"
)

// DraftEvent carries the Live draft. Empty Text clears it.
type DraftEvent struct {
	SessionID    string  `json:"sessionId"`
	TimestampSec float64 `json:"timestampSec"`
	Text         string  `json:"text"`
	Speaker      *string `json:"speaker"` // nil when not known (yet).
}

// CommittedEvent carries Segments that were just saved, and the Live draft
// that is left. One event for both, so the screen changes only once.
type CommittedEvent struct {
	SessionID   string          `json:"sessionId"`
	Segments    []store.Segment `json:"segments"`
	DurationSec float64         `json:"durationSec"`
	Draft       DraftEvent      `json:"draft"`
}

// LevelEvent reports input loudness (0..1) about every 85 ms, plus a few
// recent loudness values so the UI can draw a waveform.
type LevelEvent struct {
	SessionID  string    `json:"sessionId"`
	Level      float32   `json:"level"`
	Peaks      []float32 `json:"peaks"`
	ElapsedSec float64   `json:"elapsedSec"`
}

// ErrorEvent identifies the part that failed. A completed audio file can
// still be recovered by hand if the database could not link it.
type ErrorEvent struct {
	SessionID string `json:"sessionId"`
	Kind      string `json:"kind"`
	Path      string `json:"path,omitempty"`
}

// StoppedEvent is always the last event of a recording.
type StoppedEvent struct {
	SessionID   string  `json:"sessionId"`
	AudioPath   *string `json:"audioPath"`
	AudioFormat *string `json:"audioFormat"`
	DurationSec float64 `json:"durationSec"`
}

// SpeakersEvent comes shortly after a recording, once the speaker model has
// listened to all of it again. Speakers goes from Segment id to speaker, for
// the Segments of which the speaker was wrong.
type SpeakersEvent struct {
	SessionID string            `json:"sessionId"`
	Speakers  map[string]string `json:"speakers"`
}

// Status answers "is anything recording?"
type Status struct {
	IsRecording bool    `json:"isRecording"`
	SessionID   *string `json:"sessionId"`
	ElapsedSec  float64 `json:"elapsedSec"`
}

// Source is somewhere audio comes from: a microphone, system audio, or a
// fake in tests. Start begins sending 16 kHz mono chunks to out.
type Source interface {
	Start(out chan<- []float32) error
	Stop()
}

// Store is the part of store.Store the recorder uses. Declaring it here
// ("accept interfaces") keeps the recorder easy to test.
type Store interface {
	AppendSegments(sessionID string, segs []store.Segment, durationSec float64) error
	SetAudio(id string, path, format *string, durationSec float64) error
	SetSpeakers(sessionID string, speakers map[string]string) error
	GetSession(id string) (store.Session, error)
}

// Params describe one recording.
type Params struct {
	SessionID       string
	Sources         []Source
	Engine          asr.Transcriber
	VAD             *asr.VAD
	Req             asr.Request
	Format          audio.Format
	AudioDir        string
	ExistingAudio   string  // Audio already saved for this Session, to continue it.
	InitialDuration float64 // Seconds already recorded in this Session.

	// Speakers tells voices apart. nil means: don't recognize speakers.
	Speakers speakers.Model
	// Earlier are the lines this Session already has, with their speakers.
	Earlier []speakers.Line
}

// Tunables, named so the timeline above can be read in code.
const (
	tick       = 40 * time.Millisecond
	levelEvery = 85 * time.Millisecond
	draftEvery = 900 * time.Millisecond
	hearWho    = 1.5 // Seconds to wait for the speaker before showing words.
)

// Recorder runs at most one recording at a time.
type Recorder struct {
	store Store
	emit  func(name string, data any)

	mu     sync.Mutex
	active *recording
	check  *soundCheck
}

type recording struct {
	sessionID string
	started   time.Time
	initial   float64
	sources   []Source
	stop      context.CancelFunc
	stopOnce  sync.Once
	done      chan struct{}
}

// New makes a Recorder that saves to s and reports events through emit.
func New(s Store, emit func(name string, data any)) *Recorder {
	return &Recorder{store: s, emit: emit}
}

// Status reports the current recording.
func (r *Recorder) Status() Status {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.active == nil {
		return Status{}
	}
	id := r.active.sessionID
	return Status{IsRecording: true, SessionID: &id,
		ElapsedSec: r.active.initial + time.Since(r.active.started).Seconds()}
}

// Start begins recording. It fails if a recording is already running.
func (r *Recorder) Start(p Params) (Status, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.active != nil {
		return Status{}, errors.New("a recording is already running; stop it first")
	}
	if len(p.Sources) == 0 {
		return Status{}, errors.New("no audio source")
	}
	// Never start capturing if we would have to discard the earlier audio.
	stream := audio.NewStream(p.AudioDir, p.Format)
	var earlier []float32
	if p.ExistingAudio != "" {
		samples := 0
		err := audio.Decode(p.ExistingAudio, func(chunk []float32) error {
			samples += len(chunk)
			if p.Speakers != nil {
				earlier = append(earlier, chunk...)
			}
			return stream.Write(chunk)
		})
		if err == nil && samples == 0 {
			err = errors.New("empty audio")
		}
		if err != nil {
			stream.Close()
			return Status{}, fmt.Errorf("cannot read previous recording: %w", err)
		}
	}
	r.stopCheck()

	// One channel per source, so "Both" can be mixed sample by sample.
	// The buffer lets a source hand over audio even if the worker is busy
	// transcribing for a moment.
	inputs := make([]chan []float32, len(p.Sources))
	for i := range inputs {
		inputs[i] = make(chan []float32, 512)
	}
	if err := startSources(p.Sources, inputs); err != nil {
		stream.Close()
		return Status{}, err
	}

	ctx, cancel := context.WithCancel(context.Background())
	rec := &recording{sessionID: p.SessionID, started: time.Now(), initial: p.InitialDuration,
		sources: p.Sources, stop: cancel, done: make(chan struct{})}
	r.active = rec

	// `go` starts the worker as a goroutine: a function that runs at the
	// same time as the rest of the program. It closes rec.done when it ends.
	w := &worker{r: r, p: p, inputs: inputs, stream: stream, full: earlier, draftEvery: draftEvery,
		lines: segmenter.New(p.Engine, p.VAD, p.Req, p.InitialDuration)}
	go func() {
		defer close(rec.done)
		defer stream.Close()
		w.run(ctx)
	}()
	go func() {
		<-rec.done
		w.correctSpeakers()
	}()

	id := p.SessionID
	return Status{IsRecording: true, SessionID: &id, ElapsedSec: p.InitialDuration}, nil
}

// startSources starts each source with its own input. If one fails, it stops
// those that are already running, so either all of them listen or none.
func startSources(sources []Source, inputs []chan []float32) error {
	for i, src := range sources {
		if err := src.Start(inputs[i]); err != nil {
			for _, started := range sources[:i] {
				started.Stop()
			}
			return fmt.Errorf("start audio: %w", err)
		}
	}
	return nil
}

// Stop ends the recording and waits until its audio is saved. It returns
// the Session id, or "" if nothing was recording.
func (r *Recorder) Stop() string {
	r.mu.Lock()
	rec := r.active
	r.mu.Unlock()
	if rec == nil {
		return ""
	}
	// A second Stop waits for the same save. A new Start must not read
	// the old file while the worker is still replacing it.
	rec.stopOnce.Do(func() {
		for _, s := range rec.sources {
			s.Stop()
		}
		rec.stop()
		<-rec.done
		r.mu.Lock()
		r.active = nil
		r.mu.Unlock()
	})
	return rec.sessionID
}

// worker holds the state of one running recording.
type worker struct {
	r      *Recorder
	p      Params
	inputs []chan []float32

	lines      *segmenter.Segmenter
	stream     *audio.Stream
	full       []float32  // Only the offline speaker correction needs the entire recording.
	newSamples int        // Samples recorded in this run.
	shown      DraftEvent // The Live draft on screen.
	lastDraft  time.Time
	draftEvery time.Duration // Longer than the constant when the model is slow.
	lastLevel  time.Time
	peaks      []float32

	voices   *speakers.Live  // nil when speakers are not recognized.
	saved    []store.Segment // The Segments of this run.
	pending  []store.Segment // Retry a failed transaction with the next lines or at Stop.
	reported map[string]bool
}

// now is the Session time in seconds: what was recorded before plus this run.
func (w *worker) now() float64 {
	return w.p.InitialDuration + float64(w.newSamples)/audio.SampleRate
}

func (w *worker) run(ctx context.Context) {
	if w.p.Speakers != nil {
		w.voices = speakers.Listen(w.p.Speakers, w.full, w.p.Earlier, w.p.InitialDuration)
	}
	ticker := time.NewTicker(tick)
	defer ticker.Stop()
	for {
		// select waits for whichever happens first: stop, or the next tick.
		select {
		case <-ctx.Done():
			w.process(w.drain()) // Audio that arrived just before stop.
			w.finish()
			return
		case <-ticker.C:
			w.process(w.drain())
		}
	}
}

// drain takes everything waiting in the input channels and mixes it.
func (w *worker) drain() []float32 {
	var mixed []float32
	for _, in := range w.inputs {
		var got []float32
		for done := false; !done; {
			select {
			case chunk := <-in:
				got = append(got, chunk...)
			default: // Nothing more waiting right now.
				done = true
			}
		}
		mixed = audio.Mix(mixed, got)
	}
	return mixed
}

func (w *worker) process(chunk []float32) {
	if len(chunk) == 0 {
		return
	}
	if err := w.stream.Write(chunk); err != nil {
		w.report("audio", err, "")
	}
	if w.voices != nil {
		w.full = append(w.full, chunk...)
	}
	w.newSamples += len(chunk)
	now := w.now()

	level := loudness(chunk)
	w.peaks = append(w.peaks, level)
	if time.Since(w.lastLevel) >= levelEvery {
		w.lastLevel = time.Now()
		w.r.emit(EventLevel, LevelEvent{SessionID: w.p.SessionID, Level: level, Peaks: w.peaks, ElapsedSec: now})
		w.peaks = nil
	}

	// Speakers first, so that a new voice ends the line before it is finished.
	if w.voices != nil {
		// A recording is still useful without speakers, so an error only turns
		// them off.
		if err := w.voices.Feed(chunk); err != nil {
			w.voices.Close()
			w.voices = nil
			w.full, w.saved = nil, nil
		} else {
			w.lines.Voices(w.voices.Turns())
			w.endLines()
		}
	}
	w.commit(w.lines.Push(context.Background(), chunk))
	if w.lines.Speaking() && time.Since(w.lastDraft) >= w.draftEvery {
		started := time.Now()
		finished, err := w.lines.Draft(context.Background())
		// A slow model gets pauses, so it doesn't fall behind the speaker.
		w.draftEvery = max(draftEvery, time.Since(started)*2)
		w.lastDraft = started
		w.commit(finished, err)
	}
	w.showDraft()
}

// endLines ends the open line where someone else began to speak.
func (w *worker) endLines() {
	for w.voices != nil {
		at, ok := w.voices.NextChange()
		if !ok {
			return
		}
		finished, ok, err := w.lines.Break(context.Background(), at)
		w.commit(finished, err)
		if !ok {
			return // Heard only just now. Try again with the next audio.
		}
		w.voices.ChangeHandled(at)
	}
}

// speaker returns who spoke between two moments, or nil if that is not known.
func (w *worker) speaker(startSec, endSec float64) *string {
	if w.voices == nil {
		return nil
	}
	return speakers.Label(speakers.At(w.voices.Turns(), startSec, endSec))
}

// draft is what the Live draft should be now.
func (w *worker) draft() DraftEvent {
	text, at := w.lines.Open()
	d := DraftEvent{SessionID: w.p.SessionID, TimestampSec: at, Text: text, Speaker: w.speaker(at, w.now())}
	if w.voices != nil && d.Speaker == nil && w.now()-at < hearWho {
		// Wait with the first words until it is clear who says them. Otherwise
		// they would show under the wrong name first, and then jump.
		d.Text = ""
	}
	return d
}

func (w *worker) showDraft() {
	d := w.draft()
	if d.Text != w.shown.Text || speakers.Number(d.Speaker) != speakers.Number(w.shown.Speaker) && d.Text != "" {
		w.shown = d
		w.r.emit(EventDraft, d)
	}
}

// Report a persistent problem once, even if it affects every draft.
func (w *worker) report(kind string, err error, path string) {
	if w.reported[kind] {
		return
	}
	if w.reported == nil {
		w.reported = make(map[string]bool)
	}
	w.reported[kind] = true
	log.Printf("recording %s: %s: %v", w.p.SessionID, kind, err)
	w.r.emit(EventError, ErrorEvent{SessionID: w.p.SessionID, Kind: kind, Path: path})
}

// A transcription error may still leave some finished lines to save.
func (w *worker) commit(lines []asr.Chunk, err error) {
	if err != nil {
		w.report("transcribe", err, "")
	}
	if len(lines) == 0 {
		return
	}
	for _, l := range lines {
		w.pending = append(w.pending, store.Segment{ID: store.NewID(), TimestampSec: l.StartSec, EndSec: &l.EndSec,
			Speaker: w.speaker(l.StartSec, l.EndSec), Text: l.Text})
	}
	w.flush()
}

func (w *worker) flush() {
	if len(w.pending) == 0 {
		return
	}
	segs := w.pending
	now := w.now()
	if err := w.r.store.AppendSegments(w.p.SessionID, segs, now); err != nil {
		w.report("transcript", err, "")
		return
	}
	w.pending = nil
	if w.voices != nil {
		w.saved = append(w.saved, segs...)
	}
	d := w.draft()
	w.shown = d
	w.r.emit(EventCommitted, CommittedEvent{SessionID: w.p.SessionID, Segments: segs, DurationSec: now, Draft: d})
}

func (w *worker) finish() {
	total := w.now()
	w.commit(w.lines.Finish(context.Background()))
	w.flush()
	if len(w.pending) > 0 {
		w.report("unsaved", errors.New("transcript still pending at stop"), "")
	}
	w.showDraft()
	ev := StoppedEvent{SessionID: w.p.SessionID, DurationSec: total}
	if w.newSamples > 0 {
		format := string(w.p.Format)
		dest := filepath.Join(w.p.AudioDir, w.p.SessionID+"."+format)
		if err := w.stream.Save(dest); err != nil {
			w.report("audio", err, "")
		} else if err := w.r.store.SetAudio(w.p.SessionID, &dest, &format, total); err != nil {
			w.report("link", err, dest)
		} else {
			ev.AudioPath, ev.AudioFormat = &dest, &format
		}
	}
	w.r.emit(EventStopped, ev)
	if w.voices != nil {
		w.voices.Close()
	}
}

// correctSpeakers listens to the whole recording once more. While recording,
// the model has to decide within a second who is speaking. Now it can hear
// everything, and is more often right.
func (w *worker) correctSpeakers() {
	if w.voices == nil || len(w.saved) == 0 {
		return
	}
	turns, err := w.p.Speakers.Turns(context.Background(), w.full)
	if err != nil {
		return // The speakers from the recording stay.
	}
	sess, err := w.r.store.GetSession(w.p.SessionID)
	if err != nil {
		return
	}
	current := map[string]int{} // Who is behind each Segment now.
	for _, s := range sess.Segments {
		current[s.ID] = speakers.Number(s.Speaker)
	}
	byHand := map[string]bool{} // Segments of which the user changed the speaker.
	for _, s := range w.saved {
		if current[s.ID] != speakers.Number(s.Speaker) {
			byHand[s.ID] = true
		}
	}
	// Speakers from before keep their number, and so do those with a name. The
	// others are counted again, unless the user has already sorted them.
	known := append([]speakers.Line(nil), w.p.Earlier...)
	for _, s := range w.saved {
		who := current[s.ID]
		if who != 0 && (len(byHand) > 0 || sess.SpeakerNames[strconv.Itoa(who)] != "") {
			known = append(known, speakers.Line{StartSec: s.TimestampSec, EndSec: *s.EndSec, Speaker: who})
		}
	}
	turns = speakers.Match(turns, known)
	wrong := map[string]string{}
	for _, s := range w.saved {
		who := speakers.At(turns, s.TimestampSec, *s.EndSec)
		if who != 0 && who != current[s.ID] && !byHand[s.ID] {
			wrong[s.ID] = *speakers.Label(who)
		}
	}
	if len(wrong) == 0 {
		return
	}
	if err := w.r.store.SetSpeakers(w.p.SessionID, wrong); err == nil {
		w.r.emit(EventSpeakers, SpeakersEvent{SessionID: w.p.SessionID, Speakers: wrong})
	}
}
