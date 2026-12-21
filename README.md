# Sokgi

Sokgi transcribes microphone input, system audio, and audio files locally on your Mac. Your recordings and transcripts stay on your device.

## Install on macOS

1. On an Apple silicon Mac running macOS 13 or later, download the latest `.dmg` from [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest).
2. Open the disk image and drag **Sokgi** into **Applications**.
3. Eject the disk image, then open **Sokgi** from **Applications**.

## If macOS says “Sokgi” is damaged

> “Sokgi” is damaged and can’t be opened. You should move it to the Trash.

macOS can show this message for an unsigned build. If you downloaded Sokgi from the official release page above and trust that copy, dismiss the alert without moving the app to the Trash.

Open **Terminal** and run:

```sh
xattr -dr com.apple.quarantine "/Applications/Sokgi.app"
```

This removes the download quarantine flag only from Sokgi and its contents. Open **Sokgi** again from **Applications**.

If the alert persists, delete that copy and download a fresh disk image from the release page. The command can’t repair a corrupted download.

## Project structure

| Path | Responsibility |
| --- | --- |
| `crates/sokgi-core` | Model management, audio decoding, speech detection, and transcription |
| `crates/sokgi-uniffi` | Swift and Kotlin bindings for the shared Rust core |
| `apps/desktop/src-tauri` | Desktop commands, recording, storage, and OS integration |
| `packages/shared` | Shared TypeScript types and utilities |
| `apps/desktop/src` | React desktop UI |
| `apps/mobile` | Expo UI and native bridge modules |

Run commands from the repository root. Install [Bun](https://bun.sh) 1.4 or later, install both apps with
`bun install`, then use `bun run tauri dev` for desktop development or
`bun run mobile` for Expo. `bun run typecheck` checks both apps. The
documentation site has its own Bun project in `docs/`.

Run `cargo test --locked -p sokgi-core -p sokgi-uniffi` for the shared engine and
bindings, or `cargo test --locked -p sokgi --lib` for desktop integration.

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

For each release, raise `version` in `tauri.conf.json`, then push a `v*` tag.
The workflow creates a draft release. Users are offered the update only after
you publish it.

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
