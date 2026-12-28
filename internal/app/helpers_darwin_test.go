//go:build integration && darwin

package app

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/segmenter"
)

// Run this test binary beside the two helpers. Uses a temporary data directory
// and a pre-downloaded English TinyASR pack. Never installs Apple assets.
func TestSpeechHelpers(t *testing.T) {
	root := t.TempDir()
	svc, err := New(paths.Dirs{Data: root, Models: filepath.Join(root, "models")}, Platform{Emit: func(string, any) {}})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.close()
	sample := filepath.Join(root, "meeting.aiff")
	if err := exec.Command("say", "-v", "Samantha", "-o", sample, "Welcome to the meeting. Let's talk about our plans for tomorrow.").Run(); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"tinyasr-en", "apple-speech-en"} {
		t.Run(id, func(t *testing.T) {
			if os.Getenv("TINYASR_EN") == "" && id == "tinyasr-en" {
				t.Skip("set TINYASR_EN to the English pack")
			}
			m, err := svc.models.Find(id)
			if err != nil {
				t.Fatal(err)
			}
			if m.System {
				if !m.Installed {
					t.Skip("English speech pack not installed")
				}
				if err := svc.DeleteModel(id); err == nil {
					t.Fatal("system pack should be protected")
				}
			} else {
				if err := os.Symlink(os.Getenv("TINYASR_EN"), filepath.Join(root, "models", m.Filename)); err != nil {
					t.Fatal(err)
				}
			}
			sess, err := svc.TranscribeAudioFile(sample, ImportOptions{Model: id})
			if err != nil {
				t.Fatal(err)
			}
			// Feed the same speech through the live draft path, without touching a microphone.
			pcm, err := audio.DecodeAll(sample)
			if err != nil {
				t.Fatal(err)
			}
			live := segmenter.New(svc.transcriber(sess.ID), nil, request("English", "clean"), 0)
			var draft string
			for start := 0; start < len(pcm); start += audio.SampleRate {
				if _, err = live.Push(t.Context(), pcm[start:min(start+audio.SampleRate, len(pcm))]); err != nil {
					t.Fatal(err)
				}
				if _, err = live.Draft(t.Context()); err != nil {
					t.Fatal(err)
				}
				if text, _ := live.Open(); text != "" {
					draft = text
				}
			}
			if draft == "" {
				t.Error("no live draft")
			}
			if _, err = live.Finish(t.Context()); err != nil {
				t.Fatal(err)
			}
			for i := 0; i < 2; i++ {
				if i == 1 {
					sess, err = svc.RetranscribeSession(sess.ID)
					if err != nil {
						t.Fatal(err)
					}
				}
				var text string
				for _, seg := range sess.Segments {
					text += strings.ToLower(seg.Text)
				}
				t.Log(text)
				if sess.Model != id || sess.Language != "English" || !strings.Contains(text, "meeting") || !strings.Contains(text, "tomorrow") {
					t.Errorf("incomplete %s transcript", id)
				}
			}
		})
	}
}
