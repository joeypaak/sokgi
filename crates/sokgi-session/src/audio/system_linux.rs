use std::sync::mpsc::Sender;

use cpal::traits::{DeviceTrait, HostTrait};

use crate::audio::capture::start_capture;
use crate::audio::CaptureHandle;
use crate::error::{AppError, AppResult};

/// Record what the default output plays from its PulseAudio monitor source.
/// PipeWire desktops serve the same protocol through pipewire-pulse.
pub fn start_system_capture(tx: Sender<Vec<f32>>) -> AppResult<Box<dyn CaptureHandle>> {
    let host = cpal::host_from_id(cpal::HostId::PulseAudio).map_err(|_| {
        AppError::Unsupported(
            "System Audio needs PulseAudio or PipeWire (with pipewire-pulse). Switch input to Microphone."
                .to_string(),
        )
    })?;
    let sink = host
        .default_output_device()
        .and_then(|d| d.id().ok())
        .ok_or_else(|| AppError::Audio("No audio output device found for System Audio.".into()))?;
    let monitor_name = format!("{}.monitor", sink.id());
    let device = host
        .input_devices()
        .map_err(|e| AppError::Audio(format!("Failed to list audio sources: {e}")))?
        .find(|d| d.id().is_ok_and(|id| id.id() == monitor_name))
        .ok_or_else(|| {
            AppError::Audio(format!(
                "No monitor source ({monitor_name}) for the audio output."
            ))
        })?;
    let config = device
        .default_input_config()
        .map_err(|e| AppError::Audio(format!("Failed to read monitor source config: {e}")))?;
    start_capture(&device, config, "System Audio", tx)
}
