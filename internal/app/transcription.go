package app

import (
	"context"
	"errors"
	"log"
	"os"
	"path/filepath"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/models"
	"github.com/joeypaak/sokgi/internal/recorder"
	"github.com/joeypaak/sokgi/internal/speakers"
	"github.com/joeypaak/sokgi/internal/store"
	"github.com/joeypaak/sokgi/internal/transcribe"
)

// ------------------------------------------------------------- Recording

func (s *Service) GetRecordingStatus() recorder.Status { return s.recorder.Status() }

// Hold engineMu for a whole file, or until Start has made the recording
// visible to Status. The recorder stays active through the final save.
func (s *Service) reserveEngine() bool {
	if !s.engineMu.TryLock() {
		return false
	}
	if s.restarting || s.recorder.Status().IsRecording {
		s.engineMu.Unlock()
		return false
	}
	return true
}

// StartRecording starts live transcription into an existing Session.
func (s *Service) StartRecording(sessionID string) (recorder.Status, error) {
	if !s.reserveEngine() {
		return recorder.Status{}, errBusy
	}
	defer s.engineMu.Unlock()
	s.audioMu.Lock()
	defer s.audioMu.Unlock()
	sess, err := s.store.GetSession(sessionID)
	if err != nil {
		return recorder.Status{}, err
	}
	set, err := s.store.Settings()
	if err != nil {
		return recorder.Status{}, err
	}
	vad, err := s.loadModelOf(sess)
	if err != nil {
		return recorder.Status{}, err
	}
	sources, err := s.sources(sess.AudioSource)
	if err != nil {
		return recorder.Status{}, err
	}
	existing := ""
	if sess.AudioPath != nil {
		existing = *sess.AudioPath
	}
	params := recorder.Params{
		SessionID:       sess.ID,
		Sources:         sources,
		Engine:          s.transcriber(sess.ID),
		VAD:             vad,
		Req:             request(sess.Language, sess.TranscriptMode),
		Format:          audio.ParseFormat(set.AudioFormat),
		AudioDir:        s.dirs.Audio(),
		ExistingAudio:   existing,
		InitialDuration: sess.DurationSec,
		Earlier:         speakerLines(sess),
	}
	if d := s.speakerModel(sess.Conversation); d != nil {
		params.Speakers = d
	}
	return s.recorder.Start(params)
}

// RecognizeSpeakers finds out who said the lines a Session already has. The
// text stays as it is, and so do speakers that are known already. It returns
// the Session unchanged when there is no audio or no speaker model.
func (s *Service) RecognizeSpeakers(sessionID string) (store.Session, error) {
	sess, err := s.store.GetSession(sessionID)
	if err != nil {
		return store.Session{}, err
	}
	d := s.speakerModel(true)
	if d == nil || sess.AudioPath == nil {
		return sess, nil
	}
	if s.isRecording(sessionID) {
		return sess, nil // Its audio isn't saved yet.
	}
	pcm, err := audio.DecodeAll(*sess.AudioPath)
	if err != nil {
		return store.Session{}, err
	}
	turns, err := d.Turns(context.Background(), pcm)
	if err != nil {
		return store.Session{}, err
	}
	turns = speakers.Match(turns, speakerLines(sess))
	found := map[string]string{}
	for i, seg := range sess.Segments {
		if seg.Speaker != nil {
			continue
		}
		// Sokgi 1 and old versions didn't save where a line ends.
		end := sess.DurationSec
		if seg.EndSec != nil {
			end = *seg.EndSec
		} else if i+1 < len(sess.Segments) {
			end = sess.Segments[i+1].TimestampSec
		}
		if label := speakers.Label(speakers.At(turns, seg.TimestampSec, end)); label != nil {
			found[seg.ID] = *label
		}
	}
	if err := s.store.SetSpeakers(sessionID, found); err != nil {
		return store.Session{}, err
	}
	return s.store.GetSession(sessionID)
}

// speakerLines lists who said what in a Session so far.
func speakerLines(sess store.Session) []speakers.Line {
	var out []speakers.Line
	for _, seg := range sess.Segments {
		if seg.EndSec != nil {
			out = append(out, speakers.Line{StartSec: seg.TimestampSec, EndSec: *seg.EndSec, Speaker: speakers.Number(seg.Speaker)})
		}
	}
	return out
}

// request is what the speech model is asked to do for these settings.
func request(language, transcriptMode string) asr.Request {
	return asr.Request{Language: language, Clean: transcriptMode != "verbatim"}
}

// StartSoundCheck listens to an Audio source without recording, and reports how
// loud it is. The system asks for permission when it isn't given yet.
func (s *Service) StartSoundCheck(audioSource string) error {
	sources, err := s.sources(audioSource)
	if err != nil {
		return err
	}
	return s.recorder.StartCheck(sources)
}

func (s *Service) StopSoundCheck() { s.recorder.StopCheck() }

// sources maps an Audio source setting to capture sources.
func (s *Service) sources(kind string) ([]recorder.Source, error) {
	if kind != "system" && kind != "both" {
		return []recorder.Source{audio.NewMic()}, nil
	}
	if s.platform.SystemAudio == nil {
		return nil, errors.New("system audio capture is not available on this computer yet")
	}
	system, err := s.platform.SystemAudio()
	if err != nil {
		return nil, err
	}
	if kind == "both" {
		return []recorder.Source{audio.NewMic(), system}, nil
	}
	return []recorder.Source{system}, nil
}

// StopRecording stops and returns the Session id, or "" if none was recording.
func (s *Service) StopRecording() string { return s.recorder.Stop() }

// DeleteSessionAudio removes a Session's saved audio but keeps its transcript.
func (s *Service) DeleteSessionAudio(sessionID string) error {
	s.audioMu.Lock()
	defer s.audioMu.Unlock()
	if s.isRecording(sessionID) {
		return errors.New("stop recording before deleting audio")
	}
	if err := s.removeSessionFiles(sessionID); err != nil {
		return err
	}
	return s.store.SetAudio(sessionID, nil, nil, -1)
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
	// nil means: as in the settings.
	Conversation *bool `json:"conversation"`
}

// ImportProgress is sent as "import-progress".
type ImportProgress struct {
	Filename string `json:"filename"`
	Percent  int    `json:"percent"`
	Stage    string `json:"stage"` // decoding, transcribing, saving, done, audio-failed, cancelled
}

// TranscribeAudioFile Imports one audio file into a new Session.
func (s *Service) TranscribeAudioFile(filePath string, opts ImportOptions) (store.Session, error) {
	if !s.reserveEngine() {
		return store.Session{}, errBusy
	}
	defer s.engineMu.Unlock()
	ctx, cancel := context.WithCancel(context.Background())
	s.mu.Lock()
	s.importCancel = cancel
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		s.importCancel = nil
		s.mu.Unlock()
		cancel()
	}()

	set, err := s.store.Settings()
	if err != nil {
		return store.Session{}, err
	}
	lang := or(opts.Language, set.DefaultLanguage)
	mode := or(opts.TranscriptMode, set.DefaultTranscriptMode)
	conversation := set.DefaultConversation
	if opts.Conversation != nil {
		conversation = *opts.Conversation
	}
	name := filepath.Base(filePath)

	progress := func(percent int, stage string) {
		s.platform.Emit("import-progress", ImportProgress{Filename: name, Percent: percent, Stage: stage})
	}

	if err := s.checkInstalled(opts.Model); err != nil {
		return store.Session{}, err
	}
	progress(2, "decoding")
	model, vad, err := s.loadModel(or(opts.Model, set.DefaultModel))
	if err != nil {
		return store.Session{}, err
	}
	lang = models.Language(model, lang)
	total, _ := audio.Duration(filePath) // 0 when unknown; progress then stays coarse.
	format := audio.ParseFormat(set.AudioFormat)
	stream := audio.NewStream(s.dirs.Audio(), format)
	defer stream.Close()
	f := &transcribe.File{Engine: s.transcriber(""), VAD: vad, Copy: stream,
		Req: request(lang, mode)}
	if d := s.speakerModel(conversation); d != nil {
		f.Speakers = d
	}
	res, err := f.Run(ctx, filePath, func(sec float64) {
		pct := 45
		if total > 0 {
			pct = 5 + int(85*min(sec/total, 1))
		}
		progress(pct, "transcribing")
	})
	if ctx.Err() != nil || transcribe.IsCancelled(err) {
		progress(100, "cancelled")
		return store.Session{}, asr.ErrCancelled
	}
	if err != nil {
		return store.Session{}, err
	}

	progress(92, "saving")
	fields := store.NewSession{Title: transcribe.TitleFromPath(filePath), Kind: "import",
		Language: lang, Model: model, TranscriptMode: mode, AudioSource: "mic", Conversation: conversation}
	sess, err := s.saveImport(fields, res, stream, format)
	if err != nil {
		return store.Session{}, err
	}
	if sess.AudioPath == nil {
		progress(100, "audio-failed")
	} else {
		progress(100, "done")
	}
	return sess, nil
}

// Keep a successful transcript available even if the audio copy failed.
func (s *Service) saveImport(fields store.NewSession, res transcribe.Result, stream *audio.Stream, format audio.Format) (store.Session, error) {
	sess, err := s.store.CreateSession(fields)
	if err != nil {
		return store.Session{}, err
	}
	if err := s.store.AppendSegments(sess.ID, res.Segments(), res.DurationSec); err != nil {
		_, cleanupErr := s.store.DeleteSession(sess.ID)
		return store.Session{}, errors.Join(err, cleanupErr)
	}
	dest := filepath.Join(s.dirs.Audio(), sess.ID+"."+string(format))
	if err := stream.Save(dest); err != nil {
		log.Printf("import audio: %v", err)
	} else {
		fs := string(format)
		if err := s.store.SetAudio(sess.ID, &dest, &fs, res.DurationSec); err != nil {
			log.Printf("import audio: %v", errors.Join(err, removeOwnedFile(s.dirs.Audio(), dest)))
		}
	}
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
	if !s.reserveEngine() {
		return store.Session{}, errBusy
	}
	defer s.engineMu.Unlock()
	sess, err := s.store.GetSession(sessionID)
	if err != nil {
		return store.Session{}, err
	}
	if sess.AudioPath == nil {
		return store.Session{}, errors.New("this session has no saved audio to transcribe again")
	}
	if err := s.checkInstalled(sess.Model); err != nil {
		return store.Session{}, err
	}
	vad, err := s.loadModelOf(sess)
	if err != nil {
		return store.Session{}, err
	}
	f := &transcribe.File{Engine: s.transcriber(sess.ID), VAD: vad,
		Req: request(sess.Language, sess.TranscriptMode)}
	if d := s.speakerModel(sess.Conversation); d != nil {
		f.Speakers, f.Earlier = d, speakerLines(sess)
	}
	res, err := f.Run(context.Background(), *sess.AudioPath, nil)
	if err != nil {
		return store.Session{}, err
	}
	if err := s.store.ReplaceSegments(sessionID, res.Segments(), res.DurationSec); err != nil {
		return store.Session{}, err
	}
	return s.store.GetSession(sessionID)
}
