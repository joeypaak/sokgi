package app

import (
	"path/filepath"

	"github.com/joeypaak/sokgi/internal/asr"
	"github.com/joeypaak/sokgi/internal/paths"
	"github.com/joeypaak/sokgi/internal/store"
)

// startEngine starts the speech engine on the Device from the settings. If the
// graphics card made Sokgi crash the last time, it changes that setting to the
// processor first. Otherwise Sokgi could crash at every start.
func startEngine(st *store.Store, dirs paths.Dirs) (*asr.Engine, error) {
	set, err := st.Settings()
	if err != nil {
		return nil, err
	}
	mark := filepath.Join(dirs.Data, "graphics-in-use")
	if asr.CrashedOnGraphics(mark) {
		set.Device = asr.AfterCrash
		if err := st.SaveSettings(set); err != nil {
			return nil, err
		}
	}
	asr.Start(set.Device != asr.Processor && set.Device != asr.AfterCrash, mark)
	engine := asr.NewEngine()
	engine.SetDevice(set.Device)
	return engine, nil
}

// Graphics is what Settings shows about the graphics card.
type Graphics struct {
	Devices []asr.GraphicsDevice `json:"devices"`
	Started bool                 `json:"started"` // If not, a graphics card can only be used after a restart.
	Failed  bool                 `json:"failed"`  // It had a problem, and the processor took over.
}

// GetGraphics lists the graphics chips that models can run on.
func (s *Service) GetGraphics() Graphics {
	return Graphics{Devices: asr.GraphicsDevices(), Started: asr.GraphicsStarted(), Failed: s.engine.GraphicsFailed()}
}
