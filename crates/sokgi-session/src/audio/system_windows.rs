use std::sync::mpsc::Sender;

use cpal::traits::{DeviceTrait, HostTrait};

use crate::audio::capture::start_capture;
use crate::audio::CaptureHandle;
use crate::error::{AppError, AppResult};

/// Record what the default output device plays, using WASAPI loopback.
pub fn start_system_capture(tx: Sender<Vec<f32>>) -> AppResult<Box<dyn CaptureHandle>> {
    let device = cpal::default_host()
        .default_output_device()
        .ok_or_else(|| AppError::Audio("No audio output device found for System Audio.".into()))?;
    let config = device
        .default_output_config()
        .map_err(|e| AppError::Audio(format!("Failed to read output device config: {e}")))?;
    start_capture(&device, config, "System Audio", tx)
}
