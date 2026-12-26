package search

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"golang.org/x/text/unicode/norm"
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

func hundredHours() *Index {
	var items []Item
	for i := range 100 {
		item := Item{ID: fmt.Sprint(i), Title: fmt.Sprint("Lecture ", i)}
		for k := range 720 {
			item.Lines = append(item.Lines, fmt.Sprintf("%d the patient sits and then we started testing the settling signs of the treatment during night shifts 환자 상태", k))
		}
		items = append(items, item)
	}
	return NewIndex(items)
}

func BenchmarkFind(b *testing.B) {
	x := hundredHours()
	for _, query := range []string{"patient", "환자", "stngs"} {
		b.Run(query, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				x.Find(query)
			}
		})
	}
}

// 100 hours of transcripts. This once took the app seconds for each letter.
func TestFindIsFast(t *testing.T) {
	x := hundredHours()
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

// While a word is typed, its session must never leave the list.
func TestTypingKorean(t *testing.T) {
	for title, steps := range map[string]string{
		"녹음 시작":  "ㄴ 노 녹 녹ㅇ 녹으 녹음",
		"하나둘셋":   "ㅎ 하 한 하나 하낟 하나두 하나둘",
		"보건복지부":  "ㅂ 보 복 보거 보건 보건ㅂ 보건보 보건복 보건복ㅈ 보건복지 보건복집 보건복지부",
		"오늘 과제":  "ㄱ 고 과 괒 과제",
		"의사 면담":  "ㅇ 으 의 읫 의사",
		"닭발 조리":  "ㄷ 다 달 닭 닭ㅂ 닭바 닭발",
		"간호학개론":  "ㄱ 가 간 간ㄱ 간개 간개ㄹ 간개로 간개론",
		"보건 복지":  "ㅂ 보 봅 보보 보복",
		"수업 1주차": "ㅅ 수 숭 수어 수업 수업1",
	} {
		x := NewIndex([]Item{{ID: "yes", Title: title}, {ID: "content", Title: "x", Lines: []string{title}}, {ID: "no", Title: "English only"}})
		for _, typed := range strings.Fields(steps) {
			hits := x.Find(typed)
			if len(hits) == 0 || hits[0].ID != "yes" || ids(hits) == "yes no" {
				t.Errorf("%q for %q found %q", typed, title, ids(hits))
			}
		}
	}
}

func TestKoreanOnlyInTitles(t *testing.T) {
	x := NewIndex([]Item{
		{ID: "title", Title: "녹음 시작"},
		{ID: "content", Title: "x", Lines: []string{"녹음 시작"}},
		{ID: "other", Title: "나무 의자"},
	})
	for query, want := range map[string]string{
		"노":  "title",
		"녹으": "title",
		"녹음": "title content",
		"ㄴ":  "title other", // The first key of 녹음 and of 나무.
		"ㄴㅇ": "",            // First consonants only: not a search.
		"ㅏ":  "",
		"늑":  "",
	} {
		if got := ids(x.Find(query)); got != want {
			t.Errorf("%q found %q, want %q", query, got, want)
		}
	}
	hit := x.Find("녹으")[0]
	if fmt.Sprint(hit.TitleMarks) != "[0 1]" {
		t.Error(hit.TitleMarks)
	}
}

// Imported file names often have Korean as separate letters.
func TestSeparateLetters(t *testing.T) {
	apart := norm.NFD.String("여성 강의")
	x := NewIndex([]Item{{ID: "yes", Title: apart, Lines: []string{norm.NFD.String("간호 기록")}}})
	for _, query := range []string{"ㅇ", "여", "여서", "여성", "강의", "기록", apart} {
		hits := x.Find(query)
		if len(hits) != 1 || hits[0].Title != "여성 강의" {
			t.Errorf("%q found %+v", query, hits)
		}
	}
	if got := fmt.Sprint(x.Find("여성")[0].TitleMarks); got != "[0 1]" {
		t.Error(got)
	}
}
