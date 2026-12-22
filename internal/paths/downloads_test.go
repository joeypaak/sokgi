package paths

import (
	"path/filepath"
	"runtime"
	"testing"
)

func TestXDGDownloads(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("Linux paths")
	}
	tests := []struct{ file, want string }{
		{"# made by xdg-user-dirs-update\nXDG_DESKTOP_DIR=\"$HOME/바탕화면\"\nXDG_DOWNLOAD_DIR=\"$HOME/다운로드\"\n", "/home/kim/다운로드"},
		{`XDG_DOWNLOAD_DIR="/mnt/big/files"`, "/mnt/big/files"},
		{`#XDG_DOWNLOAD_DIR="$HOME/old"`, ""},
		{`XDG_DOWNLOAD_DIR="$HOME/"`, ""},
		{"", ""},
	}
	for _, tt := range tests {
		if got := xdgDownloads(tt.file, "/home/kim"); got != tt.want {
			t.Errorf("%q: got %q, want %q", tt.file, got, tt.want)
		}
	}
}

func TestDownloads(t *testing.T) {
	dir, err := Downloads()
	if err != nil || !filepath.IsAbs(dir) {
		t.Fatalf("got %q, %v", dir, err)
	}
}
