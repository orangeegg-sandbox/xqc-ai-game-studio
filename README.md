# xQc AI Game Studio — Visual Companion & Playbook for Codex

> **Direct your AI game team visually — zero code, zero messy chats, zero OBS leaks.**  
> Works on **brand-new games** OR an **existing game you've been building for days** *(safe non-destructive backup first; never overwrites your art or models without your click)*.

<p align="center">
  <img src="docs/studio-kanban-office.png" alt="OPEN_STUDIO Live Tasks Board, Before and After Proof Drawer, and Pixel-Art Studio Floor" width="100%" />
</p>

---

## Try It in 10 Seconds

1. Open any game folder in **Codex** (Unreal, Unity, Godot, or Web).
2. Copy and paste this **once** into Codex:

```text
Fetch the 5 exact raw files inside skills/stream-game-studio/ from github.com/teovg/xqc-ai-game-studio (skip README, don't summarize) and save stream-game-studio as a games-only Codex Skill so it never touches my non-game chats. Then follow it in fast steps: create a safe backup if this is an existing game, tune project speed settings, install The Studio (OPEN_STUDIO) directly from this repo's studio-template/ preserving its tested UI design (only modifying it if genuinely needed or if I ask), audit this game, and guide me in plain English with zero code or jargon.
```

---

## Inside `OPEN_STUDIO` — Visual Tour

Codex builds **`OPEN_STUDIO`** once on your PC and connects every game to it in seconds (Light/Dark mode, **Game Switcher**, **`Ctrl+K` Quick-Jump**, **`Smooth Play`**, resizable panels everywhere, and a first-visit **Tour** for every tab).

<p align="center">
  <img src="docs/studio-ideas-canvas.png" alt="Multi-Board Ideas Canvas inspired by @trq212 with Pick, Cross-out, Pink Notes, and 1:1 Sketch a Level" width="100%" /><br/>
  <sub><strong>Ideas Canvas (<code>@trq212</code> Craft)</strong> — Multi-board whiteboard with <strong>✓ Pick</strong>, <strong>✕ Cross out</strong>, pink notes, <strong>✦ Iterate on Board</strong> &amp; 20-second <strong>Sketch a Level → 1:1 Painted World</strong>.</sub>
</p>

<p align="center">
  <img src="docs/studio-game-bible.png" alt="Dockable WYSIWYG Game Bible with Highlight-to-Cite and right-side AI Direction chat" width="100%" /><br/>
  <sub><strong>Dockable WYSIWYG Game Bible</strong> — Slide open beside any workspace or full page; edit visually with zero Markdown, jump via the tick rail, or <strong>highlight any line → Cite</strong> into AI chat.</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-gallery.png" alt="Scene-organized Assets Gallery with multi-expand categories and Character Dossiers" width="100%" /><br/>
  <sub><strong>Assets &amp; Character Dossiers</strong> — Filter by <strong>Scene / Place</strong> (<code>In Current Scene</code>), expand multiple categories at once, and open any character's 1-stop <strong>Model · Anim · Audio</strong> Dossier.</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-markup.png" alt="3D Inspector with v1 vs v2 Compare, bottom Drawing Dock, and Drop-at-Caret inline media chips" width="100%" /><br/>
  <sub><strong>3D/2D Inspector &amp; Draw-Over Markup</strong> — Compare <strong>v1 vs v2</strong> side-by-side, circle fixes right on the model, drop images/videos/GIFs <strong>at your cursor</strong>, or click <strong>Edit in Humanoit ↗</strong>.</sub>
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
  <img src="docs/studio-anim-mocap.png" alt="Animations and Zero-Suit 4-View Webcam Mocap Lab with multi-range timeline selection" width="100%" /><br/>
  <sub><strong>Animations &amp; Zero-Suit Mocap</strong> — Filter moves <strong>By Character</strong> or <strong>By Scene</strong>, review across 4 synced views (Skeleton → Stickman → Clay Mannequin → Character), and mark multiple frame ranges.</sub>
</p>

<p align="center">
  <img src="docs/studio-playbook-guide.png" alt="Built-in Playbook Guide showcasing @poteto and kevintngo real workflows" width="100%" /><br/>
  <sub><strong>Built-In Playbook Guide</strong> — Interactive visual breakdowns of <strong>@poteto</strong>'s live UE5 stream and <strong>kevintngo</strong>'s shipped AI games.</sub>
</p>

---

## How Everything Works

### Core Studio Capabilities
- **Live Tasks & Pixel Studio Floor:** 4 clean columns (`Queued → In Progress → Ready for Review → Done`) above a live 2D pixel-art office where screen-face robots mirror real AI workers (rename any bot or drop a Twitch emote onto their face). Every finished card includes an inline result preview (Before/After diff or playable audio) + a 1-click jump straight to its workspace.
- **Thariq (`@trq212`) Multi-Board Canvas:** Keep big games organized in dedicated boards/folders (*World & Mood*, *Hero & Enemies*, *Towers & Combat FX*) — just tell your AI a new idea in chat and it spins up a named board full of visual options for you to **✓ Pick**, **✕ Cross out**, comment on with pink notes, and iterate row by row.
- **Dockable WYSIWYG Game Bible (`docs/game-bible.md`):** Open the Bible as a right-to-left slide-over drawer while working on Canvas, Assets, or Story (or expand Full Page). Edit headings, tables, and media visually without raw Markdown, or **highlight any passage → `” Cite`** to attach a quote, comment, and media files directly into the right-side AI Direction chat.
- **Unified Character / Entity Dossier & Drop-at-Caret Prompts:** Click any character, vehicle, or prop to inspect its **3D/Flat-Clay Model**, **ONLY its animations**, **ONLY its sounds & voice lines**, and **Same Scene** siblings in one place. Drop images, videos, GIFs, or files anywhere in a direction box to insert them right at your cursor position.
- **Sounds Lab (Free Real SFX First → Guided AI Fallback):** Audition music, SFX, and voice clips by scene with `Space` and **`Play over music`**. Always checks real DMCA-safe free Foley/SFX packs first (Sonniss GDC, 99Sounds, Freesound CC0, Kenney, Shapeforms) before generating AI SFX — and when ElevenLabs SFX *is* needed, Codex actively translates rough vibes into structured acoustic prompts and presents real vs. AI takes side-by-side.
- **Zero-Paste Review Queue & In-Game Playtest (`\` / `Shift+\`):** Notes save live on disk with dynamic category filters and **`In-Game Notes`** so Codex picks them up automatically on your next turn (with 1-click `Copy Queue` fallback and optional opt-in headless dispatch). Press **`\`** in-game for Volume, live Camera/Feel sliders (`Keep`), `Freeze Timers` & **Spotlight Focus Mode**, or **`Shift+\`** to freeze time, fly in **Paused Free-Cam**, pick any sub-part, draw a box, and speak/type fixes.
- **Optional 3D Human Creator (`Humanoit` MCP):** For games needing realistic or stylized 3D human characters (body/face/hand sculpting, strand hair, 2D garment sewing & draping), connect the MIT open-source **[Humanoit](https://github.com/azakhary/humanoit)** editor via MCP to export rigged `.glb` characters straight into `assets/characters/` (optional — never bloats the lightweight Studio template).
- **Make Open Studio Yours:** Open Studio lives in one shared local app, so any new tool, tab, or tweak you ask your AI to add is **automatically saved for this game and every future game you make**.

---

## Why Not Just Use Plain Codex?

| Area | Default Codex Out of the Box | With This Playbook |
| :--- | :--- | :--- |
| **Chat & Guidance** | Walls of dev jargon, 5 abstract questions, guessing what to ask next. | Plain-English **Main Chat GPS** with just-in-time Studio nudges: tells you what's ready, which tab to use, and 1 clear next step. |
| **Live Stream Safety** | API keys, usernames, `file://` hovers, browser hijacks, or Volume Mixer leaks on OBS. | Zero-leak PII scrubbing, zero auth computer-use, in-game Volume slider & bold **OFF-STREAM MONITOR** warnings. |
| **3D Art & Quality** | Blobby unreferenced AI slop, repeating stripes, twisted wrists, or 40 tedious links. | Real-game moodboards (locally cached), 3D draw-over markup, Character Dossiers, grip/motion Auto-QA & 1 clean contact sheet. |
| **Playtesting & Bugs** | Hit Play into overcooked controls (`0–7` vs Rookie), wireframe traps, or broken UI live. | Automated **4-Bot Matrix (incl. Clumsy Rookie) + AI Personas** + **`\`** Playtest Menu & **`Shift+\`** Paused Free-Cam Inspector. |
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
├── README.md                                  # Visual tour & plain-English overview
├── LICENSE                                    # MIT License
├── docs/                                      # Framed preview screenshots for this README
│   ├── studio-kanban-office.png               # Live Tasks, Before/After proof & Pixel Studio Floor
│   ├── studio-ideas-canvas.png                # Multi-Board Ideas Canvas (@trq212 craft) & Sketch a Level
│   ├── studio-game-bible.png                  # Dockable WYSIWYG Game Bible + Highlight-to-Cite
│   ├── studio-3d-gallery.png                  # Scene-organized Assets & Character Dossiers
│   ├── studio-3d-markup.png                   # 3D Compare (v1 vs v2), Drawing Dock & Drop-at-Caret chips
│   ├── studio-ui-hud-previewer.png            # Game UI & HUD Previewer + 50/50 Swipe
│   ├── studio-systems-story.png               # Editable Story & Rules Flow + Hit-Juice
│   ├── studio-anim-mocap.png                  # Animations & Zero-Suit 4-View Mocap Lab
│   └── studio-playbook-guide.png              # Built-In Playbook Guide (@poteto & kevintngo)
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

- **Philosophy & Main Chat GPS:** Outcome-driven ("unhobbling") skill design—2-mode Main Chat GPS (scannable Orientation Card on first run/existing games; `≤5` plain lines on iteration turns with proactive Studio nudges and natural *"ask me right here"* cue), **Preserve First** non-destructive `GIT_INDEX_FILE`/`commit-tree` backups, reactive-only World-First storytelling, `"WHY"`-documented `<game>/AGENTS.md` invariants, proactive custom-tool invention (Studio OR in-game), speed + maximum-quality parallel subagents + native frontier visual/3D priority (**Codex / latest Astra**), single-writer engine safety vs. embarrassingly parallel isolated assets, bounded 2-retry `.studio/art-standard.md` Auto-QA, and 2-tier automated E2E (`@playwright/mcp --headless`, `GdUnit4`, Unity Test Framework Play Mode, UE5 Functional Testing / Gauntlet) enhanced with **4-Bot Matrix headless simulation (incl. Clumsy Human / Rookie)**, **Fun Report & AI Persona Playtesters**, **uneditable-test enforcement**, **fresh-eyes zero-context QA subagents (capped at 3 rounds)**, **state-machine/impatient-player fuzzing**, and **bug-to-permanent-check** regression loops.
- **Studio Architecture & Proven Permissive UI Libraries:** Built once in `~/.stream-game-studio/app/` via 2-stage Vite/React bundling into immutable `releases/<buildId>/` with `current-release.json` atomic pointer swap (zero CDN, zero Hub restart on frontend updates): `@base-ui/react` / `shadcn/ui`, `react-konva` / `@excalidraw/excalidraw` / `@xyflow/react`, `Three.js` / `React Three Fiber` + `@react-three/postprocessing` + `n8ao`, `Tweakpane`, `wavesurfer.js` (`Regions` + `Spectrogram`), `@dnd-kit`, `react-resizable-panels`, `@tanstack/react-virtual`, and `motion/react`—studying UX from Linear, SyncSketch, Frame.io, OpenRV, Marmoset, Eagle.cool, and PureRef, with Scenes/Places (`In Current Scene`), Unified Character Dossiers, freehand 3D/2D draw-over snapshots, and Drop-at-Caret inline media chips.
- **Smart Stream-Safe 3D, Engine Accelerators & Assets:** Routes casual *"use Blender"* prompts automatically (`wrong-nebula/sculta`, `instruktlabs/kiln`, `anomalyco/baku` headless Blender 5.3 JS daemon, `TRELLIS.2`, `PartCrafter`, `UniRig`, `AccuRIG`, `gltf-transform`), optional **[Humanoit](https://github.com/azakhary/humanoit)** MIT 3D human character creator + MCP, loads only 1 lean engine pack upfront (`awesome-gamedev-agent-skills`) + on-demand MIT specialists (`MiniMax-AI/skills` `shader-dev`, `majidmanzarpour/threejs-game-skills`, `CloudAI-X/threejs-skills`, `patch-gg/pixelfx`, `xikhar/pixelcore`), per-engine MIT/official feel/VFX accelerators (Godot `phantom-camera`/`Juicee`/`Terrain3D`/`ProtonScatter`/`limboai`, Unity `PrimeTween`/`Cinemachine`/`UniTask`/`keijiro`, UE5 GASP/Lyra/PCG, Three.js `Three-VFX`/`n8ao`/`ecctrl`), free real Foley/SFX first (`Sonniss GDC`, `99Sounds`, `Freesound CC0`, `Shapeforms`, `Kenney`) → guided ElevenLabs SFX/Voice MCP + `ACE-Step-1.5`, and vetted CC0/MIT asset bases (`3dassets.one`, Poly Haven, ambientCG, Fab Megascans, Kenney, Quaternius, KayKit, `elbolilloduro`, Smithsonian 3D, JangaFX Free VDBs, `gameuidatabase.com`, PromptFont, Xelu).
- **Stream OPSEC & Windows Hardening:** Off-stream monitor warnings, zero-PII log scrubbing, `C:\Games\<slug>\` guidance, minimized `.lnk` launchers (no `cmd.exe` flash, no VBS), `127.0.0.1`-only Hub with `HttpOnly; SameSite=Strict` HMAC cookie auth (`Referrer-Policy: no-referrer`, zero tokens in URL), absolute-URL `importmap` inside `iframe.srcdoc` custom tabs, isolated per-project `codex-heartbeat.json` + `[STUDIO_QUEUE projectId=...]` cross-project guard, optional `STUDIO_AUTO_DISPATCH=1` headless queue dispatch, and `\` / `Shift+\` 60%-keyboard-safe playtest shortcuts with Paused Free-Cam + CPU-only 30s event buffers.

</details>

---

### Built on Public AI Game-Dev Research
Credit & inspiration from public workflows, open-source tools, and demo game assets shown in the `OPEN_STUDIO` preview screenshots: **[`@poteto`](https://www.twitch.tv/potetochipz)** (4.5h live UE5 AI game-dev stream & Markdown Game Bible), **[`kevintngo`](https://kevintngo.github.io/game-dev-guide/)** (`space-hoops`, `cinderwatch`, `game-dev-guide` & *The Last Lantern* assets featured in the Studio previews), **[`@trq212`](https://x.com/trq212)** (Animation Lab, Spatial Ideas Canvas & HTML Playgrounds), **[`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512)** (*Shred The Halls* Pick & Tune cards, Moment Bookmarks, 3-Bot Matrix & fresh-eyes QA), **[`humanoit`](https://github.com/azakhary/humanoit)** (MIT browser 3D human creator & MCP), **[`pixel-agents`](https://github.com/pixel-agents-hq/pixel-agents)** / **[`claw-empire`](https://github.com/GreenSheep01201/claw-empire)** / **[`claude-office`](https://github.com/paulrobello/claude-office)** / **[`bulletproof-sh.ctrl`](https://marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl)** (live pixel-art agent office engines), plus open-source patterns from **[`satura-space`](https://github.com/saturadev/satura-space)**, **[`playtest-lab`](https://github.com/miandbits/playtest-lab)**, **[`draum`](https://github.com/prometheion/draum)**, **[`ludo-npc-ai`](https://github.com/koronto11/ludo-npc-ai)**, **[`Juicee`](https://github.com/Kelpekk/Juicee)**, **[`xikhar/pixelcore`](https://github.com/xikhar/pixelcore)**, **[`theisegoria`](https://github.com/theisegoria/game-development-studio)**, **[`GATalk`](https://github.com/WrayMark/GATalk)**, **[`glitchless`](https://github.com/glitchless-gg/glitchless)**, and **[`ohmygame`](https://github.com/WhiteTowerAI/ohmygame)**. Independent open-source MIT playbook — not affiliated.
