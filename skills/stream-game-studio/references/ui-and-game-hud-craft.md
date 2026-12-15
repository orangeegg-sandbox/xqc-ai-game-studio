# UI & UX Craft — Studio, Canvas, Storyboard & In-Game Interfaces

Apply **Part A** to every visual web tool (**The Studio, Dockable Kanban, Animation Lab, Spatial Canvas, Storyboard, Gallery, Sound Lab**) so it looks and feels like a genuine Linear/Figma/Apple-grade desktop app on stream instead of an AI-generated dashboard. Apply **Part B** to the game's own HUD, menus, and Playtest Menu (`\`).

**Pacing rule:** Ship a clean, populated Studio Shell V1 fast first; let parallel subagents + lead QA refine visual polish cleanly using the shared `src/theme.css`.

---

## Part A — Crafting The Studio, Canvas, Storyboard & Web Tools

### 0. Don't Reinvent the Wheel — Reference Products & Permissive Component Libraries
Before building or expanding any Studio view, **study best-in-class products** (`extract-taste` in real code: extract **4–12 role-named `:root` tokens + 3–6 numeric rules** for weights, tracking, timing, and relative ratios—never vague adjectives!) and **reuse permissive open-source (`MIT/Apache/BSD`) libraries** bundled locally (search beyond this table for newer/better tools!):

| Studio Area | Real Products to Study & Adapt UX Ideas From | Permissive Open-Source Libraries (MIT/Apache/BSD — Bundle Locally, Zero CDN!) |
| :--- | :--- | :--- |
| **Core Controls, Modals, Drawers & Split Layout** | **Linear** (dockable split-view, tactile cards, uncluttered badges, `Ctrl+K` speed), **Figma** (crisp floating inspectors) | **`@base-ui/react`** *(default headless primitive layer of **`shadcn/ui`**, alongside **Radix UI** / **React Aria** / **Ark UI**)* + **Tailwind CSS** + **`cmdk`** + **`react-resizable-panels`** + **`@tanstack/react-virtual`** (60 FPS 100+ items) + **`motion/react`** + **`Lucide` / `Phosphor`** |
| **Spatial Ideas Canvas & Storyboard** | **tldraw** *(UX reference only—avoid SDK watermark/license!)*, **FigJam**, **PureRef**, **Milanote** (frictionless image drop, freehand circles/arrows, minimap, zero menu bloat) | **`react-konva` (`Konva`, MIT)** *(best for Spatial Canvas + red freehand markup + marquee select)*, **`@excalidraw/excalidraw` (MIT)**, or **`@xyflow/react` (React Flow, MIT)** |
| **Animation & Frame-Accurate Review** | **SyncSketch** (grease-pencil draw-overs, onion-skin ghosting, camera-locked 3D notes), **Frame.io** (effortless range comments, `v1/v2` side-by-side), **OpenRV** (ASWF Apache-2.0 VFX wipe/frame-step) | **`Three.js` / `React Three Fiber` (`@react-three/fiber` + `@react-three/drei`)** + **`Tweakpane` (MIT)** (compact look-dev/curve inspector) + **`react-compare-slider`** |
| **3D Asset, Gallery & Scale Inspection** | **Marmoset Viewer**, **Sketchfab / Fab 3D** (minimal HUD, 1-click clay/wireframe/lighting toggles, 3D hotspot pins), **Eagle.cool** (color-palette filter + hover-scrub gallery) | **`@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing` + `n8ao` (CC0 AO)** *(Marmoset-grade look-dev!)* or **`@google/model-viewer`** |
| **Dockable Kanban & Production Tracking** | **Linear** (fast keyboard/click review without leaving the board), **Kitsu** (shot/asset review status flow) | **`@dnd-kit/core` + `@dnd-kit/sortable`** (or **`@atlaskit/pragmatic-drag-and-drop`**) + **`react-resizable-panels`** |
| **Sounds Lab (SFX & Music)** | **Soundly**, modern DAW waveform cards (instant play/scrub, region markers, A/B take compare) | **`wavesurfer.js` (BSD-3)** with **`Regions`** & **`Spectrogram`** plugins |

*(Build once in `~/.stream-game-studio/app/` with 2-stage Vite/React bundling into `releases/<buildId>/` so runtime uses ZERO external CDNs; fall back to clean zero-build vendored ESM only if Node is unavailable.)*

### 1. Visual Direction, Tactile Hierarchy & Anti-Slop Discipline
- **Open directly into live content (5-second rule) & zero empty skeletons**: never push the workspace below a marketing banner or fake KPI row. Keep the top bar uncluttered (**max 5–6 visible controls**), and populate Shell V1 immediately from real scanned project files (`Existing (Keep)` assets, initial Audit cards, live Game Bible summary) so it looks alive in minute 2.
- **Remove before adding & ban AI cliché defaults**: cut pre-heading `.eyebrow`/`.kicker` clutter, decorative non-interactive pills, fake pulsing `"LIVE"` dots, dark-slate + neon-purple/acid-green glow clichés, and **nested card cages** (group with whitespace, `1px` dividers, or subtle surface tint instead of cards inside cards).
- **Emphasize by de-emphasizing & one primary CTA per surface**: if the main action doesn't stand out, soften competing chrome (muted inactive nav, borderless sidebar on ground) instead of cranking bold/glow everywhere. Destructive actions are never primary; confirmation dialogs name the exact object and consequence (*"Delete take v2?"* → `"Delete take"` / `"Keep take"`, never vague `"OK"`/`"Cancel"`).
- **Unified `src/theme.css` (OKLCH + overhead light + concentric radii)**:
  - Author tokens in **`oklch()`** + `color-mix(in oklch, ...)` inside ONE shared `src/theme.css` imported by every tab (Dark baseline: `#0c0f16` ground, `#141926` raised panel with `1px` subtle lighter top highlight + `0.5px–1px` outline + two-part dark drop shadow—never glow; single crisp accent `#38bdf8`; Light baseline: `#f8fafc` ground, `#ffffff` raised panel with crisp `1px` ring + tight drop; set `color-scheme: dark` and explicit `<select>`/`<option>` colors so Windows dark mode never renders white dropdowns).
  - **Concentric radii**: nested surfaces with even inset obey `outerRadius = innerRadius + padding` (never identical radius on parent and child!).
  - **Images & icons**: give thumbnails/renders a `1px` pure neutral alpha inset outline (`black/10` light, `white/10` dark), stabilize contrast behind overlaid text with a subtle scrim, match icon stroke weight (`1.5–2px`) using `currentColor` from one icon library, soften solid icon ink next to text, **optically align** (`2px` tighter padding on leading-icon side, nudge asymmetric play triangles), and never blow up `16–24px` icons to `64px+` or shrink full desktop screenshots into unreadable thumbnails.
- **Typography, proximity spacing & plain creator English**:
  - **Max 2 font families**, **strict 3-size body scale** in `rem`/`px` (`>= 13px` and weight `>= 400` so Twitch 720p/1080p stays razor sharp), `tabular-nums` on frame counters/timers/ratings (no 3rd monospace font), `text-wrap: balance` on headings, **sentence case** UI labels (avoid tracked-out `ALL CAPS` micro-labels), and **100% plain creator English** + hover tooltips (e.g., *Normal Look*, *Motion Ghost*, *Swing Trail*, *Hit Zones*—never raw dev jargon without a friendly label).
  - **Unambiguous proximity (`4px` grid)**: noticeably more space *around* a group than *within* it (`4–8px` inside controls, `12–16px` between items, `24–32px` between sections); siblings share identical height, padding, radius, and ink.
  - **Color carries meaning only**: neutrals carry structure; pair every status hue with text or an icon, never color alone.

### 2. Motion Physics, Resilient CSS & Interactive AI-Studio UX
- **Animation frequency gate & custom curves (NEVER `ease-in` or `transition: all`)**:
  - **100+/day** (`Ctrl+K` Quick-Jump, keyboard shortcuts): **`0 ms` instant — NO animation ever**.
  - **Tens/day** (row hovers, tab switches): instant or `<= 150 ms` on `opacity`/`background-color`.
  - **Occasional** (popovers `125–200 ms`, dropdowns `150–250 ms`, drawers/modals `200–350 ms`): animate `transform` and `opacity` ONLY using custom curves (`--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`, `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`).
  - **Physical polish**: NEVER animate from `scale(0)` (start at `scale(0.95)` + `opacity: 0`), set origin-aware popovers (`transform-origin: var(--transform-origin)`), open subsequent tooltips instantly (`[data-instant] { transition-duration: 0ms }`), press feedback `scale(0.96)` guarded with `:not(:disabled)`, disable transitions during Light/Dark switch so colors don't smear, skip mount animations (`initial={false}`), honor `prefers-reduced-motion`, and reserve `motion/react` for interruptible springs (CSS/WAAPI for predetermined transitions).
  - **60 FPS drags & media**: **never mutate inherited CSS variables on a parent during drags** (update `element.style.transform` directly); use `<video autoplay muted loop playsinline>` with explicit `aspect-ratio` instead of heavy GIFs.
- **Resilient modern CSS & focus safety**:
  - Use **`overflow: clip`** (never `overflow: hidden` breaking `position: sticky`), **`min-width: 0`** on flex/grid ancestors of truncated text, `overscroll-behavior: contain` on scrollable drawers/modals, `scroll-padding-block-start` on sticky scroll containers, `@media (hover: hover) and (pointer: fine)` on hover styles, `>= 24px` desktop hit targets with unified `:focus-within` wrappers, and visible `:focus-visible` outlines (never `outline: none`).
- **Explicit states, modality & human-in-the-loop AI UX**:
  - **Wait thresholds**: `< 1s` no spinner; `1–10s` layout-matched skeleton (zero CLS); `> 10s` named step progress + real counts (`3 of 8 models ready`) + visible **Stop/Cancel**.
  - **Every state designed**: helpful empty states with 1 next action, 1-click *"Clear filter"*, plain-English errors with *Retry*, and `—` for missing values (never fake `0`).
  - **Clean modality & draft safety**: visible labels above inputs, `Cmd/Ctrl+Enter` submits notes, `Esc`/`X` closes modals/drawers and returns focus to trigger, **never stack a modal on top of another modal**, optimistic UI + Undo toast for reversible deletes, URL-synced active tab/filters, **never shift controls under the cursor or wipe typed drafts/scroll position** during live SSE/WS updates, granular accept/edit/revert per asset, and contextual notifications **only when not already viewing the Kanban**.

---

## Part B — In-Game UI, HUDs, Menus & Playtest Menu (`\`) (Research-First!)
Do **not** blindly force web-dashboard styling onto a game's HUD or menus:
1. **Research genre & visual references first**: before designing a HUD, main menu, inventory, dialogue box, or shop, study acclaimed reference games in **that specific genre and locked Art Style** (using **`gameuidatabase.com`** & **`interfaceingame.com`** for palette tokens, diegetic vs. screen-edge placement, typography, icon language, and readability patterns; use **PromptFont (SIL OFL)** / **Xelu (CC0)** for crisp controller/keyboard glyphs, and optional **`GSAP`** for reactive Web game HUDs—never in Part A Studio visual builders—or **`Rive`** noting Rive Free adds a watermark unless paid).
2. **Anti-UI-Slop & 3D-Rendered Icons**:
   - **Minimal Starter HUD**: on the first playable slice, cap on-screen HUD to **2–3 essential indicators** (e.g., HP, compact objective/timer, short inventory)—never bury the viewport under 6 text panels or modal tutorial walls.
   - **3D-Rendered UI Icons (`128 px` legibility strip)**: for 3D games, render inventory/weapon/item icons directly from the game's own 3D models onto a contact sheet with a **`128 px` actual-size strip** at the bottom so HUD icons match the 3D world and stay sharp at real size.
3. **Apply universal game-UI fundamentals**: split-second combat/gameplay readability under Twitch compression, `tabular-nums` for HP/ammo/scores/timers, clear controller + mouse navigation, restrained motion that preserves gameplay clarity, and zero engine-default gray widgets.
4. **Mandatory evidence-based visual review gate (both Studio and Game UI)**: before marking any new Studio view, Canvas layout, HUD, or menu done, inspect **real rendered screenshots** (headless Playwright for Studio/Web; rendered engine capture for native games) in dependency order—**`Accessibility → Layout → Plain Copy → Typography → Color/Contrast → Surfaces/Polish → Motion`**—checking Light + Dark themes, squint-test hierarchy, zero clipping/overlap, crisp contrast, and clean alignment. Never call UI done just because it compiled.
