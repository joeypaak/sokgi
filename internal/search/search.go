// Package search finds things by typing a few letters, with the matching code
// of fzf (https://github.com/junegunn/fzf).
package search

import (
	"cmp"
	"runtime"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"unicode"

	"github.com/junegunn/fzf/src/algo"
	"github.com/junegunn/fzf/src/util"
	"golang.org/x/text/unicode/norm"
)

const (
	maxHits = 50

	// How good a match of letters with others in between has to be, in percent
	// of the score for the word itself. fzf shows weaker ones too, at the end
	// of its list. Titles are short, so there a weaker one still means something:
	// "plec" finds "Pharmacology lecture". But nearly any long line has some
	// "w", "a", "r" and "d", so in lines they have to be in one word.
	minPercentTitle = 50
	minPercentLine  = 70

	// If the first match is further right than this, the start of the line is
	// cut off, so that the match can be seen.
	maxBefore = 24
)

// Item is something to find: a Session with the lines of its transcript, or a
// command with other names for it.
type Item struct {
	ID    string   `json:"id"`
	Title string   `json:"title"`
	Lines []string `json:"lines"`
}

// Hit is an Item that matches. The marks are the positions of the letters that
// match, to highlight them.
type Hit struct {
	ID           string `json:"id"`
	Title        string `json:"title"`
	TitleMarks   []int  `json:"titleMarks"`
	Snippet      string `json:"snippet"` // The line that matches best, or the first one.
	SnippetMarks []int  `json:"snippetMarks"`
	Score        int    `json:"score"`
}

// Index holds Items in the form that fzf reads fastest.
type Index struct{ items []indexed }

type indexed struct {
	id    string
	title util.Chars
	lines []util.Chars
}

// chars prepares a text for fzf. The same Korean word can be stored as whole
// syllables or as separate letters, as in many file names on a Mac. They look
// the same but are different text, so everything is joined into syllables (NFC).
func chars(text string) util.Chars { return util.ToChars([]byte(norm.NFC.String(text))) }

// NewIndex prepares items. With the same score, earlier ones are found first.
func NewIndex(items []Item) *Index {
	x := &Index{items: make([]indexed, len(items))}
	for i, item := range items {
		x.items[i] = indexed{id: item.ID, title: chars(item.Title), lines: make([]util.Chars, len(item.Lines))}
		for j, line := range item.Lines {
			x.items[i].lines[j] = chars(line)
		}
	}
	return x
}

// term is one word of the query.
type term struct {
	letters []rune
	perfect int // The score of the word itself.
}

// matcher does the work of one goroutine. slab is memory that fzf uses again
// for every line, so each goroutine needs its own.
type matcher struct {
	terms     []term
	slab      *util.Slab
	highlight bool // Only the displayed hits need letter positions.
}

func newMatcher(terms []term) *matcher {
	return &matcher{terms: terms, slab: util.MakeSlab(100*1024, 2048)}
}

// setup chooses fzf's scoring. sync.OnceFunc makes a function that does its
// work only the first time it is called.
var setup = sync.OnceFunc(func() { algo.Init("default") })

func parse(query string) []term {
	setup()
	m := newMatcher(nil)
	var terms []term
	for _, word := range strings.Fields(strings.ToLower(norm.NFC.String(query))) {
		text := util.ToChars([]byte(word))
		t := term{letters: algo.NormalizeRunes([]rune(word))}
		r, _ := algo.FuzzyMatchV2(false, true, true, &text, t.letters, false, m.slab)
		t.perfect = r.Score
		terms = append(terms, t)
	}
	return terms
}

// match scores one term in one text; 0 means it isn't there. The word itself
// always scores higher than its letters with others in between.
func (m *matcher) match(text *util.Chars, t term, isTitle bool) (score int, marks []int) {
	if r, _ := algo.ExactMatchNaive(false, true, true, text, t.letters, false, m.slab); r.Start >= 0 {
		if m.highlight {
			marks = make([]int, r.End-r.Start)
			for i := range marks {
				marks[i] = r.Start + i
			}
		}
		return t.perfect + r.Score, marks
	}
	// Two scattered letters say nothing. Two Korean syllables do: "보복" is short
	// for "보건복지부".
	if len(t.letters) < 3 && !unicode.Is(unicode.Hangul, t.letters[0]) {
		return 0, nil
	}
	if isTitle {
		score, marks = m.fuzzy(text, t, minPercentTitle)
		if s, places := m.korean(text, t); s > score {
			score, marks = s, places
		}
		return score, marks
	}
	// Most lines don't have the letters at all, so ask that first.
	if r, _ := algo.FuzzyMatchV2(false, true, true, text, t.letters, false, m.slab); r.Start < 0 {
		return 0, nil
	}
	letters := text.ToRunes()
	for from := 0; from < len(letters); from++ {
		to := from
		for to < len(letters) && !unicode.IsSpace(letters[to]) {
			to++
		}
		word := util.RunesToChars(letters[from:to])
		if s, places := m.fuzzy(&word, t, minPercentLine); s > score {
			score, marks = s, places
			for i := range marks {
				marks[i] += from
			}
		}
		from = to
	}
	return score, marks
}

// fuzzy is a match of the letters in the right order, with others in between.
func (m *matcher) fuzzy(text *util.Chars, t term, minPercent int) (score int, marks []int) {
	r, places := algo.FuzzyMatchV2(false, true, true, text, t.letters, m.highlight, m.slab)
	if r.Start < 0 || r.Score*100 < t.perfect*minPercent {
		return 0, nil
	}
	if places != nil {
		marks = *places
	}
	return r.Score, marks
}

// rank scores an Item. Every term has to be somewhere in it. It is best when
// one line has them all. best is that line, or -1.
func (m *matcher) rank(item *indexed) (score, best int) {
	top := make([]int, len(m.terms)) // The best score of each term.
	topSum, topLine := 0, 0
	best = -1
	for i := -1; i < len(item.lines); i++ {
		text, isTitle := &item.title, i < 0
		if !isTitle {
			text = &item.lines[i]
		}
		sum := 0
		for k, t := range m.terms {
			s, _ := m.match(text, t, isTitle)
			if s > 0 && isTitle {
				s += t.perfect / 2
			}
			top[k] = max(top[k], s)
			sum += s
		}
		topSum = max(topSum, sum)
		if !isTitle && sum > topLine {
			topLine, best = sum, i
		}
	}
	for _, s := range top {
		if s == 0 {
			return 0, -1
		}
		score += s
	}
	return score + topSum, best
}

// Find returns the Items that match, best first.
func (x *Index) Find(query string) []Hit {
	terms := parse(query)
	hits := []Hit{}
	if len(terms) == 0 {
		return hits
	}

	type ranked struct{ item, score, line int }
	all := make([]ranked, len(x.items))

	// One goroutine for each processor core. Each takes the next Item that
	// nobody has taken yet, and writes only to that place in all, so they never
	// get in each other's way. Like Promise.all, but really at the same time.
	var next atomic.Int64
	var wg sync.WaitGroup
	for range min(runtime.NumCPU(), len(x.items)) {
		wg.Go(func() {
			m := newMatcher(terms)
			for {
				i := int(next.Add(1)) - 1
				if i >= len(x.items) {
					return
				}
				score, line := m.rank(&x.items[i])
				all[i] = ranked{i, score, line}
			}
		})
	}
	wg.Wait()

	all = slices.DeleteFunc(all, func(r ranked) bool { return r.score == 0 })
	slices.SortStableFunc(all, func(a, b ranked) int { return cmp.Compare(b.score, a.score) })

	m := newMatcher(terms)
	m.highlight = true
	for _, r := range all[:min(len(all), maxHits)] {
		item := &x.items[r.item]
		hit := Hit{ID: item.id, Title: item.title.ToString(), TitleMarks: m.marks(&item.title, true), SnippetMarks: []int{}, Score: r.score}
		if r.line >= 0 {
			line := &item.lines[r.line]
			hit.Snippet, hit.SnippetMarks = shorten(line.ToString(), m.marks(line, false))
		} else if len(item.lines) > 0 {
			hit.Snippet = item.lines[0].ToString()
		}
		hits = append(hits, hit)
	}
	return hits
}

// marks returns the positions of all letters that match, in order.
func (m *matcher) marks(text *util.Chars, isTitle bool) []int {
	all := []int{}
	for _, t := range m.terms {
		_, marks := m.match(text, t, isTitle)
		all = append(all, marks...)
	}
	slices.Sort(all)
	return slices.Compact(all)
}

// shorten cuts off the start of a line if its first match is far to the right.
func shorten(line string, marks []int) (string, []int) {
	if len(marks) == 0 || marks[0] <= maxBefore {
		return line, marks
	}
	cut := marks[0] - maxBefore/2
	moved := make([]int, len(marks))
	for i, mark := range marks {
		moved[i] = mark - cut + 1 // 1 for the "…"
	}
	return "…" + string([]rune(line)[cut:]), moved
}
