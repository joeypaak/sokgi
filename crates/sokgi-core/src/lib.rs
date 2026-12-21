mod asr;
pub mod audio;
mod backends;
pub mod catalog;
mod download;
pub mod models;
pub mod transcription;
mod vad;

pub use asr::{AsrEngine, TranscribeCppEngine, TranscribeRequest, TranscribedChunk};
pub use transcribe_cpp::CancelToken;
pub use vad::{compute_rms, VadProcessor};

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error("Transcription error: {0}")]
    Asr(String),
    #[error("Audio error: {0}")]
    Audio(String),
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("Model error: {0}")]
    Model(String),
    #[error("Network error: {0}")]
    Http(#[from] reqwest::Error),
    #[error("Not found: {0}")]
    NotFound(String),
    #[error("Invalid input: {0}")]
    InvalidInput(String),
    #[error("Cancelled")]
    Cancelled,
}
pub type CoreResult<T> = Result<T, Error>;
