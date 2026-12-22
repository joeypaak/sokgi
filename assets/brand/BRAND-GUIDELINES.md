# Sokgi Brand Guidelines

## Mark
The Sokgi mark pairs a modular open arch (`⊓`) with a rising concentric acoustic arc (`⌒`) inside a `pi.dev`-inspired light drafting-grid tile (`#EBE7E4`).

## Color Palette

| Role | Name | HEX | RGB |
|---|---|---|---|
| Primary Arch (`Γ`) | Iron-Oxide Rust | `#8F3B2E` | `143, 59, 46` |
| Accent Pillar | Raw Burnt Ochre | `#C98A42` | `201, 138, 66` |
| Acoustic Arc (`⌒`) | Muted Slate-Plum | `#5B4B5E` | `91, 75, 94` |
| Tile Background | Moonstone (`pi.dev` light canvas) | `#EBE7E4` | `235, 231, 228` |
| Grid / Dark Mono | Evening Blue (`pi.dev`) | `#252F3D` | `37, 47, 61` |

## Clear Space & Minimum Size
- **Clear space:** Maintain at least `1×` stroke width (`32/256` = 12.5% of mark width) on all sides around the standalone symbol.
- **Minimum sizes:**
  - App icon with drafting grid (`sokgi-icon.svg`): `≥ 32 px`
  - Small-size cut without grid (`sokgi-icon-small.svg`): `16–32 px` (favicons, tiny badges)
  - Standalone symbol (`sokgi-symbol.svg`): `≥ 16 px`

## Master Files (`assets/brand/`)
- `sokgi-icon.svg` — Full app icon with Moonstone drafting grid
- `sokgi-icon-small.svg` — Simplified small-size cut (solid Moonstone tile, bolded geometry)
- `sokgi-symbol.svg` — Standalone full-color symbol (no tile)
- `sokgi-symbol-mono-dark.svg` — Single-color Evening Blue (`#252F3D`) for light surfaces
- `sokgi-symbol-mono-light.svg` — Single-color Moonstone (`#EBE7E4`) for dark surfaces
- `sokgi-symbol-black.svg` — Pure black (`#000000`) for macOS template tray icons & stamping
- `sokgi-symbol-white.svg` — Pure white (`#FFFFFF`) for dark overlays
- `png/` — Rendered PNGs (`128`, `256`, `512`, `1024` px)
- `web-icons/` — `favicon.ico` (16/32/48 px), `apple-touch-icon.png` (180 px), `icon-512.png`

## App & Docs Integration
- The app icon is `build/appicon.icon` (macOS) and `build/appicon.png` (everything else); `wails3 task common:generate:icons` makes the other sizes. The menu bar icon is `internal/desktop/tray.png` (44×44).
- The documentation site uses the monochrome symbols in `docs/src/public/` for light and dark navigation themes. The adaptive `favicon.svg` follows the browser’s color scheme.
