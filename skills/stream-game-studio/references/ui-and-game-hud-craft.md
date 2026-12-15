# UI & UX Craft — Studio, Canvas, Storyboard & In-Game Interfaces

Apply **Part A** to every visual web tool (**The Studio, Dockable Kanban, Animation Lab, Spatial Canvas, Storyboard, Gallery, Sound Lab**) so it looks like a crisp Linear/Figma-grade product on stream instead of generic AI slop. Apply **Part B** to the game's own HUD, menus, and **1-Key Playtest Menu**.

**Pacing rule:** Ship a clean, legible Studio Shell V1 fast first; let parallel subagents + lead QA refine visual polish cleanly.

---

## Part A — Crafting The Studio, Canvas, Storyboard & Web Tools

### 0. Don't Reinvent the Wheel — Research Best-in-Class Products & Reuse Proven Component Libraries!
Before building or expanding any Studio view, **actively research real best-in-class products AND open-source component libraries** (search beyond the starting table below for newer/better tools!) so The Studio steals proven ergonomics and reuses battle-tested UI primitives instead of hand-coding clunky custom widgets from scratch:

| Studio Area | Real Products to Study & Adapt UX Ideas From | Permissive Open-Source Libraries (MIT/Apache/BSD — Bundle Locally, Zero CDN!) |
| :--- | :--- | :--- |
| **Core Controls, Modals, Drawers & Split Layout** | **Linear** (dockable split-view, tactile cards, uncluttered badges, `Ctrl+K` speed), **Figma** (crisp floating inspectors) | **`@base-ui/react`** *(default headless primitive layer of **`shadcn/ui`**, alongside **Radix UI** / **React Aria** / **Ark UI**)* + **Tailwind CSS** + **`cmdk`** + **`react-resizable-panels`** + **`@tanstack/react-virtual`** (60 FPS 100+ items) + **`motion/react`** + **`Lucide` / `Phosphor`** |
| **Spatial Ideas Canvas & Storyboard** | **tldraw** *(UX reference only—avoid SDK watermark/license!)*, **FigJam**, **PureRef**, **Milanote** (frictionless image drop, freehand circles/arrows, minimap, zero menu bloat) | **`react-konva` (`Konva`, MIT)** *(best for Spatial Canvas + red freehand markup + marquee select)*, **`@excalidraw/excalidraw` (MIT)**, or **`@xyflow/react` (React Flow, MIT)** |
| **Animation & Frame-Accurate Review** | **SyncSketch** (grease-pencil draw-overs, onion-skin ghosting, camera-locked 3D notes), **Frame.io** (effortless range comments, `v1/v2` side-by-side), **OpenRV** (ASWF Apache-2.0 VFX wipe/frame-step) | **`Three.js` / `React Three Fiber` (`@react-three/fiber` + `@react-three/drei`)** + **`Tweakpane` (MIT)** (compact look-dev/curve inspector) + **`react-compare-slider`** |
| **3D Asset, Gallery & Scale Inspection** | **Marmoset Viewer**, **Sketchfab / Fab 3D** (minimal HUD, 1-click clay/wireframe/lighting toggles, 3D hotspot pins), **Eagle.cool** (color-palette filter + hover-scrub gallery) | **`@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing` + `n8ao` (CC0 AO)** *(Marmoset-grade look-dev!)* or **`@google/model-viewer`** |
| **Dockable Kanban & Production Tracking** | **Linear** (fast keyboard/click review without leaving the board), **Kitsu** (shot/asset review status flow) | **`@dnd-kit/core` + `@dnd-kit/sortable`** (or **`@atlaskit/pragmatic-drag-and-drop`**) + **`react-resizable-panels`** |
| **Sounds Lab (SFX & Music)** | **Soundly**, modern DAW waveform cards (instant play/scrub, region markers, A/B take compare) | **`wavesurfer.js` (BSD-3)** with **`Regions`** & **`Spectrogram`** plugins |

*(Build once in `~/.stream-game-studio/app/` with 2-stage Vite/React bundling into `releases/<buildId>/` so runtime uses ZERO external CDNs; fall back to clean zero-build vendored ESM only if Node is unavailable.)*

### 1. Visual Direction, Plain-English Clarity & Tactile Hierarchy (Anti-Slop)
- **Open directly into the workspace (5-second rule)**: never push the live Studio, Kanban, or Canvas below a marketing hero banner or fake KPI strip. Every view answers the single question the streamer opened that tab for.
- **Plain-English Creator UI (ZERO Dev/3D Jargon)**: write every tab name, button, toggle, and overlay in everyday creator English (e.g., *Normal Look*, *Motion Ghost*, *Swing Trail*, *Hit Zones*—never raw `Wireframe`, `Onion`, `Normals`, or `GLB` jargon without a friendly label) and pair every control with a 1-sentence **hover tooltip** + accessible **Help & Shortcuts (`?`)** guide.
- **Ban generic AI defaults**: no dark-slate + neon-purple/acid-green glow clichés, no uniform rounded cards inside nested card cages, no fake pulsing `"LIVE"` dots, and no decorative non-interactive pills cluttering headings.
- **Tactile surfaces & Unified `src/theme.css` (Zero Clashing Subagent Tabs + Zero Empty Skeletons)**:
  - Define ONE shared **`src/theme.css`** imported by every tab (Dark baseline: `#0c0f16` ground, `#141926` raised panel, `1px solid rgba(255,255,255,0.09)` border, `#38bdf8` crisp single accent; Light baseline: `#f8fafc` ground, `#ffffff` raised white panel, subtle crisp border + tight drop shadow; set `color-scheme: dark` and explicit `<select>`/`<option>` colors so Windows dark mode never renders unreadable white dropdowns).
  - **Keep top bar uncluttered (max 5–6 visible controls)** and **never show blank skeleton tabs**—populate Shell V1 immediately from real scanned project files (`Existing (Keep)` assets, initial Audit cards, live Game Bible summary) so The Studio looks alive in minute 2.
- **One primary action per surface & unmistakable click affordance**: make clickable Kanban cards, selectable Canvas items, and buttons unmistakably interactive on hover. Destructive actions are never the primary CTA; confirmation dialogs name the exact item and consequence (*"Delete take v2?"* → `"Delete take"` / `"Keep take"`, never vague `"OK"`/`"Cancel"`).
- **Stream-legible typography (Twitch 720p/1080p)**: max **2 font families**; use `tabular-nums` on frame counters, timers, and ratings so numbers never jitter; keep critical labels `>= 13px` and weight `>= 400` so they stay sharp under stream compression.
- **Neutrals carry structure; color carries meaning**: reserve hue for semantic status (Up to date / Updating / Outdated, active tab, primary CTA) and **always pair color with text or an icon**, never color alone.

### 2. Effortless Interactive UX & 60 FPS Performance
- **Design every state explicitly**: clear empty state with 1 next action, 1-click *"Clear filter"*, real step-named progress on slow jobs (never infinite spinners), plain-English errors with *Retry*, and `—` for missing values (never fake `0`).
- **Zero-friction feedback & non-spammy alerts**: visible labels above inputs, `Cmd/Ctrl+Enter` to submit notes, optimistic UI + Undo toast for reversible deletes/archives, URL-synced active tab/filters, **never lose typed drafts or scroll position** during live SSE/WS updates, and show contextual completion notifications **only when the streamer isn't already viewing the Kanban**.
- **60 FPS media, drags & restrained motion**:
  - Use `<video autoplay muted loop playsinline>` with explicit `aspect-ratio` instead of heavy GIFs so layouts never jump.
  - **Drags (Canvas / Kanban / Marquee Select / Timeline)**: **never mutate inherited CSS variables on a parent during drags**; update `element.style.transform` directly.
  - Keep transitions fast and restrained on `transform`/`opacity` only (**never `transition: all`**), and honor `prefers-reduced-motion`.

---

## Part B — In-Game UI, HUDs, Menus & 1-Key Playtest Menu (Research-First!)
Do **not** blindly force web-dashboard styling onto a game's HUD or menus:
1. **Research genre & visual references first**: before designing a HUD, main menu, inventory, dialogue box, or shop, study acclaimed reference games in **that specific genre and locked Art Style** (using **`gameuidatabase.com`** & **`interfaceingame.com`** for palette tokens, diegetic vs. screen-edge placement, typography, icon language, and readability patterns; use **PromptFont (SIL OFL)** / **Xelu (CC0)** for crisp controller/keyboard glyphs, and optional **`GSAP`** for reactive Web game HUDs—never in Part A Studio visual builders—or **`Rive`** noting Rive Free adds a watermark unless paid).
2. **Anti-UI-Slop & 3D-Rendered Icons**:
   - **Minimal Starter HUD**: on the first playable slice, cap on-screen HUD to **2–3 essential indicators** (e.g., HP, compact objective/timer, short inventory)—never bury the viewport under 6 text panels or modal tutorial walls.
   - **3D-Rendered UI Icons (`128 px` legibility strip)**: for 3D games, render inventory/weapon/item icons directly from the game's own 3D models onto a contact sheet with a **`128 px` actual-size strip** at the bottom so HUD icons match the 3D world and stay sharp at real size.
3. **Apply universal game-UI fundamentals**: split-second combat/gameplay readability under Twitch compression, `tabular-nums` for HP/ammo/scores/timers, clear controller + mouse navigation, restrained motion that preserves gameplay clarity, and zero engine-default gray widgets.
4. **Mandatory visual verification gate (both Studio and Game UI)**: before showing any new Studio screen, Canvas view, HUD, or menu, inspect a **real rendered screenshot** (squint test for hierarchy, zero clipping/overlap, crisp contrast, clean alignment at desktop viewports). Never call UI done just because it compiled.
