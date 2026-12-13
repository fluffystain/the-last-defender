# art-src: source artwork (not published)

Source files for the graphics overhaul. Nothing in this folder is served by the
game: the deploy workflow only publishes `index.html`, `src/` and `assets/`.
Processed runtime files (KTX2 textures, GLB models) go in `assets/` only after
visual approval.

| Folder | Contents | Status |
|---|---|---|
| `castle/prototype-pack-01/` | Six crops from a ChatGPT concept board (pack README inside) | Reference only. Not production assets; never auto-converted |

Every source asset is recorded in `art-src/register.json` with its origin,
licence and approval status.
