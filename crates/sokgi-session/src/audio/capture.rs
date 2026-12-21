//! Capture from any cpal device as 16 kHz mono f32 chunks.

use std::sync::mpsc::Sender;

use cpal::traits::{DeviceTrait, StreamTrait};
use cpal::{Device, FromSample, SampleFormat, SizedSample, Stream, SupportedStreamConfig};

use crate::audio::{downmix_and_resample_to_16k, CaptureHandle};
use crate::error::{AppError, AppResult};

struct CpalHandle {
    _stream: Stream,
}

// SAFETY: the stream is owned by the recording controller and only dropped on stop.
unsafe impl Send for CpalHandle {}

impl CaptureHandle for CpalHandle {
    fn stop(self: Box<Self>) {
        drop(self._stream);
    }
}

fn build<T>(
    device: &Device,
    config: &SupportedStreamConfig,
    what: &'static str,
    tx: Sender<Vec<f32>>,
) -> Result<Stream, cpal::Error>
where
    T: SizedSample,
    f32: FromSample<T>,
{
    let channels = config.channels() as usize;
    let sample_rate = config.sample_rate();
    device.build_input_stream::<T, _, _>(
        config.config(),
        move |data: &[T], _| {
            let floats: Vec<f32> = data.iter().map(|&s| s.to_sample::<f32>()).collect();
            let pcm = downmix_and_resample_to_16k(&floats, channels, sample_rate);
            if !pcm.is_empty() {
                let _ = tx.send(pcm);
            }
        },
        move |err| eprintln!("{what} stream error: {err}"),
        None,
    )
}

/// Start capturing `device` with `config`. On Windows, passing an output
/// device with its output config records what it plays (WASAPI loopback).
pub fn start_capture(
    device: &Device,
    config: SupportedStreamConfig,
    what: &'static str,
    tx: Sender<Vec<f32>>,
) -> AppResult<Box<dyn CaptureHandle>> {
    let stream = match config.sample_format() {
        SampleFormat::F32 => build::<f32>(device, &config, what, tx),
        SampleFormat::F64 => build::<f64>(device, &config, what, tx),
        SampleFormat::I16 => build::<i16>(device, &config, what, tx),
        SampleFormat::I32 => build::<i32>(device, &config, what, tx),
        SampleFormat::U16 => build::<u16>(device, &config, what, tx),
        SampleFormat::U8 => build::<u8>(device, &config, what, tx),
        other => {
            return Err(AppError::Audio(format!(
                "Unsupported {what} sample format: {other:?}"
            )));
        }
    }
    .map_err(|e| AppError::Audio(format!("Failed to open {what} stream: {e}")))?;

    stream
        .play()
        .map_err(|e| AppError::Audio(format!("Failed to start {what} capture: {e}")))?;

    Ok(Box::new(CpalHandle { _stream: stream }))
}
