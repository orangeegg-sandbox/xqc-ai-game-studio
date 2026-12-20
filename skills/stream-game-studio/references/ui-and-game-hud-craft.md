# UI & UX Craft — Studio, Canvas, Storyboard & In-Game Interfaces

Apply **Part A** to every visual web tool (**The Studio, Dockable Kanban, Animation Lab, Spatial Canvas, Storyboard, Gallery, Sounds Lab, Visual Game Bible**) so it looks and feels like a genuine Linear/Figma/Apple-grade desktop product on stream instead of an AI-generated dashboard. Apply **Part B** to the game's own HUD, menus, and Playtest Menu (`\`).

**Pacing rule:** Ship a clean, populated Studio Shell V1 fast first; let parallel subagents + lead QA refine visual polish cleanly using the shared `src/theme.css`.

---

## Part A — Full UI & UX Craft Playbook for The Studio (`OPEN_STUDIO`)

### 0. Non-Negotiable Floor (Always Apply)
- **Reuse before inventing**: compose from shared semantic tokens (`src/theme.css`), real component primitives, and spacing scales ("choose, don't invent").
- **Remove before adding**: cut decorative borders, pre-heading eyebrows, repeated titles, and redundant wrappers.
- **One primary action per surface**: destructive actions are never the primary CTA.
- **Plain creator English & radical low-text simplicity**: active verbs, zero dev jargon/telemetry (`Lab b*`, `tris`, `GPU ms`, `Retopo`, `"Twitch 720p"` buttons—keep all technical/readability checks silent under the hood!), same verb from trigger to confirmation; keep views airy and visual-first (hide edit/prompt panels until an item is clicked; max 1–2 badges per card); missing values render as `—`, never `0`.
- **Accessibility & motion safety**: visible keyboard focus (`:focus-visible`), hover gated to `@media (hover: hover) and (pointer: fine)`, motion gated behind `prefers-reduced-motion`, never rely on color or motion alone.
- **Evidence over claims**: distinguish *read*, *applied*, and *visually verified*; never treat compiling or static code inspection as visual verification.

### 1. Don't Reinvent the Wheel — Reference Products, Libraries & Design-System Catalog
Before building or expanding any Studio view, **study best-in-class products** (`extract-taste` in real code: extract **4–12 role-named `:root` tokens + 3–6 numeric rules** for weights, tracking, timing, and relative ratios like `"sidebar ≈ 280px"`—never vague adjectives!) and **reuse permissive open-source (`MIT/Apache/BSD`) libraries** bundled locally (search beyond this table for newer/better tools!):

| Studio Area | Real Products to Study & Adapt UX Ideas From | Permissive Open-Source Libraries (MIT/Apache/BSD — Bundle Locally, Zero CDN!) |
| :--- | :--- | :--- |
| **Core Primitives, Modals, Drawers & State** | **Linear** (dockable split-view, tactile cards, `Ctrl+K` speed), **Figma** (crisp floating inspectors), **Twenty UI** / **Meta Astryx** (`@astryxdesign/core`) | **`@base-ui/react`** *(default headless primitive layer of **`shadcn/ui`**, alongside **Radix UI** / **React Aria** / **Ark UI**)* + **Tailwind CSS** + **`cmdk`** (`Ctrl+K`) + **`Sonner`** (toasts) + **`zustand`** (shared tab state) + **`react-resizable-panels`** + **`@tanstack/react-virtual`** (60 FPS 100+ items) + **`@fontsource/*`** (local self-hosted fonts, zero CDN!) + **`clsx`/`cva`** + **`Origin UI` / `Motion Primitives`** + **`Lucide`/`Phosphor`** |
| **Spatial Ideas Canvas & Storyboard** | **tldraw** *(UX reference only—avoid SDK watermark/license!)*, **FigJam**, **PureRef**, **Milanote** (frictionless image drop, freehand circles/arrows, minimap, zero menu bloat) | **`react-konva` (`Konva`, MIT)** *(best for Spatial Canvas + red freehand markup + marquee select)*, **`@excalidraw/excalidraw` (MIT)**, or **`@xyflow/react` (React Flow, MIT)** |
| **Animation & Frame-Accurate Review** | **SyncSketch** (grease-pencil draw-overs, onion-skin ghosting, camera-locked 3D notes), **Frame.io** (effortless range comments, `v1/v2` side-by-side), **OpenRV** (ASWF Apache-2.0 VFX wipe/frame-step) | **`Three.js` / `React Three Fiber` (`@react-three/fiber` + `@react-three/drei`)** + **`Tweakpane` (MIT)** (compact look-dev/curve inspector) + **`react-compare-slider`** + **`NumberFlow`** (smooth counters) |
| **3D Asset, Gallery & Scale Inspection** | **Marmoset Viewer**, **Sketchfab / Fab 3D** (minimal HUD, 1-click clay/wireframe/lighting toggles, 3D hotspot pins), **Eagle.cool** (color-palette filter + hover-scrub gallery) | **`@react-three/fiber` + `@react-three/drei` + `@react-three/postprocessing` + `n8ao` (CC0 AO)** *(Marmoset-grade look-dev!)* or **`@google/model-viewer`** |
| **Dockable Kanban & Production Tracking** | **Linear** (fast keyboard/click review without leaving the board), **Kitsu** (shot/asset review status flow) | **`@dnd-kit/core` + `@dnd-kit/sortable`** (or **`@atlaskit/pragmatic-drag-and-drop`**) + **`react-resizable-panels`** |
| **Sounds Lab (SFX & Music)** | **Soundly**, modern DAW waveform cards (instant play/scrub, region markers, A/B take compare) | **`wavesurfer.js` (BSD-3)** with **`Regions`** & **`Spectrogram`** plugins |

- **Additional task-matched picks & anti-mismatches (from design-system catalog)**:
  - Use **`recharts` / `Liveline`** for Animation Lab motion-speed / telemetry graphs (never hand-coded SVGs), **`Virtuoso`** or **`@tanstack/react-virtual`** for long lists, **`Utopia` (`utopia.fyi`)** for fluid `clamp()` scales, and **`npx modern-web-guidance@latest legacy-scan .`** / **`millionco/improve-react`** (*React Doctor*) when auditing React quality.
  - **Avoid common mismatches**: no hand-rolled `<div>` dialogs/menus (use `Base UI`), no `motion` for simple hover/fade (use CSS), no deep `useState` prop-drilling (use `zustand`), no hotlinked external fonts (use `@fontsource/*`), and no nested template-literal ternaries (use `clsx`/`cva`).
- **External `DESIGN.md` & screen-flow reference catalogs** *(token-safe query: filter index first, inspect at most 2–3 matching entries, never summarize dozens or copy third-party branding)*: `github.com/VoltAgent/awesome-design-md`, `ui-skills.com/design-md` (Linear/Vercel/Clerk/Oxide), `uxuiopen.com/es/resources#design-md`, and `uizze.com/design` (real product flows).
- *(Build once in `~/.stream-game-studio/app/` with 2-stage Vite/React bundling into `releases/<buildId>/` so runtime uses ZERO external CDNs; fall back to clean zero-build vendored ESM only if Node is unavailable.)*

### 2. Visual Direction, Anti-Algorithm Discipline, Token Architecture (`src/theme.css`) & Color
- **Separate Material from Plan (`hallmark`) & Break the Default SaaS Shell**: `src/theme.css` defines **materials** (surfaces, ink, borders, radii, type)—**never** tab structure. Derive every Studio tab's layout strictly from the **single question** the streamer opens it to answer (bring back cards, tables, or sidebars only when the job truly requires them).
- **Name the default first (Anti-Algorithm rule)**: before laying out a new Studio view, identify *"the default AI layout here is X"* (e.g., generic sidebar + KPI strip + 3 equal rounded cards) and deviate for a concrete 1-sentence reason grounded in this game's workflow—never swap one cliché for its predictable opposite.
- **Open directly into the live workspace (5-second rule) & zero empty skeletons**: never push The Studio below a marketing hero banner or fake KPI strip. Keep the top bar uncluttered (**max 5–6 visible controls**), and populate Shell V1 immediately from real scanned project files (`Existing (Keep)` assets, initial Audit cards, live Game Bible summary) so it looks alive in minute 2.
- **Avoid AI cliché defaults**: no dark-slate + neon-purple/acid-green glow, no beige + terracotta generic serif, no uniform rounded card grids with identical shadows, **no thick colored left-border callout stripes (`border-l-4` on pastel backgrounds)**, no decorative `✨` sparkles on headings, no pre-heading `.eyebrow`/`.kicker` labels, no decorative non-interactive pills/chips of any shape above headings or over images, no synthetic `"LIVE"` dots, and **no nested card cages** (group with whitespace, `1px` dividers, or subtle neutral surface tint).
- **Two-layer semantic tokens in ONE shared `src/theme.css`** (imported by every tab so parallel subagents never create clashing styles):
  - **Primitives** name raw values (`--neutral-950`, `--accent-500`); components **never** reference primitives or ad-hoc hex literals directly.
  - **Semantics** name a UI job (`--bg-ground`, `--bg-surface`, `--bg-well`, `--border-subtle`, `--ink-primary`, `--ink-secondary`, `--ink-muted`, `--accent-solid`)—one token per role, single theme-switching mechanism (`.dark` class on `<html>`).
- **OKLCH color ramps & real contrast**:
  - Author ramps in **`oklch()`** (1 subtly cool-tinted neutral ramp of 8–10 shades, 1 crisp accent ramp like `#38bdf8`, and only semantic status hues kept `>= 15°` of OKLCH hue away from the accent); derive hovers/tints via `color-mix(in oklch, ...)`. When darkening warm/yellow tones, rotate hue subtly (`<= 20–30°`) so dark shades stay rich instead of muddy brown.
  - **Dark mode is NOT inverted light mode**: lower accent chroma, widen dark surface steps (`#0c0f16` ground → `#141926` raised panel → `#1a2132` elevated), and re-measure every contrast pair against the actual rendered background (`>= 4.5:1` body/controls; adjust **lightness**, not hue). Set `color-scheme: dark` on `<html>` and explicit `background-color`/`color` on `<select>`/`<option>` so Windows dark mode never renders white popups.
  - **No grey or washed-out alpha text on colored surfaces**: pick a same-hue tinted shade; for non-primary colored badges/pills, **flip contrast** (strong text `700–800` on soft tinted fill `50–100` in light mode, soft light text on subtle `15%` tinted fill in dark mode). Default gradients to `in oklab`.
  - **Non-linear spacing & sizing**: adjacent steps differ by `>= 25%` (`4/8/12/16/24/32px`) so layout choices resolve cleanly.

### 3. Tactile Hierarchy & Typography Discipline
Work top to bottom—each decision constrains the next:
1. **Hierarchy & emphasize by de-emphasizing**: name the single primary action on each surface (one primary CTA, or none). Rank below: secondary (raised neutral), utility (icon/toggle), tertiary (ghost/link). If the primary element doesn't pop, **soften competing chrome** (muted inactive nav, borderless sidebar on ground) instead of cranking up glow/bold. Destructive is never primary (reserve bold red for the confirmation step).
2. **Minimal data & labels**: show the least info answering the streamer's question. Omit redundant labels when format/context is obvious (or fold into value: `"3 takes ready"`, `"Scale 1.8m"`).
3. **Layout widths & fixed chrome**: never obey a 12-col grid blindly—give sidebars/docked Kanban a fixed ergonomic width while the 3D viewport / Canvas / Game Bible flexes. Section actions sit at the right of the title; pagination/queues sit cleanly outside cards.
4. **Component choice**: plain rows for lists/nav, card for one unit of related data, table for multi-record comparison. Prefer inline controls first; modal only for focused task/confirm; toast (`Sonner`) only for feedback not otherwise visible.
5. **Surfaces & overhead light**: simulate a single overhead light—raised elements get a subtle lighter top edge (`1px` inset top highlight, not harsh translucent white) + **two-part shadow** (larger soft directional + tighter dark ambient underneath, fading ambient as elevation rises; light mode = white + `1px` crisp ring + tight `1px` drop; dark mode = 1–2 neutral steps lighter + `0.5–1px` subtle outline + tight dark drop, never glow). Inputs sit as subtle recessed wells.
6. **Typography (Strict 3-Size Body Rule — Twitch 720p/1080p Legible)**:
   - **Max 2 font families** (1 versatile sans across weights; never add a 3rd monospace font for counts/frames/timers—use `font-variant-numeric: tabular-nums` on body font).
   - **Max 3 body font-size steps** in `rem`/`px` (never `em`; never `< 13px` / weight `< 400` above the fold). Scale `line-height` inversely (`1.1` display, `1.5–1.65` body); tighten headline tracking (`-0.02em`); align mixed font sizes on the same row by **baseline**; keep prose `45ch–75ch`; use **sentence case** for UI labels and table headers (ban tracked-out `ALL CAPS` micro-labels).
   - Rely on size + neutral ink steps (`primary / secondary / muted`) rather than bolding everything.
7. **Unambiguous proximity (`4px` grid)**: always keep visibly MORE space *around* a group than *within* it (`4–8px` inside controls, `12–16px` between items, `24–32px` between sections). Siblings must share identical height, padding, radius, text size, and ink.
8. **Color roles & worst-case data**: neutrals carry structure; hue carries meaning only (always paired with text/icon). Truncate long free text cleanly with tooltip/expand; render missing values as `—`.

### 4. Modern Declarative CSS & Resilient Layout
- **Safe clipping & sticky headers**: use **`overflow: clip`** (never `overflow: hidden` breaking `position: sticky`!). Set `scroll-padding-block-start` on scroll containers so anchor jumps never hide headings under sticky bars.
- **Intrinsic grids & parent-owned spacing**: use `grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr))` + `container-type: inline-size` + `subgrid` so sibling card headers/footers align cleanly; use `gap` on flex/grid containers (`align-self: start` on direct buttons so flex columns never stretch them).
- **Resilient text & media**: `text-wrap: balance` on headings, `text-wrap: pretty` on short captions; `overflow-wrap: break-word` on `:root`; **`min-inline-size: 0` (`min-width: 0`)** on every flex/grid ancestor of truncated text; never put padding directly on `-webkit-line-clamp` (wrap it). Give every `<img>`/`<video>` explicit `aspect-ratio` + `object-fit: cover` + placeholder surface (zero CLS) and prefer `<video autoplay muted loop playsinline>` over heavy GIFs.
- **Platform-first & focus/scroll safety**: prefer native `<dialog>`, `popover`, `<details>`, `:has()`, and `@starting-style` before custom portals (use `Base UI` for complex comboboxes/menus). Style `:focus-visible` with visible `outline` (never `outline: none`), wrap `:hover` in `@media (hover: hover) and (pointer: fine)`, and set `overscroll-behavior: contain` on scrollable drawers, modals, and menus.

### 5. Micro-Polish, Motion Physics & Quick Audit Table
- **Concentric radii**: nested surfaces with even inset obey `outerRadius = innerRadius + padding (+ border)` (never identical radius on parent and child!).
- **Optical alignment & asset respect**: give buttons `2px` tighter padding on the leading-icon side; nudge asymmetric glyphs (like play triangles); soften solid icon ink next to text; use one icon library with consistent `1.5–2px` stroke using `currentColor` (no hardcoded hex fills). Give thumbnails/photos a `1px` pure neutral alpha inset outline (`black/10` light, `white/10` dark) and stabilize contrast behind text over images with a scrim. Never blow up `16–24px` icons to `64px+` or shrink full screenshots into unreadable thumbnails.
- **Hit targets & zero dead zones**: expand desktop controls `< 24px` to `>= 24px` hit area; wrap checkboxes/radios/compound controls in unified hit targets styled with `:focus-within`; never make non-interactive chrome look clickable.
- **Animation Frequency Gate** *(the more often an action happens, the less it should move)*:
  - **100+ times/day** (`Ctrl+K` palette, keyboard shortcuts): **`0 ms` — NO animation, ever**.
  - **Tens of times/day** (row hovers, tab switches): instant or `<= 150 ms` on `opacity`/`background-color`.
  - **Occasional** (popovers/tooltips `125–200 ms`, dropdowns `150–250 ms`, modals/drawers `200–350 ms`): stay `< 300 ms` outside drawers/toasts.
  - **Rare / first-time** (onboarding, celebration): subtle delight allowed.
- **Custom curves & physical entrances (NEVER `ease-in` or `transition: all`)**:
  - `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` (entrances, exits, press feedback)
  - `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)` (on-screen movement/morphs)
  - `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)` (sheets/drawers)
  - **Never animate from `scale(0)`** (start at `scale(0.95)` + `opacity: 0`); set **origin-aware** `transform-origin: var(--transform-origin)` on popovers/dropdowns; keep initial tooltip delay then open adjacent tooltips instantly (`[data-instant] { transition-duration: 0ms }`); press feedback `scale(0.96)` guarded with `:not(:disabled)`; skip animations on first mount (`initial={false}`); **temporarily disable transitions during Light/Dark switch** so colors don't smear.
  - **60 FPS drags & compositor rules**: animate `transform` and `opacity` ONLY naming exact `transition-property` values; **never mutate inherited CSS variables on a parent during drags** (update `element.style.transform` directly); reserve `motion/react` for interruptible springs/gestures (CSS/WAAPI for predetermined transitions); honor `prefers-reduced-motion`.

| Common Polish Bug | Exact Fix |
| :--- | :--- |
| Nested parent/child with identical `border-radius` | Set `outer = inner + padding` |
| `transition: all` or `will-change: all` | List exact animated properties (`transform, opacity`) |
| `transform: scale(0)` or `ease-in` on UI enter | Use `scale(0.95); opacity: 0` + `var(--ease-out)` |
| Popover scaling from `center` | Set `transform-origin: var(--transform-origin)` |
| Animated `Ctrl+K` command palette / shortcut | Remove open/close animation (`0 ms`) |
| `active:scale-*` without `:disabled` guard | Gate with `:not(:disabled)` |
| Scrollable drawer/modal leaking page scroll | Add `overscroll-behavior: contain` |
| Hardcoded `fill="#..."` / `stroke="#..."` in UI icon | Replace with `currentColor` |

### 6. UX Fundamentals, Forms, States & AI-Feature UX Patterns
- **UI Copywriting specificity**: if a label/sentence could be pasted into any unrelated app unchanged, rewrite it with concrete facts from this game; avoid AI filler (*"seamless"*, *"elevate"*, *"reimagined"*), automatic trios, and hype questions; use active CTAs (*"Save changes"*, not *"Submit"*).
- **Forms & prompt boxes**: always-visible labels above inputs (never placeholder-only); validate on blur/submit with plain inline fix hints; never clear typed values on error; support `Cmd/Ctrl+Enter` to submit notes; guard against double-submit preserving button width; mark optional fields `(optional)`; use segmented controls/radios for 2–5 options and switches only for immediate-effect settings.
- **Wait thresholds & screen states**: design **first-time empty, filter-empty (with 1-click "Clear filter"), loading, error (plain language + Retry + safe-data reassurance), offline/disconnected, and worst-case overflow** explicitly:
  - `< 1s`: no spinner.
  - `1–10s`: layout-matched skeleton (zero CLS) or local indicator.
  - `> 10s`: named step progress + real counts (`3 of 8 models ready`) + visible **Stop / Cancel**.
- **Modality, URL state & navigation**: highlight active tab with weight/shape (not color alone); keep primary nav = places (never actions disguised as nav tabs); sync active tab/filters to URL query params; every modal/drawer closes on `Esc`/`X` and **returns focus to its trigger**; **never stack a modal on top of another modal**; use **optimistic UI + Undo toast** for reversible deletes; reserve confirmation dialogs for irreversible actions naming exact item + consequence (*"Delete take v2?"* → `"Delete take"` / `"Keep take"`).
- **Human-in-the-loop AI UX (Studio-specific)**:
  - **Structured controls over blank chat boxes**: inline transforms, clickable A/B/C cards, visual pickers, and drag-and-drop ref pics so the streamer rarely faces a blank text box.
  - **Streaming stability & granular control**: never shift interactive buttons under the streamer's cursor or wipe typed drafts/scroll position during live SSE/WS updates; allow granular accept/edit/revert per single asset (never all-or-nothing); preserve prompt/context with **Retry** on failure; fire contextual notifications **only when not already viewing the Kanban**.
- **Applied UX Psychology**: match familiar conventions (*Jakob*), highlight the likeliest pick (*Hick*), keep frequent targets large/close & destructive ones separated (*Fitts*), show side-by-side comparisons instead of forcing memory (*Recognition over Recall*), highlight ONE thing at a time (*Von Restorff*), polish errors & completions (*Peak-End*), and absorb complexity in code (*Tesler*).

### 7. Mandatory Evidence-Based Visual Review Gate (Before Calling Any UI Done!)
Inspect **real rendered screenshots** (headless `@playwright/mcp` for Studio/Web; rendered engine captures for native games) in strict dependency order:
**`Accessibility → Layout → Plain Copy → Typography → Color/Contrast → Surfaces/Polish → Motion`**
- **Two-Pass Plan & Pre-Emit `P-H-E-S-R-V` Self-Check (1–5)**: before building a view, lock 4–6 semantic tokens, 3-size type scale, layout concept, and ONE focal point; before shipping, score **P**hilosophy, **H**ierarchy (squint test), **E**xecution, **S**pecificity (*"does it still fit if you slap another app's name on it?"*), **R**estraint, and **V**ariety—if any axis scores `< 3`, revise before showing.
- Check **Light + Dark themes**, **desktop viewport + 200% zoom**, keyboard navigation, and console errors.
- **Automatic `HIGH` Blockers (MUST fix before shipping any Studio view)**:
  1. Interactive control with no accessible name or keyboard-unreachable control.
  2. Keyboard-reachable control with no visible `:focus-visible` ring.
  3. Motion ignoring `prefers-reduced-motion`.
  4. Clipped, overlapped, or horizontally overflowing controls/text.
  5. Body or control text failing `>= 4.5:1` rendered contrast (Light or Dark).
  6. State or meaning carried by color alone or motion alone.
  7. Destructive action with no distinct treatment, undo, or exact-item confirmation.
  8. Truncated content with no tooltip/expand path to read the full value.
  9. Error state with no plain recovery/retry action, or semantic color used against its meaning.
- **Prefer the cheaper fix first**: `1. Delete clutter → 2. Use platform native control → 3. Reuse existing token/primitive → 4. Fix value (gap/radius/contrast/curve) → 5. Add new wrapper/token only last`.

---

## Part B — In-Game UI, HUDs, Menus & Playtest Menu (`\`) (Research-First!)
Do **not** blindly force web-dashboard styling onto a game's HUD or menus:
1. **Research genre & visual references first + Dual Spec (`DESIGN.md` + `EXPERIENCE.md`)**: before designing a HUD, main menu, inventory, dialogue box, or shop, study acclaimed reference games in **that specific genre and locked Art Style** (using **`gameuidatabase.com`** & **`interfaceingame.com`** for palette tokens, diegetic vs. screen-edge placement, typography, icon language, and readability patterns; use **PromptFont (SIL OFL)** / **Xelu (CC0)** for crisp controller/keyboard glyphs, and optional **`GSAP`** for reactive Web game HUDs—never in Part A Studio visual builders—or **`Rive`** noting Rive Free adds a watermark unless paid). On larger games, keep two crisp peer docs (*`bmad-module-game-dev-studio`* pattern): **`DESIGN.md`** (visual identity, palette, typography, icon language) and **`EXPERIENCE.md`** (HUD behavior, input schemes, remapping, onboarding & player journeys).
2. **Anti-UI-Slop, 3D-Rendered Icons & Accessibility Floor (`gameaccessibilityguidelines.com`)**:
   - **Minimal Starter HUD**: on the first playable slice, cap on-screen HUD to **2–3 essential indicators** (e.g., HP, compact objective/timer, short inventory)—never bury the viewport under 6 text panels or modal tutorial walls.
   - **3D-Rendered UI Icons (`128 px` legibility strip)**: for 3D games, render inventory/weapon/item icons directly from the game's own 3D models onto a contact sheet with a **`128 px` actual-size strip** at the bottom so HUD icons match the 3D world and stay sharp at real size.
   - **Baseline Accessibility Floor**: never rely on color alone for loot tiers, threats, or objectives (pair silhouette + icon + sound); keep subtitles legible with background contrast scrims; support input remapping; provide steady visual cues when screen shake/motion is reduced.
3. **Apply universal game-UI fundamentals & Studio UI Previewer sync**: split-second combat/gameplay readability under Twitch 1080p/720p compression, `tabular-nums` for HP/ammo/scores/timers, clear **3D interactable affordance** (rim/outline highlight + near-cursor tooltip, never buried in a far corner), clear controller + mouse navigation, restrained motion that preserves gameplay clarity, and zero engine-default gray widgets. Export every distinct UI screen (`Title`, `HUD`, `Inventory`, `Dialogue/Notepad`, `Shop`, `Pause`, `Victory/Defeat`) + real captured gameplay backdrops with semantic **`data-ui-id` / `data-ui-label` / `data-ui-widget`** parent→child hierarchy into The Studio's **Game UI & HUD Previewer** so the streamer can pick 1 or multiple exact parent/child elements (with `Layers`, `↑ Parent / ↓ Child`, inline chat chips, `Box-Model + WCAG`, `X-Ray`, and `All matching` propagation—no red-circle drawing required!) without launching the engine!
4. **Apply the same rendered visual review gate (§7)** to every HUD, menu, and Playtest Menu screenshot before showing it to the streamer.
