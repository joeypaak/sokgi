// Package app is the thin layer between the frontend and Sokgi's packages.
// Wails turns every exported method of Service into a TypeScript function
// the frontend can call; return values become JSON, errors become rejected
// promises. Keep logic out of here: each method should mostly delegate.
package app

import (
	"context"
	"errors"
	"fmt"
	"log"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/audio"
	"github.com/joeypaak/sokgi/internal/models"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/recorder"
	"github.com/joeypaak/sokgi/internal/search"
	"github.com/joeypaak/sokgi/internal/store"
)

// Version is the app version shown in Settings. When it changes, change it in
// build/config.yml, frontend/package.json and the files under build/ too.
var Version = "2.2.2"

// Platform hooks that internal/desktop fills in, so this package does not depend
// on Wails directly (and its tests run without a window).
type Platform struct {
	Emit        func(name string, data any)
	OpenURL     func(url string) error
	OpenFolder  func(path string) error
	PickFiles   func(title, filterName string, patterns []string) ([]string, error)
	PickFolder  func() (string, error)                 // "" if the user cancelled.
	SaveFile    func(dir, name string) (string, error) // Asks where to save; "" if cancelled.
	ShowFile    func(path string) error                // Selects the file in Finder.
	SetShortcut func(accelerator string) error         // "" removes it.
	SystemAudio func() (recorder.Source, error)
	SetTallBar  func(tall bool) // Makes room for a taller top bar.
	ShowMenu    func(labels []string, x, y int, picked func(item int))
	Updates     Updates
}

// errNotAvailable is for a Platform hook that isn't filled in.
var errNotAvailable = errors.New("not available")

// Service holds everything the app needs while running.
type Service struct {
	searchIndex atomic.Pointer[search.Index] // What Search looks through; see OpenSearch.
	searchMu    sync.Mutex                   // An older rebuild must not finish after a newer one.
	dirs        paths.Dirs
	store       *store.Store
	models      *models.Manager
	engine      *asr.Engine
	recorder    *recorder.Recorder
	platform    Platform

	mu           sync.Mutex
	audioMu      sync.Mutex // Serialize playback cache creation with audio deletion.
	engineMu     sync.Mutex // One job owns the speech engine across all of its chunks.
	restarting   bool       // Protected by engineMu, including while the updater quits.
	importCancel context.CancelFunc
	vad          *asr.VAD
	diarizer     *asr.Diarizer // Loaded when it is first needed.
	vadPath      string
	exports      map[string]bool // Files that ShowExport may show.
}

// New opens the data folders and database.
func New(dirs paths.Dirs, platform Platform) (*Service, error) {
	if err := dirs.CreateAll(); err != nil {
		return nil, err
	}
	st, err := store.Open(dirs.Database())
	if err != nil {
		return nil, err
	}
	mm, err := models.NewManager(dirs.Models)
	if err != nil {
		st.Close()
		return nil, err
	}
	if platform.Emit == nil {
		platform.Emit = func(string, any) {}
	}
	if platform.Updates.Check == nil {
		platform.Updates = Updates{
			Check:   func(context.Context) (string, error) { return "", nil },
			Install: func(context.Context) error { return errors.New("this copy of Sokgi can't update itself") },
			Restart: func(context.Context) error { return errors.New("no update is installed") },
		}
	}
	engine, err := startEngine(st, dirs)
	if err != nil {
		st.Close()
		return nil, err
	}
	s := &Service{dirs: dirs, store: st, models: mm, engine: engine, platform: platform, exports: map[string]bool{}}
	s.recorder = recorder.New(st, platform.Emit)
	return s, nil
}

// ServiceStartup is called by Wails when the app starts. It begins
// watching for changes made by other processes.
func (s *Service) ServiceStartup(ctx context.Context, _ application.ServiceOptions) error {
	go s.watchExternalChanges(ctx)
	if set, err := s.store.Settings(); err == nil && set.GlobalShortcut != nil && s.platform.SetShortcut != nil {
		if err := s.platform.SetShortcut(*set.GlobalShortcut); err != nil {
			log.Printf("global shortcut %q: %v", *set.GlobalShortcut, err)
		}
	}
	return nil
}

// ServiceShutdown is called by Wails when the app quits.
func (s *Service) ServiceShutdown() error {
	s.close()
	return nil
}

// close stops recording and closes the database.
func (s *Service) close() {
	s.CancelImportTranscription()
	s.engineMu.Lock()
	defer s.engineMu.Unlock()
	s.recorder.StopCheck()
	s.recorder.Stop()
	s.engine.Unload("")
	s.closeVAD()
	s.closeDiarizer()
	s.store.Close()
}

// watchExternalChanges emits "data-changed" when another process (for
// example a second copy of Sokgi) writes to the database. It returns when
// ctx is cancelled.
func (s *Service) watchExternalChanges(ctx context.Context) {
	last, _ := s.store.DataVersion()
	t := time.NewTicker(time.Second)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			if v, err := s.store.DataVersion(); err == nil && v != last {
				last = v
				s.platform.Emit("data-changed", nil)
			}
		}
	}
}

// ---------------------------------------------------------------- Sessions

func (s *Service) ListSessions() ([]store.Session, error) { return s.store.ListSessions() }

// CreateSessionInput is what the frontend sends to make a Session. Empty
// fields take the user's defaults.
type CreateSessionInput struct {
	Title          string `json:"title"`
	Kind           string `json:"kind"`
	Language       string `json:"language"`
	Model          string `json:"model"`
	TranscriptMode string `json:"transcriptMode"`
	AudioSource    string `json:"audioSource"`
}

func (s *Service) CreateSession(in CreateSessionInput) (store.Session, error) {
	set, err := s.store.Settings()
	if err != nil {
		return store.Session{}, err
	}
	id := or(in.Model, set.DefaultModel)
	return s.store.CreateSession(store.NewSession{
		Title:          or(strings.TrimSpace(in.Title), "Untitled"),
		Kind:           or(in.Kind, "live"),
		Language:       models.Language(id, or(in.Language, set.DefaultLanguage)),
		Model:          id,
		TranscriptMode: or(in.TranscriptMode, set.DefaultTranscriptMode),
		AudioSource:    or(in.AudioSource, set.DefaultAudioSource),

		Conversation: set.DefaultConversation,
	})
}

// or returns v, or fallback when v is empty.
func or(v, fallback string) string {
	if strings.TrimSpace(v) == "" {
		return fallback
	}
	return v
}

func (s *Service) RenameSession(id, title string) error { return s.store.RenameSession(id, title) }

func (s *Service) TogglePinSession(id string) (bool, error) { return s.store.TogglePin(id) }

func (s *Service) DeleteSession(id string) error {
	s.audioMu.Lock()
	defer s.audioMu.Unlock()
	if s.isRecording(id) {
		s.recorder.Stop()
	}
	if err := s.removeSessionFiles(id); err != nil {
		return err
	}
	_, err := s.store.DeleteSession(id)
	return err
}

func (s *Service) isRecording(sessionID string) bool {
	st := s.recorder.Status()
	return st.SessionID != nil && *st.SessionID == sessionID
}

func (s *Service) UpdateSessionMeta(id string, patch store.MetaPatch) error {
	if patch.Model != nil {
		if lang := models.Language(*patch.Model, ""); lang != "" {
			patch.Language = &lang
		}
	}
	return s.store.UpdateMeta(id, patch)
}

func (s *Service) UpdateSessionNotes(id, notes string) error { return s.store.UpdateNotes(id, notes) }

func (s *Service) UpdateSegment(sessionID, segmentID, text string) error {
	return s.store.UpdateSegment(sessionID, segmentID, text)
}

// RenameSpeaker gives a speaker ("1", "2", ...) a name in one Session. Two
// speakers with the same name are shown as one person.
func (s *Service) RenameSpeaker(sessionID, speaker, name string) error {
	return s.store.RenamePerson(sessionID, speaker, name)
}

// SetSpeaker says that someone else spoke these Segments.
func (s *Service) SetSpeaker(sessionID string, segmentIDs []string, speaker string) error {
	changes := map[string]string{}
	for _, id := range segmentIDs {
		changes[id] = speaker
	}
	return s.store.SetSpeakers(sessionID, changes)
}

func (s *Service) DeleteSegment(sessionID, segmentID string) error {
	return s.store.DeleteSegment(sessionID, segmentID)
}

// SearchResults are what the search window shows.
type SearchResults struct {
	Sessions []search.Hit `json:"sessions"`
	Commands []search.Hit `json:"commands"`
}

// OpenSearch loads all text into memory, so that Search is fast for every
// letter typed. The frontend calls it when the search window opens.
func (s *Service) OpenSearch() error {
	s.searchMu.Lock()
	defer s.searchMu.Unlock()
	items, err := s.store.SearchItems()
	if err != nil {
		return err
	}
	s.searchIndex.Store(search.NewIndex(items))
	return nil
}

// Search finds Sessions and commands the way fzf does. The frontend sends the
// commands, because their names are in the language of the app.
func (s *Service) Search(query string, commands []search.Item) (SearchResults, error) {
	if s.searchIndex.Load() == nil {
		if err := s.OpenSearch(); err != nil {
			return SearchResults{}, err
		}
	}
	return SearchResults{
		Sessions: s.searchIndex.Load().Find(query),
		Commands: search.NewIndex(commands).Find(query),
	}, nil
}

// ---------------------------------------------------------------- Settings

// GetSettings returns the saved settings. The audio format is normalized
// so older values ("mp3", "ogg") show up as the format Sokgi 2 will use.
func (s *Service) GetSettings() (store.Settings, error) {
	v, err := s.store.Settings()
	v.AudioFormat = string(audio.ParseFormat(v.AudioFormat))
	return v, err
}

func (s *Service) UpdateSettings(v store.Settings) error {
	v.AudioFormat = string(audio.ParseFormat(v.AudioFormat))
	if s.platform.SetTallBar != nil {
		s.platform.SetTallBar(v.Layout == store.LayoutLargePaper)
	}
	s.engine.SetDevice(v.Device)
	return s.store.SaveSettings(v)
}

// MenuPick is sent as "menu-picked" when someone chooses from a right-click menu.
type MenuPick struct {
	Menu int `json:"menu"` // The number that ShowMenu was called with.
	Item int `json:"item"`
}

// ShowMenu opens the system's right-click menu at a place in the window. An
// empty label is a line between items. The choice comes as "menu-picked".
func (s *Service) ShowMenu(menu int, labels []string, x, y int) {
	if s.platform.ShowMenu != nil {
		s.platform.ShowMenu(labels, x, y, func(item int) {
			s.platform.Emit("menu-picked", MenuPick{Menu: menu, Item: item})
		})
	}
}

func (s *Service) OpenDataFolder() error {
	if s.platform.OpenFolder == nil {
		return errNotAvailable
	}
	return s.platform.OpenFolder(s.dirs.Data)
}

// SetGlobalShortcut registers a system-wide key combination that starts or
// stops recording, and remembers it. nil or "" removes it.
func (s *Service) SetGlobalShortcut(shortcut *string) error {
	accel := ""
	if shortcut != nil {
		accel = strings.TrimSpace(*shortcut)
	}
	if s.platform.SetShortcut != nil {
		if err := s.platform.SetShortcut(accel); err != nil {
			return fmt.Errorf("shortcut %q: %w", accel, err)
		}
	}
	set, err := s.store.Settings()
	if err != nil {
		return err
	}
	set.GlobalShortcut = nil
	if accel != "" {
		set.GlobalShortcut = &accel
	}
	return s.store.SaveSettings(set)
}

// AppInfo tells the frontend about the app and computer.
type AppInfo struct {
	Version          string   `json:"version"`
	Platform         string   `json:"platform"` // "darwin", "windows" or "linux"
	DataDir          string   `json:"dataDir"`
	ImportExtensions []string `json:"importExtensions"`
}

func (s *Service) GetAppInfo() AppInfo {
	return AppInfo{Version: Version, Platform: runtime.GOOS, DataDir: s.dirs.Data,
		ImportExtensions: audio.SupportedImportExtensions}
}

// ------------------------------------------------------------------ Models

func (s *Service) ListModels() ([]models.Info, error) {
	list, err := s.models.List()
	if err == nil {
		models.MarkCautions(list, s.engine.ModelCaution())
	}
	return list, err
}

func (s *Service) DownloadModel(modelID string, quant string) (models.Info, error) {
	info, err := s.models.Download(context.Background(), modelID, quant, func(p models.Progress) {
		s.platform.Emit("model-download-progress", p)
	})
	// The first Model someone downloads becomes the default.
	if err == nil && info.Transcribes() {
		if set, serr := s.store.Settings(); serr == nil && set.DefaultModel == "" {
			set.DefaultModel = modelID
			_ = s.store.SaveSettings(set)
		}
	}
	return info, err
}

func (s *Service) CancelModelDownload(modelID string) { s.models.CancelDownload(modelID) }

func (s *Service) DeleteModel(modelID string) error {
	if !s.reserveEngine() {
		return errBusy
	}
	defer s.engineMu.Unlock()
	s.engine.Unload(modelID)
	if modelID == models.SileroVADID {
		s.closeVAD()
	}
	if modelID == models.SpeakersID {
		s.closeDiarizer()
	}
	return s.models.Delete(modelID)
}

// OpenModelPage opens a catalog Model's original ("original") or GGUF
// ("gguf") web page. Only catalog URLs can be opened, never one sent by
// the frontend.
func (s *Service) OpenModelPage(modelID, page string) error {
	m, err := s.models.Find(modelID)
	if err != nil || m.Source == nil {
		return fmt.Errorf("no page for model %s", modelID)
	}
	url := m.Source.OriginalURL
	if page == "gguf" {
		url = m.Source.GGUFURL
	}
	if s.platform.OpenURL == nil {
		return errNotAvailable
	}
	return s.platform.OpenURL(url)
}

// PickAudioFiles asks the user for audio files to Import.
func (s *Service) PickAudioFiles() ([]string, error) {
	if s.platform.PickFiles == nil {
		return nil, errNotAvailable
	}
	patterns := make([]string, 0, len(audio.SupportedImportExtensions))
	for _, ext := range audio.SupportedImportExtensions {
		patterns = append(patterns, "*."+ext)
	}
	return s.platform.PickFiles("Choose audio to transcribe", "Audio", patterns)
}

// loadModel loads a Model into the engine. It returns the Model that is used,
// and the VAD. When want is empty or not installed, that is the default Model,
// and failing that the first installed catalog Model, so a fresh install "just
// works" once any Model is downloaded.
func (s *Service) loadModel(want string) (id string, vad *asr.VAD, err error) {
	id = s.resolveModel(want)
	if id == "" {
		return "", nil, errors.New("download a model first (Settings → Models)")
	}
	path, err := s.modelPath(id)
	if err != nil {
		return "", nil, err
	}
	if err := s.engine.Load(id, path); err != nil {
		return "", nil, err
	}
	return id, s.sharedVAD(), nil
}

// checkInstalled says what is wrong if the user chose a Model that isn't there.
// The window asks about it before; this makes sure that no other Model is used
// quietly. "" is no choice, and fine.
func (s *Service) checkInstalled(id string) error {
	if id == "" {
		return nil
	}
	_, err := s.modelPath(id)
	return err
}

func (s *Service) modelPath(id string) (string, error) {
	path, err := s.models.Path(id)
	if err != nil {
		return "", fmt.Errorf("%w. Open Settings → Models to download it", err)
	}
	return path, nil
}

// loadModelOf does the same for a Session, and saves the Model in it if
// another one is used.
func (s *Service) loadModelOf(sess store.Session) (*asr.VAD, error) {
	model, vad, err := s.loadModel(sess.Model)
	if err != nil {
		return nil, err
	}
	if model != sess.Model {
		_ = s.store.UpdateMeta(sess.ID, store.MetaPatch{Model: &model})
	}
	return vad, nil
}

func (s *Service) resolveModel(want string) string {
	list, err := s.models.List()
	if err != nil {
		return want
	}
	installed := func(id string) bool {
		for _, m := range list {
			if m.ID == id && m.Installed && m.Transcribes() {
				// Never silently replace a missing model with a pack for another language.
				return id == want || want == "" || m.Language == "" || m.Language == models.Language(want, "")
			}
		}
		return false
	}
	if installed(want) {
		return want
	}
	if set, err := s.store.Settings(); err == nil && installed(set.DefaultModel) {
		return set.DefaultModel
	}
	for _, m := range list {
		if installed(m.ID) {
			return m.ID
		}
	}
	return want // Path() will explain that it is not installed.
}

func (s *Service) closeVAD() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.vad != nil {
		s.vad.Close()
		s.vad, s.vadPath = nil, ""
	}
}

// sharedVAD loads Silero VAD once and reuses it.
func (s *Service) sharedVAD() *asr.VAD {
	s.mu.Lock()
	defer s.mu.Unlock()
	path := s.models.VADPath()
	if s.vad == nil || s.vadPath != path {
		if s.vad != nil {
			s.vad.Close()
		}
		s.vad, s.vadPath = asr.LoadVAD(path), path
	}
	return s.vad
}

// speakerModel returns the model that tells voices apart, or nil when it is
// not wanted or not installed. Transcribing works without it.
func (s *Service) speakerModel(wanted bool) *asr.Diarizer {
	if !wanted {
		return nil
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.diarizer == nil {
		path, err := s.models.Path(models.SpeakersID)
		if err != nil {
			return nil
		}
		if s.diarizer, err = asr.LoadDiarizer(path); err != nil {
			log.Printf("speakers: %v", err)
			return nil
		}
	}
	return s.diarizer
}

func (s *Service) closeDiarizer() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.diarizer != nil {
		s.diarizer.Close()
		s.diarizer = nil
	}
}
