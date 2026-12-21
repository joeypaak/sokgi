use std::sync::mpsc::Sender;

use cpal::traits::{DeviceTrait, HostTrait};

use crate::audio::capture::start_capture;
use crate::audio::CaptureHandle;
use crate::error::{AppError, AppResult};

pub fn start_mic_capture(tx: Sender<Vec<f32>>) -> AppResult<Box<dyn CaptureHandle>> {
    let host = cpal::default_host();
    let device = host
        .default_input_device()
        .ok_or_else(|| AppError::Audio("No default microphone input device found.".to_string()))?;
    let config = device
        .default_input_config()
        .map_err(|e| AppError::Audio(format!("Failed to read microphone config: {e}")))?;
    start_capture(&device, config, "Microphone", tx)
}
