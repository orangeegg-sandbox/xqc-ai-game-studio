# UI and UX craft for Studio and in-game interfaces

Part A covers the Studio workspace, including Kanban, animation review, the canvas, storyboards, gallery, audio and the game design reference. Part B covers in-game displays, menus and playtest controls.

Use existing, reviewed project components and local assets. Keep private code, drafts, screenshots, recordings and designs on the creator's machine. An external review, processing service or purchase needs the creator's explicit approval for the specific provider, material, use, cost and terms. The creator handles any such transfer or transaction manually. Keep a local alternative available.

## Contents

- [Part A. Studio interface](#part-a-studio-interface)
  - [0. Basics](#0-basics)
  - [1. Components and examples](#1-components-and-examples)
  - [2. Direction and color](#2-direction-and-color)
  - [3. Hierarchy and type](#3-hierarchy-and-type)
  - [4. CSS and layout](#4-css-and-layout)
  - [5. Polish and motion](#5-polish-and-motion)
  - [6. Interaction and feedback](#6-interaction-and-feedback)
  - [7. Review](#7-review)
- [Part B. In-game HUD, menus and playtest controls](#part-b-in-game-hud-menus-and-playtest-controls)

## Part A. Studio interface

### 0. Basics

- Use existing primitives, spacing and tokens in the project's stylesheets, such as `src/index.css` or `src/theme.css`.
- Keep the main task visible. Remove repeated titles, decorative borders and extra wrappers. Give each surface at most one primary action. Keep destructive controls separate.
- Name actions with familiar verbs that describe the result. Match the confirmation button to the action.
- Open editing panels on request. Keep cards legible with one or two meaningful status indicators. Use an em dash for missing values and reserve zero for measured values.
- Support keyboard navigation, visible focus, reduced motion and the available color themes. Pair status colors with text or icons.
- Distinguish a design recommendation, an implemented change and a visual check. A successful build alone leaves appearance unverified.

### 1. Components and examples

Start from a representative screen already in the project. Identify the roles of its surfaces, text colors, spacing, type weights and common control sizes. A few measured examples make comparisons more useful than a list of adjectives.

| Surface | Reuse locally | Interaction to verify |
| --- | --- | --- |
| Core controls | Native buttons, labeled inputs, dialogs and the existing focus treatment | Enter, Escape, tab order and return of focus |
| Lists and navigation | Existing search, filters and scroll containers | Long labels, no results and return to the previous selection |
| Canvas and storyboard | Existing scene cards, graph editor or drawing surface | Pan, zoom, selection, placement, route creation and an alternative to dragging |
| Animation review | Frame controls, pose overlays and a synchronized comparison | Step one frame, compare versions at the same time and return to normal playback |
| 3D gallery | Existing local model preview, camera and lighting | Reset the view, compare scale and inspect the worst angle |
| Kanban | Existing list and card controls | Move a card by pointer or keyboard and undo the move |
| Sound review | Local playback controls, waveform and region markers | Play, stop, loop a selection and compare takes at matched levels |

Keep fonts, icons, styles, libraries and preview media local. Reuse the project's reviewed implementation for complex widgets. Prefer a native control for a simple interaction. Use browser inspection and the project's available local checks for layout issues. For large lists, measure scrolling and keyboard focus before changing how rows render.

### 2. Direction and color

Design each tab around the creator's current question. A gallery might ask which take reads best at game size. A storyboard might ask where the player can go next. Give the preview or map most of the space. Put secondary settings close to what they affect.

- **First view.** Open on useful project content or a clear empty state with the first action. Keep the most frequent five or six controls visible. Avoid invented progress, decorative status lights and repeated card borders.
- **Tokens.** Give raw palette values names such as `--neutral-950` and `--accent-500`. Use semantic roles such as `--bg-ground`, `--bg-surface`, `--bg-well`, `--border-subtle`, `--ink-primary`, `--ink-secondary`, `--ink-muted` and `--accent-solid` inside components.
- **Contrast.** Aim for at least 4.5 to 1 for ordinary text and 3 to 1 for essential control outlines and focus indicators. Check actual foregrounds against their backgrounds in both themes, including selected and disabled states.
- **Palette.** A neutral ramp of eight to ten steps and a single accent are useful starting points. Where supported, adjust lightness and chroma in `oklch()` and derive hover tints with `color-mix()`. Check that success and warning remain distinguishable without hue.
- **Dark theme.** Rebalance the surface steps and tone down bright accents. Try `#0c0f16`, `#141926` and `#1a2132` as example surface levels. Match the native color scheme to the selected theme. Check text and backgrounds in open select menus on Windows.
- **Spacing.** Try a scale of 4, 8, 12, 16, 24 and 32 px. Keep related controls closer together than separate groups.

### 3. Hierarchy and type

1. Reserve the strongest contrast for the action or content the creator needs now. Use quieter navigation, raised neutral secondary buttons and simple links for low-priority actions.
2. Keep units with values. Examples include “3 takes ready” and “Height 1.8 m”. Use `font-variant-numeric: tabular-nums` for changing values.
3. Let the canvas, 3D view and longer written material use the available space. Keep section controls near their headings and pagination outside individual cards.
4. Use rows to scan, cards to inspect a single unit and tables to compare records. Prefer inline editing for quick changes and a focused dialog for decisions.
5. For a raised surface, try a fine top highlight, a soft directional shadow and a tighter contact shadow. Recess text inputs slightly. Check separation in both themes before adding more decoration.
6. Start with one or two typefaces and three body sizes. Check a minimum of 13 px at normal desktop scale and inspect the actual 720p and 1080p preview. Increase important labels if they lose strokes in the smaller view.
7. Try a line height near 1.1 for display type and 1.5–1.65 for body text. Keep prose around 45–75 characters per line where the script permits. Align mixed sizes on the baseline and check the scripts the game supports.
8. Match heights, padding and corner shape across sibling controls. Allow roughly 4–8 px within a control, 12–16 px between items and 24–32 px around sections.
9. Test missing values and the longest real names. Allow wrapping or a keyboard-accessible way to reveal full text.

### 4. CSS and layout

- **Sticky headers.** Keep scrolling on the intended pane. Where clipping alone is needed, `overflow: clip` avoids introducing a new scroll container. Use `scroll-padding-block-start` so focused items clear fixed headers.
- **Intrinsic grids.** A rule such as `grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr))` lets cards adapt to narrow panes. Consider `container-type: inline-size` or `subgrid` where supported. Let the parent own the gap.
- **Split panes.** Set `min-inline-size: 0` and `min-block-size: 0` on flexible children. Give long panes their own scrolling and `overscroll-behavior: contain`. Make dividers operable by keyboard and provide a reset.
- **Text.** Try `text-wrap: balance` on headings and `text-wrap: pretty` for captions. Allow long names to wrap. Put padding outside a clamped text element. Keep full names accessible when space is tight.
- **Media.** Reserve space with `aspect-ratio`. Use `object-fit: cover` for thumbnails and show the complete image when reviewing edges or composition. Give animated previews a still state and explicit playback controls.
- **Controls.** The browser's `<dialog>`, popover and `<details>` can cover common interactions. Check focus entry, containment and return. Use `:focus-visible` and limit hover effects to `@media (hover: hover) and (pointer: fine)`.

### 5. Polish and motion

Use an outer corner radius close to the inner radius plus padding and border. A slight optical correction can center asymmetric icons such as a play triangle. Use one icon family and `currentColor` for marks that follow the text. A fine inset outline can separate a thumbnail from its surroundings. Add a scrim behind text on unpredictable imagery.

Keep icons around 16–24 px where appropriate. Give desktop controls a target of at least 24 by 24 px, with more room for frequent commands and touch. Show the focus state of the whole checkbox or radio label. Keep static decoration visually distinct from a button.

| Frequency | Starting timing |
| --- | --- |
| Shortcuts and repeated actions | Immediate response |
| Hover and tab feedback | Up to 150 ms |
| Popovers and tooltips | 125–200 ms, immediate movement between adjacent tooltips |
| Menus | 150–250 ms |
| Dialogs and drawers | 200–350 ms, shorter for frequent tasks |

Animate only the properties that need to move. Prefer `transform` and `opacity` for entrances. Start a popover near `scale(0.95)` and place its origin at the trigger. For a quick entrance try `cubic-bezier(0.23, 1, 0.32, 1)`. For a drawer try `cubic-bezier(0.32, 0.72, 0, 1)`.

| Symptom | Local correction |
| --- | --- |
| Identical parent and child corners | Add inset distance to the outer radius. |
| Unrelated properties animate | List transition properties explicitly. |
| A menu grows from the center of the screen | Set its transform origin near the control that opened it. |
| Shortcuts feel delayed | Remove the transition on repeated commands. |
| Disabled buttons appear to press | Gate the pressed style with `:not(:disabled)`. |
| A drawer scrolls the page behind it | Contain overscroll and check the scroll owner. |
| Dragging lags | Update the moving element's transform and profile layout work. |
| Theme switching animates every surface | Suppress transitions during the change. |

Respect `prefers-reduced-motion`. Keep selection, progress and success visible when animation is disabled.

### 6. Interaction and feedback

- **Copy.** Use concrete labels such as “Save changes”, “Compare takes” and “Keep original”. Describe the actual result and keep error text close to the failing control.
- **Forms.** Provide persistent labels, mark optional fields and preserve typed values on error. Keep button width stable when busy and prevent duplicate submissions. Use switches for immediate toggles and radio buttons for a short list of exclusive choices.
- **States.** Distinguish a new workspace, an empty search, an unavailable local resource, a failed edit and an unsaved draft. Give each a specific recovery action. Explain which changes remain intact.
- **Waits.** Keep brief actions responsive. For longer work, preserve the layout. For a job that takes several seconds, show a real stage or item count where available and offer a clear stop control.
- **Navigation.** Mark the active section with shape or weight as well as color. Preserve selection and scroll position on return. Keep one modal at a time and return focus to its trigger on close.
- **Deletion.** Offer undo for reversible edits. For an irreversible change, name the item and consequence in the confirmation and give the user a clear way to keep it.
- **Assisted editing.** Let the creator select the relevant local material and initiate a comparison. Keep alternatives side by side with the original. Show exactly what would change and allow each proposal to be edited, accepted or discarded. Preserve the original and the user's draft on failure. A preview never authorizes an external action.

### 7. Review

Use the rendered local interface and the game's own preview or a reviewed local test fixture. Inspect accessibility, layout, copy, type, contrast, surfaces and motion in that order. Evaluate whether the main action is obvious, the layout fits the task and details remain legible.

Check keyboard navigation, both themes where supported, desktop sizing, 200% zoom, reduced motion, long content and local error messages. Address these issues before considering the screen ready.

1. A control has no accessible name or cannot be reached by keyboard.
2. Focus is invisible or hidden behind a sticky surface.
3. Motion ignores reduced-motion preferences.
4. Controls or text clip, overlap or cause unintended scrolling.
5. Ordinary text falls below the intended contrast on the rendered background.
6. Status or meaning depends on color or motion alone.
7. A destructive action lacks separation, undo or a clear confirmation.
8. Truncated text cannot be revealed by keyboard.
9. An error loses work or offers no clear recovery.

First remove clutter. Then try a native control, an existing project component or a small token adjustment. Add a component only if it solves a remaining interaction problem.

## Part B. In-game HUD, menus and playtest controls

### Match the game

Compare approved local gameplay references at the intended camera size. Choose which cues belong in the world and which need a fixed screen position. For a larger game, separate visual identity, palette, type and icons from behavior, inputs, remapping, onboarding and the player's route through screens.

### Start with essential information

Pick two or three indicators that affect the next decision, such as health, the current objective or timer, and the equipped item. Reveal secondary detail on demand. Render item icons from existing project models at the same angle and lighting. Compare a 128 px strip with actual HUD sizes.

- Pair color with shape, text or sound. Add a subtitle scrim and provide steady alternatives to shake and flashes.
- Use licensed local input glyphs or readable key names. Update them after remapping or switching devices.
- Keep counters aligned with tabular numerals. Reserve space for temporary objectives, combos and warnings so the map and health bar stay put.
- Mark nearby interactable objects with a readable outline and a short action label. Check the busiest encounter at the smallest supported resolution.

### Review local previews

Inspect title, HUD, inventory, dialogue, shop, pause, victory and defeat against representative game backgrounds. Include the playtest menu where available. Check transitions between screens, controller and keyboard focus, mouse targets, retry and return to play.

For projects with a local UI previewer, use the existing `data-ui-id`, `data-ui-label` and `data-ui-widget` hierarchy to inspect parents, children, spacing and contrast. A local game capture at 720p and 1080p can show which details survive scaling. Keep developer-only controls and test data out of the release.

Apply the [review checks](#7-review) with the HUD at its smallest and largest supported scales. A screenshot can reveal overlap. A playtest shows whether a new player notices the warning in time to act.
