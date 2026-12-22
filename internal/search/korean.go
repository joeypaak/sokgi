package search

import (
	"slices"
	"strings"
	"unicode"

	"github.com/junegunn/fzf/src/util"
)

// To fzf, a Korean syllable is one letter: "녹음" has two, and "녹으", which you
// pass while typing it, isn't in there. This file finds titles by syllables
// that are only half typed, and by their first consonants ("ㄴㅇ").

// The keys that are pressed for each part of a syllable, in Unicode's order.
var (
	firsts = strings.Split("ㄱ ㄲ ㄴ ㄷ ㄸ ㄹ ㅁ ㅂ ㅃ ㅅ ㅆ ㅇ ㅈ ㅉ ㅊ ㅋ ㅌ ㅍ ㅎ", " ")
	vowels = strings.Split("ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ", " ")
	lasts  = strings.Split(" ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ", " ")

	// Two consonants in a row may arrive as one letter.
	pairs = strings.NewReplacer("ㄳ", "ㄱㅅ", "ㄵ", "ㄴㅈ", "ㄶ", "ㄴㅎ", "ㄺ", "ㄹㄱ", "ㄻ", "ㄹㅁ", "ㄼ", "ㄹㅂ", "ㄽ", "ㄹㅅ", "ㄾ", "ㄹㅌ", "ㄿ", "ㄹㅍ", "ㅀ", "ㄹㅎ", "ㅄ", "ㅂㅅ")
)

// split takes a syllable apart: 녹 is ㄴ, ㅗ and ㄱ. Unicode numbers all 11,172
// syllables in order, so this is only arithmetic.
func split(r rune) (first, vowel, last string, ok bool) {
	if r < '가' || r > '힣' {
		return "", "", "", false
	}
	n := int(r - '가')
	return firsts[n/28/21], vowels[n/28%21], lasts[n%28], true
}

// keys are the keys that type a letter.
func keys(r rune) string {
	if first, vowel, last, ok := split(r); ok {
		return first + vowel + last
	}
	return string(r)
}

func isConsonant(r rune) bool { return r >= 'ㄱ' && r <= 'ㅎ' }

// korean matches a half-typed word, or first consonants, in a title.
func (m *matcher) korean(title *util.Chars, t term) (score int, marks []int) {
	if !slices.ContainsFunc(t.letters, func(r rune) bool { return unicode.Is(unicode.Hangul, r) }) {
		return 0, nil
	}
	letters := title.ToRunes()

	if !slices.ContainsFunc(t.letters, func(r rune) bool { return !isConsonant(r) }) {
		only := make([]rune, len(letters)) // 녹음 시작 becomes ㄴㅇ ㅅㅈ.
		for i, r := range letters {
			only[i] = r
			if first, _, _, ok := split(r); ok {
				only[i] = []rune(first)[0]
			}
		}
		text := util.RunesToChars(only)
		return m.fuzzy(&text, term{[]rune(pairs.Replace(string(t.letters))), t.perfect}, minPercentTitle)
	}

	// Only the last syllable can be half typed. A consonant at its end may
	// also belong to the next one: "한" is on the way to "하나".
	end := len(t.letters) - 1
	done, open := t.letters[:end], t.letters[end]
	score, marks = m.halfTyped(letters, done, keys(open), t)
	if first, vowel, last, ok := split(open); ok && last != "" {
		// "봅" on the way to "보복" is a whole "보" and the start of a syllable.
		without := '가' + rune((slices.Index(firsts, first)*21+slices.Index(vowels, vowel))*28)
		next := []rune(last)
		if len(next) == 1 {
			if s, places := m.halfTyped(letters, append(slices.Clone(done), without), last, t); s > score {
				score, marks = s, places
			}
		}
	}
	return score, marks
}

// halfTyped finds whole syllables, then one that starts with these keys.
func (m *matcher) halfTyped(letters, done []rune, open string, t term) (score int, marks []int) {
	// fzf can only ask whether two letters are the same. So at one place after
	// the other where the open syllable fits, put a letter that nobody uses, and
	// look for that one.
	const placeholder = '\uE000'
	wanted := append(slices.Clone(done), placeholder)
	for i, r := range letters {
		rest := keys(r)
		// Keys of the following syllables count too, for "한" in "하나".
		for k := i + 1; len(rest) < len(open) && k < len(letters); k++ {
			rest += keys(letters[k])
		}
		if !strings.HasPrefix(rest, open) {
			continue
		}
		changed := slices.Clone(letters)
		changed[i] = placeholder
		text := util.RunesToChars(changed)
		if s, places := m.fuzzy(&text, term{wanted, t.perfect}, minPercentTitle); s > score {
			score, marks = s, places
		}
	}
	return score, marks
}
