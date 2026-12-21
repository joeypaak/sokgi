use std::env;
use std::fs;
use std::path::{Path, PathBuf};

fn main() {
    println!("cargo:rerun-if-changed=icons");
    #[cfg(target_os = "macos")]
    {
        println!("cargo:rustc-link-arg=-Wl,-rpath,/usr/lib/swift");
    }
    stage_transcribe_libs();
    tauri_build::build();
}

/// On Linux and Windows, transcribe.cpp is a shared library with loadable
/// compute backends (CPU, Vulkan). Copy them into `transcribe-libs/`, which
/// the Linux and Windows Tauri configs bundle: next to sokgi.exe on Windows,
/// and in /usr/lib/Sokgi on Linux. Static builds (macOS) have nothing to ship.
fn stage_transcribe_libs() {
    for var in ["DEP_SOKGI_CORE_RUNTIME_DIR", "DEP_SOKGI_CORE_MODULE_DIR"] {
        println!("cargo:rerun-if-env-changed={var}");
    }
    let Some(runtime_dir) = env::var_os("DEP_SOKGI_CORE_RUNTIME_DIR") else {
        return;
    };
    let dest = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap()).join("transcribe-libs");
    let _ = fs::remove_dir_all(&dest);
    fs::create_dir_all(&dest).unwrap();

    let runtime_dir = PathBuf::from(runtime_dir);
    assert!(
        copy_libs(&runtime_dir, &dest) > 0,
        "no transcribe.cpp runtime libraries in {}",
        runtime_dir.display()
    );
    // The backend modules must sit beside libtranscribe: that is where
    // init_backends_default() looks for them.
    if let Some(module_dir) = env::var_os("DEP_SOKGI_CORE_MODULE_DIR") {
        let module_dir = PathBuf::from(module_dir);
        assert!(
            copy_libs(&module_dir, &dest) > 0,
            "no transcribe.cpp backend modules in {}",
            module_dir.display()
        );
    }

    if env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("linux") {
        // Installed: /usr/bin/sokgi loads /usr/lib/Sokgi/libtranscribe.so (deb,
        // rpm, and the same layout inside the AppImage). In development: the
        // staged copy, so dev runs find the modules the same way.
        println!("cargo:rustc-link-arg=-Wl,-rpath,$ORIGIN/../lib/Sokgi");
        println!("cargo:rustc-link-arg=-Wl,-rpath,{}", dest.display());
    }
}

/// Copy the shared libraries the loader will ask for. On Linux a library is
/// three names (libfoo.so -> libfoo.so.1 -> libfoo.so.1.2.3); ship one real
/// file under its versioned SONAME-style name, not three copies. Backend
/// modules are plain `.so` files and are kept as they are.
fn copy_libs(src: &Path, dest: &Path) -> usize {
    let entries: Vec<PathBuf> = fs::read_dir(src)
        .unwrap_or_else(|e| panic!("read {}: {e}", src.display()))
        .map(|entry| entry.unwrap().path())
        .collect();
    let name = |path: &Path| {
        path.file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_owned()
    };
    let is_symlink = |path: &Path| path.symlink_metadata().is_ok_and(|m| m.is_symlink());
    let versioned_link_targets: Vec<PathBuf> = entries
        .iter()
        .filter(|p| is_symlink(p) && name(p).contains(".so."))
        .filter_map(|p| fs::canonicalize(p).ok())
        .collect();

    let mut copied = 0;
    for path in &entries {
        let file = name(path);
        let is_lib = file.ends_with(".dll") || file.ends_with(".so") || file.contains(".so.");
        let keep = if !is_lib || !path.is_file() {
            false
        } else if is_symlink(path) {
            file.contains(".so.")
        } else {
            !fs::canonicalize(path).is_ok_and(|real| versioned_link_targets.contains(&real))
        };
        if keep {
            fs::copy(path, dest.join(&file)).unwrap();
            copied += 1;
        }
    }
    copied
}
