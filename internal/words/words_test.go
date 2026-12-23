package words

import (
	"context"
	"slices"
	"testing"

	"github.com/joeypaak/sokgi/internal/asr"
)

func TestFix(t *testing.T) {
	c := NewCorrector([]Word{
		{"Docling", []string{"Dockling", "docking"}},
		{"Shawn", []string{"Sean"}},
		{"Sokgi", []string{"sock g", "Sock"}},
		{"헤파린", []string{"해파린", "해파"}},
		{"혈소판제제", []string{"혈소판재재", "혈소판"}},
		{"서울", []string{"서우"}},
		{"민수", []string{"민준"}},
		{"aPTT", []string{"APTT", "에이피티티"}},
		{"C++", []string{"C plus plus"}},
		{"A", []string{"B"}},
		{"B", []string{"C"}},
		{"凝固", []string{"凝古"}},
	})
	for in, want := range map[string]string{
		"":                                    "",
		"We use Dockling. dockling's DOCKING": "We use Docling. Docling's Docling",
		"Undocking and docking-station":       "Undocking and Docling-station",
		"Sean at the seance":                  "Shawn at the seance",
		"Sock G and sock, socks":              "Sokgi and Sokgi, socks",
		"Dockling으로 변환합니다":                    "Docling으로 변환합니다",
		"해파린을 투여하고 해파린투여":                     "헤파린을 투여하고 헤파린투여",
		"해파리가 있는 바다, 해파는 약":                   "해파리가 있는 바다, 헤파린은 약",
		"항해파린":                                "항해파린",
		"혈소판이 부족해서 혈소판을 줬다":                   "혈소판제제가 부족해서 혈소판제제를 줬다",
		"서우로 간다":                              "서울로 간다",
		"민준은 민준과 민준이 민준에게":                    "민수는 민수와 민수가 민수에게",
		"에이피티티는 정상, APTT는 연장":                 "aPTT는 정상, aPTT는 연장",
		"I like c plus plus.":                 "I like C++.",
		"B C":                                 "A B",
		"血液凝古検査":                              "血液凝固検査",
	} {
		if got := c.Fix(in); got != want {
			t.Errorf("Fix(%q)\n got %q\nwant %q", in, got, want)
		}
	}
	if got := (Corrector{}).Fix("same"); got != "same" {
		t.Error(got)
	}
	if got := NewCorrector([]Word{{"x", []string{"", "  "}}}).Fix("a  b"); got != "a  b" {
		t.Error(got)
	}
}

// fake answers differently with and without hints, and remembers the requests.
type fake struct {
	asr.Transcriber
	with, without string
	got           [][]string
}

func (f *fake) Transcribe(_ context.Context, _ []float32, req asr.Request) ([]asr.Chunk, error) {
	f.got = append(f.got, req.Words)
	text := f.with
	if len(req.Words) == 0 {
		text = f.without
	}
	if text == "" {
		return nil, nil
	}
	return []asr.Chunk{{Text: text}}, nil
}

func TestTranscriber(t *testing.T) {
	list := []Word{{Text: "Docling", HeardAs: []string{"Dockling"}}, {Text: "헤파린"}}
	for _, c := range []struct {
		name, with, without, want string
		list                      []Word
		runs                      int
	}{
		{"corrects", "I use Dockling.", "", "I use Docling.", list, 1},
		{"says one of the words", "Docling.", "", "Docling.", list, 1},
		{"echo in silence", "Docling, 헤파린.", "", "", list, 2},
		{"echo before speech", "Docling 헤파린 good morning", "Good morning, Dockling.", "Good morning, Docling.", list, 2},
		{"echo of the only word", "Docling", "", "", list[:1], 2},
		{"really said the only word", "Docling", "Dockling", "Docling", list[:1], 2},
		{"no words", "x", "Dockling", "Dockling", nil, 1},
	} {
		f := &fake{with: c.with, without: c.without}
		got, err := Transcriber{f, func() []Word { return c.list }}.Transcribe(context.Background(), nil, asr.Request{})
		text := ""
		for _, g := range got {
			text += g.Text
		}
		if err != nil || text != c.want || len(f.got) != c.runs {
			t.Errorf("%s: got %q %v after %d runs, want %q after %d", c.name, text, err, len(f.got), c.want, c.runs)
		}
		if !slices.Equal(f.got[0], Hints(c.list)) {
			t.Errorf("%s: hints %q", c.name, f.got[0])
		}
	}
}
