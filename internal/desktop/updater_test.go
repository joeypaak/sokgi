package desktop

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"runtime"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/updater"
	"github.com/wailsapp/wails/v3/pkg/updater/providers/github"
)

func TestUpdateNeedsAChecksum(t *testing.T) {
	file := map[string]string{
		"darwin/arm64":  "Sokgi_9.0.0_aarch64.app.tar.gz",
		"windows/amd64": "Sokgi_9.0.0_x64-setup.exe",
	}[runtime.GOOS+"/"+runtime.GOARCH]
	if file == "" {
		t.Skip("no updates for this computer yet")
	}
	for _, withSums := range []bool{true, false} {
		// httptest starts a small web server that plays GitHub.
		var server *httptest.Server
		server = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.URL.Path == "/sums" {
				fmt.Fprintf(w, "%064d  %s\n", 0, file)
				return
			}
			sums := ""
			if withSums {
				sums = fmt.Sprintf(`, {"id": 3, "name": "SHA256SUMS", "url": "%s/sums"}`, server.URL)
			}
			fmt.Fprintf(w, `{"tag_name": "v9.0.0", "assets": [
				{"id": 1, "name": "Sokgi_9.0.0_aarch64.dmg"}, {"id": 2, "name": "%s"}%s]}`, file, sums)
		}))
		defer server.Close()

		source, err := github.New(github.Config{Repository: "a/b", BaseURL: server.URL,
			AssetMatcher: updateFile, ChecksumAsset: "SHA256SUMS"})
		if err != nil {
			t.Fatal(err)
		}
		release, err := checkedSource{source}.Check(context.Background(), updater.CheckRequest{CurrentVersion: "2.0.0"})
		if withSums && (err != nil || release == nil || release.Artifact.Filename != file) {
			t.Errorf("with a checksum: got %+v, %v", release, err)
		}
		if !withSums && err == nil {
			t.Error("a release without a checksum must be refused")
		}
	}
}
