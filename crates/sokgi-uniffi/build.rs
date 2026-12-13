fn main() {
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        // transcribe-cpp 0.6 requests -lpthread; Android's bionic provides it in libc.
        let out = std::path::PathBuf::from(std::env::var_os("OUT_DIR").unwrap());
        std::fs::write(out.join("libpthread.so"), "INPUT(-lc)\n").unwrap();
        println!("cargo:rustc-link-search=native={}", out.display());
        println!("cargo:rustc-link-arg=-Wl,-z,max-page-size=16384");
    }
}
