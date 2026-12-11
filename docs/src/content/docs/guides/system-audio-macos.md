---
title: Capture System Audio on macOS
description: Grant ScreenCaptureKit permission on macOS and choose between Microphone, System Audio, and Mic + System Audio in Sokgi.
---

Sokgi uses Apple's **ScreenCaptureKit** framework to capture system audio natively on macOS without virtual audio drivers like BlackHole or Loopback.

## Grant Screen & System Audio Recording permission

Before capturing system audio for the first time, grant macOS permission:

1. Open **System Settings** on macOS.
2. Go to **Privacy & Security** → **Screen & System Audio Recording**.
3. Enable the toggle next to **Sokgi** (or your terminal/IDE if running via `npm run tauri dev`).
4. Quit and reopen Sokgi so macOS applies the updated permission.

> **Note:** macOS groups system audio capture under **Screen & System Audio Recording**. Sokgi only captures audio buffers—it does not record or save your screen.

## Choose an audio source

In **Live transcribe** mode (`⌘1`), open the audio source selector in the bottom dock and choose one of the three options:

| Audio source | What it records | Best for |
| --- | --- | --- |
| **MacBook Pro Mic** (`mic`) | Your default microphone input only | Voice memos, solo dictation, in-person notes |
| **System Audio** (`system`) | Audio playing from macOS apps only | Watching lectures, podcasts, or webinars |
| **Mic + System Audio** (`both`) | Your microphone mixed with macOS system audio | Video calls, interviews, and online meetings |

## Verify capture before a meeting

1. Select **System Audio** or **Mic + System Audio** in the bottom dock.
2. Play a short video or audio clip on your Mac.
3. Press `⌘⇧R` to start recording and confirm that live transcript segments appear.
4. Press `⌘⇧R` to stop.
