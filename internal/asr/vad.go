package asr

/*
#include <stdlib.h>
#include "transcribe.h"
#include "transcribe/vad.h"
*/
import "C"

import (
	"math"
	"sync"
	"unsafe"
)

// VAD (voice activity detection) tells speech from silence. It uses the
// Silero VAD model when installed, and a simple loudness check otherwise.
type VAD struct {
	mu      sync.Mutex
	model   *C.struct_transcribe_model
	session *C.struct_transcribe_vad_session
}

// LoadVAD loads Silero VAD from path. An empty path or a load failure gives
// a VAD that uses the loudness fallback.
func LoadVAD(path string) *VAD {
	v := &VAD{}
	if path == "" {
		return v
	}
	NewEngine() // Make sure backends are registered.
	cpath := C.CString(path)
	defer C.free(unsafe.Pointer(cpath))
	var model *C.struct_transcribe_model
	if C.transcribe_model_load_file(cpath, nil, &model) != C.TRANSCRIBE_OK {
		return v
	}
	var session *C.struct_transcribe_vad_session
	if C.transcribe_vad_session_init(model, nil, &session) != C.TRANSCRIBE_OK {
		C.transcribe_model_free(model)
		return v
	}
	v.model, v.session = model, session
	return v
}

// Close frees the model.
func (v *VAD) Close() {
	v.mu.Lock()
	defer v.mu.Unlock()
	if v.session != nil {
		C.transcribe_vad_session_free(v.session)
	}
	if v.model != nil {
		C.transcribe_model_free(v.model)
	}
	v.session, v.model = nil, nil
}

// IsSpeech reports whether pcm contains any speech.
func (v *VAD) IsSpeech(pcm []float32) bool {
	_, _, ok := v.SpeechRange(pcm)
	return ok
}

// SpeechRange returns the sample range [start, end) that holds speech,
// with a 200 ms margin on each side so the first and last consonants are
// not clipped. ok is false when there is no speech.
func (v *VAD) SpeechRange(pcm []float32) (start, end int, ok bool) {
	if len(pcm) == 0 {
		return 0, 0, false
	}
	v.mu.Lock()
	defer v.mu.Unlock()

	if v.session != nil {
		var params C.struct_transcribe_vad_params
		C.transcribe_vad_params_init(&params)
		st := C.transcribe_vad_run(v.session, (*C.float)(unsafe.Pointer(&pcm[0])), C.int(len(pcm)), &params)
		if st == C.TRANSCRIBE_OK {
			var res C.struct_transcribe_vad_result
			C.transcribe_vad_result_init(&res)
			C.transcribe_vad_get_result(v.session, &res)
			if res.n_segments > 0 {
				var first, last C.struct_transcribe_vad_segment
				C.transcribe_vad_segment_init(&first)
				C.transcribe_vad_segment_init(&last)
				C.transcribe_vad_get_segment(v.session, 0, &first)
				C.transcribe_vad_get_segment(v.session, res.n_segments-1, &last)
				margin := int64(SampleRate / 5)
				s := max(int64(first.start_sample)-margin, 0)
				e := min(int64(last.end_sample)+margin, int64(len(pcm)))
				if s < e {
					return int(s), int(e), true
				}
			}
			// Too short to form a segment: fall back to the peak probability.
			if res.n_probs > 0 {
				probs := unsafe.Slice(C.transcribe_vad_probs(v.session), int(res.n_probs))
				peak := C.float(0)
				for _, p := range probs {
					peak = max(peak, p)
				}
				if peak >= 0.45 {
					return 0, len(pcm), true
				}
				return 0, 0, false
			}
		}
	}

	if RMS(pcm) >= 0.012 {
		return 0, len(pcm), true
	}
	return 0, 0, false
}

// RMS is the root-mean-square loudness of samples: square each one, take
// the mean, then the square root. Silence is near 0; loud speech is ~0.1-0.3.
func RMS(samples []float32) float32 {
	if len(samples) == 0 {
		return 0
	}
	var sum float64
	for _, s := range samples {
		sum += float64(s) * float64(s)
	}
	return float32(math.Sqrt(sum / float64(len(samples))))
}
