package app

import (
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/joeypaak/sokgi/internal/models"
	"github.com/joeypaak/sokgi/internal/store"
)

// Follows a word through everything that writes text. 맥박 and 호흡 stand for
// words that the model gets wrong.
func TestMyWords(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	svc, _ := newTestService(t)
	file := filepath.Join(t.TempDir(), "words.aiff")
	if out, err := exec.Command("say", "-v", "Yuna", "-o", file,
		"오늘 실습에서는 맥박과 호흡을 측정합니다.").CombinedOutput(); err != nil {
		t.Skipf("say: %v %s", err, out)
	}
	check := func(when string, sess store.Session, err error, want ...string) {
		t.Helper()
		if err != nil {
			t.Fatalf("%s: %v", when, err)
		}
		var text strings.Builder
		for _, s := range sess.Segments {
			text.WriteString(s.Text)
		}
		for _, w := range want {
			if !strings.Contains(text.String(), w) {
				t.Errorf("%s: no %q in %q", when, w, text.String())
			}
		}
	}

	// A file has no Session yet, so only words for all Sessions count.
	if _, err := svc.SaveWord(store.Word{Text: "심장 박동", HeardAs: []string{"맥박"}}); err != nil {
		t.Fatal(err)
	}
	sess, err := svc.TranscribeAudioFile(file, ImportOptions{Model: models.NanoID, Language: "Korean"})
	check("import", sess, err, "심장 박동과", "호흡을")

	if _, err := svc.SaveWord(store.Word{SessionID: &sess.ID, Text: "숨소리", HeardAs: []string{"호흡"}}); err != nil {
		t.Fatal(err)
	}
	changed, err := svc.CorrectSession(sess.ID)
	if err != nil || len(changed) != 1 {
		t.Fatalf("correct: %v %v", changed, err)
	}
	saved, err := svc.store.GetSession(sess.ID)
	check("correct", saved, err, "심장 박동과", "숨소리를") // 호흡을, but 숨소리를.

	again, err := svc.RetranscribeSession(sess.ID)
	check("re-transcribe", again, err, "심장 박동과", "숨소리를")
}
