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

	svc.importCancel = func() {} // An Import is running.
	if err := svc.RestartToUpdate(context.Background()); !errors.Is(err, errBusy) || restarted {
		t.Fatalf("restarted=%v, err=%v", restarted, err)
	}
	svc.importCancel = nil
	if err := svc.RestartToUpdate(context.Background()); err != nil || !restarted {
		t.Fatalf("restarted=%v, err=%v", restarted, err)
	}
}
