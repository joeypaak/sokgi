package audio

import (
	"math"
	"testing"
)

func TestUpsampleKeepsTheTone(t *testing.T) {
	tone := sine(0.1)
	// In two parts, which have to join up.
	got := append(upsample(tone, 0, 700, 3), upsample(tone, 700, len(tone), 3)...)
	if len(got) != 3*len(tone) {
		t.Fatalf("%d samples from %d", len(got), len(tone))
	}
	// Not at the very start and end, where one side has no samples.
	for i := 3 * reach; i < len(got)-3*reach; i++ {
		want := 0.5 * math.Sin(2*math.Pi*440*float64(i)/(3*SampleRate))
		if math.Abs(float64(got[i])-want) > 0.002 {
			t.Fatalf("sample %d is %.4f, not %.4f", i, got[i], want)
		}
	}
}
