fn main() {
    // ScreenCaptureKit links the Swift runtime. Link args do not propagate to
    // dependents, so every binary that links this crate (the desktop app, the
    // terminal backend, and these tests) must add the same rpath.
    #[cfg(target_os = "macos")]
    println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
}
