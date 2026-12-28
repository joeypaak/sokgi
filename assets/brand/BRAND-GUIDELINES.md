# Sokgi Brand Guidelines

## Mark
The Sokgi mark pairs a soft, slightly asymmetric open arch (`⊓`) with a rising coral acoustic arc (`⌒`) on a warm paper tile (`#F7F2E8`) in light mode, or a warm graphite tile (`#23211F`) in dark mode.

## Color Palette

| Role | Light | Dark |
|---|---|---|
| Tile Background | Warm Paper `#F7F2E8` | Warm Graphite `#23211F` |
| Open Arch (`⊓`) | Warm Ink `#231F1C` | Warm Cream `#F3EDE3` |
| Acoustic Arc (`⌒`) | Warm Coral `#D94B3D` | Soft Coral `#EB6557` |

## Documentation Typography
- **Wordmark (`SOKGI` / `속기`):** Bagel Fat One
- **Headings & hero copy:** Keris Kedyuche (Bold)
- **Body & navigation:** Orbit

## Clear Space & Minimum Size
- **Clear space:** Maintain at least `12.5%` of the mark's width on all sides around the standalone symbol.
- **Minimum sizes:**
  - App icon (`sokgi-icon.svg`): `≥ 32 px`
  - Small-size cut (`sokgi-icon-small.svg`): `16–32 px` (favicons, small badges)
  - Standalone symbol (`sokgi-symbol.svg`): `≥ 16 px`

## Master Files (`assets/brand/`)
- `sokgi-icon.svg` — Full app icon on Warm Paper tile
- `sokgi-icon-macos.svg` — macOS squircle icon with standard HIG padding
- `sokgi-icon-small.svg` — Simplified small-size icon cut
- `sokgi-symbol.svg` — Standalone two-tone symbol (no tile)
- `sokgi-symbol-mono-dark.svg` — Single-color Warm Ink (`#231F1C`) for light surfaces
- `sokgi-symbol-mono-light.svg` — Single-color Warm Cream (`#F3EDE3`) for dark surfaces
- `sokgi-symbol-black.svg` — Pure black (`#000000`) for macOS template tray icons
- `sokgi-symbol-white.svg` — Pure white (`#FFFFFF`) for dark overlays
- `png/` — Rendered PNGs (`128`, `256`, `512`, `1024` px, plus `sokgi-icon-macos-1024.png`)
- `web-icons/` — `favicon.ico` (16/32/48 px), `apple-touch-icon.png` (180 px), `icon-512.png`
- `github-social-preview.png` — Repository social preview card (1280×640 px)

## App & Docs Integration
- The app icon lives in `build/appicon.icon` (macOS Icon Composer bundle) and `build/appicon.png` (Windows/Linux); `wails3 task common:generate:icons` generates `build/darwin/icons.icns`, `build/darwin/Assets.car`, and `build/windows/icon.ico`.
- The menu bar / tray icons live in `internal/desktop/tray.png` (macOS 44×44 template) and `internal/desktop/tray_windows.png` (Windows 64×64 color).
- The documentation site uses `favicon-light.svg` and `favicon-dark.svg` in the navigation bar, and an adaptive `favicon.svg` for browser tabs.
