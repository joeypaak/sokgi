package desktop

import (
	"context"
	"errors"
	"net/http"
	"runtime"
	"strings"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/updater"
	"github.com/wailsapp/wails/v3/pkg/updater/providers/github"

	"github.com/joeypaak/sokgi/internal/app"
)

// updateAPI replaces GitHub's address in tests of the updater. A normal build
// leaves it empty. Set it with: go build -ldflags "-X github.com/joeypaak/sokgi/internal/desktop.updateAPI=http://..."
var updateAPI string

// setupUpdater lets the Service look for a newer Sokgi on GitHub Releases.
// Wails downloads it, checks it and swaps the app; the frontend shows the
// buttons (frontend/src/hooks/useUpdater.ts).
func setupUpdater(wails *application.App) error {
	if wails.Env.Info().Debug {
		return nil // `wails3 dev` must not replace itself with a release.
	}
	source, err := github.New(github.Config{
		Repository:    "joeypaak/sokgi",
		BaseURL:       updateAPI,
		AssetMatcher:  updateFile,
		ChecksumAsset: "SHA256SUMS",
		// The time limit covers the whole download, also on slow networks.
		HTTPClient: &http.Client{Timeout: 15 * time.Minute},
	})
	if err != nil {
		return err
	}
	return wails.Updater.Init(updater.Config{
		CurrentVersion: app.Version,
		Providers:      []updater.Provider{checkedSource{source}},
		Window:         updater.WindowNone, // Sokgi shows its own messages.
	})
}

// updateFile picks the file of a release that fits this computer.
func updateFile(_ updater.CheckRequest, files []github.ReleaseAsset) int {
	suffix, ok := map[string]string{
		"darwin/arm64":  "_aarch64.app.tar.gz",
		"windows/amd64": "_x64-setup.exe",
	}[runtime.GOOS+"/"+runtime.GOARCH]
	if !ok {
		return -1
	}
	for i, f := range files {
		if strings.HasSuffix(f.Name, suffix) {
			return i
		}
	}
	return -1
}

// checkedSource refuses a release without a checksum. Wails would install it
// unchecked.
//
// Go note: a struct that contains a type without a field name ("embedding")
// gets all its methods. Only Check is replaced here.
type checkedSource struct{ *github.Provider }

func (s checkedSource) Check(ctx context.Context, req updater.CheckRequest) (*updater.Release, error) {
	release, err := s.Provider.Check(ctx, req)
	if err == nil && release != nil && release.Verification == nil {
		return nil, errors.New("the release has no checksum")
	}
	return release, err
}
