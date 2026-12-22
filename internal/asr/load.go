package asr

/*
#include <stdlib.h>
#include "transcribe.h"
*/
import "C"

import "unsafe"

// loadFile reads a model file into memory. The caller has to free the model.
func loadFile(path string) (*C.struct_transcribe_model, C.transcribe_status) {
	initBackends()
	cpath := C.CString(path)            // Copies the Go string into C memory...
	defer C.free(unsafe.Pointer(cpath)) // ...which we must free ourselves.
	var model *C.struct_transcribe_model
	status := C.transcribe_model_load_file(cpath, nil, &model)
	return model, status
}
