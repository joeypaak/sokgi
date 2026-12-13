use crate::{CoreResult, Error};
use std::{fs::File, path::Path};
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::DecoderOptions;
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::MetadataOptions;
use symphonia::core::probe::Hint;

pub const TARGET_SAMPLE_RATE: u32 = 16_000;

/// Decode any audio file supported by Symphonia (WAV, MP3, M4A/AAC, FLAC, OGG)
/// into one-second windows of 16 kHz mono PCM plus a final partial window.
pub fn decode(path: &Path, mut consume: impl FnMut(&[f32]) -> CoreResult<()>) -> CoreResult<()> {
    let file = File::open(path)?;
    let mss = MediaSourceStream::new(Box::new(file), Default::default());

    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }

    let probed = symphonia::default::get_probe()
        .format(
            &hint,
            mss,
            &FormatOptions::default(),
            &MetadataOptions::default(),
        )
        .map_err(|e| Error::Audio(format!("Unsupported or unreadable audio file: {e}")))?;

    let mut format = probed.format;
    let track = format
        .default_track()
        .ok_or_else(|| Error::Audio("No audio track found in file.".to_string()))?;

    let track_id = track.id;
    let mut decoder = symphonia::default::get_codecs()
        .make(&track.codec_params, &DecoderOptions::default())
        .map_err(|e| Error::Audio(format!("Failed to initialize audio decoder: {e}")))?;

    let mut pending = Vec::new();
    let mut spec = None;

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(err))
                if err.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(err) => {
                return Err(Error::Audio(format!("Error reading audio packet: {err}")));
            }
        };

        if packet.track_id() != track_id {
            continue;
        }

        let decoded = match decoder.decode(&packet) {
            Ok(d) => d,
            Err(SymphoniaError::DecodeError(_)) => continue,
            Err(err) => return Err(Error::Audio(format!("Decode error: {err}"))),
        };

        let mut sample_buf = SampleBuffer::<f32>::new(decoded.capacity() as u64, *decoded.spec());
        let current = (decoded.spec().channels.count(), decoded.spec().rate);
        sample_buf.copy_interleaved_ref(decoded);
        if current.0 == 0 || current.1 == 0 || spec.is_some_and(|s| s != current) {
            return Err(Error::Audio("Invalid or changing audio format".into()));
        }
        spec = Some(current);
        pending.extend_from_slice(sample_buf.samples());
        // Whole seconds keep the resampling phase aligned across packet boundaries.
        let second = current.0 * current.1 as usize;
        while pending.len() >= second {
            consume(&downmix_and_resample_to_16k(
                &pending[..second],
                current.0,
                current.1,
            ))?;
            pending.drain(..second);
        }
    }
    let (channels, rate) = spec.ok_or_else(|| Error::Audio("No decodable audio".into()))?;
    if !pending.is_empty() {
        consume(&downmix_and_resample_to_16k(&pending, channels, rate))?;
    }
    Ok(())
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
