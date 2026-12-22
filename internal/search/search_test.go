package search

import (
	"fmt"
	"strings"
	"testing"
	"time"
)

var sessions = NewIndex([]Item{
	{ID: "pharma", Title: "Pharmacology lecture", Lines: []string{"The nurse sits and then takes notes during the long shift.", "Open the settings of the pump before you give insulin.", "She told nurses the strange alarm settings in the end."}},
	{ID: "korean", Title: "간호학 회의록", Lines: []string{"다음 주 실습 일정을 정했습니다.", "녹차와 음료를 준비합니다.", "50% off"}},
	{ID: "titled", Title: "Settings meeting", Lines: []string{"Nothing here."}},
	{ID: "empty", Title: "New session"},
})

func ids(hits []Hit) string {
	var all []string
	for _, h := range hits {
		all = append(all, h.ID)
	}
	return strings.Join(all, " ")
}

func TestFind(t *testing.T) {
	for query, want := range map[string]string{
		"Settings":          "titled pharma", // The title counts more. Case is ignored.
		"stngs":             "titled pharma", // Letters may be left out.
		"pump settings":     "pharma",        // Every word has to be there, in any order.
		"insulin nurse":     "pharma",        // Also in different lines.
		"pharma insulin":    "pharma",        // Also one in the title.
		"실습 일정":             "korean",
		"회의":                "korean", // The middle of a word.
		"간학":                "korean", // Two syllables of a word are enough,
		"실일":                "",       // but in a line not from two words.
		"녹음":                "",
		"ph":                "pharma",
		"py":                "", // Two English letters have to be together.
		"50%":               "korean",
		"plec":              "pharma", // Letters from two words of a title...
		"tnts":              "",       // ...but not of a line: "then takes notes".
		"strng alrm":        "pharma", // One word has them, though others do too.
		"xylophone":         "",
		"settings elephant": "",
		"  ":                "",
	} {
		if got := ids(sessions.Find(query)); got != want {
			t.Errorf("%q found %q, want %q", query, got, want)
		}
	}
}

// marked shows a text with its marks as capital letters.
func marked(text string, marks []int) string {
	r := []rune(text)
	for _, i := range marks {
		r[i] = []rune(strings.ToUpper(string(r[i])))[0]
	}
	return string(r)
}

func TestMarks(t *testing.T) {
	hit := sessions.Find("stngs")[1]
	if got := marked(hit.Snippet, hit.SnippetMarks); got != "Open the SeTtiNGS of the pump before you give insulin." {
		t.Error(got)
	}
	// A match far to the right: the start of the line is cut off.
	hit = sessions.Find("insulin")[0]
	if got := marked(hit.Snippet, hit.SnippetMarks); got != "…re you give INSULIN." {
		t.Error(got)
	}
	hit = sessions.Find("회의")[0]
	if hit.Title != "간호학 회의록" || fmt.Sprint(hit.TitleMarks) != "[4 5]" || hit.Snippet != "다음 주 실습 일정을 정했습니다." || len(hit.SnippetMarks) != 0 {
		t.Errorf("%+v", hit)
	}
}

// 100 hours of transcripts. This once took the app seconds for each letter.
func TestFindIsFast(t *testing.T) {
	var items []Item
	for i := range 100 {
		item := Item{ID: fmt.Sprint(i), Title: fmt.Sprint("Lecture ", i)}
		for k := range 720 {
			item.Lines = append(item.Lines, fmt.Sprintf("%d the patient sits and then we started testing the settling signs of the treatment during night shifts 환자 상태", k))
		}
		items = append(items, item)
	}
	x := NewIndex(items)
	for i := range len("Settings") {
		query := "Settings"[:i+1]
		start := time.Now()
		n := len(x.Find(query))
		took := time.Since(start)
		t.Logf("%-8s %v, %d found", query, took.Round(time.Millisecond), n)
		if took > 2*time.Second { // Far above normal, for slow test machines.
			t.Errorf("%q took %v", query, took)
		}
	}
}
