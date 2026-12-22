package asr

/*
#include <stdlib.h>
#include "abort.h"
*/
import "C"

import (
	"log"
	"os"
	"sync"
	"unsafe"
)

// Where the speech model runs. A Device can also be the ID of a GraphicsDevice.
const (
	// Automatic is a dedicated graphics card if there is one with enough memory,
	// and the processor otherwise. On a Mac it is always the graphics chip.
	Automatic = ""
	Processor = "processor"
	// AfterCrash means the processor too, but Sokgi chose it, not the user:
	// Sokgi crashed while it used the graphics card.
	AfterCrash = "after-crash"
)

// GraphicsDevice is a graphics chip that models can run on.
type GraphicsDevice struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Dedicated bool   `json:"dedicated"` // A card with its own memory, not a part of the processor.

	memory uint64 // In bytes; 0 = unknown.
	handle C.transcribe_device_t
}

// crashMark is a file that exists only while a graphics driver does something
// risky. A driver can crash the whole app, and a crashed app can't say so. The
// file can: when Sokgi finds it at the next start, the last start ended there.
type crashMark string

func (m crashMark) set() {
	if m == "" {
		return
	}
	if err := os.WriteFile(string(m), nil, 0o600); err != nil {
		log.Printf("graphics: %v", err)
	}
}

func (m crashMark) clear() {
	if m != "" {
		os.Remove(string(m))
	}
}

// CrashedOnGraphics says if the last Sokgi crashed while it used the graphics
// card, and forgets about it. mark is the path that Start gets.
func CrashedOnGraphics(mark string) bool {
	return os.Remove(mark) == nil // It can only be removed if it was there.
}

var (
	startOnce sync.Once
	mark      crashMark
)

// Start prepares the engine. Call it once, before anything else in this package.
// Without a call, the first model that loads does it, with graphics.
//
// On Windows and Linux this opens the graphics driver. With graphics = false it
// stays closed until Sokgi starts again, so a broken driver can't do harm.
func Start(graphics bool, markPath string) {
	startOnce.Do(func() {
		var params C.struct_transcribe_backend_init_params
		C.transcribe_backend_init_params_init(&params)
		if !graphics {
			params.allowed_backends = C.TRANSCRIBE_BACKEND_MASK_CPU | C.TRANSCRIBE_BACKEND_MASK_METAL
		} else {
			// Many newer cards have "matrix cores". With them, the engine lost the
			// last words of a sentence in our tests (docs/adr/0013). The engine only
			// reads this from environment variables. C has to set them: on Windows,
			// C code doesn't see what Go's os.Setenv changes.
			C.sokgi_limit_graphics()
			mark = crashMark(markPath)
			mark.set()
			defer mark.clear()
		}
		if st := C.transcribe_init_backends_ex(&params); st != C.TRANSCRIBE_OK {
			log.Print(statusError("start the speech engine", st))
		}
	})
}

// GraphicsStarted says if Start opened the graphics driver.
func GraphicsStarted() bool {
	return C.transcribe_allowed_backends()&C.TRANSCRIBE_BACKEND_MASK_VULKAN != 0
}

// GraphicsDevices lists the graphics chips to choose from. It is empty on a Mac:
// there is only one, and it is always the best choice.
func GraphicsDevices() []GraphicsDevice {
	Start(true, "")
	devices := []GraphicsDevice{} // Not nil, which would be null in JavaScript.
	for i := range int(C.transcribe_device_count()) {
		handle := C.transcribe_device_get(C.int(i))
		var info C.struct_transcribe_device_info
		C.transcribe_device_info_init(&info)
		if handle == nil || C.transcribe_device_get_info(handle, &info) != C.TRANSCRIBE_OK {
			continue
		}
		if C.GoString(info.kind) != "vulkan" {
			continue
		}
		d := GraphicsDevice{
			Name:      C.GoString(info.description),
			Dedicated: info.device_type == C.TRANSCRIBE_DEVICE_TYPE_GPU,
			memory:    uint64(info.memory_total),
			handle:    handle,
		}
		// The first of these that is known. GoString turns NULL into "".
		for _, id := range []*C.char{info.device_uuid, info.device_id, info.description} {
			if d.ID = C.GoString(id); d.ID != "" {
				break
			}
		}
		devices = append(devices, d)
	}
	return devices
}

// workMemory is what a model needs besides its own size, in bytes.
const workMemory = 1 << 30

// pickDevice finds the graphics chip to use for a model of this size, or nil for
// the processor.
func pickDevice(choice string, devices []GraphicsDevice, modelSize uint64) *GraphicsDevice {
	if choice == Processor || choice == AfterCrash {
		return nil
	}
	for i := range devices {
		if devices[i].ID == choice {
			return &devices[i]
		}
	}
	// Automatic, or a card that isn't in this PC any more. Chips inside the
	// processor are left out: many of them are slower than the processor itself.
	for i, d := range devices {
		if d.Dedicated && (d.memory == 0 || d.memory >= modelSize+workMemory) {
			return &devices[i]
		}
	}
	return nil
}

// loadOn reads a model file into the memory of a graphics chip, or of the
// processor if device is nil. The caller has to free the model.
func loadOn(device *GraphicsDevice, path string) (*C.struct_transcribe_model, C.transcribe_status) {
	Start(true, "")
	var params C.struct_transcribe_model_load_params
	C.transcribe_model_load_params_init(&params)
	switch {
	case device != nil:
		params.device = device.handle
	case !bool(C.transcribe_backend_available(C.TRANSCRIBE_BACKEND_METAL)):
		params.backend = C.TRANSCRIBE_BACKEND_CPU
	} // Otherwise it's a Mac: the engine picks the graphics chip by itself.

	cpath := C.CString(path)            // Copies the Go string into C memory...
	defer C.free(unsafe.Pointer(cpath)) // ...which we must free ourselves.
	var model *C.struct_transcribe_model
	status := C.transcribe_model_load_file(cpath, &params, &model)
	return model, status
}

// loadFile loads one of the small models. They are quick enough on the
// processor, and leave the graphics card to the speech model.
func loadFile(path string) (*C.struct_transcribe_model, C.transcribe_status) {
	return loadOn(nil, path)
}
