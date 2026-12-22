package paths

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// Downloads is the folder where browsers put files for this user. Windows and
// Linux let people move or rename it, so systemDownloads asks them first.
//
// Go note: systemDownloads exists twice, in downloads_windows.go and in
// downloads_other.go. The compiler takes only the file that fits the system
// it builds for: by the "_windows" in the name, or by a //go:build line.
func Downloads() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
	if dir := systemDownloads(home); dir != "" {
		return dir, nil
	}
	return filepath.Join(home, "Downloads"), nil
}

var xdgDownload = regexp.MustCompile(`(?m)^\s*XDG_DOWNLOAD_DIR="(.*)"`)

// xdgDownloads finds the folder in Linux's user-dirs.dirs file, which has
// lines like XDG_DOWNLOAD_DIR="$HOME/다운로드". It returns "" if there is none.
func xdgDownloads(file, home string) string {
	m := xdgDownload.FindStringSubmatch(file)
	if m == nil {
		return ""
	}
	dir := filepath.Clean(strings.Replace(m[1], "$HOME", home, 1))
	if !filepath.IsAbs(dir) || dir == filepath.Clean(home) { // the home folder itself means "none"
		return ""
	}
	return dir
}
