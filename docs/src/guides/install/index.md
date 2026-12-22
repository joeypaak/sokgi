---
title: Install Sokgi
description: Download and install Sokgi on macOS, Windows, or Linux, and get past the warnings for unsigned builds.
---

# Install Sokgi

Download the file for your computer from [Sokgi Releases](https://github.com/joeypaak/sokgi/releases/latest), install it, then open Sokgi. On first run, Sokgi asks you to download a speech model; see [Choose a model](/guides/models-and-gguf/).

## macOS

Sokgi runs on macOS 13 or later.

1. Download the `.dmg` for your Mac: `aarch64` for Apple silicon, `x64` for Intel.
2. Open the disk image and drag **Sokgi** into **Applications**.
3. Eject the disk image, then open **Sokgi** from **Applications**.

Or install it with [Homebrew](https://brew.sh):

```sh
brew install --cask joeypaak/tap/sokgi
```

Sokgi updates itself, so `brew upgrade` leaves it alone.

### If macOS says Sokgi is damaged

Builds are not signed yet, so macOS may say “Sokgi” is damaged and can’t be opened. If you downloaded it from the release page above, dismiss the alert without moving the app to the Trash, then run this in **Terminal**:

```sh
xattr -cr /Applications/Sokgi.app
```

Open Sokgi again. The Homebrew cask does this for you.

## Windows

Sokgi runs on Windows 10 and 11.

1. Download `Sokgi_<version>_x64-setup.exe`, or `Sokgi_<version>_arm64-setup.exe` for an Arm PC.
2. Run the installer, then open **Sokgi** from the Start menu.

Builds are not signed yet. If Microsoft Defender SmartScreen warns about the installer, choose **More info** → **Run anyway**.

## Linux

Choose the package for your distribution. Files for Arm computers end in `arm64` or `aarch64`.

| Package | Install |
| --- | --- |
| AppImage (any distribution) | `chmod +x Sokgi_*.AppImage`, then run the file. |
| `.deb` (Debian, Ubuntu) | `sudo apt install ./Sokgi_<version>_amd64.deb` (Arm: `_arm64.deb`) |
| `.rpm` (Fedora, openSUSE) | `sudo dnf install ./Sokgi-<version>-1.x86_64.rpm` (Arm: `.aarch64.rpm`) |

Sokgi needs WebKitGTK 4.1; the `.deb` and `.rpm` packages install it for you. To use the GPU, Sokgi also needs the Vulkan loader (`libvulkan1` or `vulkan-loader`), which the packages install too. Without it, Sokgi still runs and transcribes on the CPU.

## Updates

Sokgi checks for updates and installs them itself on every platform and package. On Linux, updating a `.deb` or `.rpm` install may ask for your password.

## Speed

On macOS, Sokgi transcribes on the GPU through Metal. On Windows and Linux, it uses the GPU through Vulkan when your graphics driver supports it, and otherwise runs on the CPU. There is nothing to configure.

## Next steps

- [Your first recording](/tutorials/first-live-session/)
- [Choose a model](/guides/models-and-gguf/)