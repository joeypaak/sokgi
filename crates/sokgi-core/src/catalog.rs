use serde::{Deserialize, Serialize};

/// A downloadable **Quant** of a **Model**: one pinned GGUF file.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QuantInfo {
    /// GGUF quantization type, e.g. "Q8_0".
    pub quant: String,
    /// "standard" or "compact".
    pub tier: String,
    pub filename: String,
    pub download_url: String,
    pub size_bytes: u64,
    pub sha256: String,
    pub installed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub description: String,
    /// File of the installed Quant, or of the Standard Quant when none is.
    pub filename: String,
    pub download_url: String,
    pub approx_size_mb: u64,
    pub installed: bool,
    pub installed_size_bytes: Option<u64>,
    pub local_path: Option<String>,
    pub supports_clean_mode: bool,
    pub is_vad: bool,
    pub is_custom: bool,
    pub recommended: bool,
    /// Downloadable Quants, Standard first. Empty for imported models.
    pub quants: Vec<QuantInfo>,
    /// The `quant` of the installed Quant, if any.
    pub installed_quant: Option<String>,
    /// Where the weights come from; `None` for imported models.
    pub source: Option<ModelSource>,
}

/// Provenance of a catalog model: the original release and the GGUF
/// conversion Sokgi downloads.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelSource {
    /// Original model, e.g. "Qwen/Qwen3-ASR-1.7B".
    pub original_model: String,
    pub original_url: String,
    /// GGUF conversion repository, e.g. "handy-computer/Qwen3-ASR-1.7B-gguf".
    pub gguf_repo: String,
    pub gguf_url: String,
    /// Commit of `gguf_repo` every download is pinned to.
    pub revision: String,
    /// SPDX license identifier, e.g. "Apache-2.0".
    pub license: String,
}

/// Which page `ModelSource` should open.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SourcePage {
    Original,
    Gguf,
}

impl ModelSource {
    pub fn url(&self, page: SourcePage) -> &str {
        match page {
            SourcePage::Original => &self.original_url,
            SourcePage::Gguf => &self.gguf_url,
        }
    }
}

pub const NANO_ID: &str = "cohere-transcribe-2-nano";
pub const SILERO_VAD_ID: &str = "silero-vad-v6.2";
pub const COHERE_2_ID: &str = "cohere-transcribe-2";
pub const WHISPER_TURBO_ID: &str = "whisper-large-v3-turbo";
pub const QWEN3_ASR_06B_ID: &str = "qwen3-asr-0.6b";
pub const QWEN3_ASR_17B_ID: &str = "qwen3-asr-1.7b";

pub const STANDARD: &str = "standard";
pub const COMPACT: &str = "compact";

struct Spec {
    id: &'static str,
    name: &'static str,
    description: &'static str,
    /// Hugging Face repository under handy-computer, and the pinned commit.
    repo: &'static str,
    commit: &'static str,
    /// Original release: (name, URL), and its SPDX license.
    original: (&'static str, &'static str),
    license: &'static str,
    /// Filename stem; the file is `{stem}-{quant}.gguf`.
    stem: &'static str,
    supports_clean_mode: bool,
    is_vad: bool,
    recommended: bool,
    /// (tier, quant, size in bytes, SHA-256), Standard first.
    quants: &'static [(&'static str, &'static str, u64, &'static str)],
}

// Compact Quants are provisional until the benchmark in scripts/bench is run.
const SPECS: &[Spec] = &[
    Spec {
        id: NANO_ID,
        name: "Cohere Transcribe 2 Nano",
        description: "Fast 450M model with Korean & English support, word timestamps, and Clean/Verbatim mode.",
        repo: "cohere-transcribe-2.0-nano-gguf",
        original: ("CohereLabs/cohere-transcribe-2.0-nano", "https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano"),
        license: "Apache-2.0",
        commit: "e964315c3683c5c767418452ccce0819f455ac11",
        stem: "cohere-transcribe-2.0-nano",
        supports_clean_mode: true,
        is_vad: false,
        recommended: true,
        quants: &[
            (STANDARD, "Q8_0", 527797280, "2afb16bce03e75f2c25aefc3dbc0eaba8734a98a6ddb3bba50147d6b6fcbcd89"),
            (COMPACT, "Q4_K_M", 334728224, "96685bb54510d43e6cd7c729d02931a232466721cc4de3cec5d5d4f3438bcf81"),
        ],
    },
    Spec {
        id: COHERE_2_ID,
        name: "Cohere Transcribe 2",
        description: "High-accuracy 2B model for Korean, English, and 14 languages with Clean/Verbatim mode.",
        repo: "cohere-transcribe-2.0-gguf",
        original: ("CohereLabs/cohere-transcribe-2.0", "https://huggingface.co/CohereLabs/cohere-transcribe-2.0"),
        license: "Apache-2.0",
        commit: "c5ee570b152bafdede71a08da15a10526d889209",
        stem: "cohere-transcribe-2.0",
        supports_clean_mode: true,
        is_vad: false,
        recommended: false,
        quants: &[
            (STANDARD, "Q8_0", 2352361856, "5541edf296d1c2eac72aa299d653ad750dc1161c8986e1a3df560c3f1507d9ca"),
            (COMPACT, "Q4_K_M", 1404711296, "27ce7f9d9a69bf00353e8d69a17a4a79f070fad993a3e836ab76514589da8890"),
        ],
    },
    Spec {
        id: QWEN3_ASR_06B_ID,
        name: "Qwen3-ASR 0.6B",
        description: "Compact multilingual model for 30 languages including Korean and English. Timestamps per passage, no Clean mode.",
        repo: "Qwen3-ASR-0.6B-gguf",
        original: ("Qwen/Qwen3-ASR-0.6B", "https://huggingface.co/Qwen/Qwen3-ASR-0.6B"),
        license: "Apache-2.0",
        commit: "7e7c69a577fa2725dfedbe34b5e999336e30a19b",
        stem: "Qwen3-ASR-0.6B",
        supports_clean_mode: false,
        is_vad: false,
        recommended: false,
        quants: &[
            (STANDARD, "Q8_0", 850423456, "f081b2d5e23bd669d92cc331d722a8a0681943b8e6f34b48996fd5c319b5acd8"),
            (COMPACT, "Q6_K", 690417824, "3b051f108f03c0c91bbe1a3b2c1ee15e3ed51e4caec2a48751b01f2a21441cc3"),
        ],
    },
    Spec {
        id: QWEN3_ASR_17B_ID,
        name: "Qwen3-ASR 1.7B",
        description: "Accurate multilingual model for 30 languages including Korean and English. Timestamps per passage, no Clean mode.",
        repo: "Qwen3-ASR-1.7B-gguf",
        original: ("Qwen/Qwen3-ASR-1.7B", "https://huggingface.co/Qwen/Qwen3-ASR-1.7B"),
        license: "Apache-2.0",
        commit: "0e0a596e3959c3f3f2ab7d443a5b6f0f4a4bba6f",
        stem: "Qwen3-ASR-1.7B",
        supports_clean_mode: false,
        is_vad: false,
        recommended: false,
        quants: &[
            (STANDARD, "Q8_0", 2185030624, "9a0d81792dfea2d5f278b8a63deb3ea6e02139ce42c2301f32ea19c4f77526b7"),
            (COMPACT, "Q4_K_M", 1319830496, "b7afe3674f653fa84f712ed2440353c6e7cf7f93697fef76b05a26538b24844e"),
        ],
    },
    Spec {
        id: WHISPER_TURBO_ID,
        name: "Whisper Large v3 Turbo",
        description: "Multilingual 99-language Whisper model with fast Metal inference.",
        repo: "whisper-large-v3-turbo-gguf",
        original: ("openai/whisper-large-v3-turbo", "https://huggingface.co/openai/whisper-large-v3-turbo"),
        license: "MIT",
        commit: "18ada752005f5fddef499256f9a458d0b37a203a",
        stem: "whisper-large-v3-turbo",
        supports_clean_mode: false,
        is_vad: false,
        recommended: false,
        quants: &[
            (STANDARD, "Q8_0", 886381728, "257aa7ec9121c22c167d5e2c49e3e76b4ba0e6e27ebc13074eba0a80f8190220"),
        ],
    },
    Spec {
        id: SILERO_VAD_ID,
        name: "Silero VAD v6.2",
        description: "Lightweight voice activity detector for pause-aware live transcription.",
        repo: "silero-vad-v6.2-gguf",
        original: ("snakers4/silero-vad", "https://github.com/snakers4/silero-vad"),
        license: "MIT",
        commit: "a9b2d61c20ae4ddf3644edb34969e8185a485448",
        stem: "silero-vad-v6.2",
        supports_clean_mode: false,
        is_vad: true,
        recommended: false,
        quants: &[
            (STANDARD, "F32", 1241056, "0d871a800c420fdd5d1b17a3aea4296d1c39608f0ff4a9295eb76457eb1c88e6"),
        ],
    },
];

pub fn curated_catalog() -> Vec<ModelInfo> {
    SPECS
        .iter()
        .map(|spec| {
            let quants: Vec<QuantInfo> = spec
                .quants
                .iter()
                .map(|&(tier, quant, size_bytes, sha256)| {
                    let filename = format!("{}-{quant}.gguf", spec.stem);
                    QuantInfo {
                        quant: quant.to_string(),
                        tier: tier.to_string(),
                        download_url: format!(
                            "https://huggingface.co/handy-computer/{}/resolve/{}/{filename}",
                            spec.repo, spec.commit
                        ),
                        filename,
                        size_bytes,
                        sha256: sha256.to_string(),
                        installed: false,
                    }
                })
                .collect();
            let standard = &quants[0];
            ModelInfo {
                id: spec.id.to_string(),
                name: spec.name.to_string(),
                description: spec.description.to_string(),
                filename: standard.filename.clone(),
                download_url: standard.download_url.clone(),
                approx_size_mb: standard.size_bytes.div_ceil(1_000_000),
                installed: false,
                installed_size_bytes: None,
                local_path: None,
                supports_clean_mode: spec.supports_clean_mode,
                is_vad: spec.is_vad,
                is_custom: false,
                recommended: spec.recommended,
                quants,
                installed_quant: None,
                source: Some(ModelSource {
                    original_model: spec.original.0.to_string(),
                    original_url: spec.original.1.to_string(),
                    gguf_repo: format!("handy-computer/{}", spec.repo),
                    gguf_url: format!("https://huggingface.co/handy-computer/{}", spec.repo),
                    revision: spec.commit.to_string(),
                    license: spec.license.to_string(),
                }),
            }
        })
        .collect()
}

impl ModelInfo {
    /// This model pointed at one of its Quants (`None` means Standard).
    pub fn with_quant(&self, quant: Option<&str>) -> Option<ModelInfo> {
        let chosen = match quant {
            Some(q) => self.quants.iter().find(|item| item.quant == q)?,
            None => self.quants.first()?,
        };
        let mut model = self.clone();
        model.filename = chosen.filename.clone();
        model.download_url = chosen.download_url.clone();
        model.approx_size_mb = chosen.size_bytes.div_ceil(1_000_000);
        Some(model)
    }

    // Size and SHA-256 of the pinned Quant behind `filename`.
    pub(crate) fn checksum(&self) -> Option<(u64, &str)> {
        self.quants
            .iter()
            .find(|q| q.filename == self.filename)
            .map(|q| (q.size_bytes, q.sha256.as_str()))
    }
    pub(crate) fn valid_size(&self, size: u64) -> bool {
        self.checksum()
            .map_or(size > 0, |(expected, _)| size == expected)
    }
    pub(crate) fn installed_in(&self, dir: &std::path::Path) -> bool {
        std::fs::metadata(dir.join(&self.filename))
            .is_ok_and(|m| m.is_file() && self.valid_size(m.len()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_urls_are_pinned_and_quants_start_with_standard() {
        for model in curated_catalog() {
            assert_eq!(model.quants[0].tier, STANDARD, "{}", model.id);
            assert_eq!(model.filename, model.quants[0].filename);
            for q in &model.quants {
                assert!(
                    !q.download_url.contains("/resolve/main/"),
                    "{}",
                    q.download_url
                );
                assert!(q.download_url.ends_with(&q.filename));
                assert_eq!(q.sha256.len(), 64);
            }
        }
    }

    #[test]
    fn every_catalog_model_names_its_source() {
        for model in curated_catalog() {
            let source = model.source.expect("catalog models have a source");
            assert!(source.original_url.starts_with("https://"));
            assert!(source
                .gguf_url
                .starts_with("https://huggingface.co/handy-computer/"));
            assert!(model
                .quants
                .iter()
                .all(|q| q.download_url.contains(&source.revision)));
        }
    }

    #[test]
    fn existing_filenames_are_unchanged() {
        // Installs from earlier versions must still be recognized.
        let files: Vec<String> = curated_catalog().into_iter().map(|m| m.filename).collect();
        for name in [
            "cohere-transcribe-2.0-nano-Q8_0.gguf",
            "cohere-transcribe-2.0-Q8_0.gguf",
            "whisper-large-v3-turbo-Q8_0.gguf",
            "silero-vad-v6.2-F32.gguf",
        ] {
            assert!(files.iter().any(|f| f == name), "{name}");
        }
    }

    #[test]
    fn with_quant_switches_file_and_checksum() {
        let nano = curated_catalog()
            .into_iter()
            .find(|m| m.id == NANO_ID)
            .unwrap();
        let compact = nano.with_quant(Some("Q4_K_M")).unwrap();
        assert_eq!(compact.filename, "cohere-transcribe-2.0-nano-Q4_K_M.gguf");
        assert_eq!(compact.checksum().unwrap().0, 334728224);
        assert!(nano.with_quant(Some("Q2_K")).is_none());
    }
}
