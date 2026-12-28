// Package speechcmd locates the speech helpers shipped beside Sokgi.
// Never search the current directory or PATH for a program that receives audio.
package speechcmd

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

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
