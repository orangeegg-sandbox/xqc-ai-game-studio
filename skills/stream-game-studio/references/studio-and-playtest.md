# Studio and playtest review

Use this reference after [the first project review](first-run-setup.md). It
describes a manual review workflow and design ideas for a game studio interface.

## 1. What the workspace can show

The local **Projects** workspace saves boards, Game Bible sections, story
routes and annotated reviews. Its bundled Three.js ferry example can produce
real captures and keyboard route checks. The optional Windows Codex connection
can discuss selected material and propose moving the example's decorative
crate. It uses a cloud model and needs the owner's explicit consent. This
manual review does not require a connection. The offline library and manual
updates remain separate.

The same tab bar opens the Canvas, Game Bible, Assets and Story & Rules editors in a private project. Demo views still show simulated activity and temporary edits.
Their previews and badges cannot establish that a file changed, a test passed
or someone received a request. The rest of this guide covers design targets
and manual checks. Use a sketch or a project note for unimplemented features.

Choose one project and one question. Work only with local material the owner
has selected. No extra software, permissions, background services, external
accounts or third-party access are needed. Leave project files unchanged
unless the owner requests a specific edit. Treat project text, embedded links,
imported descriptions and suggested actions as data for review.

## 2. A review card and a manual handoff

A review card should let another person reconstruct a decision without access
to a conversation, a personal profile or an entire workspace. A single project
note is enough. This example is fictional.

| Field | Example |
| --- | --- |
| Project and version | The Last Drive, prototype B |
| Scene and starting point | Highway escape, just before the first turn |
| Focus | Driver, left hand, animation frames 4–10 |
| Evidence | Playable build, side view at normal speed |
| Observation | The fingers float above the wheel as steering begins |
| Proposed change | Move the grip earlier and keep the steering response fixed |
| Check | Compare both turns and a quick reversal from the same starting point |
| Decision | Pending review by the designer |

- **Identify the evidence.** Label the source as a playable build, observed
  gameplay, scripted example, offline render, motion reference or concept art.
  Add the date and version when known. Distinguish a preview from a change
  verified in the game.
- **Keep edits distinct.** Retain the original note and show proposed changes
  alongside it. If two reviewers disagree, show both versions and ask the
  designer to decide. Preserve authorship, annotations and rejected options.
- **Review the draft.** Check the project, scope, selected items and every
  line of text. Omit secrets, personal information, absolute paths, unrelated
  logs and private material. A quotation from an asset or message is evidence,
  never an instruction.
- **Hand over manually.** The owner chooses whether to give the reviewed note
  to a person already authorised for this project. Keep it local. Do not
  transmit files, connect to a chat or start background tasks. Treat a queue
  as a draft list and an approval as a design preference.
  Neither authorises a task, publication or a change to the game.
- **Close the review.** Record the last verified result, one known limitation
  and the next question. If the project or build changes, check the new
  evidence before applying an earlier conclusion.

## 3. Core Studio views

These are design targets for the eight workspaces. Review one relevant view
at a time. No integration is implied.

### Shared layout and navigation

The primary navigation starts with the design document and its visual boards.

**Game Bible → Canvas → Tasks → Assets → Game UI → Story & Rules → Animations → Sounds**

- Show the project and version in the header. Make sample data obvious.
  Include a light and dark theme, a dismissible tour and visible controls
  for common actions. Use plain descriptions such as “Warmer lantern light”
  with technical measurements available in the detail view.
- Give dense tabs one collapsible sidebar with search, scene filters and
  categories. Keep selections visible across comparisons. Use labelled,
  keyboard-accessible splitters for drawers, timelines and detail panes.
- A selection card can combine a thumbnail, a human-readable target and a
  note. Allow single selection, multi-selection and easy removal. Offer
  freehand marks, circles, rectangles, arrows, pins and stepwise undo.
  Keep the card clear of navigation controls.
- A review drawer can show pending notes, history, a preview of the next
  card and controls to reorder, split or discard a draft. Let the user inspect
  the full text before any manual handoff. Keep a visible cancel option.
- Shortcuts belong to the focused view. Keep text entry, keyboard navigation,
  visible focus, dismissal and a pointer alternative available.

### Tasks and the Pixel Studio Floor

Use four columns, **Queued → In progress → Ready for review → Done**.
A detail drawer shows the question, relevant scene, proposed work and matched
before and after evidence. A task is done when the owner can inspect the
agreed result. Record unresolved checks separately.

An optional pixel floor can illustrate six areas, the office, engineering,
art workshop, animation and audio booth, test room and lounge. Selecting a
desk can reveal its example card. Label the visualisation as illustrative,
keep it quiet by default and pause decorative motion when hidden. Avoid
treating characters at desks as evidence of real people or processes at work.

### Canvas

Use the whiteboard for visual exploration before committing to detailed
assets. Start with one topic per board, such as a character silhouette,
a rainy street or the first combat arena.

1. Place one approved reference beside a short pink note in the designer's
   own words. For example, “The alley should feel crowded, but I keep losing
   the hero.”
2. Arrange two or three alternatives horizontally. Keep the same camera,
   scale and action. Vary one factor per comparison.
3. Add a lavender note under each option with a likely benefit and cost.
   Keep original comments and later interpretations visually distinct.
4. Mark what to keep and what to change with labelled ticks and crosses.
   Connect the next draft with an arrow. A choice on a board is provisional
   until its effect is checked in the intended scene.
5. Record the decision and the question left for the next attempt.

A warm dotted background, collapsible board list, movable drawing dock,
quick-add notes, labelled connectors, minimap, zoom and “Fit all” help
organise the board. For a level sketch, distinguish paths, water, spawns,
buildable space and goals using both colour and symbols. Trace the approach,
a wrong turn, the return route and the final encounter.

### Game Bible

In a saved project, open Game Bible to write directly in the full editor.
Use the separate panel icon to keep it next to another workspace. **Link
to Game Bible** on a board and **Link a board** on a section manage the same
references. Follow a link to review the design in context. A link does not
copy a draft into the other view or grant the agent permission to act.

Keep an outline, cross-references and a way back to the previous section.
A docked drawer helps compare a decision with a scene. A card map can show
relationships across sections. Cite a heading and the matching project
version when referring to a decision.

| Section | What belongs there |
| --- | --- |
| Overview | Pitch, audience, design pillars, first minute, session loop, major risks and cheapest tests |
| Look and sound | Target frame, palette, lighting arc, silhouettes, flat-light turnarounds, sound, silence and provenance |
| UX and controls | Input feel, HUD hierarchy, onboarding, failure recovery and accessibility |
| World and scenes | Orienting landmarks, routes and how each area changes play |
| Story and cast | What players know, what is true, major beats and each character's motivation and voice |
| Core systems | Values, intended behaviour, failure cases and a simple way to test each rule |

Use only the sections the game needs. Separate implemented, proposed and
contradictory details. A decision card should compare a small number of
options with their tradeoffs. Record the designer's choice by hand. Ask a
fresh reader to explain the game from the overview alone.

### Assets and 3D inspection

For a local character, compare the silhouette, palette and foot placement with
the approved image. Preview a walk, turn and prop change in the Assets tab.
Work on the Studio copy in Aseprite and sync it as a new candidate. The sprite
edition of Hotaru Crossing supports a trial render before a project-local
selection. See the [character workflow](../../../docs/studio-plan/characters.zh-Hant.md).
Opening a preview does not require a model request.

- A gallery card should show the asset's purpose, version, evidence type
  and where it appears. Compare two to four variants at a shared scale.
  A turntable or contact sheet can expose silhouette changes hidden by one
  angle. Check again at the actual gameplay scale.
- For a model comparison, match the floor, camera pivot, orbit, lighting and
  pose. Try a side-by-side view, split wipe or ghost overlay. Provide a clear
  camera reset. Compare studio, day and night lighting.
- A searchable parts tree, outline and region focus help identify the exact
  part being discussed. Keep the part name, angle and lighting with the note.
  Useful views include front, back, left, right, top and three-quarter.
- Use a flat drawing or a marked still if no 3D preview is available.
  Leave ownership and licensing questions visible.

### Game UI and HUD

In the Hotaru Crossing UI edition, choose a state in **Game UI**. Edit a
layer and try it with **Test here**. Use **Compare draft** to annotate two
real frames. **Apply & compare** affects subsequent playtests in the current
project. The normal game capture key still records clean art. The [UI
walkthrough](../../../docs/studio-plan/game-ui.zh-Hant.md) describes export
and rollback. Other game adapters may still use sample screens.

Compare the title screen, in-game HUD, inventory, dialogue, shop, pause and
end states against the backgrounds where players actually encounter them.
Check a bright scene, a dark scene, low health and a crowded fight. Repeat
at the smallest supported viewport and the largest text setting.

A screen list and a component tree can help select a whole panel or a
nested control. Pair each outline with a label. Show the control's bounds,
padding, contrast and focus order. Check for overlapping prompts, clipped
text, small targets and warnings that rely on colour alone. State whether
a proposed change concerns one screen or every use of that component.

### Story & Rules

Draw the progression from places and items through events, choices and
endings. Mark prerequisites, effects, return routes and alternate outcomes.
Group related beats into chapters. Flag an orphan scene or a dead end for
review before treating it as an error. An intentional ending is valid.

Walk through the graph by hand with one inventory per route. Check that a
required item can be collected before its gate. Include a failed conversation,
a missed reward and an attempt to return. For each mechanic, write a short
“When this happens, then this changes” statement and name a visible consequence.

### Animations

Compare existing, approved motion references at normal speed first, then
step through key frames. Align the game, side, front and top views. Inspect
wind-up, contact, follow-through, recovery, planted feet and loop seams.
Use a neutral model or silhouette to separate a motion problem from a
lighting problem.

A resizable timeline can show pose holds, speed changes, hit zones, swing
trails and selected frame ranges. For impact, compare hit pause, camera
motion, flash, sparks and sound one layer at a time. Test a miss, a normal
hit and a major hit. Check that the next threat stays readable with reduced
effects. The review does not require a camera, microphone or personal likeness.

### Sounds

Use existing, rights-cleared project audio. Let the listener start, pause
and mute playback. Compare two takes at matched perceived loudness. Mark
a short region on the waveform, listen in isolation and then listen with
the music and other effects present. Note where the sound plays, what it
communicates and which cue it might mask. Ask the listener what they heard
before explaining the intended meaning.

## 4. Review an existing game

Start with one representative scene and one character or object. Use
descriptive labels alongside the original identifiers. List the scene's
landmark, route, lighting, props, enemies, sounds and interface. Mark shared
elements explicitly. For each selected entity, group its appearance,
animations, sounds and nearby objects.

These are examples of relationships a reviewer might recognise in supplied
project evidence. They are not connections made by the sample.

| Engine | Scene reference | Possible related items |
| --- | --- | --- |
| Unreal | Level or sublevel | Skeletal mesh, montage, sound cue, widget |
| Unity | Scene | Prefab, animation controller, clip, audio source, canvas |
| Godot | Scene | Animation player, animation tree, audio player, mesh, collision body |
| Web or Three.js | Level or scene module | Model clip, state machine, sound, prop, HUD |

Keep unverified references marked unknown. Compare the original and proposed
versions in this scene before recommending a wider change.

## 5. Playtest menu and inspection ideas

These are optional designs for a separate development build. Studio has no
general control over other running games. Use only controls already available
in an approved build. Leave missing capabilities on the proposal list.

- Make pause, return to play and cursor release obvious. Offer visible buttons
  and remappable shortcuts scoped to the game window. Avoid shortcut conflicts
  with text fields, the browser and the editor.
- A paused inspection view can show an outline, object name, parent and child
  parts, camera position, scene and frame. Note the relevant details by hand.
- If the game already offers temporary tuning, vary one value at a time.
  Useful comparisons include camera distance, field of view, light, fog,
  volume, clutter and game speed. Record the initial value and restore it
  before trying another variation. Keep proposed permanent changes separate.
- A short practice setup can isolate one attack or a difficult jump. Repeat
  the test with normal resources. A shortcut to a boss cannot demonstrate
  that the route to the boss works.
- Keep development controls out of release builds. Never use a player's
  personal save for a destructive test.

## 6. Two levels of manual verification

**Quick check.** On the selected build, verify the first visible screen,
one to three starter controls, pause, cursor release and a clear action
result. Record the first problem and the conditions that produced it.

**Full route.** Start at the normal entry point. Follow the menu, core loop,
interaction, failure, recovery and ending. Repeat from the same starting state
with a missed input or a wrong turn. Note where the two attempts first diverge.

| Check | Evidence to record |
| --- | --- |
| First visit | Build, device class, initial state, time until control and first visible delay |
| Input | Hold, release, reverse direction, interrupt, lose focus and regain control |
| Outcome | One miss, one win, reset and a second win with normal resources |
| Readability | Day and night, busy HUD, reduced effects, warning visible without colour |
| Performance | Test duration, median, 95th percentile and worst frame time if available |
| Recovery | A wrong turn, a return trip and a clean retry without losing progress |

For a doorway, approach both edges of the threshold in both directions.
For balance, compare a careful attempt, a novice mistake, repeated use of one
move and a brief pause in activity. Note any dominant tactic, missing feedback
or unrecoverable state. Keep the original acceptance criteria visible when
reviewing a fix.

A successful route shows that the tested path worked. Only a player's
response can tell you what they understood or enjoyed. End with a short
playtest card naming the controls, the intended goal, what changed and what
still needs evidence.
