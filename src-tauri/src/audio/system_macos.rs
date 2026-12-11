use std::sync::mpsc::Sender;

use screencapturekit::prelude::*;

use crate::audio::{downmix_and_resample_to_16k, CaptureHandle};
use crate::error::{AppError, AppResult};

struct SystemAudioHandle {
    stream: SCStream,
}

unsafe impl Send for SystemAudioHandle {}

impl CaptureHandle for SystemAudioHandle {
    fn stop(self: Box<Self>) {
        let _ = self.stream.stop_capture();
    }
}

struct AudioOutputHandler {
    tx: Sender<Vec<f32>>,
}

impl SCStreamOutputTrait for AudioOutputHandler {
    fn did_output_sample_buffer(&self, sample: CMSampleBuffer, of_type: SCStreamOutputType) {
        if !matches!(of_type, SCStreamOutputType::Audio) {
            return;
        }
        let Some(audio_buffers) = sample.audio_buffer_list() else {
            return;
        };
        let mut mono = Vec::new();
        for buf in audio_buffers.iter() {
            let bytes = buf.data();
            if bytes.len() < 4 {
                continue;
            }
            let (chunks, _) = bytes.as_chunks::<4>();
            let floats: Vec<f32> = chunks.iter().map(|&c| f32::from_le_bytes(c)).collect();
            if mono.is_empty() {
                mono = floats;
            } else {
                for (dst, src) in mono.iter_mut().zip(floats.iter()) {
                    *dst = (*dst + *src) * 0.5;
                }
            }
        }
        if !mono.is_empty() {
            let pcm = downmix_and_resample_to_16k(&mono, 1, 48_000);
            let _ = self.tx.send(pcm);
        }
    }
}

pub fn start_system_capture(tx: Sender<Vec<f32>>) -> AppResult<Box<dyn CaptureHandle>> {
    let content = SCShareableContent::get().map_err(|e| {
        AppError::Permission(format!(
            "Screen Recording permission is required for System Audio capture ({e}). Grant access in System Settings → Privacy & Security → Screen & System Audio Recording, or switch input to Microphone."
        ))
    })?;

    let display = content
        .displays()
        .into_iter()
        .next()
        .ok_or_else(|| AppError::Audio("No display available for ScreenCaptureKit.".to_string()))?;

    let filter = SCContentFilter::create()
        .with_display(&display)
        .with_excluding_windows(&[])
        .build();

    let config = SCStreamConfiguration::new()
        .with_width(2)
        .with_height(2)
        .with_captures_audio(true)
        .with_sample_rate(48_000)
        .with_channel_count(2);

    let mut stream = SCStream::new(&filter, &config);
    stream.add_output_handler(AudioOutputHandler { tx }, SCStreamOutputType::Audio);
    stream
        .start_capture()
        .map_err(|e| AppError::Audio(format!("Failed to start ScreenCaptureKit audio: {e}")))?;

    Ok(Box::new(SystemAudioHandle { stream }))
}
