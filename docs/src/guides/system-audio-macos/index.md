---
title: Record an online meeting
description: Record your microphone and system audio together on macOS, Windows, or Linux, test both sides of a call, and export meeting notes.
---

# Record an online meeting

Choose **Mic + System Audio** to capture both sides of a call. Choose **System Audio** for just the people you hear through your speakers or headphones. Headphones help keep their voices from reaching your microphone a second time.

## Allow system audio

### macOS: grant Screen & System Audio Recording permission

Before capturing system audio for the first time, grant macOS permission:

1. Open **System Settings** on macOS.
2. Go to **Privacy & Security** → **Screen & System Audio Recording**.
3. Enable the toggle next to **Sokgi**.
4. Quit and reopen Sokgi so macOS applies the updated permission.

> **Note:** macOS groups system audio capture under **Screen & System Audio Recording**. Sokgi only captures audio buffers—it does not record or save your screen.

### Windows

No permission is needed. Sokgi records whatever plays on your default output device.

### Linux

Sokgi records the monitor of your default output device through PulseAudio, or PipeWire with `pipewire-pulse`. Current Ubuntu and Fedora desktops include this. If neither is running, Sokgi shows an error when recording starts; switch to **Microphone** instead.

On Windows and Linux, Sokgi records the device that is the default output when recording starts. Switch to your headset before you press record, not during the call.

## Choose an audio source

In **Live transcribe** mode (`⌘1` on macOS, `Ctrl+1` on Windows and Linux), open the audio source selector in the bottom dock and choose one of the three options:

| Audio source | What it records | Best for |
| --- | --- | --- |
| **Microphone** | Your default microphone input only | Voice memos, solo dictation, in-person notes |
| **System Audio** | Audio playing from other apps only | Watching lectures, podcasts, or webinars |
| **Mic + System Audio** | Your microphone mixed with system audio | Video calls, interviews, and online meetings |

## Verify capture before a meeting

1. Select **System Audio** or **Mic + System Audio** in the bottom dock.
2. Play a short video or audio clip.
3. Press `⌘⇧R` (`Ctrl+Shift+R` on Windows and Linux) to start recording and confirm that live transcript segments appear.
4. If you chose **Mic + System Audio**, speak over the clip. Press the same shortcut to stop.

Play back the test. If you selected both sources but only hear yourself, check the system audio steps above for your platform. If you only hear the clip, check the microphone input and permission.

When the meeting begins, press `⌘N` (`Ctrl+N`) for a fresh session, check the input again, and start recording. After the call, stop with the same shortcut and press `⌘E` (`Ctrl+E`) to export your notes.