package segmenter

import (
	"context"
	"fmt"
	"strings"
	"testing"

	"github.com/joeypaak/sokgi/internal/asr"
)

// scripted is a fake speech model that behaves like a real one: it ends
// everything it hears with a period, unless it hears that the speaker goes on.
// The "audio" of word 3 is just the number 0.103, over and over. If someone says
// it quietly it is 0.00103, which the speech detector doesn't notice.
type scripted struct {
	words []string // A word ending in "." really ends a sentence.
	runs  int
	most  int // The longest audio it was given.
}

func (m *scripted) Load(string, string) error { return nil }

func (m *scripted) Transcribe(_ context.Context, pcm []float32, _ asr.Request) ([]asr.Chunk, error) {
	m.runs++
	m.most = max(m.most, len(pcm))
	var heard []string
	last := -1
	for _, v := range pcm {
		if v < 0.01 {
			v *= 100
		}
		if i := int(v*1000+0.5) - 100; v > 0 && i != last {
			heard = append(heard, m.words[i])
			last = i
		}
	}
	if len(heard) == 0 {
		return nil, nil
	}
	text := strings.TrimSuffix(strings.Join(heard, " "), ".") + "."
	return []asr.Chunk{{Text: text}}, nil
}

// say feeds a script to a Segmenter. Every word takes 0.5 s. A number in the
// script is a silence of that many seconds, and ~word is said quietly.
func say(t *testing.T, script string) (lines []asr.Chunk, s *Segmenter, m *scripted) {
	t.Helper()
	m = &scripted{}
	s = New(m, nil, asr.Request{}, 100)
	return sayMore(t, s, m, script), s, m
}

func sayMore(t *testing.T, s *Segmenter, m *scripted, script string) (lines []asr.Chunk) {
	t.Helper()
	for _, part := range strings.Fields(script) {
		var secs, level float64 = 0.5, 0
		if _, err := fmt.Sscanf(part, "%f", &secs); err != nil {
			level = 0.1 + float64(len(m.words))/1000
			word, quietly := strings.CutPrefix(part, "~")
			if quietly {
				level /= 100
			}
			m.words = append(m.words, word)
		}
		pcm := make([]float32, int(secs*second))
		for i := range pcm {
			pcm[i] = float32(level)
		}
		got, err := s.Push(context.Background(), pcm)
		if err != nil {
			t.Fatal(err)
		}
		lines = append(lines, got...)
	}
	return lines
}

func texts(lines []asr.Chunk) string {
	var out []string
	for _, l := range lines {
		out = append(out, l.Text)
	}
	return strings.Join(out, " | ")
}

func TestLinesEndWhereSentencesEnd(t *testing.T) {
	tests := []struct{ name, script, want string }{
		{"a pause to think", "The patient said that 1 the pain started 1 last night. 4", "The patient said that the pain started last night."},
		{"two sentences", "She slept well. 1 We gave her 1 some medicine. 4", "She slept well. | We gave her some medicine."},
		{"no pause between sentences", "She slept well. We gave her 1 some medicine. 4", "She slept well. We gave her some medicine."},
		{"a long silence", "Tomorrow morning 4 she has an operation. 4", "Tomorrow morning. | she has an operation."},
		{"three short sentences", "Good morning everyone. 1 Please sit down. 1 Open your books. 4", "Good morning everyone. | Please sit down. | Open your books."},
		{"Korean", "환자의 혈압을 1 다시 재고 1 기록했습니다. 1 그다음에 보호자에게 1 설명했습니다. 4", "환자의 혈압을 다시 재고 기록했습니다. | 그다음에 보호자에게 설명했습니다."},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lines, _, _ := say(t, tt.script)
			if got := texts(lines); got != tt.want {
				t.Errorf("\n got %s\nwant %s", got, tt.want)
			}
		})
	}
}

func TestLongLinesEndAtShortPauses(t *testing.T) {
	sentence := func(last string) string { return strings.Repeat("word ", 11) + last + " 0.4 " }
	lines, _, _ := say(t, sentence("one.")+sentence("two.")+sentence("three")+sentence("four.")+"4")
	var ends []string
	for _, l := range lines {
		words := strings.Fields(l.Text)
		ends = append(ends, words[len(words)-1])
	}
	// A pause of 0.4 s counts only from 10 s on, so "one." is not found. "three"
	// is not the end of a sentence.
	if got := strings.Join(ends, " "); got != "two. four." {
		t.Errorf("lines end with %s", got)
	}
}

func TestTimesOfLines(t *testing.T) {
	// 1 s of silence, 1.5 s of speech, 1 s of silence, 1 s of speech.
	lines, _, _ := say(t, "1 She slept well. 1 Then breakfast. 4")
	if len(lines) != 2 {
		t.Fatalf("got %s", texts(lines))
	}
	for i, want := range [][2]float64{{101, 102.5}, {103.5, 104.5}} {
		if got := [2]float64{lines[i].StartSec, lines[i].EndSec}; got != want {
			t.Errorf("line %d: got %v, want %v", i, got, want)
		}
	}
}

func TestOpenLineHidesTheGuessedPeriod(t *testing.T) {
	lines, s, _ := say(t, "The patient said that 1")
	text, start := s.Open()
	if len(lines) != 0 || text != "The patient said that" || start != 100 {
		t.Fatalf("got %q at %v, finished %q", text, start, texts(lines))
	}
	// Stopping the recording finishes it.
	lines, err := s.Finish(context.Background())
	if err != nil || texts(lines) != "The patient said that." {
		t.Fatalf("got %q, %v", texts(lines), err)
	}
}

func TestDraftFinishesAnEarlierSentence(t *testing.T) {
	_, s, _ := say(t, "She slept well. 1 We gave")
	if lines, _ := s.Draft(context.Background()); len(lines) != 0 {
		t.Fatalf("decided after only 1 s: %s", texts(lines))
	}
	_, s, _ = say(t, "She slept well. 1 We gave her")
	lines, _ := s.Draft(context.Background())
	if text, _ := s.Open(); texts(lines) != "She slept well." || text != "We gave her" {
		t.Fatalf("finished %q, open %q", texts(lines), text)
	}
}

func TestVeryLongSentences(t *testing.T) {
	word := func(n int) string { return strings.Repeat("word ", n) }
	tests := []struct {
		name, script string
		first        int // Words in the first line.
	}{
		{"cut at the last pause", word(40) + "1 " + word(40) + "4", 40},
		{"cut without any pause", word(80) + "4", 53},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lines, _, m := say(t, tt.script)
			total := 0
			for _, l := range lines {
				total += len(strings.Fields(l.Text))
			}
			first := lines[0].Text
			// 81: this audio has no gaps, so the word at the cut is heard twice.
			if n := len(strings.Fields(first)); total < 80 || total > 81 || n < tt.first-3 || n > tt.first+3 {
				t.Errorf("%d words in all, first line %d: %s", total, n, texts(lines))
			}
			if strings.HasSuffix(first, ".") {
				t.Errorf("a line that was cut must not look finished: %q", first)
			}
			if m.most > maxOpen+second {
				t.Errorf("gave the model %.1f s at once", float64(m.most)/second)
			}
		})
	}
}

func TestClicksAreIgnored(t *testing.T) {
	m := &scripted{words: []string{"click"}}
	s := New(m, nil, asr.Request{}, 0)
	click := make([]float32, second/10)
	for i := range click {
		click[i] = 0.1
	}
	_, _ = s.Push(context.Background(), click)
	lines, _ := s.Push(context.Background(), make([]float32, 5*second))
	if len(lines) != 0 || m.runs != 0 {
		t.Fatalf("got %q after %d runs", texts(lines), m.runs)
	}
}

func TestSentenceEnd(t *testing.T) {
	tests := []struct {
		before, whole string
		want          string // The finished part, or "" when the sentence goes on.
	}{
		{"The patient said that.", "The patient said that the pain started.", ""},
		{"after dinner last night.", "After dinner, last night. We gave her", "After dinner, last night."},
		{"그 다음에 뽕자에게.", "그다음에 보호자에게 검사 결과를", ""},
		{"만자의 열합을 재고 기록했습니다.", "환자의 혈압을 재고 기록했습니다. 그다음에", "환자의 혈압을 재고 기록했습니다."},
		{"체온은 98.", "체온은 98.6도였습니다.", ""},
		{"Is she awake?", "Is she awake? Yes.", "Is she awake?"},
		{"彼女は眠った。", "彼女は眠った。それから", "彼女は眠った。"},
		{"She slept well.", "She slept well.", ""}, // Nothing follows yet.
	}
	for _, tt := range tests {
		end, ok := sentenceEnd(tt.before, tt.whole)
		if got := tt.whole[:end]; ok != (tt.want != "") || ok && got != tt.want {
			t.Errorf("%q in %q: got %q, %v", tt.before, tt.whole, got, ok)
		}
	}
}

func TestBreakWhereTheSpeakerChanges(t *testing.T) {
	// Every word takes 0.5 s, and the audio begins at 100 s.
	tests := []struct {
		name, script string
		at           float64
		finished     string
		open         string
		startOpen    float64
	}{
		{"hardly a pause", "How are you today 0.1 I am fine", 102.2, "How are you today.", "I am fine", 102},
		{"at a pause", "How are you today 1 I am fine", 102.9, "How are you today.", "I am fine", 103},
		{"a sentence before it", "Hello there. 1 How are you today 1 I am fine", 105, "Hello there. | How are you today.", "I am fine", 105},
		{"a pause after it", "How are you 0.1 I am fine and 1 you are too", 101.4, "How are you.", "I am fine and you are too", 101.5},
		{"before the open line", "How are you", 99, "", "", 100},
		{"in the silence at the end", "How are you today 0.8", 102.4, "How are you today.", "", 0},
		{"a quiet answer", "How are you today 0.2 ~Fine ~thank 0.2", 102.4, "How are you today.", "Fine thank", 102.2},
		{"a quiet voice after silence", "How are you today. 4 ~Fine ~thank", 106.2, "How are you today.", "Fine thank", 106},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			lines, s, _ := say(t, tt.script)
			if _, err := s.Draft(context.Background()); err != nil {
				t.Fatal(err)
			}
			more, ok, err := s.Break(context.Background(), tt.at)
			if err != nil || !ok {
				t.Fatal(ok, err)
			}
			if got := texts(append(lines, more...)); got != tt.finished {
				t.Errorf("finished %q, want %q", got, tt.finished)
			}
			if tt.open == "" {
				return
			}
			if _, err := s.Draft(context.Background()); err != nil {
				t.Fatal(err)
			}
			text, start := s.Open()
			if text != tt.open || start < tt.startOpen-0.31 || start > tt.startOpen+0.31 {
				t.Errorf("open line %q at %.2f, want %q at %.2f", text, start, tt.open, tt.startOpen)
			}
		})
	}
	_, s, _ := say(t, "How are you")
	if _, ok, _ := s.Break(context.Background(), 101.4); ok {
		t.Error("Break should ask to wait when the change was only just heard")
	}
}

func TestTheSpeakerModelHearsQuietVoices(t *testing.T) {
	const script = "She slept well. 1 ~Thank ~you ~so ~much. 4 Good night. 4"
	turns := []asr.Turn{{StartSec: 100, EndSec: 101.5, Speaker: 1}, {StartSec: 102.5, EndSec: 104.5, Speaker: 2},
		{StartSec: 108.5, EndSec: 109.5, Speaker: 1}}
	const all = "She slept well. | Thank you so much. | Good night."

	lines, _, _ := say(t, script)
	if got := texts(lines); got != "She slept well. | Good night." {
		t.Errorf("only the speech detector: got %s", got)
	}

	m := &scripted{}
	s := New(m, nil, asr.Request{}, 100)
	s.Voices(turns)
	if got := texts(sayMore(t, s, m, script)); got != all {
		t.Errorf("in a file, where the speakers are known first: got %s", got)
	}

	// While recording, the speaker model is 0.7 s behind.
	m = &scripted{}
	s = New(m, nil, asr.Request{}, 100)
	var got []asr.Chunk
	for _, part := range strings.Fields(strings.ReplaceAll(script, "4", "0.5 0.5 0.5 0.5 0.5 0.5 0.5 0.5")) {
		var known []asr.Turn
		until := 100 + float64(s.heard)/second - 0.7
		for _, turn := range turns {
			if turn.StartSec < until {
				turn.EndSec = min(turn.EndSec, until)
				known = append(known, turn)
			}
		}
		s.Voices(known)
		got = append(got, sayMore(t, s, m, part)...)
	}
	if texts(got) != all {
		t.Errorf("while recording: got %s", texts(got))
	}
}
