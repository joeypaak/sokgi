# Terminal app talks to the Rust core through a sidecar process

_Not built yet: the Terminal app is deferred. The shared crate it needs, `sokgi-session`, exists. The Desktop app has since taken the name `sokgi` for its Linux binary and its Homebrew cask, so the Terminal app will need a different command and formula name._

The terminal app's UI is TypeScript (OpenTUI with Solid, running on Bun), but transcription, recording, model management and the session store are Rust. The UI launches a separate Rust binary as a child process and exchanges JSON lines with it over stdin/stdout: commands go in; drafts, levels, progress and results come back. We chose this so that heavy or crashing native inference (ggml, Metal) can never block or kill the render loop, cancellation is just a message, and the Rust side can be tested and versioned on its own.

## Considered Options

- **napi-rs addon loaded in-process**: lower latency, but harder to embed in `bun build --compile`, a native crash takes down the UI, and callbacks across threads are fragile.
- **`bun:ffi` over a C ABI**: the same in-process risks as napi-rs, with more hand-written glue.

## Consequences

Every platform package ships two executables (the UI and the sidecar), and they must come from the same release because the message protocol is private and unversioned between them.
