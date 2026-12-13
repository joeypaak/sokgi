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
            id: "cohere-transcribe-2".to_string(),
            name: "Cohere Transcribe 2 (Q8_0)".to_string(),
            description: "High-accuracy 2B model for Korean, English, and 14 languages with Clean/Verbatim mode.".to_string(),
            filename: "cohere-transcribe-2.0-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/cohere-transcribe-2.0-gguf/resolve/main/cohere-transcribe-2.0-Q8_0.gguf".to_string(),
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
            id: "whisper-large-v3-turbo".to_string(),
            name: "Whisper Large v3 Turbo (Q8_0)".to_string(),
            description: "Multilingual 99-language Whisper model with fast Metal inference.".to_string(),
            filename: "whisper-large-v3-turbo-Q8_0.gguf".to_string(),
            download_url: "https://huggingface.co/handy-computer/whisper-large-v3-turbo-gguf/resolve/main/whisper-large-v3-turbo-Q8_0.gguf".to_string(),
            approx_size_mb: 874,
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
