package models

import (
	"context"
	"errors"
	"testing"
)

func TestDownloadOwnership(t *testing.T) {
	m, err := NewManager(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	const id = "tinyasr-ko"
	noop := func(context.Context) error { return nil }
	err = m.withDownload(t.Context(), id, func(ctx context.Context) error {
		if err := m.withDownload(ctx, id, noop); err == nil {
			t.Fatal("allowed duplicate install")
		}
		if err := m.withDownload(ctx, "tinyasr-en", noop); err != nil {
			t.Fatal(err)
		}
		m.CancelDownload(id)
		return ctx.Err()
	})
	if !errors.Is(err, context.Canceled) {
		t.Fatalf("cancel: %v", err)
	}
	if err := m.withDownload(t.Context(), id, noop); err != nil {
		t.Fatalf("retry: %v", err)
	}
}
