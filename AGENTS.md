# Notes for coding agents

Sokgi is a local-first live transcription app for Mac and Windows, in Go + Wails v3 with a React UI. [README.md](README.md) has the folders and the release steps, [GLOSSARY.md](GLOSSARY.md) the words to use, and [docs/adr/](docs/adr) the reasons behind decisions. Read the ADR of an area before you change it.

## Set up and run

| | Mac (Apple silicon) | Windows (Intel or AMD) |
| --- | --- | --- |
| Once | `./scripts/build-native.sh` | `powershell -ExecutionPolicy Bypass -File scripts\setup-windows.ps1` |
| Run, reloads on changes | `wails3 dev` | `wails3 dev` |
| Go tests | `go test ./...` | `wails3 task windows:test` |
| Types and page | `cd frontend && bun run build` | the same |

- `native/` (the speech engine, transcribe.cpp) and `frontend/bindings` (generated) are not in Git. If they are missing, run the setup again.
- On Windows, the setup installs programs with winget, so tell the user before you run it. Open a new terminal afterwards. Plain `go test ./...` can't find the engine's DLLs there.
- On Windows only one Sokgi can run: quit the installed one, also in the tray, before `wails3 dev`.
- The development app uses the same data as the installed app: `~/Library/Application Support/sh.paak.sokgi` or `%APPDATA%\sh.paak.sokgi`. Those are the user's real recordings. Never change or delete them.
- A change to a `.go` file restarts the development app and ends a running recording. Ask first if the user may be recording.
- `cd frontend && bun run dev` shows the page in a browser with pretend data (`src/demo`), without Go.

## Working with the owner

- The owner isn't a professional programmer. Explain in simple words, without jargon, and say what you did and didn't test.
- Commit finished work. Push, tag or release only when the owner says so. Never force-push or delete tags, releases or history.
- Never put a link to an agent session in a commit message or a pull request.
- Work happens on a Mac and on a PC. Run `git pull` before you start, and remind the owner to push before switching.
- Change only what was asked. The owner directs the design one step at a time, so no redesigns on your own. For bigger ideas, show pictures first.

## Code

- Prefer Go's standard library to a new dependency. Comments explain Go idioms to somebody who knows TypeScript and Python.
- `internal/app` stays thin: its methods call the other packages. Code for one system goes in `_windows.go` or `_darwin.go` files. A change for one system must not change the other.
- `App.tsx` only connects things. Logic goes into the hook for its job, in `frontend/src/hooks`.
- Every text on screen goes through `t()`, with the English text as key and a translation in all of `frontend/src/i18n/{ko,ja,zh-Hans}.ts`. Write Korean with care: Stop is 정지, the first-start steps are 온보딩.
- Popups use `usePopup`, so only one is open at a time.
- Files are saved by Go (`internal/app/export.go`). Download links do nothing in the app's web view.
- Two designs, **Soft 3D** and **Flat**, and three layouts, in light and dark: check a visual change in all of them, and at a window width of 420 px. Flat stays flat. Keep margins equal on all sides, and effects subtle.
- No Whisper models.

## Before you call it done

Run the Go tests, `go vet ./...` and the page build. Try the change in the running app, or say that you couldn't. If behavior changed, update the guides in `docs/src` in English and Korean (`docs/src/ko`).
