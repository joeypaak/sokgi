package models

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// Progress reports how far a download has got.
type Progress struct {
	ModelID         string  `json:"modelId"`
	DownloadedBytes int64   `json:"downloadedBytes"`
	TotalBytes      *int64  `json:"totalBytes"`
	Percent         float64 `json:"percent"`
	Status          string  `json:"status"` // "downloading", "completed", "cancelled" or "failed"
}

// ErrNotInstalled is returned when a Model is needed but not downloaded yet.
var ErrNotInstalled = errors.New("model not installed")

// Manager finds, downloads and deletes Model files in one folder.
type Manager struct {
	dir string

	// mu guards downloads. A sync.Mutex lets only one goroutine at a time
	// run the code between Lock and Unlock, so two goroutines never change
	// the map at the same moment (a "data race").
	mu        sync.Mutex
	downloads map[string]context.CancelFunc
}

// NewManager uses dir for Model files, creating it if needed.
func NewManager(dir string) (*Manager, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	return &Manager{dir: dir, downloads: map[string]context.CancelFunc{}}, nil
}

// Dir is the folder Models are kept in.
func (m *Manager) Dir() string { return m.dir }

// List returns the catalog with installation state filled in, followed by
// any other .gguf files in the folder as custom Models.
func (m *Manager) List() ([]Info, error) {
	catalog := Catalog()
	for i := range catalog {
		item := &catalog[i]
		// Each Model should have one Quant installed. If a switch between
		// Quants was interrupted, the most recently written file wins.
		var newest time.Time
		chosen := -1
		for qi := range item.Quants {
			q := &item.Quants[qi]
			st, err := os.Stat(filepath.Join(m.dir, q.Filename))
			if err != nil || !st.Mode().IsRegular() || st.Size() != q.SizeBytes {
				continue
			}
			q.Installed = true
			if chosen == -1 || st.ModTime().After(newest) {
				newest, chosen = st.ModTime(), qi
			}
		}
		if chosen >= 0 {
			q := item.Quants[chosen]
			item.pointAt(q)
			path := filepath.Join(m.dir, q.Filename)
			item.Installed = true
			item.InstalledQuant = &q.Quant
			item.InstalledSizeBytes = &q.SizeBytes
			item.LocalPath = &path
		}
	}

	entries, err := os.ReadDir(m.dir)
	if err != nil {
		return nil, err
	}
	for _, e := range entries {
		name := e.Name()
		if e.IsDir() || !strings.EqualFold(filepath.Ext(name), ".gguf") || IsCatalogFile(name) {
			continue
		}
		st, err := e.Info()
		if err != nil {
			continue
		}
		stem := strings.TrimSuffix(name, filepath.Ext(name))
		size := st.Size()
		path := filepath.Join(m.dir, name)
		catalog = append(catalog, Info{
			ID: "custom:" + stem, Name: stem, Description: "Imported local GGUF model",
			Filename: name, ApproxSizeMB: size / (1 << 20),
			Installed: true, InstalledSizeBytes: &size, LocalPath: &path,
			SupportsCleanMode: strings.Contains(strings.ToLower(name), "cohere"),
			IsCustom:          true, Quants: []Quant{},
		})
	}
	return catalog, nil
}

// Find returns one Model by id.
func (m *Manager) Find(id string) (Info, error) {
	list, err := m.List()
	if err != nil {
		return Info{}, err
	}
	for _, item := range list {
		if item.ID == id {
			return item, nil
		}
	}
	return Info{}, fmt.Errorf("unknown model %q", id)
}

// Path returns the file of an installed Model.
func (m *Manager) Path(id string) (string, error) {
	item, err := m.Find(id)
	if err != nil {
		return "", err
	}
	if item.LocalPath == nil {
		return "", fmt.Errorf("%s: %w", item.Name, ErrNotInstalled)
	}
	return *item.LocalPath, nil
}

// VADPath returns the Silero VAD file, or "" when it is not installed.
func (m *Manager) VADPath() string {
	p, err := m.Path(SileroVADID)
	if err != nil {
		return ""
	}
	return p
}

// Delete removes every file of a Model.
func (m *Manager) Delete(id string) error {
	item, err := m.Find(id)
	if err != nil {
		return err
	}
	files := []string{item.Filename}
	for _, q := range item.Quants {
		files = append(files, q.Filename)
	}
	for _, f := range files {
		if err := os.Remove(filepath.Join(m.dir, f)); err != nil && !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}
	return nil
}

// ImportLocal copies a .gguf file the user picked into the Models folder.
func (m *Manager) ImportLocal(source string) (Info, error) {
	if !strings.EqualFold(filepath.Ext(source), ".gguf") {
		return Info{}, errors.New("only .gguf model files can be imported")
	}
	name := filepath.Base(source)
	if err := copyFile(source, filepath.Join(m.dir, name)); err != nil {
		return Info{}, err
	}
	list, err := m.List()
	if err != nil {
		return Info{}, err
	}
	for _, item := range list {
		if item.Filename == name {
			return item, nil
		}
	}
	return Info{}, errors.New("imported model could not be indexed")
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	tmp := dst + ".part"
	out, err := os.Create(tmp)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		os.Remove(tmp)
		return err
	}
	if err := out.Close(); err != nil {
		os.Remove(tmp)
		return err
	}
	return os.Rename(tmp, dst)
}

// CancelDownload stops a running download of a Model, if there is one.
func (m *Manager) CancelDownload(id string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if cancel, ok := m.downloads[id]; ok {
		cancel()
	}
}

// Download fetches one Quant of a Model (Standard when quant is "") and,
// once it is verified, deletes the Model's other Quants. A failed or
// cancelled switch therefore leaves the previous Quant in place.
//
// The first ASR download also fetches Silero VAD, which live transcription
// uses to find pauses.
func (m *Manager) Download(ctx context.Context, id, quant string, report func(Progress)) (Info, error) {
	var model Info
	for _, item := range Catalog() {
		if item.ID == id {
			model = item
		}
	}
	if model.ID == "" {
		return Info{}, fmt.Errorf("unknown model %q", id)
	}
	q, ok := model.QuantByName(quant)
	if !ok {
		return Info{}, fmt.Errorf("model %s has no quant %q", id, quant)
	}

	if !model.IsVAD && m.VADPath() == "" {
		for _, item := range Catalog() {
			if item.ID == SileroVADID {
				// Best effort: transcription still works without VAD.
				_ = m.downloadOne(ctx, item.ID, item.Quants[0], report)
			}
		}
	}

	if err := m.downloadOne(ctx, id, q, report); err != nil {
		return Info{}, err
	}
	for _, other := range model.Quants {
		if other.Filename != q.Filename {
			os.Remove(filepath.Join(m.dir, other.Filename))
		}
	}
	return m.Find(id)
}

func (m *Manager) downloadOne(ctx context.Context, id string, q Quant, report func(Progress)) error {
	// context.WithCancel gives us a ctx that we can stop by calling cancel.
	// Storing cancel in the map is how CancelDownload reaches this download.
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()

	m.mu.Lock()
	if _, busy := m.downloads[id]; busy {
		m.mu.Unlock()
		return errors.New("download already in progress")
	}
	m.downloads[id] = cancel
	m.mu.Unlock()

	defer func() {
		m.mu.Lock()
		delete(m.downloads, id)
		m.mu.Unlock()
	}()

	return download(ctx, m.dir, id, q, report)
}
