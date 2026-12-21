//! Compute backends (CPU, Vulkan, Metal) must be registered once per process
//! before the first model loads.

use std::sync::Once;

static LOADED: Once = Once::new();

/// Register the compute backends. On Linux and Windows they are loadable
/// modules shipped next to libtranscribe; elsewhere they are compiled in and
/// this does nothing. If no module loads, model loading reports the error.
pub fn ensure_loaded() {
    LOADED.call_once(|| {
        if let Err(err) = transcribe_cpp::init_backends_default() {
            eprintln!("No compute backend loaded: {err}");
        }
    });
}
