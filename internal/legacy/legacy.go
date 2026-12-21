// Package legacy brings data over from Sokgi 1 (the Tauri app) once.
//
// Sokgi 1 kept everything under the "com.sokgi.app" data folder. We read
// its database without changing it, copy Sessions and their audio into
// Sokgi 2's folder, and move (not copy) the model files, which can be
// gigabytes. The old folder stays as a backup until the user deletes it.
package legacy

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/models"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/store"
)

// Status says what an import would bring over.
type Status struct {
	Available bool   `json:"available"` // There is Sokgi 1 data that was not imported or dismissed yet.
	Found     bool   `json:"found"`     // There is Sokgi 1 data at all (for the Settings row).
	Done      bool   `json:"done"`      // It was already imported.
	Sessions  int    `json:"sessions"`
	Models    int    `json:"models"`
	Folder    string `json:"folder"`
}

// Result says what an import did.
type Result struct {
	Sessions int      `json:"sessions"`
	Models   int      `json:"models"`
	Skipped  []string `json:"skipped"` // Things that could not be brought over, with reasons.
}

const stateKey = "legacy_import"

type state struct {
	Done      bool `json:"done"`
	Dismissed bool `json:"dismissed"`
}

// Check looks for Sokgi 1 data.
func Check(old paths.Dirs, st *store.Store) Status {
	var s state
	_ = st.GetJSON(stateKey, &s)
	out := Status{Folder: old.Data, Done: s.Done}
	db, err := openOld(old)
	if err != nil {
		return out
	}
	defer db.Close()
	_ = db.QueryRow(`SELECT COUNT(*) FROM sessions`).Scan(&out.Sessions)
	out.Models = len(movableModels(old.Models))
	out.Found = out.Sessions > 0 || out.Models > 0
	out.Available = out.Found && !s.Done && !s.Dismissed
	return out
}

// Dismiss remembers that the user does not want to import.
func Dismiss(st *store.Store) error {
	return st.SetJSON(stateKey, state{Dismissed: true})
}

func openOld(old paths.Dirs) (*sql.DB, error) {
	if _, err := os.Stat(old.Database()); err != nil {
		return nil, err
	}
	// mode=ro opens read-only: nothing we do can change Sokgi 1's data.
	db, err := sql.Open("sqlite", "file:"+old.Database()+"?mode=ro&_pragma=busy_timeout(5000)")
	if err != nil {
		return nil, err
	}
	if err := db.Ping(); err != nil {
		db.Close()
		return nil, err
	}
	return db, nil
}

// movableModels lists the .gguf files to bring over: everything except
// Whisper, which Sokgi 2 does not support.
func movableModels(dir string) []string {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var out []string
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.EqualFold(filepath.Ext(name), ".gguf") || strings.Contains(strings.ToLower(name), "whisper") {
			continue
		}
		out = append(out, name)
	}
	return out
}

// Run imports everything. It is safe to run again: Sessions that already
// exist are skipped.
func Run(old, cur paths.Dirs, st *store.Store) (Result, error) {
	var res Result
	db, err := openOld(old)
	if err != nil {
		return res, fmt.Errorf("open Sokgi 1 data: %w", err)
	}
	defer db.Close()

	sessions, err := readSessions(db)
	if err != nil {
		return res, err
	}
	for _, sess := range sessions {
		if sess.AudioPath != nil {
			if p, err := copyAudio(*sess.AudioPath, cur.Audio()); err == nil {
				sess.AudioPath = &p
			} else {
				sess.AudioPath, sess.AudioFormat = nil, nil
				res.Skipped = append(res.Skipped, fmt.Sprintf("audio of %q: %v", sess.Title, err))
			}
		}
		if strings.Contains(sess.Model, "whisper") {
			// The transcript stays; re-transcribing will use the default model.
			sess.Model = ""
		}
		inserted, err := st.InsertSession(sess)
		if err != nil {
			res.Skipped = append(res.Skipped, fmt.Sprintf("session %q: %v", sess.Title, err))
			continue
		}
		if inserted {
			res.Sessions++
		}
	}

	for _, name := range movableModels(old.Models) {
		if err := moveFile(filepath.Join(old.Models, name), filepath.Join(cur.Models, name)); err != nil {
			res.Skipped = append(res.Skipped, fmt.Sprintf("model %s: %v", name, err))
			continue
		}
		res.Models++
	}

	if err := importSettings(db, st, cur.Models); err != nil {
		res.Skipped = append(res.Skipped, "settings: "+err.Error())
	}
	return res, st.SetJSON(stateKey, state{Done: true})
}

func readSessions(db *sql.DB) ([]store.Session, error) {
	rows, err := db.Query(`SELECT id, kind, title, pinned, created_at, updated_at, duration_sec,
		language, model, transcript_mode, audio_source, audio_path, audio_format, notes FROM sessions`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []store.Session
	for rows.Next() {
		var s store.Session
		if err := rows.Scan(&s.ID, &s.Kind, &s.Title, &s.Pinned, &s.CreatedAt, &s.UpdatedAt, &s.DurationSec,
			&s.Language, &s.Model, &s.TranscriptMode, &s.AudioSource, &s.AudioPath, &s.AudioFormat, &s.Notes); err != nil {
			return nil, err
		}
		if s.Kind == "upload" { // Sokgi before 1.2 called Imports "upload".
			s.Kind = "import"
		}
		out = append(out, s)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range out {
		segs, err := db.Query(`SELECT id, timestamp_sec, end_sec, speaker, text FROM segments
			WHERE session_id = ? ORDER BY position, timestamp_sec`, out[i].ID)
		if err != nil {
			return nil, err
		}
		for segs.Next() {
			var seg store.Segment
			if err := segs.Scan(&seg.ID, &seg.TimestampSec, &seg.EndSec, &seg.Speaker, &seg.Text); err != nil {
				segs.Close()
				return nil, err
			}
			out[i].Segments = append(out[i].Segments, seg)
		}
		segs.Close()
	}
	return out, nil
}

// importSettings maps Sokgi 1's shared and desktop settings onto Sokgi 2's.
func importSettings(db *sql.DB, st *store.Store, modelsDir string) error {
	cur, err := st.Settings()
	if err != nil {
		return err
	}
	for _, key := range []string{"app_settings", "shared_settings", "desktop_settings"} {
		var raw string
		if err := db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&raw); err != nil {
			continue
		}
		// Unmarshal only overwrites the fields present in the JSON, so
		// later keys refine earlier ones.
		_ = json.Unmarshal([]byte(raw), &cur)
	}
	cur.AudioFormat = string(audio.ParseFormat(cur.AudioFormat))
	if strings.Contains(cur.DefaultModel, "whisper") {
		cur.DefaultModel = ""
	}
	if cur.DefaultModel != "" {
		// Sokgi 1 defaulted to Nano without asking. Keep the default only
		// if that model is really installed now; otherwise Model
		// onboarding will ask.
		if mm, err := models.NewManager(modelsDir); err != nil {
			cur.DefaultModel = ""
		} else if _, err := mm.Path(cur.DefaultModel); err != nil {
			cur.DefaultModel = ""
		}
	}
	return st.SaveSettings(cur)
}

func copyAudio(src, dir string) (string, error) {
	in, err := os.Open(src)
	if err != nil {
		return "", err
	}
	defer in.Close()
	dest := filepath.Join(dir, filepath.Base(src))
	if _, err := os.Stat(dest); err == nil {
		return dest, nil // Already copied by an earlier run.
	}
	out, err := os.Create(dest + ".part")
	if err != nil {
		return "", err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		os.Remove(dest + ".part")
		return "", err
	}
	if err := out.Close(); err != nil {
		return "", err
	}
	return dest, os.Rename(dest+".part", dest)
}

// moveFile renames src to dest. Rename is instant on the same disk; across
// disks it fails, and we copy then delete instead.
func moveFile(src, dest string) error {
	if _, err := os.Stat(dest); err == nil {
		return nil // Already there.
	}
	if err := os.Rename(src, dest); err == nil {
		return nil
	}
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dest + ".part")
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		os.Remove(dest + ".part")
		return err
	}
	if err := out.Close(); err != nil {
		return err
	}
	if err := os.Rename(dest+".part", dest); err != nil {
		return err
	}
	return os.Remove(src)
}
