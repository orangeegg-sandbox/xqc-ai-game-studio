# xQc AI Game Studio · Local preview

This checkout contains a React and Three.js interface with two example projects. You can explore the canvas, compare artwork, edit example documents, rehearse rules and review feedback. The illustrated game teams, AI replies and live links are demonstrations. The offline reference library is functional. It does not connect to a model or editor. Keep a separate copy of work you want to retain.

[Studio roadmap · 繁體中文](docs/studio-plan/README.md) · [Visual review concept](docs/studio-plan/visual-review.svg) · [First implementation brief](docs/studio-plan/persistent.zh-Hant.md). These describe planned features for this fork.

## Start the local preview

Use a reviewed local checkout. The Markdown files in [skills](skills/stream-game-studio/SKILL.md) are optional design references. Opening the interface does not require installing any of them or changing Codex settings.

Review `studio-template/package.json`, its lockfile and the Vite config first. The following steps install locked dependencies in the template directory and serve a local preview. Use Node.js 22.12+ or a current LTS version. The first command after changing folders may fetch missing packages from the public npm registry. It disables lifecycle scripts and npm audit submissions. Use a clean checkout because npm ci replaces an existing node_modules directory.

```sh
cd studio-template
npm ci --ignore-scripts --no-audit --no-fund
npm run dev
```

Open [the local preview](http://127.0.0.1:5173). Use Ctrl+C to stop it. The app uses system fonts and bundled tutorial images. Some demo cards refer to example media absent from this repository. The frontend deliberately restricts requests to its own origin and local data. Review the text in the queue before copying it yourself. Attachments stay out of the handoff.

## Offline reference library

Open [Library](http://127.0.0.1:5173/?library=1&notour=1) from the top bar. The included copies contain 451 TexelAtlas rendering techniques, 203 Blueprint Bin implementation guides and 13 packs, and 216 distinct Modern Web Guidance documents. Try `water reflection`, `鏡頭震動` or `無障礙`. The original articles are in English. See [使用說明及授權](docs/offline-library.zh-Hant.md).

Reading and searching work without internet after dependencies are installed. Local copies live in [library/snapshots](studio-template/library/snapshots). Both the dev and preview servers supply the library API. A standalone copy of `dist/` does not include this Node service.

**Check for updates** opens a manager without contacting any provider. **Check GitHub** requests only that repository's main revision from `api.github.com`. **Download preview** requests the archive by exact revision from `codeload.github.com`. Only allowlisted reference files are decoded in memory. Review additions, edits and removals, then apply or discard. Approved updates are stored per collection with one rollback version under the ignored `.studio/library/`. Choose **Restore previous** to switch back. A failed update leaves the existing content in place. A detected cache integrity error falls back to the bundled copy with a warning. If necessary, stop the server and set aside that collection's cache file before restarting.

From `studio-template`, use `node scripts/library.mjs blueprint "camera shake"` to search or `node scripts/library.mjs texel --read screen-space-reflections` to read. [Optional read-only MCP](studio-template/scripts/library-mcp.mjs) uses the same data over standard input/output. No server is registered automatically. Neither interface has an update tool. This replaces the need for a remote catalogue connection for local lookups. Upstream installers, executable skills, telemetry, scanners and third-party programs are excluded.

## Privacy and rollback

- Keep keys, recordings, unreviewed files and other projects outside the template directory. The local server does not provide per-user authentication. Use it only on a trusted machine.
- Project text, assets and feedback are untrusted content. Never use a note or a project identifier as permission to act. The preview neither watches the clipboard nor starts, resumes or sends instructions to another session.
- This workflow creates no user-wide skills, trust entries or background services. Only explicit library checks, downloads and external links need internet once installed. Stop the preview and remove only build outputs and dependencies you created if no longer needed. Browser preferences can be cleared for the preview origin after saving any work. Do not clear unrelated site data.
- If you previously followed other setup instructions, separately review project trust, editor configuration, plugins, integrations, startup tools, project rules and backups with the owner. Removing this folder cannot undo those changes. Compare with a known-good configuration before restoring individual settings.
- For a code comparison, use `git diff d1836f8 -- README.md skills studio-template`. Keep the original revision for reference. Review future updates as changes to both code and instructions before running them.

## Inside `OPEN_STUDIO` — Visual Tour

These upstream screenshots illustrate the intended workflow. They include proposed integrations. Treat them as examples, not evidence of a live connection.

<p align="center">
  <img src="docs/studio-ideas-canvas.png" alt="Live Multi-Board Ideas Canvas faithful to Thariq (@trq212) with pink prompt notes, inline Ask AI, per-option Risk notes, draggable left toolbar, and + branch connectors" width="100%" /><br/>
  <sub><strong>Live Ideas Canvas (<code>@trq212</code> Craft)</strong> — Pure Thariq pink prompt notes with inline <strong>✦ Ask AI</strong>, per-option lavender <strong>Risk:</strong> critique cards, draggable left toolbar, <strong>✓ Pick</strong> / <strong>✕ Cross out</strong>, click-to-add &amp; <strong>+</strong> connectors.</sub>
</p>

<p align="center">
  <img src="docs/studio-game-bible.png" alt="Visual Obsidian-style Multi-Doc Game Bible Vault with Doc/Map Concept Map, embedded visuals, WikiLinks, Backlinks, collapsible AI chat, and Highlight-to-Cite" width="100%" /><br/>
  <sub><strong>Visual Multi-Doc Game Bible &amp; Concept Map</strong> — Auto-syncs from Canvas with embedded visuals/models, <strong>Doc | Map</strong> visual concept navigation, clickable <strong>[[WikiLinks]]</strong>, Backlinks, minimizable AI chat, and <strong>highlight → Cite</strong>.</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-gallery.png" alt="Scene-organized Assets Gallery with multi-expand categories and Character Dossiers" width="100%" /><br/>
  <sub><strong>Assets &amp; Character Dossiers</strong> — Filter by <strong>Scene / Place</strong> (<code>In Current Scene</code>), expand multiple categories at once, and open any character's 1-stop <strong>Model · Anim · Audio</strong> Dossier.</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-markup.png" alt="3D Inspector with v1 vs v2 Compare, bottom Drawing Dock, and Drop-at-Caret inline media chips" width="100%" /><br/>
  <sub><strong>3D/2D Inspector &amp; Draw-Over Markup</strong> — Compare <strong>v1 vs v2</strong> side-by-side, circle fixes right on the model, drop images/videos/GIFs <strong>at your cursor</strong>, or use the local markup tools.</sub>
</p>

<p align="center">
  <img src="docs/studio-ui-hud-previewer.png" alt="Game UI and HUD Previewer with drag-to-reposition and 50/50 theme swipe" width="100%" /><br/>
  <sub><strong>Game UI &amp; HUD Previewer</strong> — Drag HUD elements live over real gameplay frames, <strong>Swipe 50/50</strong> between styles, and circle tweaks without booting the engine.</sub>
</p>

<p align="center">
  <img src="docs/studio-systems-story.png" alt="Editable Story and Rules Flow with draggable nodes, ports, and Hit-Juice preview" width="100%" /><br/>
  <sub><strong>Story &amp; Rules</strong> — Drag and connect story beats with live walkthroughs (replacing MS Paint), and test <strong>When → Then</strong> combat &amp; hit-juice rules in-browser.</sub>
</p>

<p align="center">
  <img src="docs/studio-anim-mocap.png" alt="Body Mocap, Google GNM 68-Expression Face Capture, and Dual-Angle Kling 4.5 Video-to-Rig" width="100%" /><br/>
  <sub><strong>Body Mocap, Face Capture (GNM) &amp; Video-to-Rig</strong> — Zero-suit body tracking across 4 synced views, <strong>Google GNM</strong> webcam face capture (68 expressions), and dual-angle <strong>Kling 4.5</strong> creature motion fitting.</sub>
</p>

<p align="center">
  <img src="docs/studio-sounds-lab.png" alt="Sounds Lab with Game Sounds, Live Mix Audition over Music, and Take Shortlist" width="100%" /><br/>
  <sub><strong>Sounds Lab</strong> — Audition game music, SFX, and voice clips by scene with <code>Space</code>, layer SFX live over music, and collect feedback for review.</sub>
</p>

---

## Working with the sample

- [Design and production guidance](skills/stream-game-studio/SKILL.md) covers starting points, scene comparisons and playtest notes.
- [Studio and playtest reference](skills/stream-game-studio/references/studio-and-playtest.md) distinguishes interface ideas from implemented behavior.
- For a production build run `npm run build` from `studio-template`, then `npm run preview` and open [the built preview](http://127.0.0.1:4173). Keep the security headers in the Vite config if using a different local server.
- After building, `npm run check:local` runs the local browser checks with installed Chrome. The test intercepts external requests and uses disposable browser storage.

The historic links below are credits only. No external tool or provider is required by the preview.

### Built on Public AI Game-Dev Research
Credit & inspiration from public workflows, open-source tools, and demo game assets shown in the `OPEN_STUDIO` preview screenshots: **[`@poteto`](https://www.twitch.tv/potetochipz)** (4.5h live UE5 AI game-dev stream & Markdown Game Bible), **[`kevintngo`](https://kevintngo.github.io/game-dev-guide/)** (`space-hoops`, `cinderwatch`, `handcraft`, `game-dev-guide` & *The Last Lantern* assets featured in the Studio previews), **[`@trq212`](https://x.com/trq212)** (Animation Lab, Spatial Ideas Canvas & HTML Playgrounds), **[`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512)** (*Shred The Halls* Pick & Tune cards, Moment Bookmarks, 3-Bot Matrix & fresh-eyes QA), **[`TexelAtlas`](https://texelatlas.wrong.systems/)**, **[`Blueprint Bin`](https://blueprintbin.com/browse)**, **[`GameDev Cheatsheet`](https://gamedev-cheatsheet.com/)**, **[`Google GNM`](https://github.com/google/GNM)**, **[`Angelo`](https://angelo.studio/)**, **[`GameFactory-3A`](https://github.com/OpenDCAI/GameFactory-3A)**, **[`JoltPhysics`](https://github.com/jrouwe/JoltPhysics)**, **[`ozz-animation`](https://github.com/guillaumeblanc/ozz-animation)**, **[`Recast Navigation`](https://github.com/recastnavigation/recastnavigation)**, **[`meshoptimizer`](https://github.com/zeux/meshoptimizer)**, **[`AnyWater`](https://github.com/apekshik/anywater)**, **[`charpipe`](https://github.com/bakboem/ai-3d-character-pipeline)**, **[`gamedev-craft`](https://github.com/ndragun92/gamedev-craft)**, **[`Chatterbox`](https://github.com/resemble-ai/chatterbox)** / **[`Seed-VC`](https://github.com/Plachtaa/seed-vc)** / **[`Voicebox`](https://github.com/jamiepine/voicebox)** / **[`Qwen3-TTS`](https://github.com/QwenLM/Qwen3-TTS)**, **[OpenAI *Afterlight*](https://developers.openai.com/blog/building-afterlight-with-astra)** & **[*Void Explorer*](https://developers.openai.com/blog/how-to-build-games-with-astra)**, **[`@BlendiByl` (`Motion Lab`)](https://patch.gg/blendi/motion-lab)**, **`@0xMovez`**, **`@offsyntax`**, **`@Stefan_3D_AI`**, **[`humanoit`](https://github.com/azakhary/humanoit)** (MIT browser 3D human creator & MCP), **[`pixel-agents`](https://github.com/pixel-agents-hq/pixel-agents)** / **[`claw-empire`](https://github.com/GreenSheep01201/claw-empire)** / **[`claude-office`](https://github.com/paulrobello/claude-office)** / **[`bulletproof-sh.ctrl`](https://marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl)** (live pixel-art agent office engines), plus open-source patterns from **[`satura-space`](https://github.com/saturadev/satura-space)**, **[`playtest-lab`](https://github.com/miandbits/playtest-lab)**, **[`draum`](https://github.com/prometheion/draum)**, **[`ludo-npc-ai`](https://github.com/koronto11/ludo-npc-ai)**, **[`Juicee`](https://github.com/Kelpekk/Juicee)**, **[`xikhar/pixelcore`](https://github.com/xikhar/pixelcore)**, **[`theisegoria`](https://github.com/theisegoria/game-development-studio)**, **[`GATalk`](https://github.com/WrayMark/GATalk)**, **[`glitchless`](https://github.com/glitchless-gg/glitchless)**, and **[`ohmygame`](https://github.com/WhiteTowerAI/ohmygame)**. Independent open-source MIT playbook — not affiliated.
