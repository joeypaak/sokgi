// Package paths decides where Sokgi keeps its files on disk.
//
// Go note: a "package" is a folder of .go files that share one name. Other
// code imports it by its path ("github.com/joeypaak/sokgi/internal/paths")
// and uses only the names that start with a capital letter: here Dirs,
// ForCurrentUser and LegacyDirs. Lower-case names are private to the package.
// The "internal" folder adds one more rule: only code inside this module may
// import it.
package paths

import (
	"os"
	"path/filepath"
	"runtime"
)

// Identifier is Sokgi 2's reverse-DNS app id. It names the data folder.
// See docs/adr/0005-app-identifier.md for why it is not "com.sokgi.app".
const Identifier = "sh.paak.sokgi"

// LegacyIdentifier is the id Sokgi 1 (the Tauri app) used.
const LegacyIdentifier = "com.sokgi.app"

// Dirs groups the folders Sokgi uses. A struct is Go's version of a
// TypeScript interface with fields, or a Python dataclass.
type Dirs struct {
	// Data holds the database and saved audio.
	Data string
	// Models holds downloaded GGUF model files. On Windows it lives under
	// Local AppData, because Roaming may be synced between machines.
	Models string
}

// ForCurrentUser returns the folders for the logged-in user.
//
// Go note: functions can return several values. By convention the last one
// is an error, and callers check it with `if err != nil`.
func ForCurrentUser() (Dirs, error) {
	return under(Identifier)
}

// LegacyDirs returns where Sokgi 1 kept its data, for the one-time import.
func LegacyDirs() (Dirs, error) {
	return under(LegacyIdentifier)
}

func under(id string) (Dirs, error) {
	// os.UserConfigDir is ~/Library/Application Support on macOS,
	// %AppData% (Roaming) on Windows and ~/.config on Linux. Tauri used
	// ~/.local/share on Linux, so we follow that there.
	dataRoot, err := dataRoot()
	if err != nil {
		return Dirs{}, err
	}
	data := filepath.Join(dataRoot, id)
	models := filepath.Join(data, "models")
	if runtime.GOOS == "windows" {
		if local := os.Getenv("LOCALAPPDATA"); local != "" {
			models = filepath.Join(local, id, "models")
		}
	}
	return Dirs{Data: data, Models: models}, nil
}

func dataRoot() (string, error) {
	if runtime.GOOS == "linux" {
		if xdg := os.Getenv("XDG_DATA_HOME"); xdg != "" {
			return xdg, nil
		}
		home, err := os.UserHomeDir()
		if err != nil {
			return "", err
		}
		return filepath.Join(home, ".local", "share"), nil
	}
	return os.UserConfigDir()
}

// Database is the SQLite file.
func (d Dirs) Database() string { return filepath.Join(d.Data, "sokgi.db") }

// Audio is where recordings and imported audio copies are saved.
func (d Dirs) Audio() string { return filepath.Join(d.Data, "audio") }

// Cache holds files that can be recreated, such as playable copies of audio.
func (d Dirs) Cache() string { return filepath.Join(d.Data, "cache") }

// CreateAll makes every folder that does not exist yet.
//
// Go note: `(d Dirs)` before the name makes this a *method* on Dirs, called
// as dirs.CreateAll(). It is like `self` in Python, but you pick its name.
func (d Dirs) CreateAll() error {
	for _, dir := range []string{d.Data, d.Models, d.Audio(), d.Cache()} {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return err
		}
	}
	return nil
}
