//go:build !darwin

package main

import "github.com/joeypaak/sokgi/internal/app"

// setupPlatform: system audio on Windows and Linux comes in a later stage.
func setupPlatform(p *app.Platform) {}
