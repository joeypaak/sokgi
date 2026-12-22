# Sokgi 2 uses the identifier sh.paak.sokgi

Sokgi 2 uses the bundle identifier `sh.paak.sokgi` (a reverse domain the author controls) instead of Sokgi 1's `com.sokgi.app`. A new identifier gives Sokgi 2 its own data folder and its own macOS permissions, so both apps can be installed side by side while Sokgi 2 is tested, and Sokgi 1's data stays untouched as a backup. The cost is that Sokgi 1's data does not carry over by itself, and asking for microphone and screen-recording permission again.

## Considered Options

- **Keep com.sokgi.app**: no import and no new permission prompts, but the two apps would fight over one folder, and the identifier points at a domain the author does not own.
