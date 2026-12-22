//go:build !windows

package paths

import (
	"os"
	"path/filepath"
	"runtime"
)

func systemDownloads(home string) string {
	if runtime.GOOS != "linux" {
		return "" // On a Mac it is always ~/Downloads; Finder only translates the name.
	}
	config := os.Getenv("XDG_CONFIG_HOME")
	if config == "" {
		config = filepath.Join(home, ".config")
	}
	file, _ := os.ReadFile(filepath.Join(config, "user-dirs.dirs")) // no file: empty
	return xdgDownloads(string(file), home)
}
