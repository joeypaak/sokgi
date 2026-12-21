package app

import (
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
// Vorbis from Sokgi 1 is converted once to M4A in the cache folder.
func (s *Service) playablePath(sessionID string) (string, error) {
	sess, err := s.store.GetSession(sessionID)
	if err != nil || sess.AudioPath == nil {
		return "", os.ErrNotExist
	}
	path := *sess.AudioPath
	if !strings.EqualFold(filepath.Ext(path), ".ogg") {
		return path, nil
	}
	cached := filepath.Join(s.dirs.Cache(), sess.ID+".m4a")
	src, err := os.Stat(path)
	if err != nil {
		return "", err
	}
	if c, err := os.Stat(cached); err == nil && c.ModTime().After(src.ModTime()) {
		return cached, nil
	}
	pcm, err := audio.DecodeAll(path)
	if err != nil {
		return "", err
	}
	return cached, audio.Encode(pcm, audio.M4A, cached)
}
