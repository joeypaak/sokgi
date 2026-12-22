// Package asr runs speech recognition (ASR: automatic speech recognition)
// with transcribe.cpp, a C/C++ library, through cgo.
//
// cgo is Go's bridge to C. The comment directly above `import "C"` is C
// code (the "preamble"); Go can then call any C function it declares as
// C.function_name. The #cgo lines tell the C compiler where the headers
// are and the linker which libraries to join into the final program.
// scripts/build-native.sh builds those libraries into native/<os>-<arch>/.
//
// On macOS and Linux the engine becomes a part of Sokgi's own file. On Windows
// it stays in DLLs next to Sokgi.exe: one for the graphics card, and one for
// each generation of processors. The engine picks those that fit the PC. That
// is faster, and Sokgi also starts on a PC without a graphics driver.
package asr

/*
#cgo darwin,arm64 CFLAGS: -I${SRCDIR}/../../native/darwin-arm64/include
#cgo darwin,arm64 LDFLAGS: -L${SRCDIR}/../../native/darwin-arm64/lib
#cgo darwin,amd64 CFLAGS: -I${SRCDIR}/../../native/darwin-amd64/include
#cgo darwin,amd64 LDFLAGS: -L${SRCDIR}/../../native/darwin-amd64/lib
#cgo linux,amd64 CFLAGS: -I${SRCDIR}/../../native/linux-amd64/include
#cgo linux,amd64 LDFLAGS: -L${SRCDIR}/../../native/linux-amd64/lib
#cgo linux,arm64 CFLAGS: -I${SRCDIR}/../../native/linux-arm64/include
#cgo linux,arm64 LDFLAGS: -L${SRCDIR}/../../native/linux-arm64/lib
#cgo windows,amd64 CFLAGS: -I${SRCDIR}/../../native/windows-amd64/include
#cgo windows,amd64 LDFLAGS: ${SRCDIR}/../../native/windows-amd64/lib/libtranscribe.dll.a
#cgo windows,arm64 CFLAGS: -I${SRCDIR}/../../native/windows-arm64/include
#cgo windows,arm64 LDFLAGS: ${SRCDIR}/../../native/windows-arm64/lib/libtranscribe.dll.a
#cgo !windows LDFLAGS: -ltranscribe -lggml -lggml-cpu -lggml-base
#cgo darwin CFLAGS: -mmacosx-version-min=13.0
#cgo darwin LDFLAGS: -mmacosx-version-min=13.0 -lggml-metal -lc++ -framework Accelerate -framework Foundation -framework Metal -framework MetalKit
#cgo linux LDFLAGS: -lstdc++ -lm -ldl -lpthread

#include "abort.h"
*/
import "C"
