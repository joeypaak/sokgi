package audio

import "math"

// reach is how many samples on each side upsample looks at for a new one.
const reach = 16

// upsample returns pcm[start:end] with `times` samples in place of each one.
// The new samples lie on the smooth curve through the old ones, so no new
// tones appear (this is called windowed sinc interpolation). It also looks at
// the samples around the range, so ranges join up without clicks.
func upsample(pcm []float32, start, end, times int) []float32 {
	if times == 1 {
		return pcm[start:end]
	}
	// How much each old sample counts depends only on the place between them.
	weights := make([][2 * reach]float64, times)
	for step := range weights {
		for k := range weights[step] {
			// The distance from the new sample to the old one.
			d := float64(step)/float64(times) - float64(k-reach+1)
			w := 1.0
			if d != 0 {
				w = math.Sin(math.Pi*d) / (math.Pi * d)
			}
			weights[step][k] = w * math.Pow(math.Cos(math.Pi*d/(2*(reach+1))), 2)
		}
	}
	out := make([]float32, 0, (end-start)*times)
	for i := start; i < end; i++ {
		for step := range weights {
			var sum float64
			for k, w := range weights[step] {
				if j := i + k - reach + 1; j >= 0 && j < len(pcm) {
					sum += w * float64(pcm[j])
				}
			}
			out = append(out, float32(sum))
		}
	}
	return out
}

// toInt16 turns samples between -1 and 1 into 16-bit whole numbers.
func toInt16(pcm []float32) []int16 {
	out := make([]int16, len(pcm))
	for i, s := range pcm {
		out[i] = int16(math.Round(float64(min(max(s, -1), 1)) * math.MaxInt16))
	}
	return out
}
