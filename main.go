// Sokgi turns speech into text on your own computer.
//
// The app itself is in internal/. This file has to be here, next to frontend/:
// Go can only embed files from the folder it is in, or from below.
package main

import (
	"embed"
	"log"

	"github.com/joeypaak/sokgi/internal/desktop"
)

// The built frontend (frontend/dist) is embedded into the program file, so
// Sokgi ships as one binary with its web UI inside.
//
//go:embed all:frontend/dist
var frontend embed.FS

func main() {
	if err := desktop.Run(frontend); err != nil {
		log.Fatal(err)
	}
}
