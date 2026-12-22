// Package segmenter cuts speech into Segments, at the pauses where a sentence
// ends. Live recording and Import both use it.
//
// A speech model ends almost everything it hears with a period, also when the
// speaker only stopped to think. So a period at the very end means little. But
// if it is still there once the model has heard what comes next, the sentence
// really ended. That is the whole idea:
//
//	speech, pause            -> "The patient said that."       keep the line open
//	... more speech, pause   -> "The patient said that the pain started."
//	                            no period after "that": still the same line
//	... more speech, pause   -> "...the pain started. We gave her"
//	                            still a period: that Segment is finished
package segmenter

import (
	"context"
	"sort"
	"strings"

	"github.com/joeypaak/sokgi/internal/asr"
)

// All lengths are in samples; asr.SampleRate of them are one second.
const (
	second     = asr.SampleRate
	frame      = second / 10     // Speech or silence is decided for 0.1 s at a time.
	pause      = second * 7 / 10 // Silence that may be the end of a sentence.
	shortPause = second * 2 / 10 // The same, once a line is long.
	longPause  = second * 3      // Silence that finishes a line in any case.
	lead       = second * 3 / 10 // Kept from before speech, for soft first sounds.
	minSpeech  = second * 3 / 10 // Anything shorter is a click or a cough.
	minDraft   = second / 2      // Speech needed before the first Draft.
	enoughNext = second * 3 / 2  // Speech after a pause that is enough to judge it.
	longLine   = second * 10     // From here on, short pauses count too.
	maxOpen    = second * 30     // Models take about this much audio at once.
	minCut     = second * 10     // A line that has to be cut keeps at least this.
	near       = second * 3 / 10 // How exact the moment of a speaker change is.
	remember   = second * 2      // Silence that is kept, in case it was speech after all.
)

// Segmenter collects speech until it is sure where a sentence ended. It is not
// safe to use from several goroutines at once.
type Segmenter struct {
	engine asr.Transcriber
	vad    *asr.VAD
	req    asr.Request
	offset float64 // The time of the first sample, in seconds.

	voices []span // When someone speaks, according to the speaker model.

	heard int       // Samples received so far.
	rest  []float32 // Less than a frame, waiting for more.
	quiet []float32 // The silence before a line begins.

	// The open line. All positions below count from the start of open.
	open     []float32
	openAt   int  // Where open begins, counted from the first sample.
	speechAt int  // Where its first word begins, counted the same way.
	speaking bool // False during a pause.
	silence  int  // Samples since the last speech.
	dip      int  // The same, but only according to the speech detector.
	spoken   int  // Samples since the speaker went on after the last pause.
	pauses   []pausePoint
	text     string // What the model made of open the last time.
}

// span is a stretch of samples, counted from the first one.
type span struct{ from, to int }

// pausePoint is a pause inside the open line.
type pausePoint struct {
	from, to int    // Where the silence begins and ends.
	text     string // The open line up to here.
}

// New makes a Segmenter. offset is the time at which the audio begins.
func New(engine asr.Transcriber, vad *asr.VAD, req asr.Request, offset float64) *Segmenter {
	return &Segmenter{engine: engine, vad: vad, req: req, offset: offset}
}

// Push adds audio and returns the lines that are finished now.
func (s *Segmenter) Push(ctx context.Context, pcm []float32) ([]asr.Chunk, error) {
	s.rest = append(s.rest, pcm...)
	var lines []asr.Chunk
	for len(s.rest) >= frame {
		next := s.rest[:frame]
		s.rest = s.rest[frame:]
		more, err := s.step(ctx, next)
		lines = append(lines, more...)
		if err != nil {
			return lines, err
		}
	}
	return lines, nil
}

func (s *Segmenter) step(ctx context.Context, pcm []float32) ([]asr.Chunk, error) {
	detected := s.isSpeech(pcm)
	speech := detected || s.voiceAt(s.heard+len(pcm)/2)
	s.heard += len(pcm)
	switch {
	case len(s.open) > 0:
		if speech && !s.speaking { // The speaker goes on.
			s.speaking, s.spoken = true, 0
			// The last pause ends here, if it is the one we are in: after a
			// cough there is a silence that is not in the list.
			if n := len(s.pauses); n > 0 && s.pauses[n-1].from == len(s.open)-s.silence {
				s.pauses[n-1].to = len(s.open)
			}
		}
		s.open = append(s.open, pcm...)
	case speech: // A new line begins.
		s.open = append(append([]float32(nil), s.quiet[max(0, len(s.quiet)-lead):]...), pcm...)
		s.openAt = s.heard - len(s.open)
		s.speechAt = s.heard - len(pcm)
		s.speaking, s.spoken = true, 0
		s.quiet = nil
	default:
		s.quiet = append(s.quiet, pcm...)
		s.quiet = s.quiet[max(0, len(s.quiet)-remember):]
		return nil, nil
	}

	if speech {
		s.silence = 0
		s.spoken += len(pcm)
	} else {
		s.silence += len(pcm)
	}
	if s.dip += len(pcm); detected {
		s.dip = 0
	}
	switch {
	case s.speaking && s.silence >= pause:
		return s.paused(ctx, s.silence)
	// People who talk fast hardly stop between sentences, so a long line looks
	// closer. The speaker model doesn't notice pauses that are this short.
	case s.speaking && len(s.open) >= longLine && (s.silence >= shortPause || s.dip == shortPause):
		return s.paused(ctx, s.dip)
	case !s.speaking && s.silence >= longPause:
		return s.Finish(ctx)
	case s.speaking && len(s.open) >= maxOpen:
		return s.cut(ctx)
	}
	return nil, nil
}

func (s *Segmenter) isSpeech(pcm []float32) bool {
	if s.vad != nil {
		return s.vad.IsSpeech(pcm)
	}
	return asr.RMS(pcm) >= 0.012
}

// paused runs when the speaker has stopped for a moment.
func (s *Segmenter) paused(ctx context.Context, silence int) ([]asr.Chunk, error) {
	s.speaking = false
	if s.spoken < minSpeech {
		if len(s.pauses) == 0 {
			quiet := s.open[max(0, len(s.open)-remember):]
			s.reset()
			s.quiet = quiet
		}
		return nil, nil
	}
	if err := s.transcribe(ctx); err != nil {
		return nil, err
	}
	lines := s.settle(len(s.pauses))
	if s.text == "" && len(s.pauses) == 0 {
		s.reset() // Speech for the detector, but not for the model.
		return lines, nil
	}
	from := len(s.open) - silence
	s.pauses = append(s.pauses, pausePoint{from: from, to: len(s.open), text: s.text})
	return lines, nil
}

// Voices tells when someone speaks, according to the speaker model. The speech
// detector often misses quiet voices, so two ears are better than one. While
// recording, the speaker model is a little late. Then this corrects what the
// Segmenter took for silence.
func (s *Segmenter) Voices(turns []asr.Turn) {
	s.voices = s.voices[:0]
	for _, t := range turns {
		v := span{int((t.StartSec - s.offset) * second), int((t.EndSec - s.offset) * second)}
		// Join Turns that overlap: here it doesn't matter who speaks.
		if n := len(s.voices); n > 0 && v.from <= s.voices[n-1].to {
			s.voices[n-1].to = max(s.voices[n-1].to, v.to)
		} else {
			s.voices = append(s.voices, v)
		}
	}

	// The last voice that has been heard.
	i := sort.Search(len(s.voices), func(i int) bool { return s.voices[i].from >= s.heard }) - 1
	if i < 0 {
		return
	}
	v := span{s.voices[i].from, min(s.voices[i].to, s.heard)}
	if len(s.open) == 0 {
		start := max(v.from, s.heard-len(s.quiet))
		if v.to-start >= minSpeech {
			s.begin(s.quiet[max(0, len(s.quiet)-(s.heard-start)-near):], start)
			s.silence = s.heard - v.to
		}
		return
	}
	if v.to <= s.heard-s.silence+near {
		return // That is what the speech detector said too.
	}
	s.silence = s.heard - v.to
	if s.speaking {
		return
	}
	s.speaking, s.spoken = true, minSpeech
	if n := len(s.pauses); n > 0 {
		if start := v.from - s.openAt; start > s.pauses[n-1].from+near {
			s.pauses[n-1].to = start // It was a pause, but a shorter one.
		} else {
			s.pauses = s.pauses[:n-1] // It wasn't a pause.
		}
	}
}

func (s *Segmenter) voiceAt(sample int) bool {
	i := sort.Search(len(s.voices), func(i int) bool { return s.voices[i].to > sample })
	return i < len(s.voices) && s.voices[i].from <= sample
}

// Draft transcribes the open line while someone is speaking. That can also
// show that an earlier sentence is finished.
func (s *Segmenter) Draft(ctx context.Context) ([]asr.Chunk, error) {
	if !s.speaking || len(s.open) < minDraft {
		return nil, nil
	}
	if err := s.transcribe(ctx); err != nil {
		return nil, err
	}
	n := len(s.pauses)
	if n > 0 && s.spoken < enoughNext {
		n-- // Too early to judge the last pause.
	}
	return s.settle(n), nil
}

// Finish ends the open line, whether its sentence is complete or not.
func (s *Segmenter) Finish(ctx context.Context) ([]asr.Chunk, error) {
	if len(s.open) == 0 {
		return nil, nil
	}
	var lines []asr.Chunk
	if s.speaking { // Stopped in the middle of speech.
		if len(s.pauses) == 0 && s.spoken < minSpeech {
			s.reset()
			return nil, nil
		}
		if err := s.transcribe(ctx); err != nil {
			return nil, err
		}
		lines = s.settle(len(s.pauses))
	}
	if s.text != "" {
		lines = append(lines, s.line(len(s.open)-s.silence, s.text))
	}
	s.reset()
	return lines, nil
}

// Break ends the open line at a moment where someone else begins to speak, so
// that no line has two speakers. What came after that moment stays open. It
// returns false when it is too early: then call it again with more audio.
//
// The speech detector often misses a quiet voice. But a speaker change means
// that someone does speak, so from there on the line is open in any case.
func (s *Segmenter) Break(ctx context.Context, sec float64) (lines []asr.Chunk, ok bool, err error) {
	at := int((sec - s.offset) * second)
	if at+near > s.heard {
		return nil, false, nil
	}
	if len(s.open) == 0 {
		if at >= s.heard-len(s.quiet) { // Otherwise it was in a line that is finished.
			s.begin(s.quiet[max(0, len(s.quiet)-(s.heard-at)-near):], at)
		}
		return nil, true, nil
	}
	at -= s.openAt
	if at < minSpeech {
		s.spoken = max(s.spoken, minSpeech)
		return nil, true, nil
	}

	// Where the first part ends, where the rest starts, and where its first
	// word is. before counts the pauses in the first part, head is its text.
	from, to, next, before, head := at, at, at, 0, ""
	silent := s.silence > 0 && at+near >= len(s.open)-s.silence
	if silent { // The first speaker is done. The next one is only beginning.
		from = len(s.open) - s.silence
		to, next, before = max(from, at-near), max(from, at), len(s.pauses)
	} else {
		// People mostly take turns at a pause. If there is one, it is more exact.
		for i, p := range s.pauses {
			if p.from-near <= at && at <= p.to+near {
				from, to, next, before, head = p.from, max(p.from, p.to-lead), p.to, i+1, p.text
				break
			}
			if p.to <= at {
				before = i + 1
			}
		}
		if from == at { // No pause. Take the quietest moment close by.
			low, high := max(0, at-near), min(len(s.open), at+near)
			from = quietest(s.open[:high], low)
			to, next = from, from
		}
	}
	cough := silent && before == 0 && s.spoken < minSpeech
	if head == "" && !cough {
		if head, err = s.textOf(ctx, s.open[:to]); err != nil {
			return nil, true, err
		}
	}
	if head == "" { // No words so far, so the line belongs to the next speaker.
		s.spoken = max(s.spoken, minSpeech)
		return nil, true, nil
	}

	// Finish the first part like a recording that ends here. The pauses after
	// it belong to the rest, and get their text from the rest alone.
	rest, tail := s.pauses[before:], s.text
	inside := s.openAt // Finishing earlier sentences moves openAt forward.
	s.pauses, s.text = s.pauses[:before:before], head
	if before > 0 && s.pauses[before-1].from == from {
		s.pauses = s.pauses[:before-1]
	}
	lines = s.settle(len(s.pauses))
	moved := s.openAt - inside
	if s.text != "" {
		lines = append(lines, s.line(from-moved, s.text))
	}
	if silent {
		s.begin(s.open[to-moved:], s.openAt+next-moved)
		return lines, true, nil
	}
	s.drop(to-moved, next-moved, len(s.pauses), "")
	s.pauses = nil
	for _, p := range rest {
		text, err := s.textOf(ctx, s.open[:p.from-to])
		if err != nil {
			return lines, true, err
		}
		s.pauses = append(s.pauses, pausePoint{from: p.from - to, to: p.to - to, text: text})
	}
	if s.text = ""; tail != "" {
		err = s.transcribe(ctx)
	}
	return lines, true, err
}

// begin opens a line with audio in which someone speaks, even if the speech
// detector didn't notice. speechAt is where the first word begins.
func (s *Segmenter) begin(pcm []float32, speechAt int) {
	s.reset()
	s.open = append([]float32(nil), pcm...)
	s.openAt, s.speechAt = s.heard-len(pcm), speechAt
	s.speaking, s.spoken = true, minSpeech
	s.quiet = nil
}

// Open returns the text of the open line so far and when it began. Its last
// period is left out, because that is only a guess.
func (s *Segmenter) Open() (text string, startSec float64) {
	if len(s.open) == 0 {
		return "", s.seconds(s.heard)
	}
	return withoutPeriod(s.text), s.seconds(s.speechAt)
}

// Speaking reports whether someone is speaking right now.
func (s *Segmenter) Speaking() bool { return s.speaking }

func (s *Segmenter) transcribe(ctx context.Context) error {
	text, err := s.textOf(ctx, s.open)
	if err == nil {
		s.text = text
	}
	return err
}

func (s *Segmenter) textOf(ctx context.Context, pcm []float32) (string, error) {
	chunks, err := s.engine.Transcribe(ctx, pcm, s.req)
	if err != nil {
		return "", err
	}
	parts := make([]string, 0, len(chunks))
	for _, c := range chunks {
		parts = append(parts, c.Text)
	}
	return strings.TrimSpace(strings.Join(parts, " ")), nil
}

// settle looks at the first n pauses again, now that more was said after them.
// Where a sentence really ended, it finishes the line.
func (s *Segmenter) settle(n int) []asr.Chunk {
	var lines []asr.Chunk
	for i := 0; i < n; {
		p := s.pauses[i]
		end, ok := sentenceEnd(p.text, s.text)
		if !ok || p.text == "" {
			i++
			continue
		}
		lines = append(lines, s.line(p.from, s.text[:end]))
		s.drop(max(p.from, p.to-lead), p.to, i+1, p.text)
		s.text = strings.TrimSpace(s.text[end:])
		n -= i + 1
		i = 0
	}
	return lines
}

// cut shortens an open line that has become too long for the model.
func (s *Segmenter) cut(ctx context.Context) ([]asr.Chunk, error) {
	if err := s.transcribe(ctx); err != nil {
		return nil, err
	}
	if lines := s.settle(len(s.pauses)); len(lines) > 0 {
		return lines, nil
	}

	// At the last pause, or else at the quietest moment near the end.
	from, to, next, pauses, head := 0, 0, 0, len(s.pauses), ""
	if pauses > 0 && s.pauses[pauses-1].from >= minCut {
		p := s.pauses[pauses-1]
		from, to, next, head = p.from, max(p.from, p.to-lead), p.to, p.text
	} else {
		from = quietest(s.open, len(s.open)-5*second)
		to, next = from, from
		var err error
		if head, err = s.textOf(ctx, s.open[:from]); err != nil {
			return nil, err
		}
	}
	rest := after(head, s.text)
	if end, ok := sentenceEnd(head, s.text); ok {
		head = s.text[:end]
	} else {
		head = withoutPeriod(head) // The sentence goes on in the next line.
	}
	line := s.line(from, head)
	s.drop(to, next, pauses, head)
	s.text = rest
	if line.Text == "" {
		return nil, nil
	}
	return []asr.Chunk{line}, nil
}

// quietest finds the quietest tenth of a second in pcm after position from,
// and returns its middle.
func quietest(pcm []float32, from int) int {
	best, bestLevel := from, float32(2)
	for i := from; i+frame <= len(pcm); i += frame / 4 {
		if level := asr.RMS(pcm[i : i+frame]); level < bestLevel {
			best, bestLevel = i, level
		}
	}
	return best + frame/2
}

// line makes a finished line from the start of open up to position to.
func (s *Segmenter) line(to int, text string) asr.Chunk {
	start := s.seconds(s.speechAt)
	return asr.Chunk{StartSec: start, EndSec: max(start, s.seconds(s.openAt+to)), Text: strings.TrimSpace(text)}
}

// drop removes the audio before position to from the open line, along with its
// first pauses and their text. next is where the speech after it begins.
func (s *Segmenter) drop(to, next, pauses int, text string) {
	s.open = append([]float32(nil), s.open[to:]...) // A copy, so the old audio is freed.
	s.speechAt = s.openAt + next
	s.openAt += to
	kept := append([]pausePoint(nil), s.pauses[pauses:]...)
	for i := range kept {
		kept[i].from -= to
		kept[i].to -= to
		kept[i].text = after(text, kept[i].text)
	}
	s.pauses = kept
}

func (s *Segmenter) reset() {
	s.open, s.pauses, s.text = nil, nil, ""
	s.speaking, s.silence, s.dip, s.spoken = false, 0, 0, 0
}

func (s *Segmenter) seconds(samples int) float64 {
	return s.offset + float64(samples)/second
}
