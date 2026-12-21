pub mod codec;
pub mod mic;

#[cfg(target_os = "macos")]
pub mod system_macos;

#[cfg(not(target_os = "macos"))]
pub mod system_stub;

use std::sync::mpsc::Sender;

use crate::error::AppResult;

pub use sokgi_core::audio::{downmix_and_resample_to_16k, TARGET_SAMPLE_RATE};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AudioSource {
    Mic,
    System,
    Both,
}

impl AudioSource {
    pub fn parse(raw: &str) -> Self {
        match raw {
            "system" => Self::System,
            "both" => Self::Both,
            _ => Self::Mic,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AudioFormat {
    Mp3,
    Ogg,
    Flac,
    Wav,
}

impl AudioFormat {
    pub fn parse(raw: &str) -> Self {
        match raw.to_lowercase().as_str() {
            "ogg" => Self::Ogg,
            "flac" => Self::Flac,
            "wav" => Self::Wav,
            _ => Self::Mp3,
        }
    }

    pub fn extension(self) -> &'static str {
        match self {
            Self::Mp3 => "mp3",
            Self::Ogg => "ogg",
            Self::Flac => "flac",
            Self::Wav => "wav",
        }
    }
}

/// Handle to a running audio capture stream; stopping/dropping terminates capture.
pub trait CaptureHandle: Send {
    fn stop(self: Box<Self>);
}

pub fn start_system_audio_capture(tx: Sender<Vec<f32>>) -> AppResult<Box<dyn CaptureHandle>> {
    #[cfg(target_os = "macos")]
    {
        system_macos::start_system_capture(tx)
    }
    #[cfg(not(target_os = "macos"))]
    {
        system_stub::start_system_capture(tx)
    }
}
