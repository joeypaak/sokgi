package app

import (
	"context"
	"errors"
	"testing"

	"github.com/joeypaak/sokgi/internal/paths"
)

func TestNoRestartWhileImporting(t *testing.T) {
	restarted := false
	svc, err := New(paths.Dirs{Data: t.TempDir(), Models: t.TempDir()}, Platform{Updates: Updates{
		Check:   func(context.Context) (string, error) { return "9.0.0", nil },
		Install: func(context.Context) error { return nil },
		Restart: func(context.Context) error { restarted = true; return nil },
	}})
	if err != nil {
		t.Fatal(err)
	}
	defer svc.close()

	svc.engineMu.Lock() // An import or re-transcription is running.
	err = svc.RestartToUpdate(context.Background())
	svc.engineMu.Unlock()
	if !errors.Is(err, errBusy) || restarted {
		t.Fatalf("restarted=%v, err=%v", restarted, err)
	}
	if err := svc.RestartToUpdate(context.Background()); err != nil || !restarted {
		t.Fatalf("restarted=%v, err=%v", restarted, err)
	}
}
