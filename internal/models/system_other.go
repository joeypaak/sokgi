//go:build !darwin

package models

import (
	"context"
	"errors"
)

type systemCatalog struct{}

func (*systemCatalog) list() []Info { return nil }

func (*Manager) installApple(context.Context, string, func(Progress)) error {
	return errors.New("Apple Speech unavailable")
}
