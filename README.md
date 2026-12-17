# xQc AI Game Studio — Instructions for Codex

<p align="center">
  <img src="docs/studio-kanban-office.png" alt="OPEN_STUDIO Live Kanban Board, Before and After Visual Proof Drawer, and Pixel-Art Studio Floor Office" width="100%" />
</p>
<p align="center"><em><strong>OPEN_STUDIO</strong> — Live Kanban + real <strong>Before / After</strong> proof drawer docked right above your live <strong>Pixel-Art Studio Floor</strong>. Watch screen-face robot workers build, playtest, or grab coffee when idle; rename any worker or drop a Twitch emote onto their face.</em></p>

---

## Try It in 10 Seconds

Works on **brand-new games** OR a **game you've already been building for days** *(creates a safe non-destructive backup first and never overwrites your existing 3D models or art without your click)*:

1. Open any game folder in **Codex** (Unreal, Unity, Godot, or Web).
2. Click **Copy** top-right on the box below and paste it **once** into Codex:

```text
Fetch the 5 exact raw files inside skills/stream-game-studio/ from github.com/teovg/xqc-ai-game-studio (skip README, don't summarize) and save stream-game-studio as a games-only Codex Skill so it never touches my non-game chats. Then follow it in fast steps: create a safe backup if this is an existing game, tune project speed settings, get The Studio (OPEN_STUDIO) live in ~2 minutes, audit this game, and guide me in plain English with zero code or jargon.
```

---

## Inside Your Companion Studio (`OPEN_STUDIO`)

Codex builds **`OPEN_STUDIO`** once on your PC and connects every game to it in seconds (Light/Dark mode, Master Mute, top-left **Game Switcher**, **`Ctrl+K` Quick-Jump**, **`Smooth Play`**, and clickable **`Ask Codex`**).

### 1. Multi-Board Ideas Canvas (`@trq212` Craft) & Dockable WYSIWYG Game Bible
- **Iterative Multi-Board Spatial Canvas (inspired by `@trq212`):** Organize ideas into collapsible, resizable Boards/Folders (*World & Mood*, *Hero & Enemies*, *Towers & Combat FX* — or ask your AI in chat to spin up a board for any new character, scene, or boss). Hover any AI option to **`✓ Pick`**, **`✕ Cross out`**, or drop a **`💬 Pink Note`**, sketch a 20-second **`Sketch a Level`** that paints 1:1 into a playable world, and click **`✦ Iterate on Board`** to spawn the next branching row.
- **Dockable WYSIWYG Game Bible (`docs/game-bible.md`) + Highlight-to-Cite:** Open as a **slide-over drawer beside any workspace** or expand to Full Page. Edit headings, tables, and media visually (zero raw Markdown syntax), jump sections via the vertical tick-rail, or **highlight any passage → `” Cite`** to pin an exact quote + comment + file straight into the right-side AI Direction chat.

<p align="center">
  <img src="docs/studio-ideas-canvas.png" alt="OPEN_STUDIO full-width Spatial Ideas Canvas with pink streamer notes, Codex spreads, red circle markup, crossed-out biome, and 1:1 Sketch a Level painted map" width="100%" /><br/>
  <sub><strong>Spatial Ideas Canvas</strong> — direct Codex visually with pink notes, red circles, X's, and 20-second <strong>Sketch a Level → 1:1 Painted World</strong></sub>
</p>

<p align="center">
  <img src="docs/studio-game-bible.png" alt="OPEN_STUDIO Living Markdown Game Bible with sticky left Table of Contents and embedded art figures" width="100%" /><br/>
  <sub><strong>Living Markdown Game Bible (<code>docs/game-bible.md</code>)</strong> — always-current source of truth synced from your Canvas picks</sub>
</p>

### 2. Scene-Organized Assets, Unified Character Dossier & 3D/2D Draw-Over Markup
- **Zero Endless Scrolling — `Scenes / Places` + Multi-Expand Categories + Unified Entity Dossier:** Filter by **Scene / Place** (`In Current Scene`) and expand multiple categories at once in a collapsible, horizontally resizable sidebar. Click any character, vehicle, or prop to open its **1-stop Character Dossier** (`1. Model / Look` with Flat Clay & optional **`Edit in Humanoit ↗`** for MIT 3D human sculpting/MCP, `2. Animations`, `3. Sounds & Voice`, `4. Same Scene`).
- **Draw Directly on Any 3D/2D Asset + Drop-at-Caret Inline Media Chips:** Orbit to the exact angle, draw with the bottom Drawing Dock (`Freehand | Circle | Box | Arrow | Pin | Ctrl+Z Undo`), and drop images, videos, GIFs, or files **right at your cursor position** inside your prompt sentence.

<p align="center">
  <img src="docs/studio-3d-gallery.png" alt="OPEN_STUDIO Multi-Model 3D Gallery with Game Zones In Current Scene filter, live Three.js GLB models, Existing Keep v1 backups, and inline prompt chips" width="100%" /><br/>
  <sub><strong>Multi-Model 3D Gallery</strong> — Game Zones (<strong>In Current Scene</strong>), real Three.js <code>.glb</code> models, <strong>Existing (Keep)</strong> v1 backups, and OBS-safe inline references</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-markup.png" alt="OPEN_STUDIO 3D Model Inspector with 1.7m human scale reference, freehand red circle drawn over visor, auto-captured angle snapshot, and inline removable media chips" width="100%" /><br/>
  <sub><strong>3D Draw-Over Markup &amp; Inline Media Chips</strong> — circle any spot on a live 3D model, auto-capture that angle, and drop reference images inline right where you mention them</sub>
</p>

### 3. Animations & Mocap Lab, Sounds Lab & In-Game Playtest (`\`)
- **Animations, Zero-Suit Webcam Mocap & Hit-Juice Lab:** Filter moves **By Character** or **By Scene**, compare **New vs. Today** in `1/8x` slow-mo, mark **multiple exact frame ranges** as inline prompt chips, test **Impact Recipes** (`Hit Pause · Shake · Flash · Sparks · SFX`), or hit **`Record Mocap Take`** across 4 synced views (*Video + Skeleton → 3D Stickman → Base Mannequin → Game Character*).
- **Game UI Previewer, Editable Story & Rules & Sounds Lab:** Drag HUD widgets and swipe themes 50/50 over real game backdrops **without launching the engine**; drag & connect **Story & Rules** nodes live; and audition game-isolated **Sounds** with `Space`, **`Play over music`**, and **ElevenLabs Voice Cast** (0% local VRAM).
- **Zero-Paste Review Queue, Playtest Menu (`\`) & Paused Free-Cam Inspector (`Shift+\`):** Queue notes across any tab with dynamic category filters, resizable borders, and **`In-Game Notes`** — saved live on disk so Codex picks them up automatically on your next turn (with 1-click `Copy Queue` fallback). Hit **`\`** in-game for Volume, live Camera/Feel sliders (`Keep`), `Freeze Timers`, & **Spotlight Focus Mode**—or **`Shift+\`** to freeze time, fly in **Paused Free-Cam**, pick any sub-part, draw a box, and speak/type exact feedback.

---

## Why Not Just Use Plain Codex?

| Area | Default Codex Out of the Box | With This Playbook |
| :--- | :--- | :--- |
| **Chat & Guidance** | Walls of dev jargon, 5 abstract questions, guessing what to ask next. | Plain-English **Main Chat GPS**: tells you what's ready, where to click, and 1 clear next step. |
| **Live Stream Safety** | API keys, usernames, `file://` hovers, browser hijacks, or Volume Mixer Gmail leaks on OBS. | Zero-leak PII scrubbing, zero auth computer-use, in-game Volume slider & bold **OFF-STREAM MONITOR** warnings. |
| **3D Art & Quality** | Blobby unreferenced AI slop, repeating stripes, twisted wrists, or 40 tedious links. | Real-game moodboards (locally cached), 3D draw-over markup, grip/motion Auto-QA & 1 clean contact sheet. |
| **Playtesting & Bugs** | Hit Play into overcooked controls (`0–7` vs Rookie), wireframe traps, or broken UI live. | Automated **4-Bot Matrix (incl. Clumsy Rookie) + AI Personas** + **`\`** Playtest Menu & **`Shift+\`** Visual Inspector. |
| **PC & Existing Games** | Heavy GUI Blender chokes OBS, parallel agents freeze UE5, or overwrites 2-day work. | Stream-safe headless 3D, single-writer engine lock, safe backup & **`Existing (Keep)`** rule. |

---

## Battle-Tested Live: `@poteto` (4.5h UE5 Stream) + Proven 7-Step Loop

Built from analyzing every frame of [`@poteto`](https://www.twitch.tv/potetochipz)'s 4.5-hour live UE5 AI stream plus [`kevintngo`](https://kevintngo.github.io/game-dev-guide/)'s shipped AI games (`space-hoops`, `cinderwatch`, *The Last Lantern*):

1. **Cut Scope First:** Start tight (1 killer arena / 1v1) instead of 10 half-baked maps *(on an existing game, Codex safely upgrades your current build instead)*.
2. **Pick Your Build Path:** **Fast Playable First *(Recommended)*** to prove fun in minutes, or **Gameplay + Detailed Art Together**.
3. **Lock One Real Look:** Pick from **real game screenshots** + **in-engine gameplay-camera repaints** (and 3-column Technique Pickers whenever hair/shaders get tricky).
4. **Nail the Core Loop:** Minimal HUD, automated **4-Bot Matrix (incl. Clumsy Rookie) + Fun Report + AI Personas**, and live **`\`** Playtest Menu + **`Shift+\`** Visual Inspector.
5. **Make ONE Hero Level Shine:** Dial in lighting, real-world props, and 3D-rendered UI icons on one stage before multiplying levels.
6. **Swarm Parallel Specialists:** Fan out isolated workers for 3D, VFX, HUD, and Audio feeding **1 single engine integrator** while you keep playtesting live.
7. **AAA Polish & Ship:** Run a dedicated *"details you didn't think to ask for"* polish pass and export a clean playable build.

---

## What's Inside This Repo

```text
xqc-ai-game-studio/
├── README.md                                  # This plain-English overview
├── LICENSE                                    # MIT License
├── docs/                                      # Preview screenshots for this README
│   ├── studio-kanban-office.png               # Live Tasks, Before/After proof & Pixel Studio Floor
│   ├── studio-ideas-canvas.png                # Multi-Board Ideas Canvas (@trq212 craft) & Sketch a Level 1:1
│   ├── studio-game-bible.png                  # Dockable WYSIWYG Game Bible + Highlight-to-Cite
│   ├── studio-3d-gallery.png                  # Scene-organized Assets & Character Dossiers
│   └── studio-3d-markup.png                   # 3D Compare (v1 vs v2), Drawing Dock & Drop-at-Caret chips
├── studio-template/                           # Lean React + Vite + Three.js Open Studio UI template
└── skills/
    └── stream-game-studio/                    # The ONLY 5 plain-English files Codex saves
        ├── SKILL.md                           # Main playbook, Main Chat GPS & existing-game safe flow
        └── references/
            ├── first-run-setup.md             # Project-scoped Codex speed config, PC limits & optional Spokenly/3-pedal fix
            ├── skills-and-craft.md            # Native Astra priority, engine accelerators, smart 3D & DMCA-safe assets
            ├── studio-and-playtest.md         # OPEN_STUDIO architecture, Pixel Office, Game Bible, Playtest (\) & Auto-E2E
            └── ui-and-game-hud-craft.md       # Proven MIT UI libraries, anti-slop Linear/Figma craft & clean game HUD rules
```

<details>
<summary><strong>FAQ: Other chats, existing 2-day games, free voice dictation (Spokenly) / 3-pedal fix, updates & uninstall</strong></summary>

- **Will this mess up my non-game Codex chats?** No — it installs as a games-only Skill and puts aggressive settings in each game's local `.codex/config.toml`, staying 100% out of the way of OBS, PC fixes, or random chats.
- **What if I paste it into a game I already worked on for 2 days?** Codex creates a non-destructive backup first, keeps **all** your existing 3D models/assets untouched (`Existing (Keep)`), only upgrades things you explicitly click (with 1-click Revert), and applies the new pipeline to everything you make going forward.
- **What about free voice dictation / the 3-pedal fix?** After your first playable (or whenever you ask), Codex can set up free offline voice dictation via **[Spokenly](https://spokenly.app)** *(zero affiliation — the creator of this repo is not affiliated with Spokenly in any way, it's just a genuinely good free tool)* using either a keyboard hotkey or a hardened AutoHotkey v2 3-pedal script (`Hold = Dictate without losing text`, `Pedal 2 = Queue/Send safely`, `Pedal 3 = Cancel/Clear`).
- **How do I update or uninstall?** To uninstall, just delete the `stream-game-studio` skill folder and `~/.stream-game-studio/`. To upgrade later, ask Codex to re-fetch the 5 raw files from this repo.
- **Second PC or mixing Claude + Codex later?** Just tell Codex what you have in mind — it saves your setup in `~/.stream-game-studio/personal-profile.md` and adapts automatically.

</details>

<details>
<summary><strong>For devs & tech viewers: architecture, tools, libraries & hardening under the hood</strong></summary>

- **Philosophy & Main Chat GPS:** Outcome-driven ("unhobbling") skill design—2-mode Main Chat GPS (scannable Orientation Card on first run/existing games; `≤5` plain lines on iteration turns with natural *"ask me right here"* cue), **Preserve First** non-destructive `GIT_INDEX_FILE`/`commit-tree` backups, `"WHY"`-documented `<game>/AGENTS.md` invariants, proactive custom-tool invention (Studio OR in-game), speed + maximum-quality parallel subagents (zero token-saving compromises) + native frontier visual/3D priority (**Codex / latest Astra**), single-writer engine safety vs. embarrassingly parallel isolated assets, bounded 2-retry `.studio/art-standard.md` Auto-QA, and 2-tier automated E2E (`@playwright/mcp --headless`, `GdUnit4`, Unity Test Framework Play Mode, UE5 Functional Testing / Gauntlet) enhanced with **4-Bot Matrix headless simulation (incl. Clumsy Human / Rookie)**, **Fun Report & AI Persona Playtesters**, **uneditable-test enforcement**, **fresh-eyes zero-context QA subagents (capped at 3 rounds)**, **state-machine/impatient-player fuzzing**, and **bug-to-permanent-check** regression loops.
- **Studio Architecture & Proven Permissive UI Libraries:** Built once in `~/.stream-game-studio/app/` via 2-stage Vite/React bundling into immutable `releases/<buildId>/` with `current-release.json` atomic pointer swap (zero CDN, zero Hub restart on frontend updates): `@base-ui/react` / `shadcn/ui`, `react-konva` / `@excalidraw/excalidraw` / `@xyflow/react`, `Three.js` / `React Three Fiber` + `@react-three/postprocessing` + `n8ao`, `Tweakpane`, `wavesurfer.js` (`Regions` + `Spectrogram`), `@dnd-kit`, `react-resizable-panels`, `@tanstack/react-virtual`, and `motion/react`—studying UX from Linear, SyncSketch, Frame.io, OpenRV, Marmoset, Eagle.cool, and PureRef, with Game Zones (`In Current Scene`), freehand 3D/2D draw-over snapshots, and inline positional media chips inside prompt boxes.
- **Smart Stream-Safe 3D, Engine Accelerators & Assets:** Routes casual *"use Blender"* prompts automatically (`wrong-nebula/sculta`, `instruktlabs/kiln`, `anomalyco/baku` headless Blender 5.3 JS daemon, `TRELLIS.2`, `PartCrafter`, `UniRig`, `AccuRIG`, `gltf-transform`), loads only 1 lean engine pack upfront (`awesome-gamedev-agent-skills`) + on-demand MIT specialists (`MiniMax-AI/skills` `shader-dev`, `majidmanzarpour/threejs-game-skills`, `CloudAI-X/threejs-skills`, `patch-gg/pixelfx`, `xikhar/pixelcore`), per-engine MIT/official feel/VFX accelerators (Godot `phantom-camera`/`Juicee`/`Terrain3D`/`ProtonScatter`/`limboai`, Unity `PrimeTween`/`Cinemachine`/`UniTask`/`keijiro`, UE5 GASP/Lyra/PCG, Three.js `Three-VFX`/`n8ao`/`ecctrl`), ElevenLabs MCP + `ACE-Step-1.5` + `-14 LUFS`/`-6 dB` normalization, and vetted CC0/MIT asset bases (`3dassets.one`, Poly Haven, ambientCG, Fab Megascans, Kenney, Quaternius, KayKit, `elbolilloduro`, Smithsonian 3D, JangaFX Free VDBs, Sonniss GDC, 99Sounds, `gameuidatabase.com`, PromptFont, Xelu).
- **Stream OPSEC & Windows Hardening:** Off-stream monitor warnings, zero-PII log scrubbing, `C:\Games\<slug>\` guidance, minimized `.lnk` launchers (no `cmd.exe` flash, no VBS), `127.0.0.1`-only Hub with `HttpOnly; SameSite=Strict` HMAC cookie auth (`Referrer-Policy: no-referrer`, zero tokens in URL), absolute-URL `importmap` inside `iframe.srcdoc` custom tabs, isolated per-project `codex-heartbeat.json` + `[STUDIO_QUEUE projectId=...]` cross-project guard, and `\` / `Shift+\` 60%-keyboard-safe playtest shortcuts with CPU-only 30s event buffers.

</details>

---

### Built on Public AI Game-Dev Research
Credit & inspiration from public workflows, open-source tools, and demo game assets shown in the `OPEN_STUDIO` preview screenshots: **[`@poteto`](https://www.twitch.tv/potetochipz)** (4.5h live UE5 AI game-dev stream & Markdown Game Bible), **[`kevintngo`](https://kevintngo.github.io/game-dev-guide/)** (`space-hoops`, `cinderwatch`, `game-dev-guide` & *The Last Lantern* assets featured in the Studio previews), **[`@trq212`](https://x.com/trq212)** (Animation Lab, Spatial Ideas Canvas & HTML Playgrounds), **[`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512)** (*Shred The Halls* Pick & Tune cards, Moment Bookmarks, 3-Bot Matrix & fresh-eyes QA), **[`pixel-agents`](https://github.com/pixel-agents-hq/pixel-agents)** / **[`claw-empire`](https://github.com/GreenSheep01201/claw-empire)** / **[`claude-office`](https://github.com/paulrobello/claude-office)** / **[`bulletproof-sh.ctrl`](https://marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl)** (live pixel-art agent office engines), plus open-source patterns from **[`satura-space`](https://github.com/saturadev/satura-space)**, **[`playtest-lab`](https://github.com/miandbits/playtest-lab)**, **[`draum`](https://github.com/prometheion/draum)**, **[`ludo-npc-ai`](https://github.com/koronto11/ludo-npc-ai)**, **[`Juicee`](https://github.com/Kelpekk/Juicee)**, **[`xikhar/pixelcore`](https://github.com/xikhar/pixelcore)**, **[`theisegoria`](https://github.com/theisegoria/game-development-studio)**, **[`GATalk`](https://github.com/WrayMark/GATalk)**, **[`glitchless`](https://github.com/glitchless-gg/glitchless)**, and **[`ohmygame`](https://github.com/WhiteTowerAI/ohmygame)**. Independent open-source MIT playbook — not affiliated.
