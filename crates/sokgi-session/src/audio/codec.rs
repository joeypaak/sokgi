use std::fs::File;
use std::io::BufWriter;
use std::num::NonZeroU32;
use std::path::{Path, PathBuf};

use flacenc::bitsink::ByteSink;
use flacenc::component::BitRepr;
use flacenc::error::Verify;
use flacenc::source::MemSource;
use hound::{SampleFormat as HoundFormat, WavSpec, WavWriter};
use mp3lame_encoder::{Builder as LameBuilder, FlushNoGap, MonoPcm};
use vorbis_rs::VorbisEncoderBuilder;

use crate::audio::{AudioFormat, TARGET_SAMPLE_RATE};
use crate::error::{AppError, AppResult};

pub fn decode_audio_to_pcm16k(path: &Path) -> AppResult<Vec<f32>> {
    let mut pcm = Vec::new();
    sokgi_core::audio::decode(path, |samples| {
        pcm.extend_from_slice(samples);
        Ok(())
    })?;
    Ok(pcm)
}

/// Encode 16 kHz mono f32 PCM into MP3, OGG, FLAC, or WAV.
pub fn encode_pcm16k(samples: &[f32], format: AudioFormat, dest: &Path) -> AppResult<()> {
    if let Some(parent) = dest.parent() {
        std::fs::create_dir_all(parent)?;
    }
    match format {
        AudioFormat::Wav => encode_wav(samples, dest),
        AudioFormat::Flac => encode_flac(samples, dest),
        AudioFormat::Mp3 => encode_mp3(samples, dest),
        AudioFormat::Ogg => encode_ogg(samples, dest),
    }
}

fn f32_to_i16(sample: f32) -> i16 {
    let clamped = sample.clamp(-1.0, 1.0);
    (clamped * 32767.0) as i16
}

fn encode_wav(samples: &[f32], dest: &Path) -> AppResult<()> {
    let spec = WavSpec {
        channels: 1,
        sample_rate: TARGET_SAMPLE_RATE,
        bits_per_sample: 16,
        sample_format: HoundFormat::Int,
    };
    let mut writer = WavWriter::create(dest, spec)
        .map_err(|e| AppError::Audio(format!("Failed to create WAV file: {e}")))?;
    for &s in samples {
        writer
            .write_sample(f32_to_i16(s))
            .map_err(|e| AppError::Audio(format!("WAV write error: {e}")))?;
    }
    writer
        .finalize()
        .map_err(|e| AppError::Audio(format!("WAV finalize error: {e}")))?;
    Ok(())
}

fn encode_flac(samples: &[f32], dest: &Path) -> AppResult<()> {
    let i32_samples: Vec<i32> = samples.iter().map(|&s| i32::from(f32_to_i16(s))).collect();
    let config = flacenc::config::Encoder::default()
        .into_verified()
        .map_err(|(_, e)| AppError::Audio(format!("FLAC encoder config error: {e:?}")))?;
    let source = MemSource::from_samples(&i32_samples, 1, 16, TARGET_SAMPLE_RATE as usize);
    let mut flac_stream = flacenc::encode_with_fixed_block_size(&config, source, config.block_size)
        .map_err(|e| AppError::Audio(format!("FLAC encoding failed: {e:?}")))?;
    let _ = flac_stream
        .stream_info_mut()
        .set_block_sizes(config.block_size, config.block_size);
    let mut sink = ByteSink::new();
    flac_stream
        .write(&mut sink)
        .map_err(|e| AppError::Audio(format!("FLAC stream write failed: {e:?}")))?;
    std::fs::write(dest, sink.as_slice())?;
    Ok(())
}

fn encode_mp3(samples: &[f32], dest: &Path) -> AppResult<()> {
    let mut builder =
        LameBuilder::new().ok_or_else(|| AppError::Audio("Failed to init MP3 encoder".into()))?;
    builder
        .set_num_channels(1)
        .map_err(|e| AppError::Audio(format!("MP3 channels error: {e:?}")))?;
    builder
        .set_sample_rate(TARGET_SAMPLE_RATE)
        .map_err(|e| AppError::Audio(format!("MP3 sample rate error: {e:?}")))?;
    builder
        .set_brate(mp3lame_encoder::Bitrate::Kbps64)
        .map_err(|e| AppError::Audio(format!("MP3 bitrate error: {e:?}")))?;
    builder
        .set_quality(mp3lame_encoder::Quality::Good)
        .map_err(|e| AppError::Audio(format!("MP3 quality error: {e:?}")))?;

    let mut encoder = builder
        .build()
        .map_err(|e| AppError::Audio(format!("MP3 build error: {e:?}")))?;

    let i16_samples: Vec<i16> = samples.iter().map(|&s| f32_to_i16(s)).collect();
    let mut mp3_out =
        Vec::with_capacity(mp3lame_encoder::max_required_buffer_size(i16_samples.len()));

    let encoded_len = encoder
        .encode(MonoPcm(&i16_samples), mp3_out.spare_capacity_mut())
        .map_err(|e| AppError::Audio(format!("MP3 encode error: {e:?}")))?;
    // SAFETY: `encode` initializes `encoded_len` bytes in `spare_capacity_mut()`.
    unsafe {
        mp3_out.set_len(encoded_len);
    }

    let mut flush_buf = Vec::with_capacity(7200);
    let flushed_len = encoder
        .flush::<FlushNoGap>(flush_buf.spare_capacity_mut())
        .map_err(|e| AppError::Audio(format!("MP3 flush error: {e:?}")))?;
    // SAFETY: `flush` initializes `flushed_len` bytes in `spare_capacity_mut()`.
    unsafe {
        flush_buf.set_len(flushed_len);
    }
    mp3_out.extend_from_slice(&flush_buf);

    std::fs::write(dest, &mp3_out)?;
    Ok(())
}

fn encode_ogg(samples: &[f32], dest: &Path) -> AppResult<()> {
    let file = File::create(dest)?;
    let writer = BufWriter::new(file);
    let rate = NonZeroU32::new(TARGET_SAMPLE_RATE)
        .ok_or_else(|| AppError::Audio("Invalid target sample rate".into()))?;
    let channels = std::num::NonZeroU8::new(1)
        .ok_or_else(|| AppError::Audio("Invalid channel count".into()))?;

    let mut encoder = VorbisEncoderBuilder::new(rate, channels, writer)
        .map_err(|e| AppError::Audio(format!("OGG encoder init failed: {e}")))?
        .build()
        .map_err(|e| AppError::Audio(format!("OGG encoder build failed: {e}")))?;

    for chunk in samples.chunks(4096) {
        encoder
            .encode_audio_block([chunk])
            .map_err(|e| AppError::Audio(format!("OGG encode error: {e}")))?;
    }
    encoder
        .finish()
        .map_err(|e| AppError::Audio(format!("OGG finish error: {e}")))?;
    Ok(())
}

/// Ensures a saved audio file can be played natively in macOS WKWebView `<audio>`.
/// MP3, FLAC, and WAV play natively; OGG is decoded to a cached WAV on demand.
pub fn ensure_playable_audio(audio_path: &Path, cache_dir: &Path) -> AppResult<PathBuf> {
    let is_ogg = audio_path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|ext| ext.eq_ignore_ascii_case("ogg"));

    if !is_ogg {
        return Ok(audio_path.to_path_buf());
    }

    std::fs::create_dir_all(cache_dir)?;
    let stem = audio_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("preview");
    let cached_wav = cache_dir.join(format!("{stem}-playback.wav"));

    let needs_rebuild = match (
        std::fs::metadata(audio_path).and_then(|m| m.modified()),
        std::fs::metadata(&cached_wav).and_then(|m| m.modified()),
    ) {
        (Ok(src_t), Ok(dst_t)) => src_t > dst_t,
        _ => true,
    };

    if needs_rebuild {
        let pcm = decode_audio_to_pcm16k(audio_path)?;
        encode_wav(&pcm, &cached_wav)?;
    }

    Ok(cached_wav)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_sine_wave() -> Vec<f32> {
        (0..16_000)
            .map(|i| (2.0 * std::f32::consts::PI * 440.0 * (i as f32) / 16_000.0).sin() * 0.25)
            .collect()
    }

    #[test]
    fn encode_and_decode_all_formats() {
        let samples = test_sine_wave();
        let tmp = std::env::temp_dir().join(format!("sokgi-codec-test-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&tmp).expect("mkdir");

        for format in [
            AudioFormat::Wav,
            AudioFormat::Flac,
            AudioFormat::Mp3,
            AudioFormat::Ogg,
        ] {
            let path = tmp.join(format!("sample.{}", format.extension()));
            encode_pcm16k(&samples, format, &path)
                .unwrap_or_else(|e| panic!("encode {format:?}: {e}"));
            let decoded =
                decode_audio_to_pcm16k(&path).unwrap_or_else(|e| panic!("decode {format:?}: {e}"));
            assert!(
                decoded.len() > 8000,
                "decoded length too short for {format:?}: {}",
                decoded.len()
            );
        }

        let _ = std::fs::remove_dir_all(&tmp);
    }
}
