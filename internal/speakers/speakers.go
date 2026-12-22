// Package speakers decides who said which line. The speaker model only tells
// when each voice was heard (asr.Turn); here that is put together with the
// lines of the transcript.
package speakers

import (
	"sort"

	"github.com/joeypaak/sokgi/internal/asr"
)

const (
	// A new voice must last this long to end the line of the one before. So a
	// cough or a short "mhm" doesn't cut a sentence in two.
	minTurn = 0.5
	// Pauses inside one person's speech that are shorter than this are ignored.
	joinGap = 1.0
	// A line may lie this far outside a Turn, because the two models don't
	// agree on the exact moment at which speech begins and ends.
	slack = 0.5
)

// Changes returns the moments at which someone else begins to speak.
func Changes(turns []asr.Turn) []float64 {
	var out []float64
	var current asr.Turn
	for _, t := range joined(turns) {
		switch {
		case t.EndSec-t.StartSec < minTurn:
			// Too short to count.
		case current.Speaker == 0:
			current = t
		case t.Speaker == current.Speaker:
			current.EndSec = max(current.EndSec, t.EndSec)
		case t.EndSec <= current.EndSec:
			// Said while the other person went on speaking.
		default:
			// In the middle of the silence between them, or, when they spoke at
			// the same time, where the new voice begins.
			at := t.StartSec
			if current.EndSec < at {
				at = (current.EndSec + at) / 2
			}
			out = append(out, at)
			current = t
		}
	}
	return out
}

// joined removes the short pauses inside each person's speech.
func joined(turns []asr.Turn) []asr.Turn {
	var out []asr.Turn
	for _, t := range turns {
		if n := len(out); n > 0 && out[n-1].Speaker == t.Speaker && t.StartSec-out[n-1].EndSec < joinGap {
			out[n-1].EndSec = max(out[n-1].EndSec, t.EndSec)
			continue
		}
		out = append(out, t)
	}
	return out
}

// At returns who spoke most between two moments, or 0 if nobody did.
func At(turns []asr.Turn, startSec, endSec float64) int {
	sums := map[int]float64{}
	for _, t := range turns {
		if both := overlap(t, startSec, endSec); both > 0 {
			sums[t.Speaker] += both
		}
	}
	if best := most(sums); best != 0 {
		return best
	}
	// Nobody exactly then. Take the nearest voice, if there is one close by.
	best, nearest := 0, slack
	for _, t := range turns {
		if d := max(t.StartSec-endSec, startSec-t.EndSec); d <= nearest {
			best, nearest = t.Speaker, d
		}
	}
	return best
}

// Line is a line of the transcript whose speaker is known already.
type Line struct {
	StartSec, EndSec float64
	Speaker          int
}

// Match gives the voices in turns the numbers that lines already use. The
// model numbers voices anew every time it listens, but in a Session "Speaker 2"
// has to stay the same person. Voices that are in none of the lines get the
// lowest numbers that no line uses, in the order in which they are heard.
func Match(turns []asr.Turn, lines []Line) []asr.Turn {
	type pair struct {
		voice, speaker int
		secs           float64
	}
	sums := map[[2]int]float64{}
	used := map[int]bool{0: true} // 0 means unknown, so it is not a number.
	for _, l := range lines {
		used[l.Speaker] = true
		if l.Speaker == 0 {
			continue
		}
		for _, t := range turns {
			if both := overlap(t, l.StartSec, l.EndSec); both > 0 {
				sums[[2]int{t.Speaker, l.Speaker}] += both
			}
		}
	}
	pairs := make([]pair, 0, len(sums))
	for k, secs := range sums {
		pairs = append(pairs, pair{k[0], k[1], secs})
	}
	// The clearest matches first.
	sort.Slice(pairs, func(i, j int) bool {
		a, b := pairs[i], pairs[j]
		if a.secs != b.secs {
			return a.secs > b.secs
		}
		return a.voice < b.voice || a.voice == b.voice && a.speaker < b.speaker
	})
	numbers, taken := map[int]int{}, map[int]bool{}
	for _, p := range pairs {
		if numbers[p.voice] == 0 && !taken[p.speaker] {
			numbers[p.voice], taken[p.speaker] = p.speaker, true
		}
	}
	free := 0
	out := make([]asr.Turn, len(turns))
	for i, t := range turns {
		if numbers[t.Speaker] == 0 {
			for used[free] {
				free++
			}
			numbers[t.Speaker], used[free] = free, true
		}
		t.Speaker = numbers[t.Speaker]
		out[i] = t
	}
	return out
}

func overlap(t asr.Turn, startSec, endSec float64) float64 {
	return min(t.EndSec, endSec) - max(t.StartSec, startSec)
}

func most(sums map[int]float64) int {
	best := 0
	for speaker, secs := range sums {
		if best == 0 || secs > sums[best] || secs == sums[best] && speaker < best {
			best = speaker
		}
	}
	return best
}
