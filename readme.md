# Woodworkshop3D

Design furniture made of boards, in the browser, with a dark blueprint look. Pick the boards you can use, assemble the piece in 3D, choose how the joints are fastened and get the cut list, the screws and the areas to paint.

## Getting started

You need Node 20.19 or later.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Tabs

1. **Preparation**: board templates (material + thickness). Standard ones are unchecked by default: check those you can use, and add your own custom templates.
2. **Editor**: the furniture in 3D.
   - `+` in the right panel adds a board from a checked template, against the selected board.
   - Click a board to select it. Drag a **large face** to move it, drag an **edge** to stretch it; click the dimension label to type the value.
   - Faces snap to each other (face to face and flush edges). `Alt` disables the magnet, `Shift` locks one axis, `Ctrl` moves vertically.
   - **Lay flat** puts every board on the floor with its dimensions.
   - The console at the bottom left lists overlapping boards, floating boards and boards using an unchecked template. Click a line to select the board.
3. **Joints**: every pair of boards in contact, detected automatically. Choose screws, pocket screws, dowels or glue only; the fastener count (one every 15 cm, at least 2) and the screw size (about 2.5 × the board it goes through) are computed and can be overridden.
4. **Estimates**: cut list drawn to scale, fastener shopping list, board area and paint area (hover the `i` for the difference). `Cut list (CSV)` exports the cut list for a spreadsheet.

Everything is saved in the browser automatically. Bottom right: JSON import / export, and **Export report** for a PDF of the Estimates tab.

## Shortcuts

| Key | Action |
| --- | --- |
| `1` … `4` | Switch tab |
| `Q` / `F` / `S` / `T` | 3D / front / side / top view |
| `Home` | Recenter |
| `P` | Lay flat |
| `R` / `Shift+R` | Turn / tip over the selected board |
| `Ctrl+D` | Duplicate |
| `Delete` | Delete |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| Drag empty space / right drag / wheel | Orbit / pan / zoom |

## GitHub Pages

`.github/workflows/deploy.yml` lints, builds and publishes the site on every push to `main`. One-time setup in the repository: **Settings > Pages > Source: GitHub Actions**.

Already taken care of:

- `base: './'` in `vite.config.ts`: assets use relative paths, so the site works under `https://<user>.github.io/<repo>/` without hard-coding the repository name.
- No router: tabs are internal state, so reloading never hits a 404 (Pages cannot rewrite SPA routes).
- The localStorage key is prefixed (`woodworkshop3d/…`) because every Pages site of an account shares the same origin.
- Imports must match file names case-sensitively: the build runs on Linux, unlike Windows.

## Under the hood

Vite, TypeScript and Three.js, with [camera-controls](https://github.com/yomotsu/camera-controls) for the camera, [zod](https://zod.dev) to validate imported files, [mitt](https://github.com/developit/mitt) for events and [jsPDF](https://github.com/parallax/jsPDF) (loaded on demand) for the report. No UI framework. All lengths are in millimetres.

```
src/
  model/     data, store (undo/redo), autosave, templates, joints, estimates, validation, flat layout
  scene/     Three.js rendering, camera, interactions (move, stretch), dimension labels
  editing/   board commands (add, turn, duplicate…)
  io/        JSON import / export, PDF report, CSV cut list
  ui/        tabs, panels, shortcuts
  utils/     DOM, downloads, snapping, formatting
```
