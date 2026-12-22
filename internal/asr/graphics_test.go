package asr

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/joeypaak/sokgi/internal/audio"
)

func TestPickDevice(t *testing.T) {
	const gb = 1 << 30
	inside := GraphicsDevice{ID: "inside", memory: 16 * gb}
	small := GraphicsDevice{ID: "small", Dedicated: true, memory: 2 * gb}
	big := GraphicsDevice{ID: "big", Dedicated: true, memory: 8 * gb}
	all := []GraphicsDevice{inside, small, big}
	tests := []struct {
		name, choice string
		devices      []GraphicsDevice
		modelSize    uint64
		want         string // "" is the processor.
	}{
		{"dedicated card before the chip inside the processor", Automatic, all, gb / 2, "small"},
		{"skip a card that is too small", Automatic, all, 2 * gb, "big"},
		{"no dedicated card", Automatic, []GraphicsDevice{inside}, gb, ""},
		{"no graphics", Automatic, nil, gb, ""},
		{"the user's choice, even if it is slower", "inside", all, gb, "inside"},
		{"the user's choice, even if it looks too small", "small", all, 4 * gb, "small"},
		{"a card that was taken out", "gone", all, 2 * gb, "big"},
		{"processor", Processor, all, gb, ""},
		{"after a crash", AfterCrash, all, gb, ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := ""
			if d := pickDevice(tt.choice, tt.devices, tt.modelSize); d != nil {
				got = d.ID
			}
			if got != tt.want {
				t.Errorf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestHardwareFailed(t *testing.T) {
	for err, want := range map[error]bool{
		nil:                    false,
		ErrCancelled:           false,
		statusError("load", 3): false, // The file is missing.
		statusError("run", 10): false, // The model doesn't know the language.
		statusError("load", 7): true,  // Out of memory.
		statusError("run", 8):  true,  // The driver gave up.
	} {
		if got := hardwareFailed(err); got != want {
			t.Errorf("%v: got %v, want %v", err, got, want)
		}
	}
}

func TestCrashedOnGraphics(t *testing.T) {
	path := filepath.Join(t.TempDir(), "mark")
	if CrashedOnGraphics(path) {
		t.Error("nothing has happened yet")
	}
	crashMark(path).set() // The app ends here, without clear.
	if !CrashedOnGraphics(path) {
		t.Error("the crash was not noticed")
	}
	if CrashedOnGraphics(path) {
		t.Error("the crash counts only once")
	}
	crashMark(path).set()
	crashMark(path).clear()
	if CrashedOnGraphics(path) {
		t.Error("it ended well")
	}
}

// TestGraphics checks that a graphics chip understands the same words as the
// processor. It needs a chip that Vulkan can use, a model (SOKGI_TEST_MODEL) and
// a recording of testSentence (SOKGI_TEST_SPEECH, made with `say` on a Mac).
func TestGraphics(t *testing.T) {
	model := os.Getenv("SOKGI_TEST_MODEL")
	if model == "" {
		t.Skip("set SOKGI_TEST_MODEL to a .gguf file")
	}
	devices := GraphicsDevices()
	for _, d := range devices {
		t.Logf("%s: dedicated %v, %d MB, id %s", d.Name, d.Dedicated, d.memory>>20, d.ID)
	}
	if len(devices) == 0 {
		t.Fatal("no graphics chip found")
	}
	pcm := testSpeech(t)

	run := func(t *testing.T, e *Engine) string {
		start := time.Now()
		chunks, err := e.Transcribe(context.Background(), pcm, Request{Language: "English"})
		if err != nil {
			t.Fatal(err)
		}
		t.Logf("%.1f s of speech took %v", float64(len(pcm))/SampleRate, time.Since(start).Round(time.Millisecond))
		var text []string
		for _, c := range chunks {
			text = append(text, c.Text)
		}
		return strings.Join(text, " ")
	}
	for _, choice := range []string{Processor, devices[0].ID} {
		t.Run(choice, func(t *testing.T) {
			e := NewEngine()
			defer e.Unload("")
			e.SetDevice(choice)
			if err := e.Load("test", model); err != nil {
				t.Fatal(err)
			}
			run(t, e) // The first run also prepares the graphics chip.
			got := run(t, e)
			t.Log(got)
			for _, word := range testWords {
				if !strings.Contains(strings.ToLower(got), word) {
					t.Errorf("%q is missing", word)
				}
			}
			onGraphics := choice != Processor && os.Getenv("SOKGI_TEST_BROKEN_GRAPHICS") == ""
			if e.graphics != onGraphics {
				t.Errorf("on a graphics chip: %v, want %v", e.graphics, onGraphics)
			}
		})
	}
}

const testSentence = "The patient said that the pain started after dinner last night. We gave her some medicine and checked her blood pressure."

var testWords = []string{"patient", "pain", "dinner", "medicine", "blood pressure"}

func testSpeech(t *testing.T) []float32 {
	path := os.Getenv("SOKGI_TEST_SPEECH")
	if path == "" {
		path = filepath.Join(t.TempDir(), "speech.aiff")
		if out, err := exec.Command("say", "-v", "Samantha", "-o", path, testSentence).CombinedOutput(); err != nil {
			t.Skipf("no speech to test with: %v %s", err, out)
		}
	}
	pcm, err := audio.DecodeAll(path)
	if err != nil {
		t.Fatal(err)
	}
	return pcm
}
