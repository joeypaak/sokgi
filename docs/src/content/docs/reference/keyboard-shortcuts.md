---
title: Keyboard Shortcuts
description: Reference of all in-app keyboard shortcuts and the opt-in global recording shortcut in Sokgi.
---

Sokgi supports keyboard navigation across sessions, live recording, audio playback, and panels.

## In-app shortcuts

In-app shortcuts are active when the Sokgi window is focused. On macOS they use the Command (`⌘`) modifier; on Windows and Linux equivalents use `Ctrl`.

| Action | macOS | Windows / Linux |
| --- | --- | --- |
| New Session | `⌘` `N` | `Ctrl` `N` |
| Search sessions & transcripts | `⌘` `K` | `Ctrl` `K` |
| Start / Stop recording | `⌘` `⇧` `R` | `Ctrl` `Shift` `R` |
| Previous / Next session | `⌘` `[` | `Ctrl` `[` |
| Forward in session history | `⌘` `]` | `Ctrl` `]` |
| Toggle left sidebar | `⌘` `B` | `Ctrl` `B` |
| Toggle right sidebar | `⌘` `⇧` `\` | `Ctrl` `Shift` `\` |
| Live transcribe / Upload mode | `⌘` `1` / `⌘` `2` | `Ctrl` `1` / `Ctrl` `2` |
| Export transcript | `⌘` `E` | `Ctrl` `E` |
| Play / Pause saved audio | `Space` | `Space` |
| Seek audio ±5 seconds | `←` / `→` | `←` / `→` |
| Open Settings | `⌘` `,` | `Ctrl` `,` |
| Keyboard Shortcuts | `⌘` `/` | `Ctrl` `/` |

:::note
`Space` and `←` / `→` apply when focus is outside editable text inputs (such as session notes, inline segment edits, or modal inputs).
:::

## Opt-in global recording shortcut

Sokgi can register a system-wide shortcut to start or stop recording even when the window is hidden or another application is in focus.

- **Default state**: Off (`globalShortcut: null` in `settings`). Sokgi does not register any global hotkey until you configure one.
- **Where to configure**: Open **Settings** (`⌘` `,`) → **General** → **Global recording shortcut**.
- **Format**: Uses Tauri `global-shortcut` accelerator syntax, such as `CommandOrControl+Shift+R` or `Alt+Shift+Space`.
- **How it works**:
  1. Entering a shortcut and blurring the field invokes `set_global_shortcut`, which unregisters any previous global shortcut, registers the new accelerator via `tauri-plugin-global-shortcut`, and persists it in `sokgi.db`.
  2. Pressing the registered shortcut emits the `tray-toggle-recording` event to the frontend, toggling recording on the active session.
  3. On subsequent launches, Sokgi reads `global_shortcut` from `sokgi.db` during startup and re-registers it automatically.
  4. Clicking **Clear** (or clearing the field) unregisters all global shortcuts and resets `globalShortcut` to `null`.
