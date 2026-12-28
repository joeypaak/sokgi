// Package speechcmd locates the speech helpers shipped beside Sokgi.
// Never search the current directory or PATH for a program that receives audio.
package speechcmd

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

// Helper names also form the prefixes of the IDs saved in sessions.
const (
	Apple = "apple-speech"
	Tiny  = "tinyasr"
)

// Pack returns the helper and language of a single-language model.
// GGUF IDs, including "custom:" IDs, never name a command.
func Pack(id string) (name, language string) {
	for _, helper := range []string{Tiny, Apple} {
		if code, ok := strings.CutPrefix(id, helper+"-"); ok && code != "" {
			return helper, code
		}
	}
	return "", ""
}

func Command(ctx context.Context, name string, args ...string) (*exec.Cmd, error) {
	exe, err := os.Executable()
	if err != nil {
		return nil, err
	}
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	cmd := exec.CommandContext(ctx, filepath.Join(filepath.Dir(exe), name), args...)
	configure(cmd)
	return cmd, nil
}
