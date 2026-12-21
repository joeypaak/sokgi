# Sokgi

Sokgi transcribes microphone input, system audio, and audio files locally on macOS, Windows, and Linux. Your recordings and transcripts stay on your device.

## Install

Download the file for your computer from [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest). The [install guide](https://sokgi.paak.sh/guides/install/) covers each platform in more detail.

| Platform | File |
| --- | --- |
| macOS 13 or later | `.dmg`: `aarch64` for Apple silicon, `x64` for Intel. Or `brew install --cask joeypaak/tap/sokgi`. |
| Windows 10 or 11 | `Sokgi_<version>_x64-setup.exe` or `_arm64-setup.exe` |
| Linux | `.AppImage` (run `chmod +x Sokgi_*.AppImage` first), `.deb` for Debian and Ubuntu, or `.rpm` for Fedora and openSUSE. Needs WebKitGTK 4.1 and the Vulkan loader; the `.deb` and `.rpm` packages install them. |

Sokgi installs its own updates on every platform. On macOS it uses the GPU through Metal; on Windows and Linux it uses the GPU through Vulkan when a Vulkan driver is present and runs on the CPU otherwise.

### Unsigned builds

Builds are not signed yet.

- **macOS**: if macOS says “Sokgi” is damaged and can’t be opened, and you downloaded it from the release page above, dismiss the alert without moving the app to the Trash and run `xattr -cr /Applications/Sokgi.app` in Terminal. The Homebrew cask does this for you. If the alert persists, download a fresh copy; the command can’t repair a corrupted download.
- **Windows**: if SmartScreen warns about the installer, choose **More info** → **Run anyway**.
## Project structure

| Path | Responsibility |
| --- | --- |
| `crates/sokgi-core` | Model management, audio decoding, speech detection, and transcription |
| `crates/sokgi-uniffi` | Swift and Kotlin bindings for the shared Rust core |
| `crates/sokgi-session` | Sessions database, live recording, audio capture, and Import, with no Tauri dependency |
| `apps/desktop/src-tauri` | Tauri commands, tray, global shortcut, and updater |
| `packages/shared` | Shared TypeScript types and utilities |
| `apps/desktop/src` | React desktop UI |
| `apps/mobile` | Expo UI and native bridge modules |

Run commands from the repository root. Install [Bun](https://bun.sh) 1.4 or later,
stable Rust, and CMake, plus the platform tools: Xcode Command Line Tools on macOS;
the WebKitGTK, Vulkan, and audio development packages on Linux; or Visual Studio
Build Tools, WebView2, and the LunarG Vulkan SDK on Windows. The
[source guide](https://sokgi.paak.sh/engineering/) lists the exact packages.
Install both apps with `bun install`, then use `bun run tauri dev` for desktop
development or `bun run mobile` for Expo. `bun run typecheck` checks both apps. The
documentation site has its own Bun project in `docs/`.

Run `cargo test --locked -p sokgi-core -p sokgi-session -p sokgi-uniffi` for the
shared engine, sessions, and bindings, or `cargo test --locked -p sokgi --lib` for
desktop integration.

## Release a desktop update

Installed copies of Sokgi check `latest.json` on the newest GitHub release and
only install updates signed with the project's updater key. This key is separate
from Apple code signing.

One-time setup:

1. Run `bun run tauri signer generate -w ~/.tauri/sokgi.key`. Back up the
   private key; if you lose it, existing installs cannot receive updates.
2. Paste the printed public key into `plugins.updater.pubkey` in
   `apps/desktop/src-tauri/tauri.conf.json`.
3. Add the repository secrets `TAURI_SIGNING_PRIVATE_KEY` (the contents of
   `~/.tauri/sokgi.key`) and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

For each release:

1. Raise `version` in `apps/desktop/src-tauri/tauri.conf.json`, and the matching
   versions in `package.json`, `apps/desktop/package.json`, and
   `apps/desktop/src-tauri/Cargo.toml`.
2. Push a `v*` tag. The Release workflow builds macOS (arm64, x64), Linux (x64,
   arm64: AppImage, deb, rpm), and Windows (x64, arm64: NSIS installer) into a
   draft release and attaches `latest.json`.
3. Publish the draft. Installed apps see the update only after this step. If the
   `HOMEBREW_TAP_TOKEN` secret (a token with `contents: write` on
   `joeypaak/homebrew-tap`) is set, publishing also updates the `sokgi` cask.
## Build the mobile app

Install Rust via rustup and CMake. For iOS, use an Apple silicon Mac with Xcode
and CocoaPods. For Android, install NDK 27.1.12297006 under `ANDROID_HOME` or
set `ANDROID_NDK_HOME` to the NDK directory.

```sh
bun install
bun run ios       # device or Apple silicon simulator
bun run android   # arm64-v8a or x86_64
```

Use these scripts after Rust changes: the prebuild hooks compile the native
libraries and generate bindings before Expo runs. Expo Go cannot load this module.
The first transcription downloads about 529 MB for Cohere Transcribe 2 Nano and
Silero; subsequent transcriptions work offline.
