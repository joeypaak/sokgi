package models

import (
	"context"
	"strconv"
	"strings"
	"time"

	"github.com/joeypaak/sokgi/internal/speechcmd"
	"golang.org/x/sys/unix"
)

func systemModels() []Info {
	version, _ := unix.Sysctl("kern.osproductversion")
	major, _ := strconv.Atoi(strings.Split(version, ".")[0])
	if major < 26 {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	cmd, err := speechcmd.Command(ctx, "apple-speech", "list")
	if err != nil {
		return nil
	}
	data, err := cmd.Output()
	if err != nil {
		return nil
	}
	return appleCatalog(string(data))
}
