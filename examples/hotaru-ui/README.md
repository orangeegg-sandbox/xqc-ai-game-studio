# Hotaru Crossing · Studio adapter

The full example ships separately as `HotaruCrossing-creative.zip`. The game runs without Studio. For editing, keep the extracted `HotaruCrossing` folder beside `xqc-ai-game-studio`. See the [UI guide](../../docs/studio-plan/game-ui.zh-Hant.md) and [animation, sound and task walkthrough](../../docs/studio-plan/creative.zh-Hant.md).

## Upgrade an existing copy

1. Make a separate working copy from the unmodified sprite or UI edition. Retain the original for rollback. The procedural-character edition requires the full sprite assets.
2. In the copy, use the files in this folder for `index.html`, `main.mjs`, `actors.mjs`, `story.mjs`, `style.css`, `serve.mjs`, `hud.mjs`, `ui.json` and `sounds.json`. Copy the [shared audio module](../../studio-template/projects/hotaru-audio.mjs) into the game root as `hotaru-audio.mjs`. Keep the scene, renderer, vendor modules and licence, actor atlases, design sources and launcher.
3. Run `node serve.mjs` in the game folder and open [the standalone game](http://127.0.0.1:5188/). Press E to start, M for sound, H for controls and R to restart. Use a desktop browser with WebGL 2.
4. Open **Studio → Hotaru Crossing → Game UI**. Studio checks the external scripts against [the reviewed builds](../../studio-template/projects/hotaru.mjs). Original, sprite and UI editions keep their earlier capabilities.

## What the adapter owns

- [ui.json](ui.json) was exported by Studio. [The original Indigo layout](design/ui-indigo.json) is available for comparison. Use **Import ui.json** in Game UI to try either as a draft.
- [The teahouse study](design/teahouse-study.md) documents the reference source, submitted brief and Codex analysis. Use [the cedar draft](design/ui-cedar.json) to inspect the suggestion independently.
- [hud.mjs](hud.mjs) places controls, captions and icons. Copy is assigned with `textContent`. The lantern, crest and controls use original inline SVG. The keeper portrait uses the existing local sprite atlas. No new generation or external assets are needed.
- [main.mjs](main.mjs) drives the real quest and the nine reproducible editing views. [story.mjs](story.mjs) supplies the interaction points for both walking and preview. The editor does not change story transitions, bindings or scripts.
- [actors.mjs](actors.mjs) reads eight frames per animation from the game atlases. When the game is embedded in the timeline, it accepts a bounded slot, clip and frame from the verified Studio window. It keeps normal quest movement in Play.
- [sounds.json](sounds.json) defines the initial standalone mix. Studio uses the project mix, with the same initial settings. Only an explicit export should replace this file in a standalone copy. Imported samples are embedded mono PCM clips. No external file or service is required.
- A separate loopback server delivers only the verified game files. Only the editor host permits embedding by the requesting Studio origin. It accepts layout data from that parent and returns measurements. Regular play and capture remain unframeable. No Studio session token enters the game.
- **Apply & compare** uses the project copy. To publish a standalone layout yourself, export `ui.json` into a separate copy of the game. Studio does not watch or modify the sibling folder.

The approved engine fingerprint includes the scripts, HTML, CSS and renderer. Scene data, the two sprite atlases, frame timings, layout and mix are validated independently and contribute to the playtest build identifier. A changed program requires source review before registering a different fingerprint. For local checks, run `npm test`, `npm run build` and `npm run check:game-ui` in `studio-template` with the complete sibling game present. The additional browser checks are `check:ui-design`, `check:animations`, `check:sounds` and `check:tasks`. The animation round trip requires Aseprite 1.3+ for independent verification.
