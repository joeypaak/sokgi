# Bring over Sokgi 1 once, copying data and moving Models

On first launch, if Sokgi 1's folder has Sessions or Models, Sokgi 2 offers a one-time **Bring over** (a banner, and later from Settings). Sessions, notes and audio are copied into Sokgi 2's own store; settings are merged; Models (except Whisper) are moved, not copied, because they are several GB each. Sokgi 1's database is opened read-only, and its folder stays as a backup. Running it again skips Sessions that already exist.

## Considered Options

- **Copy the Models too**: Sokgi 1 would keep working, but would use twice the disk space.
- **No import**: simplest, but users would lose their transcripts.
