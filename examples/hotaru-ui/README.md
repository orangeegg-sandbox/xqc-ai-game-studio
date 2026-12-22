# Hotaru Crossing · Game UI adapter

These files add the editable interface to the existing **sprite edition** of Hotaru Crossing. The complete sample game is a separate download named `HotaruCrossing-ui.zip`. It already includes this adapter. The [Studio guide](../../docs/studio-plan/game-ui.zh-Hant.md) shows how to edit the result.

## Upgrade an existing copy

1. Make a separate working copy of the unmodified game from `HotaruCrossing-sprites.zip`. Keep the original for rollback. The earlier procedural-character edition needs the full game with sprites.
2. In the copy, replace `index.html`, `main.mjs`, `story.mjs`, `style.css` and `serve.mjs` with these files. Add `hud.mjs`, `ui.json` and the optional `design/ui-indigo.json`. Keep the game's scene, renderer, vendor modules and licence, actor atlases, design sources and launcher.
3. Run `node serve.mjs` in the game folder and open [the standalone game](http://127.0.0.1:5188/). Press E to start, H for controls and R to restart. The title can also be dismissed with a movement key.
4. For the Studio connection, place the game in a sibling folder named `HotaruCrossing`. Open **Studio → Hotaru Crossing → Game UI**. Studio verifies the external code against [the reviewed build](../../studio-template/projects/hotaru.mjs). An unrecognised script set stays disconnected.

## What the adapter owns

- [ui.json](ui.json) was exported by Studio. [The original Indigo layout](design/ui-indigo.json) is available for comparison. Use **Import ui.json** in Game UI to try either as a draft.
- [hud.mjs](hud.mjs) places a fixed set of controls and optional text labels. Copy is assigned with `textContent`. The lantern, crest and controls use original inline SVG. The keeper portrait uses the existing local sprite atlas. No new generation or external assets are needed.
- [main.mjs](main.mjs) drives the real quest and the nine reproducible editing views. [story.mjs](story.mjs) supplies the interaction points for both walking and preview. The editor does not change story transitions, bindings or scripts.
- A separate loopback server delivers only the verified game files. Only the editor host permits embedding by the requesting Studio origin. It accepts layout data from that parent and returns measurements. Regular play and capture remain unframeable. No Studio session token enters the game.
- **Apply & compare** uses the project copy. To publish a standalone layout yourself, export `ui.json` into a separate copy of the game. Studio does not watch or modify the sibling folder.

The approved engine fingerprint includes the scripts, HTML, CSS and renderer. Scene data, the two sprite atlases and the layout are validated independently and contribute to the playtest build identifier. A changed program requires source review before registering a different fingerprint. For local checks, run `npm test`, `npm run build` and `npm run check:game-ui` in `studio-template` with the complete sibling game present.
