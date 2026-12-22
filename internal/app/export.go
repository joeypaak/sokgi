package app

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"unicode"

	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/store"
)

// Exports are copies for use outside Sokgi. The webview can't save files the
// way a browser does, so the frontend hands them to these methods.
//
// Each one returns the path of the new file, or "" if the user cancelled.

// ExportText saves a transcript that the frontend wrote as Markdown or SRT.
func (s *Service) ExportText(title, ext, text string) (string, error) {
	if ext != "md" && ext != "srt" {
		return "", fmt.Errorf("can't export .%s files", ext)
	}
	return s.export(title, "."+ext, strings.NewReader(text))
}

// ExportAudio saves a copy of a Session's audio in the format it already has,
// so nothing is lost.
func (s *Service) ExportAudio(sessionID string) (string, error) {
	sess, err := s.store.GetSession(sessionID)
	if err != nil {
		return "", err
	}
	if sess.AudioPath == nil {
		return "", errors.New("this session has no saved audio")
	}
	recording, err := os.Open(*sess.AudioPath)
	if err != nil {
		return "", err
	}
	defer recording.Close()
	return s.export(sess.Title, filepath.Ext(*sess.AudioPath), recording)
}

// ShowExport shows an exported file in Finder. It only accepts paths that
// Sokgi has just written, never any other one sent by the frontend.
func (s *Service) ShowExport(path string) error {
	s.mu.Lock()
	known := s.exports[path]
	s.mu.Unlock()
	if !known || s.platform.ShowFile == nil {
		return errors.New("not available")
	}
	return s.platform.ShowFile(path)
}

// PickDownloadFolder asks for the folder that exports should go to.
func (s *Service) PickDownloadFolder() (string, error) {
	if s.platform.PickFolder == nil {
		return "", errors.New("not available")
	}
	return s.platform.PickFolder()
}

// export writes content to a new file called title + ext.
//
// Go note: io.Reader is anything that can be read bit by bit. A text and a
// file on disk both fit, so one function saves either, and a long recording
// never has to be in memory as a whole.
func (s *Service) export(title, ext string, content io.Reader) (string, error) {
	out, err := s.createExport(fileName(title), ext)
	if err != nil || out == nil {
		return "", err
	}

	// In the save window, someone could pick the recording itself. Emptying it
	// before reading it would destroy it.
	if in, ok := content.(*os.File); ok && isSameFile(in, out) {
		out.Close()
		return "", errors.New("this is the recording itself; choose another place")
	}

	err = out.Truncate(0) // it may be an old file that is being replaced
	if err == nil {
		_, err = io.Copy(out, content)
	}
	// Some disks only say that they are full when the file is closed.
	if err = errors.Join(err, out.Close()); err != nil {
		os.Remove(out.Name()) // don't leave half a file
		return "", err
	}

	s.mu.Lock()
	s.exports[out.Name()] = true
	s.mu.Unlock()
	return out.Name(), nil
}

// createExport opens the file to write to, following the "Download location"
// setting. The file is nil if the user closed the save window.
func (s *Service) createExport(name, ext string) (*os.File, error) {
	settings, err := s.store.Settings()
	if err != nil {
		return nil, err
	}
	dir, ask := settings.DownloadLocation, settings.DownloadLocation == store.AskForLocation
	if dir == "" || ask {
		if dir, err = paths.Downloads(); err != nil {
			return nil, err
		}
		if err := os.MkdirAll(dir, 0o755); err != nil {
			return nil, err
		}
	}

	if ask {
		if s.platform.SaveFile == nil {
			return nil, errors.New("not available")
		}
		path, err := s.platform.SaveFile(dir, name+ext)
		if err != nil || path == "" {
			return nil, err
		}
		if strings.EqualFold(filepath.Ext(path), ext) {
			// If the file exists, the save window has asked about replacing it.
			return os.OpenFile(path, os.O_WRONLY|os.O_CREATE, 0o644)
		}
		dir, name = filepath.Split(path) // The ending was deleted: put it back.
	}

	// Never replace a file without asking: "Lecture.m4a", then "Lecture 2.m4a".
	// O_EXCL makes opening fail if the file is already there.
	for i := 1; ; i++ {
		numbered := name
		if i > 1 {
			numbered = fmt.Sprintf("%s %d", name, i)
		}
		f, err := os.OpenFile(filepath.Join(dir, numbered+ext), os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0o644)
		if !errors.Is(err, fs.ErrExist) {
			return f, err
		}
	}
}

func isSameFile(a, b *os.File) bool {
	infoA, errA := a.Stat()
	infoB, errB := b.Stat()
	return errA == nil && errB == nil && os.SameFile(infoA, infoB)
}

// Names that Windows keeps for devices.
var reservedName = regexp.MustCompile(`(?i)^(con|prn|aux|nul|com\d|lpt\d)(\.|$)`)

// fileName turns a Session title into a file name that every system accepts.
// Letters of all languages stay.
func fileName(title string) string {
	name := strings.Map(func(r rune) rune {
		switch {
		case strings.ContainsRune(`/\:*?"<>|`, r):
			return '-'
		case unicode.IsControl(r):
			return ' '
		}
		return r
	}, title)
	name = strings.Join(strings.Fields(name), " ")

	// Systems allow 255 bytes, and a Korean letter takes 3. Leave some room for
	// a number and the ending, and don't cut a letter in half.
	const limit = 200
	if len(name) > limit {
		cut := 0
		for i := range name { // i is where each letter starts
			if i <= limit {
				cut = i
			}
		}
		name = name[:cut]
	}

	name = strings.Trim(name, " .") // A dot in front would hide the file.
	if name == "" {
		return "Sokgi"
	}
	if reservedName.MatchString(name) {
		return "_" + name
	}
	return name
}
