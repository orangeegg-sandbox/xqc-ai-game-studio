# xQc AI Game Studio — Playbook for Codex

> **100% plain-English Markdown playbook — zero `.exe` files, zero scripts, zero coding needed.**
> Turn **Codex (Astra)** into a fast, stream-safe visual game studio on your PC in ~2 minutes.

<p align="center">
  <img src="docs/studio-office-preview.jpg" alt="Concept preview of the live Pixel-Art Studio Floor Office inside OPEN_STUDIO: CEO Boss Office, 3D Art & Engineering Workshop, QA War Room, and Coffee Lounge with customizable screen-face robot workers" width="100%" />
</p>
<p align="center"><em>Concept preview of the live <strong>Pixel-Art Studio Floor</strong> docked right beneath your Kanban board — watch screen-face robot workers walk between rooms as they actually build 3D models, code, run playtests, or grab coffee when idle. Rename any worker in 1 click or drag-and-drop any Twitch emote onto their face!</em></p>

---

## Try It in 10 Seconds

Works on **brand-new games** OR a **game you've already been building for days** *(creates a safe backup first and never overwrites your existing 3D models or art without your click)*:

1. Open any game folder in **Codex** (Unreal, Unity, Godot, or Web).
2. Click **Copy** top-right on the box below and paste it **once** into Codex:

```text
Fetch the 5 exact raw files inside skills/stream-game-studio/ from github.com/teovg/xqc-ai-game-studio (skip README, don't summarize) and save stream-game-studio as a games-only Codex Skill so it never touches my non-game chats. Then follow it in fast steps: create a safe backup if this is an existing game, tune project speed settings, get The Studio (OPEN_STUDIO) live in ~2 minutes, audit this game, and guide me in plain English with zero code or jargon.
```

---

## Inside Your Companion Studio (`OPEN_STUDIO`)

Codex builds **`OPEN_STUDIO`** once on your PC and connects every game to it in seconds (plain-English controls + tooltips, Light/Dark mode, Master Mute, top-left **Game Switcher**, **`Ctrl+K` Quick-Jump**, and clickable **`Ask Codex anything`**).

### 1. Visual Review, Animation Lab & Ideas Canvas
- **Live Kanban + Slide-Over Detail Drawer + Pixel-Art Studio Floor:** Clean global task cards (`Queued → In Progress → Ready for Review → Done`). Click any card to slide open live agent progress or **`▶ Watch Before / After`** engine-clip Proof Cards—with your customizable pixel-art robot office right underneath.
- **Animation, Webcam Mocap & Hit-Juice Lab:** Compare **New vs. Today** in `1/8x` slow-mo, step frame-by-frame, test **Impact Recipes** (`Hit Pause · Shake · Flash · Sparks · SFX` with `▶` per piece), or drop webcam videos to retarget your own moves to 3D.
- **Spatial Ideas Canvas, Visual Game Bible & "Pick & Tune" Cards:** Everything you say auto-populates your board and always-current Game Bible (`Streamer Pick` vs. `AI Pick`). Circle what you love, X out what you hate, jump straight to any boss/zone with **`Jump to Moment`**, or tune feel visually with **Pick & Tune** slider cards.

*The idea for your Studio's **Animation Lab** and **Ideas Canvas** looks like this:*

<table>
  <tr>
    <td width="50%" align="center">
      <img src="https://pbs.twimg.com/amplify_video_thumb/2105848647225393152/img/DVjuwHNw3sgGbKrF.jpg" alt="Animation Lab New vs Today comparison inspired by @trq212" width="100%" /><br/>
      <sub><strong>Animation Lab (New vs. Today)</strong> — slow-mo, frame stepping &amp; motion curves (concept ref: <a href="https://x.com/trq212/status/2105849295580889208">@trq212</a>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://pbs.twimg.com/amplify_video_thumb/2122434526307897344/img/dVe92aiayiJXA6o8.jpg" alt="Spatial Ideas Canvas with visual references and markups inspired by @trq212" width="100%" /><br/>
      <sub><strong>Spatial Ideas Canvas</strong> — draw red circles/X's over concepts &amp; sync approved ideas to your Game Bible (concept ref: <a href="https://x.com/trq212/status/2122438328079524159">@trq212</a>)</sub>
    </td>
  </tr>
</table>

### 2. 3D Gallery, Voices, Playtest Menu (`\`) & Auto-QA
- **3D/2D Gallery, Auto-QA Contact Sheets & Scale Lineup:** Rotate 3D models at real human scale (`1.7m`), review **1 clean Auto-QA contact sheet** instead of 40 links, toggle **`Highlight Changes`** / **`Twitch Readability`**, or hit **1-click Revert (`v2 → v1`)**.
- **Sounds Lab, ElevenLabs Voice Cast & `Story & NPCs`:** Normalized audio (`-14 LUFS` / `-6 dB`, zero stream ear-rape), **ElevenLabs Voice Cast** character cards (0% local VRAM), and live dialogue rehearsal with state switches + **`▶ Hear Voice`**.
- **Cross-Project Review Queue, Playtest Menu (`\`) & 3D Quick Note (`Shift+\`):** Drag-select items across any tab to batch feedback safely per game. Hit **`\`** in-game for God Mode, spawning, slow-mo & **Spotlight Focus Mode**—or **`Shift+\`** to click what's broken and replay straight to that exact second once fixed.

---

## Built-In Methods to Design & Polish Games (Zero AI Slop)

Rather than letting AI drop generic placeholder geometry and frozen models into your scene, this playbook teaches Codex proven production & polish techniques:

### Method 1 — `Sketch a Level` → 1:1 Painted World
Paint a rough map in **20 seconds using 5 flat colors** (`Path`, `Water`, `Spawn`, `Build Spot`, `Boss`) inside The Studio's Ideas Canvas, and Codex paints the finished scene matching every road, pad, and collider 1:1:

<table>
  <tr>
    <td width="50%" align="center">
      <img src="https://raw.githubusercontent.com/kevintngo/game-dev-guide/main/public/guides/the-last-lantern/map-blockout.webp" alt="20-second flat-color level sketch" width="100%" /><br/>
      <sub><strong>1. Your 20-Second Color Sketch</strong> — simple flat shapes define the exact layout</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://raw.githubusercontent.com/kevintngo/game-dev-guide/main/public/guides/the-last-lantern/map-painted.webp" alt="1:1 painted AAA level matching the exact sketch" width="100%" /><br/>
      <sub><strong>2. 1:1 Painted Level</strong> — finished art snapped back to exact gameplay paths (method ref: <a href="https://kevintngo.github.io/game-dev-guide/guides/the-last-lantern/">kevintngo</a>)</sub>
    </td>
  </tr>
</table>

### Method 2 — Concept to Playable 3D + Dedicated Polish Passes
Lock one real visual look upfront to get a **playable 3D build in minutes**, then run focused polish passes that replace plain AI blockout shapes with real textured 3D props and readable materials:

<table>
  <tr>
    <td width="50%" align="center">
      <img src="https://raw.githubusercontent.com/kevintngo/space-hoops/main/docs/media/prompts/court.jpg" alt="Concept art to first playable 3D build" width="100%" /><br/>
      <sub><strong>Concept → First Playable 3D Build</strong> — prove the look and fun loop fast (method ref: <a href="https://github.com/kevintngo/space-hoops">space-hoops</a>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://raw.githubusercontent.com/kevintngo/space-hoops/main/docs/media/prompts/fixes.jpg" alt="Before and after plain AI shapes vs textured 3D models" width="100%" /><br/>
      <sub><strong>Before → After Polish Pass</strong> — upgrading simple AI shapes into real textured 3D props (method ref: <a href="https://github.com/kevintngo/space-hoops">space-hoops</a>)</sub>
    </td>
  </tr>
</table>

### Method 3 — 4-View Turnarounds + Swappable Expression Sheets
Instead of lifeless frozen AI faces, Codex generates clean 4-view character turnarounds for accurate 3D modeling plus a swappable expression sheet projected live onto the character in-game:

<p align="center">
  <img src="https://raw.githubusercontent.com/kevintngo/space-hoops/main/docs/media/prompts/hero.jpg" alt="4-view 3D turnaround plus swappable expression sheet in game" width="100%" /><br/>
  <sub><strong>4-View Turnaround → Expression Sheet → Alive In-Game</strong> — expressive characters with consistent proportions (method ref: <a href="https://github.com/kevintngo/space-hoops">space-hoops</a>)</sub>
</p>

---

## Why Not Just Use Plain Codex?

| Area | Default Codex Out of the Box | With This Playbook |
| :--- | :--- | :--- |
| **Chat & Guidance** | Walls of dev jargon, 5 abstract questions, guessing what to ask next. | Plain-English **Main Chat GPS**: tells you what's ready, where to click, and 1 clear next step. |
| **Live Stream Safety** | API keys, usernames, or Windows File Pickers accidentally flashed on OBS. | Zero-leak PII scrubbing + bold **OFF-STREAM MONITOR** warnings before any login or private window. |
| **3D Art & Quality** | Blobby unreferenced AI slop, random filler props, 40 tedious links. | Real-game moodboards, real-photo grounding, Auto-QA Art Standard & 1 clean contact sheet. |
| **Playtesting & Bugs** | Hit Play into pitch-black lighting, T-poses, or broken controls live. | Automated **3-Bot Matrix + AI Personas** catch bugs first + **`\`** Playtest Menu & **`Shift+\`** Quick Note. |
| **PC & Existing Games** | Heavy GUI Blender chokes OBS, parallel agents freeze UE5, or overwrites 2-day work. | Stream-safe headless 3D, single-writer engine lock, safe backup & **Keep Existing** rule. |

---

## Battle-Tested Live: `@poteto` (4.5h UE5 Stream) + Proven 7-Step Loop

Built from analyzing every frame of [`@poteto`](https://www.twitch.tv/potetochipz)'s 4.5-hour live UE5 AI stream plus [`kevintngo`](https://kevintngo.github.io/game-dev-guide/)'s shipped AI games (`space-hoops`, `cinderwatch`, *The Last Lantern*):

1. **Cut Scope First:** Start tight (1 killer arena / 1v1) instead of 10 half-baked maps *(on an existing game, Codex safely upgrades your current build instead)*.
2. **Pick Your Build Path:** **Fast Playable First *(Recommended)*** to prove fun in minutes, or **Gameplay + Detailed Art Together**.
3. **Lock One Real Look:** Pick from **real game screenshots** + **in-engine gameplay-camera repaints** (and 3-column Technique Pickers whenever hair/shaders get tricky).
4. **Nail the Core Loop:** Minimal HUD, automated **3-Bot Matrix + Fun Report + AI Personas**, and live **`\`** Playtest Menu + **`Shift+\`** Quick Note.
5. **Make ONE Hero Level Shine:** Dial in lighting, real-world props, and 3D-rendered UI icons on one stage before multiplying levels.
6. **Swarm Parallel Specialists:** Fan out isolated workers for 3D, VFX, HUD, and Audio feeding **1 single engine integrator** while you keep playtesting live.
7. **AAA Polish & Ship:** Run a dedicated *"details you didn't think to ask for"* polish pass and export a clean playable build.

---

## What's Inside This Repo (Zero Code, Zero Scripts)

```text
xqc-ai-game-studio/
├── README.md                                  # This plain-English overview
├── LICENSE                                    # MIT License
├── docs/
│   └── studio-office-preview.jpg              # Concept preview image for this README (never executed)
└── skills/
    └── stream-game-studio/                    # The ONLY 5 plain-English files Codex saves
        ├── SKILL.md                           # Main playbook, Main Chat GPS & existing-game safe flow
        └── references/
            ├── first-run-setup.md             # Project-scoped Codex speed config, PC limits & optional Spokenly/3-pedal fix
            ├── skills-and-craft.md            # Native Astra priority, engine accelerators, smart 3D & DMCA-safe assets
            ├── studio-and-playtest.md         # OPEN_STUDIO architecture, Pixel Office, Game Bible, Playtest (\) & Auto-E2E
            └── ui-and-game-hud-craft.md       # Proven MIT UI libraries, reference UX & clean game HUD rules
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

- **Philosophy & Main Chat GPS:** Outcome-driven ("unhobbling") skill design—2-mode Main Chat GPS (scannable Orientation Card on first run/existing games; `≤5` plain lines on iteration turns with natural *"ask me right here"* cue), **Preserve First** non-destructive `GIT_INDEX_FILE`/`commit-tree` backups, `"WHY"`-documented `<game>/AGENTS.md` invariants, proactive custom-tool invention (Studio OR in-game), speed + maximum-quality parallel subagents (zero token-saving compromises) + native frontier visual/3D priority (**Codex / latest Astra**), single-writer engine safety vs. embarrassingly parallel isolated assets, bounded 2-retry `.studio/art-standard.md` Auto-QA, and 2-tier automated E2E (`@playwright/mcp --headless`, `GdUnit4`, Unity Test Framework Play Mode, UE5 Functional Testing / Gauntlet) enhanced with **3-Bot Matrix headless simulation**, **Fun Report & AI Persona Playtesters**, **uneditable-test enforcement**, **fresh-eyes zero-context QA subagents (capped at 3 rounds)**, **state-machine/impatient-player fuzzing**, and **bug-to-permanent-check** regression loops.
- **Studio Architecture & Proven Permissive UI Libraries:** Built once in `~/.stream-game-studio/app/` via 2-stage Vite/React bundling into immutable `releases/<buildId>/` with `current-release.json` atomic pointer swap (zero CDN, zero Hub restart on frontend updates): `@base-ui/react` / `shadcn/ui`, `react-konva` / `@excalidraw/excalidraw` / `@xyflow/react`, `Three.js` / `React Three Fiber` + `@react-three/postprocessing` + `n8ao`, `Tweakpane`, `wavesurfer.js` (`Regions` + `Spectrogram`), `@dnd-kit`, `react-resizable-panels`, `@tanstack/react-virtual`, and `motion/react`—studying UX from Linear, SyncSketch, Frame.io, OpenRV, Marmoset, Eagle.cool, and PureRef.
- **Smart Stream-Safe 3D, Engine Accelerators & Assets:** Routes casual *"use Blender"* prompts automatically (`wrong-nebula/sculta`, `instruktlabs/kiln`, `anomalyco/baku` headless Blender 5.3 JS daemon, `TRELLIS.2`, `PartCrafter`, `UniRig`, `AccuRIG`, `gltf-transform`), loads only 1 lean engine pack upfront (`awesome-gamedev-agent-skills`) + on-demand MIT specialists (`MiniMax-AI/skills` `shader-dev`, `majidmanzarpour/threejs-game-skills`, `CloudAI-X/threejs-skills`, `patch-gg/pixelfx`, `xikhar/pixelcore`), per-engine MIT/official feel/VFX accelerators (Godot `phantom-camera`/`Juicee`/`Terrain3D`/`ProtonScatter`/`limboai`, Unity `PrimeTween`/`Cinemachine`/`UniTask`/`keijiro`, UE5 GASP/Lyra/PCG, Three.js `Three-VFX`/`n8ao`/`ecctrl`), ElevenLabs MCP + `ACE-Step-1.5` + `-14 LUFS`/`-6 dB` normalization, and vetted CC0/MIT asset bases (`3dassets.one`, Poly Haven, ambientCG, Fab Megascans, Kenney, Quaternius, KayKit, `elbolilloduro`, Smithsonian 3D, JangaFX Free VDBs, Sonniss GDC, 99Sounds, `gameuidatabase.com`, PromptFont, Xelu).
- **Stream OPSEC & Windows Hardening:** Off-stream monitor warnings, zero-PII log scrubbing, `C:\Games\<slug>\` guidance, minimized `.lnk` launchers (no `cmd.exe` flash, no VBS), `127.0.0.1`-only Hub with `HttpOnly; SameSite=Strict` HMAC cookie auth (`Referrer-Policy: no-referrer`, zero tokens in URL), absolute-URL `importmap` inside `iframe.srcdoc` custom tabs, isolated per-project `codex-heartbeat.json` + `[STUDIO_QUEUE projectId=...]` cross-project guard, and `\` / `Shift+\` 60%-keyboard-safe playtest shortcuts with CPU-only 30s event buffers.

</details>

---

### Built on Public AI Game-Dev Research
Credit & inspiration from public workflows and open-source tools shared by **[`@poteto`](https://www.twitch.tv/potetochipz)** (4.5h live UE5 AI game-dev stream), **[`kevintngo`](https://kevintngo.github.io/game-dev-guide/)** (`space-hoops`, `cinderwatch`, `game-dev-guide` & *The Last Lantern*), **[`@trq212`](https://x.com/trq212)** (Animation Lab, Spatial Ideas Canvas & HTML Playgrounds), **[`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512)** (*Shred The Halls* Pick & Tune cards, Moment Bookmarks, 3-Bot Matrix & fresh-eyes QA), **[`pixel-agents`](https://github.com/pixel-agents-hq/pixel-agents)** / **[`claw-empire`](https://github.com/GreenSheep01201/claw-empire)** / **[`claude-office`](https://github.com/paulrobello/claude-office)** / **[`bulletproof-sh.ctrl`](https://marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl)** (live pixel-art agent office engines), plus open-source patterns from **[`satura-space`](https://github.com/saturadev/satura-space)**, **[`playtest-lab`](https://github.com/miandbits/playtest-lab)**, **[`draum`](https://github.com/prometheion/draum)**, **[`ludo-npc-ai`](https://github.com/koronto11/ludo-npc-ai)**, **[`Juicee`](https://github.com/Kelpekk/Juicee)**, **[`xikhar/pixelcore`](https://github.com/xikhar/pixelcore)**, **[`theisegoria`](https://github.com/theisegoria/game-development-studio)**, **[`GATalk`](https://github.com/WrayMark/GATalk)**, **[`glitchless`](https://github.com/glitchless-gg/glitchless)**, and **[`ohmygame`](https://github.com/WhiteTowerAI/ohmygame)**. Independent open-source MIT playbook — not affiliated.
