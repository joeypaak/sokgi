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
