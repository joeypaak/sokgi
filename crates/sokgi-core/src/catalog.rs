use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub description: String,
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
}

pub const NANO_ID: &str = "cohere-transcribe-2-nano";
pub const SILERO_VAD_ID: &str = "silero-vad-v6.2";
pub const COHERE_2_ID: &str = "cohere-transcribe-2";
pub const WHISPER_TURBO_ID: &str = "whisper-large-v3-turbo";
pub const QWEN3_ASR_06B_ID: &str = "qwen3-asr-0.6b";
pub const QWEN3_ASR_17B_ID: &str = "qwen3-asr-1.7b";

pub fn curated_catalog() -> Vec<ModelInfo> {
    vec![
        ModelInfo {
            id: NANO_ID.to_string(),
            name: "Cohere Transcribe 2 Nano (Q8_0)".to_string(),
            description: "Fast 450M model with Korean & English support, word timestamps, and Clean/Verbatim mode.".to_string(),
            filename: "cohere-transcribe-2.0-nano-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/cohere-transcribe-2.0-nano-gguf/resolve/e964315c3683c5c767418452ccce0819f455ac11/cohere-transcribe-2.0-nano-Q8_0.gguf".to_string(),
            approx_size_mb: 528,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: true,
            is_vad: false,
            is_custom: false,
            recommended: true,
        },
        ModelInfo {
            id: COHERE_2_ID.to_string(),
            name: "Cohere Transcribe 2 (Q8_0)".to_string(),
            description: "High-accuracy 2B model for Korean, English, and 14 languages with Clean/Verbatim mode.".to_string(),
            filename: "cohere-transcribe-2.0-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf/resolve/c5ee570b152bafdede71a08da15a10526d889209/cohere-transcribe-2.0-Q8_0.gguf".to_string(),
            approx_size_mb: 2350,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: true,
            is_vad: false,
            is_custom: false,
            recommended: false,
        },
        ModelInfo {
            id: WHISPER_TURBO_ID.to_string(),
            name: "Whisper Large v3 Turbo (Q8_0)".to_string(),
            description: "Multilingual 99-language Whisper model with fast Metal inference.".to_string(),
            filename: "whisper-large-v3-turbo-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/whisper-large-v3-turbo-gguf/resolve/18ada752005f5fddef499256f9a458d0b37a203a/whisper-large-v3-turbo-Q8_0.gguf".to_string(),
            approx_size_mb: 886,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: false,
            is_vad: false,
            is_custom: false,
            recommended: false,
        },
        ModelInfo {
            id: QWEN3_ASR_06B_ID.to_string(),
            name: "Qwen3-ASR 0.6B (Q8_0)".to_string(),
            description: "Compact multilingual model for 30 languages including Korean and English. Timestamps per passage, no Clean mode.".to_string(),
            filename: "Qwen3-ASR-0.6B-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/Qwen3-ASR-0.6B-gguf/resolve/7e7c69a577fa2725dfedbe34b5e999336e30a19b/Qwen3-ASR-0.6B-Q8_0.gguf".to_string(),
            approx_size_mb: 850,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: false,
            is_vad: false,
            is_custom: false,
            recommended: false,
        },
        ModelInfo {
            id: QWEN3_ASR_17B_ID.to_string(),
            name: "Qwen3-ASR 1.7B (Q8_0)".to_string(),
            description: "Accurate multilingual model for 30 languages including Korean and English. Timestamps per passage, no Clean mode.".to_string(),
            filename: "Qwen3-ASR-1.7B-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/Qwen3-ASR-1.7B-gguf/resolve/0e0a596e3959c3f3f2ab7d443a5b6f0f4a4bba6f/Qwen3-ASR-1.7B-Q8_0.gguf".to_string(),
            approx_size_mb: 2185,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: false,
            is_vad: false,
            is_custom: false,
            recommended: false,
        },
        ModelInfo {
            id: SILERO_VAD_ID.to_string(),
            name: "Silero VAD v6.2 (F32)".to_string(),
            description: "Lightweight voice activity detector for pause-aware live transcription.".to_string(),
            filename: "silero-vad-v6.2-F32.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/silero-vad-v6.2-gguf/resolve/a9b2d61c20ae4ddf3644edb34969e8185a485448/silero-vad-v6.2-F32.gguf".to_string(),
            approx_size_mb: 2,
            installed: false,
            installed_size_bytes: None,
            local_path: None,
            supports_clean_mode: false,
            is_vad: true,
            is_custom: false,
            recommended: false,
        },
    ]
}

impl ModelInfo {
    // Size and SHA-256 belong to the pinned catalog revisions above.
    pub(crate) fn checksum(&self) -> Option<(u64, &'static str)> {
        match self.id.as_str() {
            NANO_ID => Some((
                527797280,
                "2afb16bce03e75f2c25aefc3dbc0eaba8734a98a6ddb3bba50147d6b6fcbcd89",
            )),
            COHERE_2_ID => Some((
                2352361856,
                "5541edf296d1c2eac72aa299d653ad750dc1161c8986e1a3df560c3f1507d9ca",
            )),
            WHISPER_TURBO_ID => Some((
                886381728,
                "257aa7ec9121c22c167d5e2c49e3e76b4ba0e6e27ebc13074eba0a80f8190220",
            )),
            QWEN3_ASR_06B_ID => Some((
                850423456,
                "f081b2d5e23bd669d92cc331d722a8a0681943b8e6f34b48996fd5c319b5acd8",
            )),
            QWEN3_ASR_17B_ID => Some((
                2185030624,
                "9a0d81792dfea2d5f278b8a63deb3ea6e02139ce42c2301f32ea19c4f77526b7",
            )),
            SILERO_VAD_ID => Some((
                1241056,
                "0d871a800c420fdd5d1b17a3aea4296d1c39608f0ff4a9295eb76457eb1c88e6",
            )),
            _ => None,
        }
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
