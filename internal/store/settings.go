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
	Layout                string  `json:"layout"`     // "standard", "paper" or "large-paper"
	Animations            string  `json:"animations"` // "vivid" or "reduced"
	UILanguage            string  `json:"uiLanguage"` // "system", "ko", "en", "zh-Hans" or "ja"
	ShowTimestamps        bool    `json:"showTimestamps"`
	AutoScroll            bool    `json:"autoScroll"`
	FontSize              float64 `json:"fontSize"` // of the transcript, in px
	DefaultModel          string  `json:"defaultModel"`
	DefaultLanguage       string  `json:"defaultLanguage"`
	DefaultTranscriptMode string  `json:"defaultTranscriptMode"`
	DefaultAudioSource    string  `json:"defaultAudioSource"` // "mic", "system" or "both"
	AudioFormat           string  `json:"audioFormat"`
	GlobalShortcut        *string `json:"globalShortcut"`
	AutoCheckUpdates      bool    `json:"autoCheckUpdates"`
	DefaultConversation   bool    `json:"defaultConversation"` // For new Sessions.
	Device                string  `json:"device"`              // That speech models run on, see asr.Automatic.
	DownloadLocation      string  `json:"downloadLocation"`    // For exports: "" (the Downloads folder), AskForLocation or a folder.

	Introduced bool     `json:"introduced"` // The introduction was finished or skipped.
	SeenTips   []string `json:"seenTips"`   // Tips show once. The page knows which there are.
}

// LayoutLargePaper is the Layout whose sheet includes the top bar.
const LayoutLargePaper = "large-paper"

// AskForLocation is the DownloadLocation that shows a save window every time.
const AskForLocation = "ask"

// DefaultSettings are used until the user changes something.
// DefaultModel is empty on purpose: there is no Default model until the
// user picks one in the Introduction (see GLOSSARY.md).
func DefaultSettings() Settings {
	return Settings{
		Theme:                 "system",
		Design:                "soft",
		Layout:                "standard",
		Animations:            "vivid",
		UILanguage:            "system",
		ShowTimestamps:        true,
		AutoScroll:            true,
		FontSize:              15.5,
		DefaultModel:          "",
		DefaultLanguage:       "Auto-detect",
		DefaultTranscriptMode: "clean",
		DefaultAudioSource:    "mic",
		AudioFormat:           "m4a",
		AutoCheckUpdates:      true,
		SeenTips:              []string{},
	}
}

const settingsKey = "settings"

// Settings reads the saved settings. Fields missing from the saved JSON (for
// example, ones added in a newer version) keep their default values, and
// unreadable JSON falls back to the defaults instead of failing.
func (s *Store) Settings() (Settings, error) {
	out := DefaultSettings()
	if err := s.GetJSON(settingsKey, &out); err != nil {
		return out, err
	}

	// Version 2.0 saved the text size as a word. json.Unmarshal can't put a word
	// into a number, so it left the default there; translate the word instead.
	//
	// Go note: `any` accepts whatever type the JSON has. Comparing it with a
	// string is false, not an error, when it holds a number.
	var old struct {
		FontSize any `json:"fontSize"`
	}
	err := s.GetJSON(settingsKey, &old)
	switch old.FontSize {
	case "compact":
		out.FontSize = 14
	case "large":
		out.FontSize = 17
	}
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
