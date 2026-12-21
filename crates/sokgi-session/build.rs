fn main() {
    // ScreenCaptureKit links the Swift runtime. Link args do not propagate to
    // dependents, so every binary that links this crate (the desktop app, the
    // terminal backend, and these tests) must add the same rpath.
    #[cfg(target_os = "macos")]
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");

    // On Linux, libtranscribe is a shared library; let these tests find it.
    println!("cargo:rerun-if-env-changed=DEP_SOKGI_CORE_LIB_DIR");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("linux") {
        if let Some(lib_dir) = std::env::var_os("DEP_SOKGI_CORE_LIB_DIR") {
            println!("cargo:rustc-link-arg=-Wl,-rpath,{}", lib_dir.to_string_lossy());
        }
    }
}
