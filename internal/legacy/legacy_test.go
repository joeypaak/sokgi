package legacy

import (
	"database/sql"
	"os"
	"path/filepath"
	"testing"

	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/store"
)

// makeSokgi1 builds a small Sokgi 1 data folder with its 1.2 schema.
func makeSokgi1(t *testing.T) paths.Dirs {
	t.Helper()
	root := t.TempDir()
	old := paths.Dirs{Data: root, Models: filepath.Join(root, "models")}
	for _, d := range []string{old.Models, old.Audio()} {
		os.MkdirAll(d, 0o755)
	}
	db, err := sql.Open("sqlite", old.Database())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	audioPath := filepath.Join(old.Audio(), "s1.wav")
	os.WriteFile(audioPath, []byte("RIFF fake"), 0o644)
	stmts := []string{
		`CREATE TABLE sessions (id TEXT PRIMARY KEY, kind TEXT, title TEXT, pinned INTEGER, created_at TEXT,
			updated_at TEXT, duration_sec REAL, language TEXT, model TEXT, transcript_mode TEXT,
			audio_source TEXT, audio_path TEXT, audio_format TEXT, notes TEXT)`,
		`CREATE TABLE segments (id TEXT PRIMARY KEY, session_id TEXT, position INTEGER, timestamp_sec REAL,
			end_sec REAL, speaker TEXT, text TEXT)`,
		`CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT)`,
		`INSERT INTO sessions VALUES ('s1','upload','Lecture',1,'2026-01-01T00:00:00Z','2026-01-02T00:00:00Z',
			12,'Korean','whisper-large-v3-turbo','clean','mic','` + audioPath + `','wav','my notes')`,
		`INSERT INTO segments VALUES ('g1','s1',0,0,2,NULL,'첫 문장')`,
		`INSERT INTO segments VALUES ('g2','s1',1,2,4,NULL,'둘째 문장')`,
		`INSERT INTO settings VALUES ('shared_settings','{"defaultModel":"cohere-transcribe-2-nano","defaultLanguage":"Korean","audioFormat":"ogg"}')`,
		`INSERT INTO settings VALUES ('desktop_settings','{"theme":"light","fontSize":"large"}')`,
	}
	for _, s := range stmts {
		if _, err := db.Exec(s); err != nil {
			t.Fatal(err)
		}
	}
	os.WriteFile(filepath.Join(old.Models, "Qwen3-ASR-0.6B-Q8_0.gguf"), []byte("q"), 0o644)
	os.WriteFile(filepath.Join(old.Models, "whisper-large-v3-turbo-Q8_0.gguf"), []byte("w"), 0o644)
	return old
}

func TestImportFromSokgi1(t *testing.T) {
	old := makeSokgi1(t)
	root := t.TempDir()
	cur := paths.Dirs{Data: root, Models: filepath.Join(root, "models")}
	cur.CreateAll()
	st, err := store.Open(cur.Database())
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()

	status := Check(old, st)
	if !status.Available || status.Sessions != 1 || status.Models != 1 {
		t.Fatalf("status: %+v", status)
	}

	res, err := Run(old, cur, st)
	if err != nil {
		t.Fatal(err)
	}
	if res.Sessions != 1 || res.Models != 1 {
		t.Fatalf("result: %+v", res)
	}

	sess, err := st.GetSession("s1")
	if err != nil {
		t.Fatal(err)
	}
	if sess.Kind != "import" || sess.Model != "" || len(sess.Segments) != 2 || sess.Notes != "my notes" || !sess.Pinned {
		t.Fatalf("session: %+v", sess)
	}
	if sess.AudioPath == nil || filepath.Dir(*sess.AudioPath) != cur.Audio() {
		t.Fatalf("audio not copied into the new folder: %v", sess.AudioPath)
	}
	// Old audio stays (backup); Qwen moved; Whisper left behind.
	if _, err := os.Stat(filepath.Join(old.Audio(), "s1.wav")); err != nil {
		t.Fatal("old audio should stay as a backup")
	}
	if _, err := os.Stat(filepath.Join(cur.Models, "Qwen3-ASR-0.6B-Q8_0.gguf")); err != nil {
		t.Fatal("model not moved")
	}
	if _, err := os.Stat(filepath.Join(cur.Models, "whisper-large-v3-turbo-Q8_0.gguf")); err == nil {
		t.Fatal("whisper must not be brought over")
	}

	set, _ := st.Settings()
	if set.Theme != "light" || set.DefaultLanguage != "Korean" || set.AudioFormat != "m4a" {
		t.Fatalf("settings: %+v", set)
	}
	if set.DefaultModel != "" {
		t.Fatalf("Nano was not installed, so onboarding should choose: %q", set.DefaultModel)
	}

	if again := Check(old, st); again.Available {
		t.Fatal("import should not be offered twice")
	}
	if res2, err := Run(old, cur, st); err != nil || res2.Sessions != 0 {
		t.Fatalf("second run must not duplicate: %+v %v", res2, err)
	}
}
