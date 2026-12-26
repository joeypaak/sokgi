package app

import (
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/joeypaak/sokgi/internal/audio"
)

// AudioURLPrefix is where the webview fetches Session audio from. The
// webview cannot read files from disk directly; instead it asks the app's
// built-in web server (the Wails asset server) for this URL, and
// AudioHandler answers with the file.
const AudioURLPrefix = "/sokgi-audio/"

// AudioMiddleware serves Session audio and passes every other request on to
// next (the frontend's HTML, JS and CSS). It is a plain function rather
// than a method so Wails does not offer it to the frontend.
func AudioMiddleware(s *Service) func(next http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return audioHandler(s, next)
	}
}

func audioHandler(s *Service, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id, ok := strings.CutPrefix(r.URL.Path, AudioURLPrefix)
		if !ok {
			next.ServeHTTP(w, r)
			return
		}
		path, err := s.playablePath(id)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		f, err := os.Open(path)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer f.Close()
		st, err := f.Stat()
		if err != nil {
			http.NotFound(w, r)
			return
		}
		// ServeContent handles "Range" requests, which the audio player
		// uses to jump to any point without downloading the whole file.
		http.ServeContent(w, r, filepath.Base(path), st.ModTime(), f)
	})
}

// playablePath returns a file the webview can play for a Session. Ogg
// Vorbis is converted once to M4A in the cache folder.
func (s *Service) playablePath(sessionID string) (string, error) {
	s.audioMu.Lock()
	defer s.audioMu.Unlock()
	sess, err := s.store.GetSession(sessionID)
	if err != nil || sess.AudioPath == nil {
		return "", os.ErrNotExist
	}
	path := *sess.AudioPath
	if !strings.EqualFold(filepath.Ext(path), ".ogg") {
		return path, nil
	}
	cached := s.playbackCache(sess.ID)
	src, err := os.Stat(path)
	if err != nil {
		return "", err
	}
	if c, err := os.Stat(cached); err == nil && c.ModTime().After(src.ModTime()) {
		return cached, nil
	}
	stream := audio.NewStream(filepath.Dir(cached), audio.M4A)
	defer stream.Close()
	if err := audio.Decode(path, stream.Write); err != nil {
		return "", err
	}
	return cached, stream.Save(cached)
}

func (s *Service) playbackCache(id string) string {
	return filepath.Join(s.dirs.Cache(), id+".m4a")
}

// The caller holds audioMu. Remove the cache first, while the original
// is still available. Keep the session around for a retry on a file error.
func (s *Service) removeSessionFiles(id string) error {
	sess, err := s.store.GetSession(id)
	if err != nil {
		return err
	}
	if err := removeOwnedFile(s.dirs.Cache(), s.playbackCache(sess.ID)); err != nil {
		return err
	}
	if sess.AudioPath != nil {
		return removeOwnedFile(s.dirs.Audio(), *sess.AudioPath)
	}
	return nil
}

// Only remove direct children of Sokgi's folders. A session can refer
// to an external original, which belongs to the user.
func removeOwnedFile(dir, path string) error {
	rel, err := filepath.Rel(dir, path)
	if err != nil || !filepath.IsLocal(rel) || rel == "." || filepath.Base(rel) != rel {
		return nil
	}
	if err := os.Remove(path); !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}
