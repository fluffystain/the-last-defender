# Assets

The Last Defender ships with **no binary art or audio assets**. Every texture, model,
sound effect and music voice is generated procedurally at runtime:

- Textures: `src/environments/textures.js` (canvas drawing)
- Models: `src/weapons/models.js`, `src/projectiles/models.js`, `src/environments/*.js`
- Sounds and music: `src/audio/synth.js`, `src/audio/Music.js` (Web Audio)

This keeps the download tiny, avoids licensing issues and means nothing can 404 on
GitHub Pages. `icon.svg` (the favicon) is the only file here.
