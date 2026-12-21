package app

import (
	"context"
	"errors"
	"os"
	"path/filepath"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/recorder"
	"github.com/joeypaak/sokgi/internal/store"
	"github.com/joeypaak/sokgi/internal/transcribe"
)

// ------------------------------------------------------------- Recording

func (s *Service) GetRecordingStatus() recorder.Status { return s.recorder.Status() }

// StartRecording starts live transcription into an existing Session.
func (s *Service) StartRecording(sessionID string) (recorder.Status, error) {
	sess, err := s.store.GetSession(sessionID)
	if err != nil {
		return recorder.Status{}, err
	}
	set, err := s.store.Settings()
	if err != nil {
		return recorder.Status{}, err
	}
	model := sess.Model
	vad, err := s.loadModel(&model)
	if err != nil {
		return recorder.Status{}, err
	}
	if model != sess.Model {
		_ = s.store.UpdateMeta(sess.ID, store.MetaPatch{Model: &model})
	}
	sources, err := s.sources(sess.AudioSource)
	if err != nil {
		return recorder.Status{}, err
	}
	existing := ""
	if sess.AudioPath != nil {
		existing = *sess.AudioPath
	}
	return s.recorder.Start(recorder.Params{
		SessionID:       sess.ID,
		Sources:         sources,
		Engine:          s.engine,
		VAD:             vad,
		Req:             asr.Request{Language: sess.Language, Clean: sess.TranscriptMode != "verbatim"},
		Format:          audio.ParseFormat(set.AudioFormat),
		AudioDir:        s.dirs.Audio(),
		ExistingAudio:   existing,
		InitialDuration: sess.DurationSec,
	})
}

// sources maps an Audio source setting to capture sources.
func (s *Service) sources(kind string) ([]recorder.Source, error) {
	system := func() (recorder.Source, error) {
		if s.platform.SystemAudio == nil {
			return nil, errors.New("system audio capture is not available on this computer yet")
		}
		return s.platform.SystemAudio()
	}
	switch kind {
	case "system":
		src, err := system()
		if err != nil {
			return nil, err
		}
		return []recorder.Source{src}, nil
	case "both":
		src, err := system()
		if err != nil {
			return nil, err
		}
		return []recorder.Source{audio.NewMic(), src}, nil
	}
	return []recorder.Source{audio.NewMic()}, nil
}

// StopRecording stops and returns the Session id, or "" if none was recording.
func (s *Service) StopRecording() string { return s.recorder.Stop() }

// DeleteSessionAudio removes a Session's saved audio but keeps its transcript.
func (s *Service) DeleteSessionAudio(sessionID string) error {
	sess, err := s.store.GetSession(sessionID)
	if err != nil {
		return err
	}
	if err := s.store.SetAudio(sessionID, nil, nil, -1); err != nil {
		return err
	}
	if sess.AudioPath != nil {
		s.removeOwnedFile(*sess.AudioPath)
	}
	return nil
}

// GetPlayableAudioURL returns a URL the webview can play, or "" when the
// Session has no audio. The URL is served by AudioHandler.
func (s *Service) GetPlayableAudioURL(sessionID string) (string, error) {
	sess, err := s.store.GetSession(sessionID)
	if err != nil || sess.AudioPath == nil {
		return "", err
	}
	if _, err := os.Stat(*sess.AudioPath); err != nil {
		return "", nil
	}
	return AudioURLPrefix + sess.ID + "?v=" + sess.UpdatedAt, nil
}

// ---------------------------------------------------------------- Import

// ImportOptions override the user's defaults for one Import.
type ImportOptions struct {
	Model          string `json:"model"`
	Language       string `json:"language"`
	TranscriptMode string `json:"transcriptMode"`
}

// ImportProgress is sent as "import-progress".
type ImportProgress struct {
	Filename string `json:"filename"`
	Percent  int    `json:"percent"`
	Stage    string `json:"stage"` // decoding, transcribing, saving, done, cancelled
}

// TranscribeAudioFile Imports one audio file into a new Session.
func (s *Service) TranscribeAudioFile(filePath string, opts ImportOptions) (store.Session, error) {
	set, err := s.store.Settings()
	if err != nil {
		return store.Session{}, err
	}
	model := or(opts.Model, set.DefaultModel)
	lang := or(opts.Language, set.DefaultLanguage)
	mode := or(opts.TranscriptMode, set.DefaultTranscriptMode)
	name := filepath.Base(filePath)

	progress := func(percent int, stage string) {
		s.platform.Emit("import-progress", ImportProgress{Filename: name, Percent: percent, Stage: stage})
	}

	ctx, cancel := context.WithCancel(context.Background())
	s.mu.Lock()
	if s.importCancel != nil {
		s.mu.Unlock()
		cancel()
		return store.Session{}, errors.New("another file is being transcribed")
	}
	s.importCancel = cancel
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		s.importCancel = nil
		s.mu.Unlock()
		cancel()
	}()

	progress(2, "decoding")
	vad, err := s.loadModel(&model)
	if err != nil {
		return store.Session{}, err
	}
	total, _ := audio.Duration(filePath) // 0 when unknown; progress then stays coarse.
	f := &transcribe.File{Engine: s.engine, VAD: vad, KeepPCM: true,
		Req: asr.Request{Language: lang, Clean: mode != "verbatim"}}
	res, err := f.Run(ctx, filePath, func(sec float64) {
		pct := 45
		if total > 0 {
			pct = 5 + int(85*min(sec/total, 1))
		}
		progress(pct, "transcribing")
	})
	if transcribe.IsCancelled(err) {
		progress(100, "cancelled")
		return store.Session{}, asr.ErrCancelled
	}
	if err != nil {
		return store.Session{}, err
	}

	progress(92, "saving")
	sess, err := s.store.CreateSession(store.NewSession{Title: transcribe.TitleFromPath(filePath), Kind: "import",
		Language: lang, Model: model, TranscriptMode: mode, AudioSource: "mic"})
	if err != nil {
		return store.Session{}, err
	}
	if err := s.store.AppendSegments(sess.ID, transcribe.Segments(res.Chunks), res.DurationSec); err != nil {
		return store.Session{}, err
	}
	format := audio.ParseFormat(set.AudioFormat)
	dest := filepath.Join(s.dirs.Audio(), sess.ID+"."+string(format))
	if err := audio.Encode(f.PCM, format, dest); err == nil {
		fs := string(format)
		_ = s.store.SetAudio(sess.ID, &dest, &fs, res.DurationSec)
	}
	progress(100, "done")
	return s.store.GetSession(sess.ID)
}

// CancelImportTranscription stops a running Import.
func (s *Service) CancelImportTranscription() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.importCancel != nil {
		s.importCancel()
	}
}

// RetranscribeSession transcribes a Session's saved audio again with its
// current model and settings, replacing all its Segments.
func (s *Service) RetranscribeSession(sessionID string) (store.Session, error) {
	sess, err := s.store.GetSession(sessionID)
	if err != nil {
		return store.Session{}, err
	}
	if sess.AudioPath == nil {
		return store.Session{}, errors.New("this session has no saved audio to transcribe again")
	}
	model := sess.Model
	vad, err := s.loadModel(&model)
	if err != nil {
		return store.Session{}, err
	}
	if model != sess.Model {
		_ = s.store.UpdateMeta(sess.ID, store.MetaPatch{Model: &model})
	}
	f := &transcribe.File{Engine: s.engine, VAD: vad,
		Req: asr.Request{Language: sess.Language, Clean: sess.TranscriptMode != "verbatim"}}
	res, err := f.Run(context.Background(), *sess.AudioPath, nil)
	if err != nil {
		return store.Session{}, err
	}
	if err := s.store.ReplaceSegments(sessionID, transcribe.Segments(res.Chunks), res.DurationSec); err != nil {
		return store.Session{}, err
	}
	return s.store.GetSession(sessionID)
}
