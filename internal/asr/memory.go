package asr

import (
	"runtime"

	"github.com/shirou/gopsutil/v4/mem"
)

// ModelCaution takes one snapshot for all the choices on a screen. A warning
// is advice: memory is reclaimable and counts can change between two calls.
func (e *Engine) ModelCaution() func(int64) bool {
	ram, err := mem.VirtualMemory()
	if err != nil {
		return func(int64) bool { return false }
	}
	choice, failed := e.device()
	var devices []GraphicsDevice
	if runtime.GOOS == "windows" && !failed && GraphicsStarted() {
		devices = GraphicsDevices()
	}
	return func(size int64) bool {
		if size <= 0 {
			return false
		}
		n := uint64(size)
		device := pickDevice(choice, devices, n)
		// Large models can also lag behind speech on entry-level PCs that
		// have enough free memory but rely on the processor.
		return memoryTight(n, ram.Total, ram.Available, device) ||
			(runtime.GOOS == "windows" && slowProcessor(n, ram.Total, runtime.NumCPU(), device))
	}
}

func memoryTight(size, total, available uint64, device *GraphicsDevice) bool {
	// Use the same 1 GiB work allowance as automatic graphics selection.
	// Leave another 2 GiB for the system on small machines. A separate card
	// holds the weights itself; integrated graphics share system memory.
	if device != nil && device.Dedicated && device.memory != 0 {
		return device.memory < size+workMemory || available < workMemory
	}
	return total < size+3*workMemory || available < size+workMemory
}

func slowProcessor(size, total uint64, threads int, device *GraphicsDevice) bool {
	const gib = 1 << 30
	return size >= gib && (device == nil || !device.Dedicated) && (total <= 8*gib || threads <= 4)
}
