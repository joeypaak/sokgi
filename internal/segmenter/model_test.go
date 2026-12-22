package segmenter

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
)

// TestRealModel lets macOS speak with pauses in the middle of sentences, and
// uses the real speech model. It skips when something for that is missing.
func TestRealModel(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	if runtime.GOOS != "darwin" {
		t.Skip("needs macOS `say`")
	}
	home, _ := os.UserHomeDir()
	models := os.Getenv("SOKGI_MODELS_DIR")
	if models == "" {
		models = filepath.Join(home, "Library/Application Support/sh.paak.sokgi/models")
	}
	model := filepath.Join(models, "cohere-transcribe-2.0-nano-Q8_0.gguf")
	if _, err := os.Stat(model); err != nil {
		t.Skip("model not installed; set SOKGI_MODELS_DIR")
	}
	engine := asr.NewEngine()
	defer engine.Unload("")
	if err := engine.Load("cohere-transcribe-2-nano", model); err != nil {
		t.Fatal(err)
	}
	vad := asr.LoadVAD(filepath.Join(models, "silero-vad-v6.2-F32.gguf"))
	defer vad.Close()

	tests := []struct {
		voice, language, script string
		endings                 []string // The last word of each line.
	}{
		{"Samantha", "English", "The patient said that [[slnc 1200]] the pain started [[slnc 1000]] after dinner last night. [[slnc 1300]] We gave her some medicine [[slnc 1100]] and checked her blood pressure.",
			[]string{"night.", "pressure."}},
		{"Yuna", "Korean", "먼저 환자에게 [[slnc 1000]] 이름을 물어봅니다. [[slnc 1200]] 그다음에 손을 깨끗이 씻고 [[slnc 1100]] 장갑을 착용합니다.",
			[]string{"물어봅니다.", "착용합니다."}},
	}
	for _, tt := range tests {
		t.Run(tt.language, func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "speech.aiff")
			if out, err := exec.Command("say", "-v", tt.voice, "-o", path, tt.script).CombinedOutput(); err != nil {
				t.Skipf("no %s voice: %s", tt.language, out)
			}
			pcm, err := audio.DecodeAll(path)
			if err != nil {
				t.Fatal(err)
			}
			s := New(engine, vad, asr.Request{Language: tt.language, Clean: true}, 0)
			lines, err := s.Push(context.Background(), pcm)
			if err != nil {
				t.Fatal(err)
			}
			last, err := s.Finish(context.Background())
			if err != nil {
				t.Fatal(err)
			}
			lines = append(lines, last...)
			ok := len(lines) == len(tt.endings)
			for i := 0; ok && i < len(lines); i++ {
				ok = strings.HasSuffix(lines[i].Text, tt.endings[i])
			}
			if !ok {
				t.Errorf("got %s", texts(lines))
			}
		})
	}
}
