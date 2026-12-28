package models

import (
	"context"
	"fmt"
	"strconv"
	"strings"
	"sync"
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
	cmd, err := speechcmd.Command(ctx, speechcmd.Apple, "list")
	if err != nil {
		return nil
	}
	data, err := cmd.Output()
	if err != nil {
		return nil
	}
	return appleCatalog(string(data))
}

// A system language pack can be installed by a different app. Refresh the
// snapshot periodically, without launching Swift on every model path lookup.
type systemCatalog struct {
	mu        sync.Mutex
	packs     []Info
	refreshAt time.Time
}

func (m *systemCatalog) list() []Info {
	m.mu.Lock()
	defer m.mu.Unlock()
	if time.Now().After(m.refreshAt) {
		m.packs = systemModels()
		m.refreshAt = time.Now().Add(time.Minute)
	}
	return m.packs
}

func (m *Manager) installApple(ctx context.Context, id string, report func(Progress)) error {
	_, code := speechcmd.Pack(id)
	cmd, err := speechcmd.Command(ctx, speechcmd.Apple, "install", code)
	if err != nil {
		return err
	}
	err = cmd.Run()
	m.system.mu.Lock()
	m.system.refreshAt = time.Time{}
	m.system.mu.Unlock()
	if ctx.Err() != nil {
		return ctx.Err()
	}
	if err != nil {
		return fmt.Errorf("Apple Speech installation failed: %w", err)
	}
	item, err := m.Find(id)
	if err != nil || !item.Installed {
		return fmt.Errorf("Apple Speech language unavailable")
	}
	if report != nil {
		report(Progress{ModelID: id, Status: "completed", Percent: 100})
	}
	return nil
}
