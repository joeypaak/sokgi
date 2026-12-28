package models

// MarkCautions runs on the UI copy only. Apple manages its own resources;
// the compressed TinyASR packs don't have the GGUF working memory cost.
func MarkCautions(list []Info, tight func(int64) bool) {
	for i := range list {
		m := &list[i]
		if !m.Transcribes() || m.Language != "" {
			continue
		}
		for j := range m.Quants {
			q := &m.Quants[j]
			q.Caution = tight(q.SizeBytes)
			if q.Filename == m.Filename {
				m.Caution = q.Caution
			}
		}
		if m.IsCustom && m.InstalledSizeBytes != nil {
			m.Caution = tight(*m.InstalledSizeBytes)
		}
	}
}
