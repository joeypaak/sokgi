---
title: Install Sokgi
description: Install Sokgi 2 on a Mac with Apple silicon or a Windows PC, get past the warnings for unsigned builds, and find Sokgi 1.2 for Linux and Intel Macs.
---

# Install Sokgi

Sokgi 2 runs on Macs with Apple silicon (M1 or later) and macOS 13 or later, and on PCs with Windows 10 or 11. For any other computer, use [Sokgi 1.2](#linux-and-intel-macs).

## Mac

1. Download `Sokgi_<version>_aarch64.dmg` from [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest).
2. Open the disk image and drag **Sokgi** into **Applications**.
3. Eject the disk image, then open **Sokgi** from **Applications**.

Or install it with [Homebrew](https://brew.sh):

```sh
brew install --cask joeypaak/tap/sokgi
```

On first run, a short introduction helps you download a speech model and check your microphone. For the models, see [Choose a model](/guides/models-and-gguf/).

### If macOS says Sokgi is damaged

Builds are not signed with an Apple Developer ID yet, so macOS may say “Sokgi” is damaged and can’t be opened. If you downloaded it from the release page above, dismiss the alert without moving the app to the Trash, then run this in **Terminal**:

```sh
xattr -cr /Applications/Sokgi.app
```

Open Sokgi again. The Homebrew cask does this for you.

## Windows

1. Download `Sokgi_<version>_x64-setup.exe` from [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest).
2. Open it. Builds are not signed yet, so Windows may show a blue warning: choose **More info** → **Run anyway**.
3. Click **Finish**, and Sokgi opens. Later, you find it in the Start menu.

Sokgi is installed only for you and doesn't need an administrator. It also runs on Arm PCs, but slower. When you close the window, Sokgi stays open next to the clock; to quit, right-click its icon there and choose **Quit Sokgi**.

If you uninstall Sokgi, your recordings and models stay, in `%APPDATA%\sh.paak.sokgi` and `%LOCALAPPDATA%\sh.paak.sokgi`.

## Updates

Sokgi looks for a new version on GitHub when it opens and once a day, and asks before installing it. To check yourself, open **Settings** (`⌘,`, or `Ctrl+,` on Windows) → **General** → **Software update** and click **Check Now**. `brew upgrade` leaves Sokgi alone, because the app updates itself.

## Coming from Sokgi 1

On a Mac with Apple silicon, Sokgi 1 updates itself to Sokgi 2. On Windows, install Sokgi 2 yourself, and then uninstall Sokgi 1. Sokgi 2 is a new app with its own data folder, so:

- It starts with an empty list of sessions. Your Sokgi 1 sessions and recordings stay untouched in `~/Library/Application Support/com.sokgi.app/` (on Windows, `%APPDATA%\com.sokgi.app`).
- You download a speech model again. On a Mac, you're also asked for microphone access again.
- Whisper and imported `.gguf` models are no longer offered.

## Linux and Intel Macs

Sokgi 2 isn't available for these yet. Download the file for your computer from [Sokgi 1.2.0](https://github.com/joeypaak/sokgi/releases/tag/v1.2.0). The guides on this site describe Sokgi 2, so some screens and features differ.

| Computer | File | Install |
| --- | --- | --- |
| Intel Mac | `Sokgi_1.2.0_x64.dmg` | Drag **Sokgi** into **Applications**. |
| Any Linux distribution | `.AppImage` | `chmod +x Sokgi_*.AppImage`, then run the file. |
| Debian, Ubuntu | `.deb` | `sudo apt install ./Sokgi_1.2.0_amd64.deb` (Arm: `_arm64.deb`) |
| Fedora, openSUSE | `.rpm` | `sudo dnf install ./Sokgi-1.2.0-1.x86_64.rpm` (Arm: `.aarch64.rpm`) |

## Next steps

- [Your first recording](/tutorials/first-live-session/)
- [Choose a model](/guides/models-and-gguf/)
