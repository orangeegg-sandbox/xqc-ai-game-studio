# Studio workspace review

27 December 2026 · [User guide](guide.md) · [繁體中文紀錄](studio-plan/progress.md#2026-年-12-月-27-日--一般企劃的遊戲介面及協作權限)

## What changed after the walkthrough

The test started with a blank project and no connected engine. Two people designed a menu, discussed a specific layer, and checked which changes another editor could see. The separate Hotaru game served as a regression check for live editing.

| Finding | Change | How to check |
| --- | --- | --- |
| A new Game UI screen could hold a reference but had no editable layout. | Compose text, panels, meters, buttons and local images on the existing Game Bible Interface. | [Link two screens](guide.md#prototype-a-menu-in-game-ui) and click through Preview. |
| The screen name alone left Chat guessing which control to edit. | Show the active layer in Chat and use stable IDs for proposals and task links. | [Use Local planner](guide.md#edit-a-layout-in-chat), review the proposed text, create a task and reopen its layer. |
| A single guest could spend the host's allowance without the host choosing to share it. | Start each session with provider access off. Keep editing and Local planner available. Log offline activity separately. | [Host a local session](guide.md#work-with-a-teammate), change the switch under Participants and verify the guest's available tools. |
| A narrow Chat dock obscured editable screens. A short Canvas cut off the tool rail. | Reflow the editor, keep the rail on screen, and show the screen and layer on separate lines. | [Laptop layout](studio-plan/evidence/screen-layout-chat.png) with Chat at 1024×640. |
| A change in screen orientation shrank the text on every round trip. | Scale type and corner radius with the shorter edge of the frame. | Change 1280×720 to 720×1280 and back. The original font size survives. |
| Highlighted-text handoff could be hard to verify while the page loaded. | Mount the active section immediately and give the brief preview and acceptance criteria more space. | [Export a sentence](studio-plan/evidence/implementation-brief.png) and check that nearby notes stay out. |

## What remains

These are recommended priorities for the next game. Their order reflects the risk of discovering a design mismatch late in development.

| Priority | Current boundary | Next useful acceptance test |
| --- | --- | --- |
| 1. Verify the design in a real project | The new editor previews screen navigation inside Studio. The ferry scene edit and Hotaru's live HUD rely on their own adapters. [Engine files](guide.md#plan-a-scene-and-hand-it-to-another-agent) supports selected files, data and starter projects. | Open an existing Godot scene on a disposable branch. Capture a named camera at two resolutions, bind one control, change it, compare the result, and restore it without touching unrelated scene data. |
| 2. Make shared review suitable for more people | Every invited human can read and edit the full design. Changes merge on save. The host's AI switch is session-wide. | Invite a reviewer who can annotate but cannot edit, export private pages or use an account. Show where another editor is working and test overlapping changes. |
| 3. Test responsive HUD behaviour | The layout stores a single pixel frame. Changing frame size scales the design. It has no per-device anchors, safe areas or automatic text fitting. | Preview one screen in 16:9, ultrawide and portrait with long English and Traditional Chinese labels. Flag clipping and unreachable buttons without changing the saved frame. |
| 4. Broaden creative tools outside the sample | Sprite timing, local audio, Blender and Aseprite handoffs work. The seven-event sound mixer and in-scene animation preview use compatible game data. | Link a user-defined gameplay event to a clip, animation and UI cue in a second game. Verify the same timing in Studio and in the engine. |

Start with one scene and one control. Reuse the existing revision, permission, preview and rollback checks. The value of the first adapter is whether an actual design decision can be verified in the game.

## Evidence and limits

The [screen walkthrough](../studio-template/scripts/check-screen-layout.mjs) checks editing, linked navigation, PNG output, versioned reviews, task links, Chat scope and backup import. The [collaboration check](../studio-template/scripts/check-collaboration.mjs) uses separate host and guest pages. [Service tests](../studio-template/tests/collaboration.test.mjs) cover revocation during a model turn and an image request. [Layout tests](../studio-template/tests/screen-layout.test.mjs) cover validation, privacy, external prose edits and simultaneous additions.

The browser checks used disposable projects and simulated AI providers. They do not measure provider response quality, public tunnel latency or native integration in a personal game.
