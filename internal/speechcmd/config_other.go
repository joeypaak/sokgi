//go:build !windows

package speechcmd

import "os/exec"

func configure(*exec.Cmd) {}
