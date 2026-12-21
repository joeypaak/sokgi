package app

import (
	"github.com/joeypaak/sokgi/internal/legacy"
	"github.com/joeypaak/sokgi/internal/paths"
)

// LegacyImportStatus reports whether Sokgi 1 data can be brought over.
func (s *Service) LegacyImportStatus() legacy.Status {
	old, err := paths.LegacyDirs()
	if err != nil {
		return legacy.Status{}
	}
	return legacy.Check(old, s.store)
}

// RunLegacyImport brings Sokgi 1's Sessions, audio, models and settings over.
func (s *Service) RunLegacyImport() (legacy.Result, error) {
	old, err := paths.LegacyDirs()
	if err != nil {
		return legacy.Result{}, err
	}
	res, err := legacy.Run(old, s.dirs, s.store)
	if err == nil {
		s.platform.Emit("data-changed", nil)
	}
	return res, err
}

// DismissLegacyImport stops offering the import.
func (s *Service) DismissLegacyImport() error { return legacy.Dismiss(s.store) }
