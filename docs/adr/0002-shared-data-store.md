# Desktop and Terminal apps share one data store

The Terminal app reads and writes the same data directory as the Desktop app (Tauri's `app_data_dir` for identifier `com.sokgi.app`, with the same SQLite schema, `audio/` and `models/`). That way a Session recorded in one app appears in the other, and multi-GB models are downloaded only once. On Windows, `models/` lives under `app_local_data_dir` instead, because the Roaming profile folder may be synced between machines. The cost: both apps must agree on the schema version and may run at the same time, so the store relies on SQLite WAL mode, and any schema change ships to both apps in the same release.

## Considered Options

- **A separate store for the Terminal app**: simpler isolation, but Sessions would be split across apps and models would be duplicated on disk.
