package models

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/joeypaak/sokgi/internal/speechcmd"
)

var packs = []struct {
	code, language, file string
	size                 int64
	sha                  string
}{
	{"ko", "Korean", "ko", 37771646, "90628502ceb88b0d06f7d47a0d01f2a2c5be7ff5df940050c8a58837396a24f0"},
	{"en", "English", "en-ru-uk", 33400935, "5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53"},
	{"ja", "Japanese", "ja", 38764152, "a45ae9ceefd835f445129186d305162ee40a2c7603b2c8bd762e4a51cbb303d7"},
}

func tinyModels() []Info {
	const repo = "TelegramMessenger/TinyASR"
	const base = "https://huggingface.co/" + repo
	const rev = "7a22af6ecb5b28aab96afb92be6b528b079a4d7d"
	var out []Info
	for _, p := range packs {
		filename := p.file + ".tzf.gz"
		q := Quant{Tier: Standard, Quant: "INT4", Filename: "tinyasr-" + filename, DownloadURL: base + "/resolve/" + rev + "/models/" + filename, SizeBytes: p.size, SHA256: p.sha}
		item := Info{ID: "tinyasr-" + p.code, Name: "TinyASR · " + p.language, Language: p.language,
			Description: "Small download. Runs on the processor, even without a graphics card.",
			Quants:      []Quant{q}, Source: &Source{OriginalModel: repo, OriginalURL: base, Revision: rev, License: "GPL-3.0"}}
		item.pointAt(q)
		out = append(out, item)
	}
	return out
}

// A system language pack can be installed by a different app. Refresh the
// snapshot periodically, without launching Swift on every model path lookup.
func (m *Manager) appleModels() []Info {
	m.appleMu.Lock()
	defer m.appleMu.Unlock()
	if time.Now().After(m.refreshAt) {
		m.apple = systemModels()
		m.refreshAt = time.Now().Add(time.Minute)
	}
	return m.apple
}

func appleCatalog(status string) []Info {
	var out []Info
	for _, p := range packs {
		for _, line := range strings.Split(status, "\n") {
			if line != p.code+" available" && line != p.code+" installed" {
				continue
			}
			out = append(out, Info{ID: "apple-speech-" + p.code, Name: "Apple Speech · " + p.language,
				Language: p.language, System: true, Installed: line == p.code+" installed", Quants: []Quant{},
				Description: "On-device speech recognition managed by macOS."})
		}
	}
	return out
}

func (m *Manager) installApple(ctx context.Context, id string, report func(Progress)) error {
	cmd, err := speechcmd.Command(ctx, "apple-speech", "install", strings.TrimPrefix(id, "apple-speech-"))
	if err != nil {
		return err
	}
	err = cmd.Run()
	m.appleMu.Lock()
	m.refreshAt = time.Time{}
	m.appleMu.Unlock()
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

// Language keeps session metadata in sync with single-language packs.
func Language(id, fallback string) string {
	for _, p := range packs {
		if id == "tinyasr-"+p.code || id == "apple-speech-"+p.code {
			return p.language
		}
	}
	return fallback
}
