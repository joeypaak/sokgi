//! Sessions, live recording and audio capture, shared by the Desktop app and
//! the Terminal app's backend. Nothing here depends on a UI framework.

pub mod audio;
pub mod db;
pub mod error;
pub mod paths;
pub mod recorder;
pub mod transcribe;
pub mod watch;

#[cfg(test)]
mod test_support;
