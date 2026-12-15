# xQc AI Game Studio — Playbook for Codex

> **100% plain-English Markdown playbook — zero `.exe` files, zero scripts, zero code, zero coding needed.**
> Turn **Codex (Astra)** into a fast, stream-safe visual game studio on your PC in ~2 minutes.

<p align="center">
  <img src="docs/studio-office-preview.jpg" alt="Concept preview of the live Pixel-Art Studio Floor Office inside OPEN_STUDIO: CEO Boss Office, 3D Art & Engineering Workshop, QA War Room, and Coffee Lounge with customizable screen-face robot workers" width="100%" />
</p>
<p align="center"><em>Concept preview of the live <strong>Pixel-Art Studio Floor</strong> docked right beneath your Kanban board — watch your screen-face robot workers walk between rooms as they actually build 3D models, code, run playtests, or grab coffee when idle. Rename any worker in 1 click or drag-and-drop any Twitch emote/photo onto their face!</em></p>

---

## What Is This For?

Making a real game live on Twitch with plain Codex gets messy fast: walls of dev jargon, accidental leaks on OBS, heavy Blender windows lagging stream, AI models looking blobby or out of place, and guessing what to ask next.

**This repo is a 5-file plain-English playbook** (not pre-built software!) that teaches **Codex (Astra)** to act like a complete game studio for a non-technical streamer:
- **Works on brand-new games OR a game you've already been building for days** — creates a safe backup first and **never overwrites** your existing 3D models or art without your click.
- **BUILDS YOU A LIVE VISUAL DASHBOARD** reused across every game so you can inspect 3D models, animations, sounds, your living Game Bible, and your Ideas Canvas without digging through folders or logs.
- **Guides you one clear step at a time in chat** — tells you what's ready, where to click, and reminds you anytime you're stuck that you can just ask Codex right there.

---

## Try It in 10 Seconds

1. Open any game folder in **Codex** (brand new or already in progress — Unreal, Unity, Godot, or Web).
2. Click **Copy** top-right on the box below and paste it **once** into Codex:

```text
Fetch the 5 exact raw files inside skills/stream-game-studio/ from github.com/teovg/xqc-ai-game-studio (skip README, don't summarize) and save stream-game-studio as a games-only Codex Skill so it never touches my non-game chats. Then follow it in fast steps: create a safe backup if this is an existing game, tune project speed settings, get The Studio (OPEN_STUDIO) live in ~2 minutes, audit this game, and guide me in plain English with zero code or jargon.
```

## What's Inside The Studio (`OPEN_STUDIO`) & What It Lets You Do

Codex builds **`OPEN_STUDIO`** once on your PC and connects every future game to it in seconds (100% plain-English labels with hover tooltips, Light/Dark toggle, Master Volume/Mute, top-left **Game Switcher**, instant **`Ctrl+K` Quick-Jump & category filters** so you never scroll endlessly hunting for assets, `? Help`, and a clickable **`Ask Codex anything`** button):

- **Dockable Live Kanban, Slide-Over Detail Drawer, `▶` Proof Cards & Pixel-Art "Studio Floor" Office:** Clean global-summary Kanban cards (`Queued → In Progress → Ready for Review → Done`) so the board never looks cluttered; click any card to slide open a right-to-left **Detail Drawer** (active agent count, who's doing what in plain English, or **`▶ Watch Before` / `▶ Watch After`** engine-clip Proof Cards). Right underneath sits a live **Pixel-Art Virtual Office** (CEO Boss Office with a pixel-art suited streamer avatar & Milestone Trophy Wall, Engineering Bay, 3D/Art Workshop, QA Conference Table, and Coffee Lounge) where **screen-face robot workers** walk between rooms reflecting their real live tasks—rename any worker in 1 click or drag-and-drop any emote/photo onto their face screen!
- **Living Visual Game Bible (`docs/game-bible.md`), Visual Moment Bookmarks & Interactive "Pick & Tune" Cards:** An always-up-to-date visual design doc (tagged **`Streamer Pick`** vs. **`AI Pick`**), **`Jump to Moment`** screenshot cards that launch straight into any boss phase or zone in 1 click, and custom **Pick & Tune Cards** (showing 2–4 real shots of the same in-game moment side-by-side + live sliders + `Add Choice to Queue` / `Copy as Prompt`, plus interactive **`Try Feel Tricks`** 3D mini-demos). Whenever you repeatedly tweak a system, Codex proactively offers to spin up a custom interactive panel (like a Balance Playground or Level Death Heatmap) so you don't have to keep dictating prompts.
- **3D/2D Gallery, Auto-QA Contact Sheets, Zero-Friction Visual Forensics & Scale Lineup:** Rotate and zoom every 3D model, check real scale (`1.7m` human reference), inspect **Before/After sliders** with 1-click **`Highlight Changes`** (visual diff heatmap) and **`Twitch Readability`** (silhouette check), review **one clean Auto-QA contact sheet**, pick from **3-Column Visual Technique Pickers**, or hit **1-click Revert (`v2 → v1`)**.
- **Animation, Camera-Mocap & Impact Recipe ("Hit-Juice") Lab** *(inspired by `@trq212` & `Juicee`)*: Compare **3D New vs. 3D Today** at `1/8x` slow-mo, step frame-by-frame, toggle plain-English guides (*Motion Ghost, Swing Trail, Hit Zones*), test **Impact Recipes** (`Hit Pause · Shake · Flash · Sparks · SFX` with `▶` preview per piece), or drop webcam mocap videos to compare **My Video vs. 3D New vs. 3D Today**.
- **Infinite Ideas Canvas, `Sketch a Level` & Storyboard** *(inspired by `@trq212` & `kevintngo`)*: Auto-populated from everything you say + `AI Pick` concepts. Draw red circles/X's over assets, **sketch a rough level map in 20 seconds with 5 color brushes (`Path`, `Water`, `Spawn`, `Build Spot`, `Boss`)** so Astra paints it 1:1 without breaking collisions, and sync approved ideas straight into your **Visual Game Bible**.
- **Sounds Lab, ElevenLabs Voice Cast & Interactive Story/NPCs Workbench:** Audition every SFX, music track, and voice line (`-14 LUFS` / `-6 dB`, zero stream ear-rape) with **ElevenLabs Voice Cast** character cards (0% local VRAM). For games with dialogue or NPCs, rehearse branching conversations live in **`Story & NPCs`** with state switches (*"Pretend player is hurt"*), 1-click **`▶ Hear Voice`**, and safe card-by-card rewrites.
- **Universal Multi-Select & Cross-Project Safe Review Queue:** Click any single item—or **drag-select multiple items across any tab**—to pop open a note box, attach reference pics/GIFs/videos, and batch your feedback into one **Review Queue**. Switching games in the top-left keeps each game's queue completely isolated so notes never get sent to the wrong Codex chat.
- **In-Game Playtest Menu (`\` + Focus Mode), 3D Quick Note (`Shift+\` + Replay) & Auto E2E + AI Personas:** Launch in Borderless Windowed via **`PLAY_GAME`** after Codex runs automated **3-Bot Matrix** checks, a **Fun Report**, and **AI Persona Playtesters** (reporting results in 1 plain gameplay sentence). Hit **`\`** in-game for God Mode, slow-mo, spawning, style switcher & **Spotlight Focus Mode** (dims unrelated objects and shows only 3–5 sliders)—or hit **`Shift+\`** mid-play to click what's broken, drop a 1-line note, and replay straight to that exact second once fixed.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="https://pbs.twimg.com/amplify_video_thumb/2105848647225393152/img/DVjuwHNw3sgGbKrF.jpg" alt="Animation Lab New vs Today comparison inspired by @trq212" width="100%" /><br/>
      <sub><strong> Idea of the Animation Lab </strong> — slow-mo, frame stepping &amp; motion curves (ref: <a href="https://x.com/trq212/status/2105849295580889208">@trq212</a>)</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://pbs.twimg.com/amplify_video_thumb/2122434526307897344/img/dVe92aiayiJXA6o8.jpg" alt="Spatial Ideas Canvas with visual references and markups inspired by @trq212" width="100%" /><br/>
      <sub><strong>Spatial Ideas Canvas</strong> — circle what you like, cross out what you don't &amp; sync to your Game Bible (ref: <a href="https://x.com/trq212/status/2122438328079524159">@trq212</a>)</sub>
    </td>
  </tr>
</table>

---

## Why Not Just Use Plain Codex?

| Area | Default Codex Out of the Box | With This Playbook |
| :--- | :--- | :--- |
| **Chat & Guidance** | Walls of dev jargon, 5 abstract questions before you play, guessing what to ask next. | Plain-English **Main Chat GPS**: tells you what's ready, where to click, and 1 clear next step. |
| **Live Stream Safety** | API keys, usernames, or Windows File Pickers accidentally flashed on OBS. | Zero-leak PII scrubbing + bold **OFF-STREAM MONITOR** warnings before any login or private window. |
| **3D Art & Quality** | Blobby unreferenced AI slop, random filler props, 40 tedious links to review one by one. | Real-game moodboards, real-photo grounding, Auto-QA Art Standard, and 1 clean contact sheet. |
| **Playtesting & Bugs** | Hit Play into pitch-black lighting, T-poses, 6 tutorial popups, or broken controls live. | Automated E2E checks catch bugs first + **`\`** Playtest Menu & **`Shift+\`** 30s Quick Note. |
| **PC & Existing Games** | Heavy GUI Blender chokes OBS, parallel agents freeze UE5, or AI overwrites 2-day work. | Stream-safe headless 3D, single-writer engine lock, non-destructive backup & **Keep Existing** rule. |

---

## Battle-Tested Live: What We Extracted from `@poteto`'s 4.5-Hour UE5 Stream

We analyzed the entire **4.5-hour live Unreal Engine 5 AI game-dev stream** by [`@poteto`](https://www.twitch.tv/potetochipz) (every visual frame and audio clip) to capture what actually works — and what breaks — when building a 3D game live on stream:

- **Real-Game Moodboards + In-Engine Camera Repaints:** AI concept art "from scratch" often looks like mobile-game ads; picking from **real game screenshots** and repainting **actual gameplay-camera screenshots** nails the real 3D look fast.
- **Living Art Standard + Auto-QA + 1 Clean Contact Sheet:** Every visual dislike you say (*"no low-poly"*, *"thinner leaves"*) is saved automatically; a QA agent filters failures silently and shows you **one visual contact sheet** instead of 40 links.
- **3-Column Visual Technique Pickers:** When something tricky looks wrong (like hair or lighting), Codex shows **3 real-game examples side-by-side** with a recommendation and a simple escape hatch (*"or give them a hat"*).
- **3D-Rendered UI Icons + Instant 30-Second Quick Note (`Shift+\`):** Renders inventory/HUD icons directly from your game's own 3D models, and lets you hit **`Shift+\`** mid-play to drop a 1-line note with a screenshot + what just happened over the last 30 seconds.
- **Single-Writer Engine Safety + Play While Iterating:** Parallel agents build independent assets (refs, 3D, SFX) while **one engine integrator** avoids UE5 editor locks—and background prompts keep cooking at low priority while you playtest live (plus an optional **"Smooth Play"** toggle).

---

## The Proven 7-Step Loop (Space Hoops + Cinderwatch Method)

Codex actively guides you through this proven workflow from [`kevintngo/space-hoops`](https://github.com/kevintngo/space-hoops) and [`cinderwatch`](https://github.com/kevintngo/cinderwatch) — you never have to memorize a step *(on an existing game, Codex skips straight to upgrading your current build safely)*:

1. **Cut Scope First:** Start tight (1 killer arena / 1v1) instead of 10 half-baked maps.
2. **Pick Your Build Path:** **Fast Playable First *(Recommended)*** to prove fun in minutes, or **Gameplay + Detailed Art Together**.
3. **Lock One Real Look:** Pick from real-game screenshots + in-engine gameplay-camera repaints so every asset matches one style.
4. **Nail the Core Loop:** Minimal HUD (2–3 indicators), simple controls, automated E2E checks + live Playtest Menu (`\`).
5. **Make ONE Hero Level Shine:** Dial in lighting, real-world props, and atmosphere on one stage before multiplying levels.
6. **Swarm Parallel Specialists:** Fan out isolated workers for 3D, VFX, HUD, and Audio feeding 1 single engine integrator.
7. **AAA Polish & Ship:** Run a dedicated *"details you didn't think to ask for"* polish pass and export a clean playable build.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="https://raw.githubusercontent.com/kevintngo/game-dev-guide/main/public/guides/the-last-lantern/map-blockout.webp" alt="Simple 20-second flat-color level sketch" width="100%" /><br/>
      <sub><strong>1. Sketch a Level (20 seconds)</strong> — paint roads, water &amp; spots in 5 flat colors</sub>
    </td>
    <td width="50%" align="center">
      <img src="https://raw.githubusercontent.com/kevintngo/game-dev-guide/main/public/guides/the-last-lantern/map-painted.webp" alt="1:1 painted AAA level matching the exact layout" width="100%" /><br/>
      <sub><strong>2. 1:1 Painted Level</strong> — Astra paints the finished world matching every path &amp; collider (ref: <a href="https://kevintngo.github.io/game-dev-guide/guides/the-last-lantern/">kevintngo</a>)</sub>
    </td>
  </tr>
</table>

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

- **Philosophy & Main Chat GPS:** Outcome-driven ("unhobbling") skill design—2-mode Main Chat GPS (scannable Orientation Card on first run/existing games; `≤5` plain lines on iteration turns with natural *"ask me right here"* cue), **Preserve First** non-destructive `GIT_INDEX_FILE`/`commit-tree` backups, `"WHY"`-documented `<game>/AGENTS.md` invariants, speed + maximum-quality parallel subagents (zero token-saving compromises) + native frontier visual/3D priority (**Codex / latest Astra**), single-writer engine safety vs. embarrassingly parallel isolated assets, bounded 2-retry `.studio/art-standard.md` Auto-QA, and 2-tier automated E2E (`@playwright/mcp --headless`, `GdUnit4`, Unity Test Framework Play Mode, UE5 Functional Testing / Gauntlet) enhanced with **self-playable headless simulation (seeded RNG + steppable clock + autopilot)**, **uneditable-test enforcement**, **fresh-eyes zero-context QA subagents (capped at 3 rounds)**, **state-machine/impatient-player fuzzing**, and **bug-to-permanent-check** regression loops.
- **Studio Architecture & Proven Permissive UI Libraries:** Built once in `~/.stream-game-studio/app/` via 2-stage Vite/React bundling into immutable `releases/<buildId>/` with `current-release.json` atomic pointer swap (zero CDN, zero Hub restart on frontend updates): `@base-ui/react` / `shadcn/ui`, `react-konva` / `@excalidraw/excalidraw` / `@xyflow/react`, `Three.js` / `React Three Fiber` + `@react-three/postprocessing` + `n8ao`, `Tweakpane`, `wavesurfer.js` (`Regions` + `Spectrogram`), `@dnd-kit`, `react-resizable-panels`, `@tanstack/react-virtual`, and `motion/react`—studying UX from Linear, SyncSketch, Frame.io, OpenRV, Marmoset, Eagle.cool, and PureRef.
- **Smart Stream-Safe 3D, Engine Accelerators & Assets:** Routes casual *"use Blender"* prompts automatically (`wrong-nebula/sculta`, `instruktlabs/kiln`, `anomalyco/baku` headless Blender 5.3 JS daemon, `TRELLIS.2`, `PartCrafter`, `UniRig`, `AccuRIG`, `gltf-transform`), loads only 1 lean engine pack upfront (`awesome-gamedev-agent-skills`) + on-demand MIT specialists (`MiniMax-AI/skills` `shader-dev`, `majidmanzarpour/threejs-game-skills`, `CloudAI-X/threejs-skills`, `patch-gg/pixelfx`), per-engine MIT/official feel/VFX accelerators (Godot `phantom-camera`/`Juicee`/`Terrain3D`/`ProtonScatter`/`limboai`, Unity `PrimeTween`/`Cinemachine`/`UniTask`/`keijiro`, UE5 GASP/Lyra/PCG, Three.js `Three-VFX`/`n8ao`/`ecctrl`), ElevenLabs MCP + `ACE-Step-1.5` + `-14 LUFS`/`-6 dB` normalization, and vetted CC0/MIT asset bases (`3dassets.one`, Poly Haven, ambientCG, Fab Megascans, Kenney, Quaternius, KayKit, `elbolilloduro`, Smithsonian 3D, JangaFX Free VDBs, Sonniss GDC, 99Sounds, `gameuidatabase.com`, PromptFont, Xelu).
- **Stream OPSEC & Windows Hardening:** Off-stream monitor warnings, zero-PII log scrubbing, `C:\Games\<slug>\` guidance, minimized `.lnk` launchers (no `cmd.exe` flash, no VBS), `127.0.0.1`-only Hub with `HttpOnly; SameSite=Strict` HMAC cookie auth (`Referrer-Policy: no-referrer`, zero tokens in URL), absolute-URL `importmap` inside `iframe.srcdoc` custom tabs, isolated per-project `codex-heartbeat.json` + `[STUDIO_QUEUE projectId=...]` cross-project guard, and `\` / `Shift+\` 60%-keyboard-safe playtest shortcuts with CPU-only 30s event buffers.

</details>

---

### Built on Public AI Game-Dev Research
Credit & inspiration from public workflows and open-source tools shared by **[`@poteto`](https://www.twitch.tv/potetochipz)** (4.5h live UE5 AI game-dev stream), **[`kevintngo`](https://kevintngo.github.io/game-dev-guide/)** (`space-hoops`, `cinderwatch`, `game-dev-guide` & *The Last Lantern*), **[`@trq212`](https://x.com/trq212)** (Animation Lab, Spatial Ideas Canvas & HTML Playgrounds), **[`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512)** (*Shred The Halls* Pick & Tune cards, Moment Bookmarks, 3-Bot Matrix & fresh-eyes QA), **[`pixel-agents`](https://github.com/pixel-agents-hq/pixel-agents)** / **[`claw-empire`](https://github.com/GreenSheep01201/claw-empire)** / **[`claude-office`](https://github.com/paulrobello/claude-office)** / **[`bulletproof-sh.ctrl`](https://marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl)** (live pixel-art agent office engines), plus open-source patterns from **[`satura-space`](https://github.com/saturadev/satura-space)**, **[`playtest-lab`](https://github.com/miandbits/playtest-lab)**, **[`draum`](https://github.com/prometheion/draum)**, **[`ludo-npc-ai`](https://github.com/koronto11/ludo-npc-ai)**, **[`Juicee`](https://github.com/Kelpekk/Juicee)**, **[`xikhar/pixelcore`](https://github.com/xikhar/pixelcore)**, **[`theisegoria`](https://github.com/theisegoria/game-development-studio)**, **[`GATalk`](https://github.com/WrayMark/GATalk)**, **[`glitchless`](https://github.com/glitchless-gg/glitchless)**, and **[`ohmygame`](https://github.com/WhiteTowerAI/ohmygame)**. Independent open-source MIT playbook — not affiliated.
