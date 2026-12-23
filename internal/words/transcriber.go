package words

import (
	"context"
	"strings"
	"unicode"

	"github.com/joeypaak/sokgi/internal/asr"
)

// Transcriber is a speech model that knows the user's words. It stands between
// the model and the rest of Sokgi, so recording, Import and re-transcribing all
// get corrected text without knowing about it.
type Transcriber struct {
	asr.Transcriber // Embedding: what isn't written below comes from this one.

	// List is asked every time, so a word that is added during a recording
	// counts from then on.
	List func() []Word
}

func (t Transcriber) Transcribe(ctx context.Context, pcm []float32, req asr.Request) ([]asr.Chunk, error) {
	list := t.List()
	req.Words = Hints(list)
	chunks, err := t.Transcriber.Transcribe(ctx, pcm, req)
	if err != nil {
		return nil, err
	}
	if echoes(chunks, req.Words) {
		req.Words = nil
		if chunks, err = t.Transcriber.Transcribe(ctx, pcm, req); err != nil {
			return nil, err
		}
	}
	c := NewCorrector(list)
	for i := range chunks {
		chunks[i].Text = c.Fix(chunks[i].Text)
	}
	return chunks, nil
}

// echoes reports whether the model wrote down its hints instead of what it
// heard. Small models do that sometimes, mostly when there is little to hear.
// Then the hints are in the text one after the other, as they were given.
func echoes(chunks []asr.Chunk, hints []string) bool {
	var text strings.Builder
	for _, c := range chunks {
		text.WriteString(c.Text)
	}
	heard, given := letters(text.String()), letters(strings.Join(hints, ""))
	if given == "" {
		return false
	}
	if len(hints) == 1 {
		return heard == given // Or somebody said only that. Listening again shows it.
	}
	return strings.Contains(heard, given)
}

// letters leaves out spaces and punctuation.
func letters(s string) string {
	return strings.Map(func(r rune) rune {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return unicode.ToLower(r)
		}
		return -1
	}, s)
}
