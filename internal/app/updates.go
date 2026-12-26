package app

import (
	"context"
	"errors"
)

// Updates is the part of the Wails updater that Sokgi uses.
// internal/desktop connects it, because only the running app has one.
type Updates struct {
	Check   func(ctx context.Context) (version string, err error) // "" when Sokgi is up to date.
	Install func(ctx context.Context) error                       // Downloads and checks what Check found.
	Restart func(ctx context.Context) error                       // Swaps the app and opens it again.
}

var errBusy = errors.New("Sokgi is still recording or transcribing")

// CheckForUpdate returns the version of a newer Sokgi, or "" if there is none.
func (s *Service) CheckForUpdate(ctx context.Context) (string, error) {
	return s.platform.Updates.Check(ctx)
}

// InstallUpdate downloads the version that CheckForUpdate found. The app stays
// open; RestartToUpdate finishes the update.
func (s *Service) InstallUpdate(ctx context.Context) error {
	return s.platform.Updates.Install(ctx)
}

// RestartToUpdate quits Sokgi and opens the new version. It refuses while
// that would cut something off.
func (s *Service) RestartToUpdate(ctx context.Context) error {
	if !s.reserveEngine() {
		return errBusy
	}
	// Restart may call ServiceShutdown before returning. Leave the lock
	// available for shutdown while keeping new jobs out.
	s.restarting = true
	s.engineMu.Unlock()
	if err := s.platform.Updates.Restart(ctx); err != nil {
		s.engineMu.Lock()
		s.restarting = false
		s.engineMu.Unlock()
		return err
	}
	return nil
}
