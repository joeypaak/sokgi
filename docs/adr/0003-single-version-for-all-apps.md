# One version and one release tag for every app

The Desktop app, the Terminal app and its npm, Homebrew and install.sh channels share a single version number and are all released from one `v*` tag. They share a database schema (see 0002), so releasing them separately risks one app migrating the store to a schema the other cannot read.

## Considered Options

- **Separate `desktop-v*` and `cli-v*` tags**: lets each app ship on its own schedule, but invites schema drift between installed versions.
