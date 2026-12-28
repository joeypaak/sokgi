// Package models knows which speech Models Sokgi offers, where to download
// them, and which ones are installed.
package models

import (
	"fmt"
	"math"
)

// Quant is one downloadable precision level of a Model (see GLOSSARY.md).
type Quant struct {
	Caution     bool   `json:"caution"`
	Quant       string `json:"quant"` // Precision, e.g. "Q8_0" or "INT4"
	Tier        string `json:"tier"`  // "standard" or "compact"
	Filename    string `json:"filename"`
	DownloadURL string `json:"downloadUrl"`
	SizeBytes   int64  `json:"sizeBytes"`
	SHA256      string `json:"sha256"`
	Installed   bool   `json:"installed"`
}

// Source says where a catalog Model's weights come from.
type Source struct {
	OriginalModel string `json:"originalModel"`
	OriginalURL   string `json:"originalUrl"`
	GGUFRepo      string `json:"ggufRepo"`
	GGUFURL       string `json:"ggufUrl"`
	Revision      string `json:"revision"` // Commit every download is pinned to.
	License       string `json:"license"`
}

// Info describes one Model for the UI.
type Info struct {
	Language           string  `json:"language"`
	System             bool    `json:"system"`
	Caution            bool    `json:"caution"`
	ID                 string  `json:"id"`
	Name               string  `json:"name"`
	Description        string  `json:"description"`
	Filename           string  `json:"filename"`
	DownloadURL        string  `json:"downloadUrl"`
	ApproxSizeMB       int64   `json:"approxSizeMb"`
	Installed          bool    `json:"installed"`
	InstalledSizeBytes *int64  `json:"installedSizeBytes"`
	LocalPath          *string `json:"localPath"`
	SupportsCleanMode  bool    `json:"supportsCleanMode"`
	TakesWords         bool    `json:"takesWords"` // Can be told the user's words in advance.
	IsVAD              bool    `json:"isVad"`
	IsSpeakers         bool    `json:"isSpeakers"` // Tells voices apart; writes no text.
	IsCustom           bool    `json:"isCustom"`
	Recommended        bool    `json:"recommended"`
	Quants             []Quant `json:"quants"` // Standard first; empty for system and imported models.
	InstalledQuant     *string `json:"installedQuant"`
	Source             *Source `json:"source"` // nil for system and imported models.
}

// Model ids. They are stored in Sessions, so never rename one.
const (
	NanoID      = "cohere-transcribe-2-nano"
	Cohere2ID   = "cohere-transcribe-2"
	KoASRNanoID = "koasr-nano-450m"
	Qwen06BID   = "qwen3-asr-0.6b"
	Qwen17BID   = "qwen3-asr-1.7b"
	SileroVADID = "silero-vad-v6.2"
	SpeakersID  = "nemotron-3-diarization"
)

const (
	Standard = "standard"
	Compact  = "compact"
)

type quantSpec struct {
	tier, quant string
	size        int64
	sha256      string
}

type spec struct {
	id, name, description       string
	repo, commit                string // Hugging Face repo (owner/name), pinned commit.
	original, originalURL       string
	license                     string
	stem                        string // Files are named {stem}-{quant}.gguf.
	cleanMode, vad, recommended bool
	speakers, takesWords        bool
	quants                      []quantSpec
}

// specs is the curated catalog. Sizes and SHA-256 hashes let us verify every
// download byte for byte. Whisper is deliberately absent: it does poorly on
// Korean compared with these (docs/adr/0007-no-whisper.md).
var specs = []spec{
	{
		id: NanoID, name: "Cohere Transcribe 2 Nano",
		description: "Fast 450M model with Korean & English support, word timestamps, and Clean/Verbatim mode.",
		repo:        "handy-computer/cohere-transcribe-2.0-nano-gguf", commit: "e964315c3683c5c767418452ccce0819f455ac11",
		original: "CohereLabs/cohere-transcribe-2.0-nano", originalURL: "https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano",
		license: "Apache-2.0", stem: "cohere-transcribe-2.0-nano", cleanMode: true, recommended: true,
		quants: []quantSpec{
			{Standard, "Q8_0", 527797280, "2afb16bce03e75f2c25aefc3dbc0eaba8734a98a6ddb3bba50147d6b6fcbcd89"},
			{Compact, "Q4_K_M", 334728224, "96685bb54510d43e6cd7c729d02931a232466721cc4de3cec5d5d4f3438bcf81"},
		},
	},
	{
		id: Cohere2ID, name: "Cohere Transcribe 2",
		description: "High-accuracy 2B model for Korean, English, and 14 languages with Clean/Verbatim mode.",
		repo:        "handy-computer/cohere-transcribe-2.0-gguf", commit: "c5ee570b152bafdede71a08da15a10526d889209",
		original: "CohereLabs/cohere-transcribe-2.0", originalURL: "https://huggingface.co/CohereLabs/cohere-transcribe-2.0",
		license: "Apache-2.0", stem: "cohere-transcribe-2.0", cleanMode: true,
		quants: []quantSpec{
			{Standard, "Q8_0", 2352361856, "5541edf296d1c2eac72aa299d653ad750dc1161c8986e1a3df560c3f1507d9ca"},
			{Compact, "Q4_K_M", 1404711296, "27ce7f9d9a69bf00353e8d69a17a4a79f070fad993a3e836ab76514589da8890"},
		},
	},
	{
		id: KoASRNanoID, name: "KoASR Nano 450M",
		description: "Optimized for Korean speech with English terms. Supports Clean and Verbatim modes.",
		repo:        "minpeter/koasr-nano-450m-gguf", commit: "f052263e538c844f503483e1acc9aaec262c75d9",
		original: "minpeter/koasr-nano-450m", originalURL: "https://huggingface.co/minpeter/koasr-nano-450m",
		license: "Apache-2.0", stem: "koasr-nano-450m-v5.1.3", cleanMode: true,
		quants: []quantSpec{
			{Standard, "Q8_0", 527797280, "6d622caeccf1562ae0ba5a58f62c0210abed43f0be16b093015fbf25ab18c93d"},
		},
	},
	{
		id: Qwen06BID, name: "Qwen3-ASR 0.6B",
		description: "Compact multilingual model for 30 languages including Korean and English. Timestamps per passage, no Clean mode.",
		repo:        "handy-computer/Qwen3-ASR-0.6B-gguf", commit: "7e7c69a577fa2725dfedbe34b5e999336e30a19b",
		original: "Qwen/Qwen3-ASR-0.6B", originalURL: "https://huggingface.co/Qwen/Qwen3-ASR-0.6B",
		license: "Apache-2.0", stem: "Qwen3-ASR-0.6B", takesWords: true,
		quants: []quantSpec{
			{Standard, "Q8_0", 850423456, "f081b2d5e23bd669d92cc331d722a8a0681943b8e6f34b48996fd5c319b5acd8"},
			{Compact, "Q6_K", 690417824, "3b051f108f03c0c91bbe1a3b2c1ee15e3ed51e4caec2a48751b01f2a21441cc3"},
		},
	},
	{
		id: Qwen17BID, name: "Qwen3-ASR 1.7B",
		description: "Accurate multilingual model for 30 languages including Korean and English. Timestamps per passage, no Clean mode.",
		repo:        "handy-computer/Qwen3-ASR-1.7B-gguf", commit: "0e0a596e3959c3f3f2ab7d443a5b6f0f4a4bba6f",
		original: "Qwen/Qwen3-ASR-1.7B", originalURL: "https://huggingface.co/Qwen/Qwen3-ASR-1.7B",
		license: "Apache-2.0", stem: "Qwen3-ASR-1.7B", takesWords: true,
		quants: []quantSpec{
			{Standard, "Q8_0", 2185030624, "9a0d81792dfea2d5f278b8a63deb3ea6e02139ce42c2301f32ea19c4f77526b7"},
			{Compact, "Q4_K_M", 1319830496, "b7afe3674f653fa84f712ed2440353c6e7cf7f93697fef76b05a26538b24844e"},
		},
	},
	{
		id: SileroVADID, name: "Silero VAD v6.2",
		description: "Lightweight voice activity detector for pause-aware live transcription.",
		repo:        "handy-computer/silero-vad-v6.2-gguf", commit: "a9b2d61c20ae4ddf3644edb34969e8185a485448",
		original: "snakers4/silero-vad", originalURL: "https://github.com/snakers4/silero-vad",
		license: "MIT", stem: "silero-vad-v6.2", vad: true,
		quants: []quantSpec{
			{Standard, "F32", 1241056, "0d871a800c420fdd5d1b17a3aea4296d1c39608f0ff4a9295eb76457eb1c88e6"},
		},
	},
	{
		id: SpeakersID, name: "Nemotron 3 Diarization",
		description: "Tells up to 8 speakers apart. Used in Conversation mode.",
		repo:        "handy-computer/Nemotron-3-Diarization-gguf", commit: "dfb4385f5adcd8a108821404b787dbf3835b4590",
		original: "nvidia/Nemotron-3-Diarization", originalURL: "https://huggingface.co/nvidia/Nemotron-3-Diarization",
		license: "OpenMDW-1.1", stem: "Nemotron-3-Diarization", speakers: true,
		quants: []quantSpec{
			{Standard, "Q8_0", 108664384, "8bb6dbb3de10c94f2b413e83e0219f6a7c4a86e3a9be3074e2b46e17b9770028"},
		},
	},
}

// Catalog returns a fresh copy of the curated Models, none marked installed.
func Catalog() []Info {
	out := make([]Info, 0, len(specs))
	for _, sp := range specs {
		quants := make([]Quant, 0, len(sp.quants))
		for _, q := range sp.quants {
			filename := fmt.Sprintf("%s-%s.gguf", sp.stem, q.quant)
			quants = append(quants, Quant{
				Quant: q.quant, Tier: q.tier, Filename: filename,
				DownloadURL: fmt.Sprintf("https://huggingface.co/%s/resolve/%s/%s", sp.repo, sp.commit, filename),
				SizeBytes:   q.size, SHA256: q.sha256,
			})
		}
		info := Info{
			ID: sp.id, Name: sp.name, Description: sp.description,
			SupportsCleanMode: sp.cleanMode, TakesWords: sp.takesWords, IsVAD: sp.vad, IsSpeakers: sp.speakers, Recommended: sp.recommended,
			Quants: quants,
			Source: &Source{
				OriginalModel: sp.original, OriginalURL: sp.originalURL,
				GGUFRepo: sp.repo, GGUFURL: "https://huggingface.co/" + sp.repo,
				Revision: sp.commit, License: sp.license,
			},
		}
		info.pointAt(quants[0])
		out = append(out, info)
	}
	return append(out, tinyModels()...)
}

// Transcribes reports whether the Model turns speech into text. The others
// only help it.
func (m Info) Transcribes() bool { return !m.IsVAD && !m.IsSpeakers }

// pointAt makes the top-level filename, URL and size describe one Quant.
func (m *Info) pointAt(q Quant) {
	m.Filename = q.Filename
	m.DownloadURL = q.DownloadURL
	m.ApproxSizeMB = int64(math.Ceil(float64(q.SizeBytes) / 1e6))
}

// QuantByName finds a Quant; an empty name means the Standard one.
func (m Info) QuantByName(name string) (Quant, bool) {
	if len(m.Quants) == 0 {
		return Quant{}, false
	}
	if name == "" {
		return m.Quants[0], true
	}
	for _, q := range m.Quants {
		if q.Quant == name {
			return q, true
		}
	}
	return Quant{}, false
}

// IsCatalogFile reports whether filename belongs to any catalog Quant.
func IsCatalogFile(filename string) bool {
	for _, m := range Catalog() {
		for _, q := range m.Quants {
			if q.Filename == filename {
				return true
			}
		}
	}
	return false
}
