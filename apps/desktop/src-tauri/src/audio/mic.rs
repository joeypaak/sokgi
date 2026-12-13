use std::sync::mpsc::Sender;

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use cpal::{SampleFormat, Stream};

use crate::audio::{downmix_and_resample_to_16k, CaptureHandle};
use crate::error::{AppError, AppResult};

struct MicHandle {
    _stream: Stream,
}

// SAFETY: cpal::Stream is owned solely by the recording controller thread and dropped on stop.
unsafe impl Send for MicHandle {}

impl CaptureHandle for MicHandle {
    fn stop(self: Box<Self>) {
        drop(self._stream);
    }
}

pub fn start_mic_capture(tx: Sender<Vec<f32>>) -> AppResult<Box<dyn CaptureHandle>> {
    let host = cpal::default_host();
    let device = host
        .default_input_device()
        .ok_or_else(|| AppError::Audio("No default microphone input device found.".to_string()))?;

    let config = device
        .default_input_config()
        .map_err(|e| AppError::Audio(format!("Failed to read microphone config: {e}")))?;

    let sample_rate = config.sample_rate().0;
    let channels = config.channels() as usize;
    let err_fn = |err| {
        eprintln!("Microphone stream error: {err}");
    };

    let stream = match config.sample_format() {
        SampleFormat::F32 => {
            let tx_clone = tx;
            device.build_input_stream(
                &config.into(),
                move |data: &[f32], _| {
                    let pcm = downmix_and_resample_to_16k(data, channels, sample_rate);
                    if !pcm.is_empty() {
                        let _ = tx_clone.send(pcm);
                    }
                },
                err_fn,
                None,
            )
        }
        SampleFormat::I16 => {
            let tx_clone = tx;
            device.build_input_stream(
                &config.into(),
                move |data: &[i16], _| {
                    let floats: Vec<f32> = data.iter().map(|&s| s as f32 / 32768.0).collect();
                    let pcm = downmix_and_resample_to_16k(&floats, channels, sample_rate);
                    if !pcm.is_empty() {
                        let _ = tx_clone.send(pcm);
                    }
                },
                err_fn,
                None,
            )
        }
        SampleFormat::U16 => {
            let tx_clone = tx;
            device.build_input_stream(
                &config.into(),
                move |data: &[u16], _| {
                    let floats: Vec<f32> =
                        data.iter().map(|&s| (s as f32 / 32768.0) - 1.0).collect();
                    let pcm = downmix_and_resample_to_16k(&floats, channels, sample_rate);
                    if !pcm.is_empty() {
                        let _ = tx_clone.send(pcm);
                    }
                },
                err_fn,
                None,
            )
        }
        other => {
            return Err(AppError::Audio(format!(
                "Unsupported microphone sample format: {other:?}"
            )));
        }
    }
    .map_err(|e| AppError::Audio(format!("Failed to open microphone stream: {e}")))?;

    stream
        .play()
        .map_err(|e| AppError::Audio(format!("Failed to start microphone capture: {e}")))?;

    Ok(Box::new(MicHandle { _stream: stream }))
}
