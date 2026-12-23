// Package words helps the speech model with names and terms that the user has
// written down (see GLOSSARY.md: My words). It does that in two ways:
//
//   - Before: models that can take hints get the words, and prefer them.
//   - After: spellings that the user knows to be wrong are replaced.
package words

import (
	"slices"
	"strings"
	"unicode"
)

// Word is one entry of the list.
type Word struct {
	Text string
	// HeardAs are the wrong spellings that the model writes instead.
	HeardAs []string
}

// Hints returns the words for the speech model.
func Hints(list []Word) []string {
	var out []string
	for _, w := range list {
		// Models use <|this|> for commands, and refuse to hear it as a word.
		if !strings.Contains(w.Text, "<|") {
			out = append(out, w.Text)
		}
	}
	return out
}

// rule replaces one wrong spelling.
type rule struct {
	from []rune // In lower case.
	to   string
}

// Corrector replaces wrong spellings with the right ones.
type Corrector struct{ rules []rule }

func NewCorrector(list []Word) Corrector {
	var c Corrector
	for _, w := range list {
		for _, wrong := range w.HeardAs {
			if from := lower(strings.TrimSpace(wrong)); len(from) > 0 {
				c.rules = append(c.rules, rule{from, w.Text})
			}
		}
	}
	// The longest one wins: "sock g" before "sock".
	slices.SortStableFunc(c.rules, func(a, b rule) int { return len(b.from) - len(a.from) })
	return c
}

// lower keeps the number of characters the same, which strings.ToLower doesn't
// promise. So positions in the result are also positions in the original.
func lower(s string) []rune {
	out := []rune(s)
	for i, r := range out {
		out[i] = unicode.ToLower(r)
	}
	return out
}

// Fix corrects a text. It goes through it only once, so a word that it has just
// written is never replaced again.
func (c Corrector) Fix(text string) string {
	if len(c.rules) == 0 {
		return text
	}
	original, low := []rune(text), lower(text)
	var out strings.Builder
	for i := 0; i < len(original); {
		r, ok := c.at(low, i)
		if !ok {
			out.WriteRune(original[i])
			i++
			continue
		}
		out.WriteString(r.to)
		i += len(r.from)
		particle, n := adapt(r.from, []rune(r.to), low[i:])
		out.WriteString(particle)
		i += n
	}
	return out.String()
}

// at finds the rule for the word that begins at position i.
func (c Corrector) at(text []rune, i int) (rule, bool) {
	for _, r := range c.rules {
		end := i + len(r.from)
		if end <= len(text) && slices.Equal(text[i:end], r.from) && startsWord(text, i) && endsWord(text, i, end) {
			return r, true
		}
	}
	return rule{}, false
}

// script says which characters form a word together. "PDF로" is an English word
// and a Korean ending.
type script int

const (
	none     script = iota // Spaces and punctuation.
	alphabet               // Latin and the like, and digits.
	hangul
	unspaced // Chinese and Japanese, which don't put spaces between words.
)

func scriptOf(r rune) script {
	switch {
	case unicode.Is(unicode.Hangul, r):
		return hangul
	case unicode.In(r, unicode.Han, unicode.Hiragana, unicode.Katakana) || r == 'ー':
		return unspaced
	case unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.IsMark(r):
		return alphabet
	}
	return none
}

func startsWord(text []rune, i int) bool {
	s := scriptOf(text[i])
	return i == 0 || s == none || s == unspaced || scriptOf(text[i-1]) != s
}

// endsWord keeps "Sean" out of "seance". Korean words have endings, so there it
// is less strict: a long word may have anything behind it, as in "헤파린투여". A
// short one needs an ending, or else "해파" would also be found in "해파리".
func endsWord(text []rune, start, end int) bool {
	s := scriptOf(text[end-1])
	if end == len(text) || s == none || s == unspaced || scriptOf(text[end]) != s {
		return true
	}
	if s != hangul {
		return false
	}
	if end-start >= 3 {
		return true
	}
	rest := end
	for rest < len(text) && scriptOf(text[rest]) == hangul {
		rest++
	}
	return slices.Contains(endings, string(text[end:rest]))
}

// endings can follow a Korean noun.
var endings = strings.Fields(`
	은 는 이 가 을 를 의 에 와 과 도 만 로 으로 나 이나 랑 이랑 야 아
	에서 에게 한테 께 께서 까지 부터 처럼 보다 마다 조차 마저 밖에 하고 이라 라 씨 님
	에는 에도 에만 에서는 에서도 에게는 에게도 한테는 까지는 까지도 부터는 으로는 로는 으로도 로도 만은 만을 만이
	이다 이고 이며 이면 이라고 라고 이라는 라는 이란 란 이라면 라면 이지만 지만 인 인데 이었다 였다
	입니다 이에요 예요 이었습니다 였습니다 인가요 이죠 죠 들 들이 들은 들을 들의 들에게 씨가 씨는 씨를 님이 님은 님을`)

// pairs are endings that depend on whether the word before them ends in a
// consonant: 헤파린을, but 혈소판제제를.
var pairs = [][2]string{{"은", "는"}, {"이", "가"}, {"을", "를"}, {"과", "와"}, {"으로", "로"}}

// adapt returns the ending that fits the new word, and how many characters of
// the old one it stands for. It changes nothing if both words need the same.
func adapt(from, to, rest []rune) (string, int) {
	a, b := from[len(from)-1], to[len(to)-1]
	if !isSyllable(a) || !isSyllable(b) {
		return "", 0
	}
	n := 0
	for n < len(rest) && scriptOf(rest[n]) == hangul {
		n++
	}
	old := string(rest[:n])
	for _, p := range pairs {
		if old != p[0] && old != p[1] {
			continue
		}
		closed := hasFinal(b)
		if p[0] == "으로" && finalOf(b) == 8 { // ㄹ: 서울로, not 서울으로.
			closed = false
		}
		if closed {
			return p[0], n
		}
		return p[1], n
	}
	return "", 0
}

// A Korean syllable is one character. They are in order, 28 for each beginning:
// first without a final consonant, then with each of the 27 there are.
func isSyllable(r rune) bool { return r >= '가' && r <= '힣' }
func finalOf(r rune) int     { return int(r-'가') % 28 }
func hasFinal(r rune) bool   { return finalOf(r) != 0 }
