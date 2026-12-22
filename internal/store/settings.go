package store

import (
	"database/sql"
	"encoding/json"
	"errors"
)

// Settings are the user's preferences. They are stored as one JSON value.
type Settings struct {
	Theme                 string  `json:"theme"`      // "system", "dark" or "light"
	Design                string  `json:"design"`     // "soft" or "flat"
	Animations            string  `json:"animations"` // "vivid" or "reduced"
	UILanguage            string  `json:"uiLanguage"` // "system", "ko", "en", "zh-Hans" or "ja"
	ShowTimestamps        bool    `json:"showTimestamps"`
	AutoScroll            bool    `json:"autoScroll"`
	FontSize              string  `json:"fontSize"` // "compact", "default" or "large"
	DefaultModel          string  `json:"defaultModel"`
	DefaultLanguage       string  `json:"defaultLanguage"`
	DefaultTranscriptMode string  `json:"defaultTranscriptMode"`
	AudioFormat           string  `json:"audioFormat"`
	GlobalShortcut        *string `json:"globalShortcut"`
	AutoCheckUpdates      bool    `json:"autoCheckUpdates"`
}

// DefaultSettings are used until the user changes something.
// DefaultModel is empty on purpose: there is no Default model until the
// user picks one during Model onboarding (see GLOSSARY.md).
func DefaultSettings() Settings {
	return Settings{
		Theme:                 "system",
		Design:                "soft",
		Animations:            "vivid",
		UILanguage:            "system",
		ShowTimestamps:        true,
		AutoScroll:            true,
		FontSize:              "default",
		DefaultModel:          "",
		DefaultLanguage:       "Auto-detect",
		DefaultTranscriptMode: "clean",
		AudioFormat:           "m4a",
		AutoCheckUpdates:      true,
	}
}

const settingsKey = "settings"

// Settings reads the saved settings. Fields missing from the saved JSON (for
// example, ones added in a newer version) keep their default values, and
// unreadable JSON falls back to the defaults instead of failing.
func (s *Store) Settings() (Settings, error) {
	out := DefaultSettings()
	err := s.GetJSON(settingsKey, &out)
	return out, err
}

// SaveSettings replaces the saved settings.
func (s *Store) SaveSettings(v Settings) error {
	return s.SetJSON(settingsKey, v)
}

// GetJSON decodes the value stored under key into dest. A missing key leaves
// dest untouched. Corrupt JSON is ignored the same way.
//
// Go note: `dest any` accepts a pointer to any type; json.Unmarshal fills it.
// Decoding into a struct that already holds defaults only overwrites the
// fields present in the JSON.
func (s *Store) GetJSON(key string, dest any) error {
	var raw string
	err := s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	_ = json.Unmarshal([]byte(raw), dest)
	return nil
}

// SetJSON stores v as JSON under key.
func (s *Store) SetJSON(key string, v any) error {
	raw, err := json.Marshal(v)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(`INSERT INTO settings (key, value) VALUES (?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, string(raw))
	return err
}
