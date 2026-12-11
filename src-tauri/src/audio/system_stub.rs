use std::sync::mpsc::Sender;

use crate::audio::CaptureHandle;
use crate::error::{AppError, AppResult};

pub fn start_system_capture(_tx: Sender<Vec<f32>>) -> AppResult<Box<dyn CaptureHandle>> {
    Err(AppError::Unsupported(
        "System Audio capture is currently supported on macOS. Switch input to Microphone."
            .to_string(),
    ))
}
