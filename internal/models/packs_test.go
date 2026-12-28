package models

import "testing"

func TestAppleCatalog(t *testing.T) {
	list := appleCatalog("ko installed\nen available\nfr installed\n")
	if len(list) != 2 || !list[0].Installed || !list[0].System || list[1].Installed {
		t.Fatalf("unexpected packs: %+v", list)
	}
}

func TestMarkCautions(t *testing.T) {
	list := append(Catalog(), appleCatalog("en installed")...)
	MarkCautions(list, func(size int64) bool { return size > 2<<30 })
	for _, m := range list {
		if m.ID == Cohere2ID && (!m.Caution || m.Quants[1].Caution) {
			t.Fatal("standard and compact must be assessed separately")
		}
	}
	MarkCautions(list, func(int64) bool { return true })
	for _, m := range list {
		if (m.Language != "" || !m.Transcribes()) && m.Caution {
			t.Errorf("unexpected warning on %s", m.ID)
		}
	}
}
