package models

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

// httpClient has no overall timeout, because a 2 GB model can take a long
// time. Cancellation comes from the context instead.
var httpClient = &http.Client{}

// download streams one file to "<name>.part", hashing it as it goes, and
// renames it into place only when size and SHA-256 both match. A partly
// downloaded or tampered file is never mistaken for an installed Model.
func download(ctx context.Context, dir, id string, q Quant, report func(Progress)) (err error) {
	final := filepath.Join(dir, q.Filename)
	part := final + ".part"
	total := q.SizeBytes
	var written int64

	emit := func(status string) {
		p := Progress{ModelID: id, DownloadedBytes: written, TotalBytes: &total, Status: status}
		if total > 0 {
			p.Percent = float64(written) * 100 / float64(total)
		}
		if report != nil {
			report(p)
		}
	}

	// A deferred function with a named result (err) can see how the function
	// ended and clean up. This one runs on every return below.
	defer func() {
		if err != nil {
			os.Remove(part)
			if errors.Is(err, context.Canceled) {
				emit("cancelled")
			} else {
				emit("failed")
			}
		}
	}()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, q.DownloadURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Sokgi/2")
	resp, err := httpClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("download %s: server answered %s", q.Filename, resp.Status)
	}

	out, err := os.Create(part)
	if err != nil {
		return err
	}
	defer out.Close()

	hash := sha256.New()
	// io.MultiWriter sends every chunk to both the file and the hash.
	sink := io.MultiWriter(out, hash)
	buf := make([]byte, 256*1024)
	lastReport := time.Time{}
	emit("downloading")
	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if written+int64(n) > total {
				return errors.New("model file is larger than expected")
			}
			if _, err := sink.Write(buf[:n]); err != nil {
				return err
			}
			written += int64(n)
			if time.Since(lastReport) > 150*time.Millisecond {
				emit("downloading")
				lastReport = time.Now()
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return readErr // Includes context.Canceled when the user cancels.
		}
	}

	if written != total || hex.EncodeToString(hash.Sum(nil)) != q.SHA256 {
		return errors.New("model verification failed; please retry")
	}
	if err := out.Sync(); err != nil {
		return err
	}
	if err := out.Close(); err != nil {
		return err
	}
	if err := os.Rename(part, final); err != nil {
		return err
	}
	emit("completed")
	return nil
}
