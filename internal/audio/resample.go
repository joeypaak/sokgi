package audio

// Resampler converts interleaved audio at any rate and channel count to
// 16 kHz mono. It keeps a little state between calls, so audio fed in
// small pieces (as from a microphone) joins up without clicks.
//
// Method: average the channels into one (downmix), then read the mono
// signal at evenly spaced positions, drawing a straight line between
// neighbouring samples (linear interpolation). Not studio quality, but
// speech models do not notice the difference.
type Resampler struct {
	channels int
	step     float64   // Input samples per output sample.
	pos      float64   // Position of the next output sample in `pending`.
	pending  []float32 // Mono input not yet fully used.
}

// NewResampler prepares for input at rate Hz with the given channels.
func NewResampler(rate, channels int) *Resampler {
	return &Resampler{channels: max(channels, 1), step: float64(rate) / SampleRate}
}

// Push adds interleaved samples and returns the 16 kHz mono output so far.
func (r *Resampler) Push(interleaved []float32) []float32 {
	c := r.channels
	for i := 0; i+c <= len(interleaved); i += c {
		var sum float32
		for _, s := range interleaved[i : i+c] {
			sum += s
		}
		r.pending = append(r.pending, sum/float32(c))
	}
	if r.step == 1 {
		out := r.pending
		r.pending = nil
		return out
	}

	var out []float32
	for r.pos+1 < float64(len(r.pending)) {
		i := int(r.pos)
		frac := float32(r.pos - float64(i))
		out = append(out, r.pending[i]+(r.pending[i+1]-r.pending[i])*frac)
		r.pos += r.step
	}
	// Drop input we no longer need, keeping the sample under pos. With steps
	// longer than 1, pos can already be past the end.
	drop := min(int(r.pos), len(r.pending))
	r.pending = append(r.pending[:0], r.pending[drop:]...)
	r.pos -= float64(drop)
	return out
}
