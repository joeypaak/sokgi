package app

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/models"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/search"
	"github.com/joeypaak/sokgi/internal/store"
)

// newTestService builds a Service in a temp folder whose models folder
// links to real model files found on this machine (they are only read).
func newTestService(t *testing.T) (*Service, *[]string) {
	t.Helper()
	home, _ := os.UserHomeDir()
	var src string
	for _, d := range []string{os.Getenv("SOKGI_MODELS_DIR"),
		filepath.Join(home, "Library/Application Support/sh.paak.sokgi/models"),
		filepath.Join(home, "Library/Application Support/com.sokgi.app/models")} {
		if d != "" {
			if _, err := os.Stat(filepath.Join(d, "cohere-transcribe-2.0-nano-Q8_0.gguf")); err == nil {
				src = d
				break
			}
		}
	}
	if src == "" {
		t.Skip("Cohere Transcribe 2 Nano not found; set SOKGI_MODELS_DIR")
	}
	root := t.TempDir()
	dirs := paths.Dirs{Data: root, Models: filepath.Join(root, "models")}
	os.MkdirAll(dirs.Models, 0o755)
	for _, f := range []string{"cohere-transcribe-2.0-nano-Q8_0.gguf", "silero-vad-v6.2-F32.gguf",
		"Nemotron-3-Diarization-Q8_0.gguf"} {
		if _, err := os.Stat(filepath.Join(src, f)); err == nil {
			os.Symlink(filepath.Join(src, f), filepath.Join(dirs.Models, f))
		}
	}
	var mu sync.Mutex
	var events []string
	svc, err := New(dirs, Platform{Emit: func(name string, _ any) {
		mu.Lock()
		events = append(events, name)
		mu.Unlock()
	}})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.close)
	return svc, &events
}

func TestCancelStreamingImport(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	svc, _ := newTestService(t)
	path := filepath.Join(t.TempDir(), "silence.wav")
	if err := audio.Encode(make([]float32, 4*audio.SampleRate), audio.WAV, path); err != nil {
		t.Fatal(err)
	}
	svc.platform.Emit = func(_ string, data any) {
		if p, ok := data.(ImportProgress); ok && p.Stage == "transcribing" && p.Percent >= 45 {
			svc.CancelImportTranscription()
		}
	}
	if _, err := svc.TranscribeAudioFile(path, ImportOptions{}); !errors.Is(err, asr.ErrCancelled) {
		t.Fatalf("cancelled import: %v", err)
	}
	if files, err := os.ReadDir(svc.dirs.Audio()); err != nil || len(files) != 0 {
		t.Fatalf("audio after cancellation: %v, %v", files, err)
	}
	if sessions, err := svc.ListSessions(); err != nil || len(sessions) != 0 {
		t.Fatalf("sessions after cancellation: %v, %v", sessions, err)
	}
	svc.platform.Emit = func(string, any) {}
	if sess, err := svc.TranscribeAudioFile(path, ImportOptions{}); err != nil || sess.AudioPath == nil {
		t.Fatalf("next import: %v, %v", sess.AudioPath, err)
	}
}

func TestImportSearchRetranscribeAndServeAudio(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	svc, events := newTestService(t)
	file := filepath.Join(t.TempDir(), "강의.aiff")
	if out, err := exec.Command("say", "-v", "Yuna", "-o", file,
		"오늘 실습에서는 맥박과 호흡을 측정합니다. 결과는 차트에 기록하세요.").CombinedOutput(); err != nil {
		t.Skipf("say: %v %s", err, out)
	}

	// No default model yet: Sokgi uses the one that is installed.
	if got := svc.resolveModel(""); got != models.NanoID {
		t.Fatalf("resolveModel picked %q", got)
	}

	set, _ := svc.GetSettings()
	set.DefaultModel = models.NanoID
	set.DefaultLanguage = "Korean"
	if err := svc.UpdateSettings(set); err != nil {
		t.Fatal(err)
	}

	sess, err := svc.TranscribeAudioFile(file, ImportOptions{})
	if err != nil {
		t.Fatal(err)
	}
	var text strings.Builder
	for _, s := range sess.Segments {
		text.WriteString(s.Text)
	}
	t.Logf("title %q, %.1fs, text %q", sess.Title, sess.DurationSec, text.String())
	if sess.Kind != "import" || sess.Title != "강의" || !strings.Contains(text.String(), "맥박") {
		t.Fatalf("unexpected import: %+v", sess)
	}
	if sess.AudioPath == nil || *sess.AudioFormat != "m4a" {
		t.Fatalf("audio copy not saved: %+v", sess)
	}
	if (*events)[len(*events)-1] != "import-progress" {
		t.Fatalf("events: %v", *events)
	}

	_ = svc.OpenSearch()
	found, err := svc.Search("호흡", []search.Item{{ID: "help", Title: "호흡 도움말"}, {ID: "other", Title: "설정"}})
	if err != nil || len(found.Sessions) != 1 || found.Sessions[0].ID != sess.ID || len(found.Commands) != 1 || found.Commands[0].ID != "help" {
		t.Fatalf("search: %v %+v", err, found)
	}

	again, err := svc.RetranscribeSession(sess.ID)
	if err != nil || len(again.Segments) == 0 {
		t.Fatalf("retranscribe: %v %+v", err, again)
	}

	url, err := svc.GetPlayableAudioURL(sess.ID)
	if err != nil || !strings.HasPrefix(url, AudioURLPrefix) {
		t.Fatalf("url %q %v", url, err)
	}
	h := AudioMiddleware(svc)(http.NotFoundHandler())
	req := httptest.NewRequest("GET", url, nil)
	req.Header.Set("Range", "bytes=0-99")
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != http.StatusPartialContent || rec.Body.Len() != 100 {
		t.Fatalf("range request: %d, %d bytes", rec.Code, rec.Body.Len())
	}

	if err := svc.DeleteSession(sess.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(*sess.AudioPath); !os.IsNotExist(err) {
		t.Fatal("audio file should be deleted with the session")
	}
}

func TestConversationWithRealVoices(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	svc, _ := newTestService(t)
	if _, err := svc.models.Path(models.SpeakersID); err != nil {
		t.Skip("speaker model not found; set SOKGI_MODELS_DIR")
	}
	// A nurse and a patient take turns.
	var pcm []float32
	for i, text := range []string{
		"Good morning. How did you sleep last night?",
		"Not very well. My leg hurt until about three o'clock.",
		"I am sorry to hear that. I will bring you something for the pain.",
		"Thank you, that is very kind of you.",
	} {
		file := filepath.Join(t.TempDir(), "voice.aiff")
		if out, err := exec.Command("say", "-v", []string{"Samantha", "Daniel"}[i%2], "-o", file, text).CombinedOutput(); err != nil {
			t.Skipf("say: %v %s", err, out)
		}
		voice, err := audio.DecodeAll(file)
		if err != nil {
			t.Fatal(err)
		}
		pcm = append(append(pcm, voice...), make([]float32, audio.SampleRate/4)...)
	}
	file := filepath.Join(t.TempDir(), "Round.wav")
	if err := audio.Encode(pcm, audio.WAV, file); err != nil {
		t.Fatal(err)
	}
	speakers := func(sess store.Session) string {
		out := ""
		for _, s := range sess.Segments {
			who := "?"
			if s.Speaker != nil {
				who = *s.Speaker
			}
			t.Logf("%s  %5.1f  %s", who, s.TimestampSec, s.Text)
			if !strings.HasSuffix(out, who) {
				out += who
			}
		}
		return out
	}

	yes, no := true, false
	sess, err := svc.TranscribeAudioFile(file, ImportOptions{Language: "English", Conversation: &yes})
	if err != nil {
		t.Fatal(err)
	}
	if got := speakers(sess); got != "1212" || !sess.Conversation {
		t.Errorf("speakers %s, want 1212", got)
	}
	// Transcribing again keeps who is who, and so the names stay right.
	if err := svc.SetSpeaker(sess.ID, []string{sess.Segments[0].ID}, "5"); err != nil {
		t.Fatal(err)
	}
	svc.RenameSpeaker(sess.ID, "2", "Mr. Lee")
	sess, err = svc.RetranscribeSession(sess.ID)
	if err != nil || sess.SpeakerNames["2"] != "Mr. Lee" {
		t.Fatal(err, sess.SpeakerNames)
	}
	if got := speakers(sess); len(got) != 4 || got[1] != '2' || got[3] != '2' || got[0] != got[2] {
		t.Errorf("speakers %s after transcribing again, want x2x2", got)
	}

	// A Session from transcription mode can become a conversation later.
	plain, err := svc.TranscribeAudioFile(file, ImportOptions{Language: "English", Conversation: &no})
	if err != nil {
		t.Fatal(err)
	}
	if got := speakers(plain); got != "?" {
		t.Errorf("speakers %s in transcription mode", got)
	}
	later, err := svc.RecognizeSpeakers(plain.ID)
	if err != nil {
		t.Fatal(err)
	}
	if got := speakers(later); strings.Contains(got, "?") || !strings.Contains(got, "2") {
		t.Errorf("speakers %s afterwards", got)
	}
	for i, s := range later.Segments {
		if s.Text != plain.Segments[i].Text {
			t.Error("finding the speakers changed the text")
		}
	}

	// The model can go away while it is loaded.
	if err := svc.DeleteModel(models.SpeakersID); err != nil {
		t.Fatal(err)
	}
	if sess, err = svc.RetranscribeSession(plain.ID); err != nil || len(sess.Segments) == 0 {
		t.Error("transcribing must work without the speaker model:", err)
	}
}

func TestLargePaperNeedsATallBar(t *testing.T) {
	var got []bool
	svc, err := New(paths.Dirs{Data: t.TempDir(), Models: t.TempDir()}, Platform{
		SetTallBar: func(tall bool) { got = append(got, tall) },
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.close)
	set, _ := svc.GetSettings()
	for _, layout := range []string{"large-paper", "paper", "standard"} {
		set.Layout = layout
		if err := svc.UpdateSettings(set); err != nil {
			t.Fatal(err)
		}
	}
	if want := []bool{true, false, false}; !slices.Equal(got, want) {
		t.Errorf("tall bar: got %v, want %v", got, want)
	}
}

func TestMenuPickSaysWhichMenu(t *testing.T) {
	var got []any
	svc, err := New(paths.Dirs{Data: t.TempDir(), Models: t.TempDir()}, Platform{
		Emit: func(name string, data any) { got = append(got, name, data) },
		ShowMenu: func(labels []string, x, y int, picked func(int)) {
			if !slices.Equal(labels, []string{"Copy", "", "Edit"}) || x != 10 || y != 20 {
				t.Errorf("menu: %q at %d, %d", labels, x, y)
			}
			picked(2)
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(svc.close)
	svc.ShowMenu(7, []string{"Copy", "", "Edit"}, 10, 20)
	if want := []any{"menu-picked", MenuPick{Menu: 7, Item: 2}}; !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

// Choosing a Model that isn't downloaded must not end in another one's text.
func TestNoOtherModelQuietly(t *testing.T) {
	svc, _ := newTestService(t)
	const missing = models.Qwen17BID
	audioFile := filepath.Join(t.TempDir(), "any.wav")
	if _, err := svc.TranscribeAudioFile(audioFile, ImportOptions{Model: missing}); !errors.Is(err, models.ErrNotInstalled) {
		t.Errorf("import: %v", err)
	}
	sess, err := svc.store.CreateSession(store.NewSession{Title: "x", Kind: "live", Model: missing})
	if err != nil {
		t.Fatal(err)
	}
	if err := svc.store.SetAudio(sess.ID, &audioFile, nil, 1); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.RetranscribeSession(sess.ID); !errors.Is(err, models.ErrNotInstalled) {
		t.Errorf("re-transcribe: %v", err)
	}
	if after, _ := svc.store.GetSession(sess.ID); after.Model != missing {
		t.Errorf("the model changed to %q", after.Model)
	}
}

func TestAppleSpeechOnlyForExistingChoices(t *testing.T) {
	svc, _, _ := exportService(t, Platform{})
	set := store.DefaultSettings()
	set.DefaultModel = "apple-speech-ko"
	if err := svc.store.SaveSettings(set); err != nil {
		t.Fatal(err)
	}
	if got, err := svc.GetSettings(); err != nil || got.DefaultModel != "" {
		t.Fatalf("default: %q, %v", got.DefaultModel, err)
	}
	if sess, err := svc.CreateSession(CreateSessionInput{}); err != nil || sess.Model != "" {
		t.Fatalf("new session: %q, %v", sess.Model, err)
	}
	if got := svc.resolveModel(""); got != "" {
		t.Fatalf("chose %q without an installed speech model", got)
	}
	if got := svc.resolveModel(set.DefaultModel); got != set.DefaultModel {
		t.Fatalf("changed an existing session's choice to %q", got)
	}
}

func TestRecordingRequiresSelectedModel(t *testing.T) {
	svc, sess, _ := exportService(t, Platform{})
	// A file of the expected size is enough for the catalog to see an
	// alternative. No real model, microphone or user session is needed.
	nano, err := svc.models.Find(models.NanoID)
	if err != nil {
		t.Fatal(err)
	}
	q := nano.Quants[0]
	path := filepath.Join(svc.dirs.Models, q.Filename)
	if err := os.WriteFile(path, nil, 0600); err != nil {
		t.Fatal(err)
	}
	if err := os.Truncate(path, q.SizeBytes); err != nil {
		t.Fatal(err)
	}
	if svc.resolveModel("") != models.NanoID {
		t.Fatal("expected an available model for an unset choice")
	}
	missing := "tinyasr-ko"
	if err := svc.UpdateSessionMeta(sess.ID, store.MetaPatch{Model: &missing}); err != nil {
		t.Fatal(err)
	}
	if got := svc.resolveModel(missing); got != missing {
		t.Fatalf("silently substituted %q", got)
	}
	if _, err := svc.StartRecording(sess.ID); !errors.Is(err, models.ErrNotInstalled) {
		t.Fatalf("start: %v", err)
	}
	after, err := svc.store.GetSession(sess.ID)
	if err != nil || after.Model != missing || after.Language != "Korean" {
		t.Fatalf("session changed: %q %q, %v", after.Model, after.Language, err)
	}
}

func TestEngineReservedForWholeJob(t *testing.T) {
	svc, sess, _ := exportService(t, Platform{})
	if !svc.reserveEngine() {
		t.Fatal("engine already reserved")
	}
	defer svc.engineMu.Unlock()
	_, startErr := svc.StartRecording(sess.ID)
	_, fileErr := svc.TranscribeAudioFile("missing.wav", ImportOptions{})
	_, againErr := svc.RetranscribeSession(sess.ID)
	for _, err := range []error{startErr, fileErr, againErr, svc.DeleteModel("missing")} {
		if !errors.Is(err, errBusy) {
			t.Fatalf("expected busy, got %v", err)
		}
	}
}
