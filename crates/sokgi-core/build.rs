//! Cargo hands a dependency's metadata only to its direct dependents, so pass
//! transcribe-cpp's library locations on to the apps (as DEP_SOKGI_CORE_*),
//! which bundle the shared library and backend modules on Linux and Windows.

use std::env;

fn main() {
    for key in ["lib_dir", "runtime_dir", "module_dir"] {
        let var = format!("DEP_TRANSCRIBE_CPP_{}", key.to_uppercase());
        println!("cargo:rerun-if-env-changed={var}");
        if let Some(value) = env::var_os(&var) {
            println!("cargo:{key}={}", value.to_string_lossy());
        }
    }
    // Let this crate's own tests find a shared libtranscribe.
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        if let Some(lib_dir) = env::var_os("DEP_TRANSCRIBE_CPP_LIB_DIR") {
            if env::var_os("DEP_TRANSCRIBE_CPP_RUNTIME_DIR").is_some() {
                println!(
                    "cargo:rustc-link-arg=-Wl,-rpath,{}",
                    lib_dir.to_string_lossy()
                );
            }
        }
    }
}
