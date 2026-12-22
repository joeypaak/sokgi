package segmenter

import (
	"strings"
	"unicode"
)

// maxShift is how many letters a sentence end may be away from where we
// expect it. The model often spells a word differently once it hears more.
const maxShift = 2

// sentenceEnd answers: whole starts with (about) the same words as before.
// Does a sentence end in whole right after them, with more text following?
// If so, it returns where that sentence ends in whole, as a byte position.
//
//	before "The patient said that."  whole "The patient said that the pain..."  -> no
//	before "She slept well."         whole "She slept well. We gave her..."     -> yes, 15
func sentenceEnd(before, whole string) (int, bool) {
	expected := boundary(before, whole)
	total := len(letters(whole))
	best, bestShift := 0, maxShift+1
	count := 0 // letters seen so far
	runes := []rune(whole)
	pos := 0 // byte position of the current rune
	for i, r := range runes {
		size := len(string(r))
		if isLetter(r) {
			count++
		}
		if endsSentence(runes, i) && count > 0 && count < total {
			if shift := abs(count - expected); shift < bestShift {
				best, bestShift = pos+size, shift
			}
		}
		pos += size
	}
	return best, bestShift <= maxShift
}

// endsSentence reports whether runes[i] is the last mark of a sentence. The
// point in "98.6" is not, because no space follows it.
func endsSentence(runes []rune, i int) bool {
	switch runes[i] {
	case '。', '！', '？':
	case '.', '!', '?', '…':
		if i+1 < len(runes) && !unicode.IsSpace(runes[i+1]) {
			return false
		}
	default:
		return false
	}
	return i+1 == len(runes) || !strings.ContainsRune(".!?…。！？", runes[i+1])
}

// boundary finds where the words of before stop in whole, counted in letters.
// The two rarely match exactly, so it looks for the beginning of whole that
// takes the fewest changes to turn into before ("edit distance").
func boundary(before, whole string) int {
	a, b := letters(before), letters(whole)
	// row[j] = changes needed to turn the letters of a so far into b[:j].
	row := make([]int, len(b)+1)
	for j := range row {
		row[j] = j
	}
	for i := range a {
		diagonal := row[0]
		row[0] = i + 1
		for j := range b {
			change := diagonal
			if a[i] != b[j] {
				change++
			}
			diagonal = row[j+1]
			row[j+1] = min(change, row[j]+1, row[j+1]+1)
		}
	}
	best := 0
	for j := range row {
		if row[j] < row[best] {
			best = j
		}
	}
	return best
}

// after returns the part of whole that comes after the words of before.
func after(before, whole string) string {
	if end, ok := sentenceEnd(before, whole); ok {
		return strings.TrimSpace(whole[end:])
	}
	skip := boundary(before, whole)
	for pos, r := range whole {
		if skip == 0 && isLetter(r) {
			return whole[pos:]
		}
		if isLetter(r) {
			skip--
		}
	}
	return ""
}

// letters returns only the letters and digits of s, in lower case, because
// spaces, commas and capitals change too easily to compare them.
func letters(s string) []rune {
	var out []rune
	for _, r := range s {
		if isLetter(r) {
			out = append(out, unicode.ToLower(r))
		}
	}
	return out
}

func isLetter(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }

// withoutPeriod removes a period from the end. Question marks stay: the model
// hears those in the voice, but it ends everything else with a period.
func withoutPeriod(s string) string { return strings.TrimRight(s, ".。… ") }

func abs(n int) int { return max(n, -n) }
