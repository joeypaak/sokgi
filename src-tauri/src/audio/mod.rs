pub mod codec;
pub mod mic;

#[cfg(target_os = "macos")]
pub mod system_macos;

#[cfg(not(target_os = "macos"))]
pub mod system_stub;

use std::sync::mpsc::Sender;

use crate::error::AppResult;

pub const TARGET_SAMPLE_RATE: u32 = 16_000;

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

/// Downmix interleaved multi-channel PCM and linearly resample to 16 kHz mono f32.
pub fn downmix_and_resample_to_16k(
    interleaved: &[f32],
    channels: usize,
    source_rate: u32,
) -> Vec<f32> {
    if interleaved.is_empty() || channels == 0 || source_rate == 0 {
        return Vec::new();
    }

    let frames = interleaved.len() / channels;
    let mut mono = Vec::with_capacity(frames);
    if channels == 1 {
        mono.extend_from_slice(interleaved);
    } else {
        let inv = 1.0 / channels as f32;
        for frame in interleaved.chunks_exact(channels) {
            let sum: f32 = frame.iter().copied().sum();
            mono.push(sum * inv);
        }
    }

    if source_rate == TARGET_SAMPLE_RATE {
        return mono;
    }

    let ratio = source_rate as f64 / TARGET_SAMPLE_RATE as f64;
    let out_len = ((mono.len() as f64) / ratio).round() as usize;
    let mut out = Vec::with_capacity(out_len);

    for i in 0..out_len {
        let src_pos = i as f64 * ratio;
        let idx = src_pos.floor() as usize;
        let frac = (src_pos - idx as f64) as f32;
        let s0 = mono.get(idx).copied().unwrap_or(0.0);
        let s1 = mono.get(idx + 1).copied().unwrap_or(s0);
        out.push(s0 + (s1 - s0) * frac);
    }
    out
}
