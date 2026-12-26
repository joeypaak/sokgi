package app

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/store"
	"github.com/joeypaak/sokgi/internal/transcribe"
)

func TestDeleteRemovesPlaybackCopy(t *testing.T) {
	for _, what := range []string{"session", "audio"} {
		t.Run(what, func(t *testing.T) {
			svc, session, _ := exportService(t, Platform{})
			cached := svc.playbackCache(session.ID)
			if err := os.WriteFile(cached, []byte("cached"), 0600); err != nil {
				t.Fatal(err)
			}
			remove := svc.DeleteSessionAudio
			if what == "session" {
				remove = svc.DeleteSession
			}
			if err := remove(session.ID); err != nil {
				t.Fatal(err)
			}
			for _, path := range []string{cached, *session.AudioPath} {
				if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
					t.Fatalf("expected %s to be gone: %v", path, err)
				}
			}
			got, err := svc.store.GetSession(session.ID)
			if what == "audio" && (err != nil || got.AudioPath != nil || got.Title != session.Title) {
				t.Fatalf("session after deleting audio: %+v %v", got, err)
			}
			if what == "session" && !errors.Is(err, store.ErrNotFound) {
				t.Fatalf("session remains: %v", err)
			}
		})
	}
}

func TestFailedCacheRemovalKeepsRecording(t *testing.T) {
	svc, session, _ := exportService(t, Platform{})
	blocked := filepath.Join(svc.playbackCache(session.ID), "child")
	if err := os.MkdirAll(blocked, 0700); err != nil {
		t.Fatal(err)
	}
	if err := svc.DeleteSessionAudio(session.ID); err == nil {
		t.Fatal("expected removal error")
	}
	wantFile(t, *session.AudioPath, "the recording")
	if err := svc.DeleteSession(session.ID); err == nil {
		t.Fatal("expected session removal error")
	}
}

func TestImportKeepsTextIfAudioCannotBeSaved(t *testing.T) {
	svc, _, _ := exportService(t, Platform{})
	svc.dirs.Data = t.TempDir() // No audio directory; the database is still writable.
	res := transcribe.Result{DurationSec: 1, Chunks: []asr.Chunk{{Text: "hello", EndSec: 1}}}
	stream := audio.NewStream(svc.dirs.Audio(), audio.WAV)
	defer stream.Close()
	_ = stream.Write([]float32{1})
	sess, err := svc.saveImport(store.NewSession{Kind: "import"}, res, stream, audio.WAV)
	if err != nil || sess.AudioPath != nil || len(sess.Segments) != 1 || sess.Segments[0].Text != "hello" {
		t.Fatalf("partial import: %+v %v", sess, err)
	}
}
