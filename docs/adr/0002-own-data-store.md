# Sokgi keeps its data in one folder of its own

All of Sokgi's data lives in one folder named after its identifier, `sh.paak.sokgi`: the SQLite database `sokgi.db`, saved audio in `audio/`, a playback cache in `cache/`, and Models in `models/` (on Windows, Models go under `%LOCALAPPDATA%` instead, because the Roaming folder may be synced between machines and Models are several GB). The schema is Sokgi 2's own, versioned with SQLite's `user_version` and upgraded by numbered migrations at startup. Other processes may open the database at the same time (WAL mode); the app notices their changes through `PRAGMA data_version` and reloads.

## Considered Options

- **Keep reading and writing Sokgi 1's folder and schema**: no import step, but Sokgi 2 would inherit a schema designed around Rust types and could corrupt data for anyone still running Sokgi 1.
