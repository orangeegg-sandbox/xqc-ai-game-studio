# Studio workspace review

27 December 2026 · [User guide](guide.md) · [繁體中文紀錄](studio-plan/progress.md#2026-年-12-月-27-日--由設計到實機與桌面版)

## What changed after the walkthrough

The [project intelligence walkthrough](project-intelligence.md) uses two isolated games to check a skill, native installation, an externally edited design rule and one-time exceptions. The [browser test](../studio-template/scripts/check-project-skills.mjs) also follows the next unchecked task step after a reload. Skill and code-provider tests use simulated replies. The native test writes a real project-local Markdown file, checks it and removes it. Discovery inside a particular coding tool depends on that tool's version and trust settings.

With disposable profiles, Codex CLI 0.180.0 listed the installed sample as an enabled repository skill and Claude Code 2.1.358 listed its project command. Both omitted it in a second project and after removal. These checks read local metadata without a model turn.

The test started with a blank project and no connected engine. Two people designed a menu, discussed a specific layer, and checked which changes another editor could see. The separate Hotaru game served as a regression check for live editing.

| Finding | Change | How to check |
| --- | --- | --- |
| A new Game UI screen could hold a reference but had no editable layout. | Compose text, panels, meters, buttons and local images on the existing Game Bible Interface. | [Link two screens](guide.md#prototype-a-menu-in-game-ui) and click through Preview. |
| The screen name alone left Chat guessing which control to edit. | Show the active layer in Chat and use stable IDs for proposals and task links. | [Use Local planner](guide.md#edit-a-layout-in-chat), review the proposed text, create a task and reopen its layer. |
| A single guest could spend the host's allowance without the host choosing to share it. | Start each session with provider access off. Keep editing and Local planner available. Log offline activity separately. | [Host a local session](guide.md#work-with-a-teammate), change the switch under Participants and verify the guest's available tools. |
| A narrow Chat dock obscured editable screens. A short Canvas cut off the tool rail. | Reflow the editor, keep the rail on screen, and show the screen and layer on separate lines. | [Laptop layout](studio-plan/evidence/screen-layout-chat.png) with Chat at 1024×640. |
| A change in screen orientation shrank the text on every round trip. | Scale type and corner radius with the shorter edge of the frame. | Change 1280×720 to 720×1280 and back. The original font size survives. |
| Highlighted-text handoff could be hard to verify while the page loaded. | Mount the active section immediately and give the brief preview and acceptance criteria more space. | [Export a sentence](studio-plan/evidence/implementation-brief.png) and check that nearby notes stay out. |

## Chat beside the editor and in the full window

The [panel check](../studio-template/scripts/check-chat-panel.mjs) follows one conversation from [Game Bible](studio-plan/evidence/chat-panel-dock-en.png) into [full-window Chat](guide.md#focus-and-maximize-chat). The simulated provider received the question once, even when the user switched layouts mid-reply. The checks also confirmed that resizing preserved the draft, attachment, Markdown selection and reading position. Returning to an earlier conversation restored its draft. Typing did not reload the history list.

After `npm run build`, run `npm run check:chat-panel` in `studio-template/`. Run `npm run check:chat-panel -- --dev` to check focus on first open and repeated opens in React Strict Mode. Both checks use disposable projects and simulated replies. They cover English and Traditional Chinese, both themes, and widths from 390 to 1450 pixels. The [Windows check](windows-desktop.md#build-and-check-a-local-package) also verified host and guest drafts in WebView2.

## Recovery and workspace controls

The [restart check](../studio-template/scripts/check-studio-ux.mjs) closes and reopens Chrome with the same temporary profile. Private text, an image and a Markdown attachment return. It tests a failed submission, two windows editing one draft, clearing drafts, blocked storage, and recovery when the main editor or Chat fails to load. The narrow Chat dock must keep its recovery buttons in view. Sending from a detached window makes one request. Shared Chat is excluded from [local recovery](studio-ux.md#recover-a-private-draft).

The [controls check](../studio-template/scripts/check-workspace-controls.mjs) covers onboarding, commands, custom keys, reading size and narrow Traditional Chinese layouts. See the separate checks for [linked references](workspace-references.md), [large workspaces](studio-plan/large-workspace.md) and [project archive recovery](project-archive.md#local-verification).

## Production workflows

The follow-up used separate Studio and game folders. A successful project save, a game-file change and a verified game frame are distinct outcomes. Studio keeps their approvals and recovery paths separate.

Before the full-window Chat update, the production workflows passed 291 Node tests and 61 distinct workflow checks across the full run and focused reruns. That build passed all 12 checks repeated after the connection and Chat changes. Windows packaging was verified separately. [Timing results](studio-plan/large-workspace.md#local-verification) include the remaining pauses on tab switches.

| Workflow | Verified behaviour | Reproduce it |
| --- | --- | --- |
| [Design history](design-versions.md) | Compared milestones, restored one rule while keeping a later pitch, recovered an entire design and undid the restore. A private animation stays private after selective recovery. | `check:versions` and the [service tests](../studio-template/tests/versions.test.mjs) |
| [Game code](game-code.md) | A live Codex proposal changed a sample guard cost from 10 to 15. The running browser game retained its 20-frame cooldown. A separate offline run verified reconnect, reverse diff and byte-exact restore. External edits blocked stale proposals. | `check:game-code` runs offline. The optional `--with-codex-code` flag uses the signed-in account. |
| [Existing games](engine-bridge.md) | A real Godot project rendered a named camera at two sizes. An approved sign edit changed the frame. Recovery restored the original scene bytes. A separate Three.js folder supported Play and Capture. | `check:engine-bridge` with `--require-godot` |
| [Capture kits](engine-bridge.md) | A custom player and [Unity 6 Main Camera](studio-plan/evidence/unity-camera-ticket.png) returned 47 coins against a design of 55. The Unity test read the price from both the PNG and the game object. Studio retained the design price and rejected a mismatched pair. | `check:capture-kit`, `check:capture-helpers` and the [Windows Unity check](engine-bridge.md#optional-unity-play-mode-check) |
| [Collaboration](shared-workspace.md) | A reviewer pinned a comment without access to private material. Editors shared cursors, merged independent edits, resolved conflicts and kept editing with hosted AI switched off. | `check:shared-roles` and `check:collaboration` |
| [Responsive Game UI](studio-plan/responsive.md) | The same screen ran at multiple sizes. A linked component preview changed visual styling while preserving local text, button targets, placement and locked children. | `check:responsive` and `check:screen-layout` |
| [Asset batches](asset-batch.md) | One original Codex image became a 96-pixel icon and a textured 1,084-triangle GLB. The browser checked pause, resume and recovery without a duplicate provider submission. | `check:asset-batch` uses generated test pixels and simulated providers. |
| [Animation and sound](studio-plan/clips-and-cues.md) | The selected frame triggered a UI effect and mixed WAV at 200 ms. Both Godot 4.7.2 and 4.8 ran the player from the original project and an exported PCK. | `check:creative` and `check:godot-cues` |
| [Desktop](windows-desktop.md) | Isolated native launches exercised the packaged WebView, local service, final save, offline library, linked folder, worker, local participants, update safeguards and shutdown. | `pack:windows`, then `check:windows` |
| [Large workspaces](studio-plan/large-workspace.md) | In the 900-card test, the active board rendered 16 of 180 cards. The separate benchmark records typing, dragging, panning, switching and small-window behaviour. | `check:large-workspace` |

## Try it together

Build the [Lantern Harbour kit](../examples/lantern-harbour/README.md) with `npm run pack:harbour` in `studio-template/`. Extract it outside Studio, import the design and connect the supplied **Game** folder. `npm run check:harbour` tests the import, linked menu, clip and mixed cue. It edits the browser player, triggers the renamed button and restores the original file. With Godot available, it also changes the caption, [compares two captures with the original frame](studio-plan/evidence/harbour-verified.png) and restores the scene.

![Boarding bell on frame 3, with the linked ferry button and two audio tracks](studio-plan/evidence/harbour-event.png)

## Evidence and limits

- Standard automated checks use disposable projects and simulated provider responses. Live Codex code and artwork checks used original sample inputs only. Meshy submission, collection and interruption were exercised offline. No paid Meshy request was made.
- A Godot dummy audio driver checks the mix and timing. Speaker latency and device-specific sound quality need separate listening tests.
- A screenshot and a plugin value can prove one recorded observation. They cannot certify the rest of a level or gameplay system. Unity camera renders and a simulated Unreal editor do not establish full interactive viewport parity.
- Windows packages are unsigned local builds. Automated checks use controlled update metadata and simulated folder selection. Live release downloads, the public relay and the interactive Start menu shortcut were outside those checks.
- The performance report is a local comparison. Large board switches can still take more than one frame. Keep a copy of a representative game to measure slower machines and unusually large designs.
