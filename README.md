# xQc AI Game Studio · Local projects

[操作指南 · 繁體中文](docs/studio-plan/guide.zh-Hant.md) · [模型、推理強度及素材供應商](docs/studio-plan/providers.zh-Hant.md) · [共用數值、專案記憶和遊戲實測](docs/studio-plan/linked-workshop.zh-Hant.md) · [提燈守衛、AI 範圍與美術方向](docs/studio-plan/lantern-guard.zh-Hant.md) · [用草圖設計柳岸村](docs/studio-plan/willowbank.zh-Hant.md) · [共用設計物件和七種白板](docs/studio-plan/canvas.zh-Hant.md) · [世界編輯器與企劃分析](docs/studio-plan/world.zh-Hant.md) · [企劃對話、素材及引擎](docs/studio-plan/project-agent.zh-Hant.md) · [角色動畫與 Aseprite](docs/studio-plan/characters.zh-Hant.md) · [遊戲介面](docs/studio-plan/game-ui.zh-Hant.md) · [動畫、聲音及任務](docs/studio-plan/creative.zh-Hant.md) · [實測結果](docs/studio-plan/progress.md) · [Roadmap](docs/studio-plan/README.md) · [First implementation brief](docs/studio-plan/persistent.zh-Hant.md)

Open [Studio](http://127.0.0.1:5173/) to enter the original **Canvas**. **Last Lantern** and **Space Hoops** are interactive examples with temporary edits. Click the **Studio ▾** menu at top left or the **+** beside the games to open [Projects](http://127.0.0.1:5173/?projects=1). Choose **New project** for a saved local plan. Its tabs show your own work. Opening a tab never adds the example game’s screens, tracks or artwork. Game Bible and Canvas lead the seven main workspaces. The original drawing tools, resizable panels, command palette, light and dark themes and review queue remain available.

- **Game Bible** opens the full-page editor for your saved project. Organise requirements into documents and sections. Use **Preview** to read or cite text. The separate panel icon beside Game Bible opens the same document alongside another workspace.
- **Canvas** shows the visual references for your design. Use **New Board** for a top-level board or **+** beside an existing board for a child. Click empty space to add a card. **Link to Game Bible** connects a board to one or more sections. A section can also open or create its own board.
- **Canvas → Project tools** opens Flow, World Editor and Rules when you need routes, room layouts or gameplay rules. **Compare** still connects the design and gameplay with the same versioned image review.
- **Assets → Asset library** links design briefs, image, sprite, static GLB and audio candidates to scenes and Bible sections. **Character sprites** edits and exports PNG sheets, JSON timings and layered Aseprite documents. Start at **Character sprites → New character** to trace or import your own artwork.
- **Game UI → [New screen](docs/studio-plan/evidence/project-ui-empty.png)** creates an **Interface** in Game Bible. Add a reference, pin the design to Canvas or start a comparison. Connected Hotaru projects also have a dedicated editor for screen layouts, layers and in-game previews.
- **Animations** edits the timing of saved sprites and exports new layered Aseprite versions. In Hotaru, preview the chosen frame on the actual stage.
- **Sounds → [New sound](docs/studio-plan/evidence/project-audio-empty.png)** creates an audio asset shared with **Assets**. Import a clip or preview a local preset in **Sounds Lab** and save a WAV. The seven-event mixer opens for compatible Hotaru projects and existing saved mixes.
- **Tasks** saves a four-column board with links to reviews, UI layers, designs, scenes, clips and sounds. **Queue → Copy notes to Tasks** keeps the text in the project. Attachment previews and the manual queue stay in the browser session.
- **Chat** shows the selection and project excerpts for each message. Use **Local planner** offline or choose **Codex**, **Claude Code**, **Antigravity (AGY)** or **DeepSeek API** for a model response. Review linked changes across tabs, rehearse a route before approval, or use Auto for supported edits. Chat can also propose Hotaru UI drafts and a specific change to the ferry crate.

## Write directly in Game Bible and Canvas

Open a saved project's **Game Bible**. [Edit](docs/studio-plan/evidence/bible-rich-edit.png) keeps headings, bold text, tables and lists rendered while the cursor is in the page. Type `##` and a space for a heading or `1.` and a space for an ordered list. The outline includes headings inside sections. Select a short line and choose **Heading** to promote it without formatting the following text.

- Use **Ctrl+B** or **Ctrl+I** for emphasis. **Ctrl+K** inside a Game Bible paragraph edits a web link. Use **Link Doc** or `[[Balance]]` to reference another document.
- [Markdown](docs/studio-plan/evidence/bible-md-source.png) opens the section source with a live preview. Insert a UTF-8 Markdown file at the caret, copy the source or download that section as `.md`. [Preview](docs/studio-plan/evidence/bible-md-preview.png) hides the toolbar for reading and citing.
- Click an [Idea Card or Pink Note](docs/studio-plan/evidence/canvas-typography.png) to type directly into formatted text. For a numbered list, **Enter** continues the list. The card and its connectors adjust to the text. [Agent comments](docs/studio-plan/evidence/canvas-agent-notes.png) and pinned designs use the same reading styles.
- Existing sections stay intact when switching views. A visual edit saves the body as Markdown and can normalise list formatting, whitespace and escaping. Structured tables, attached images, links between boards and sections, and access settings remain project data. Use **Export backup** to keep those alongside the text.
- The editor uses Tiptap and ProseMirror. Inter and Noto Sans TC cover interface text and notes, with JetBrains Mono for code. [Editor and font licences](studio-template/public/editor-licenses.txt) are bundled locally. Remote Markdown images are represented by their labels. Use **Insert Media** for project images.

## Find a conversation or a project folder

- Click the title at the top of **Chat** to open [Chat history](docs/studio-plan/evidence/chat-catalogue.png). Search messages or attachment names, filter by workspace, pin a conversation or use the pencil to edit its title and category. **New chat** starts a separate conversation. Earlier Studio messages remain together in the original conversation.
- Reopening a chat only reads local records. Use **Quote this exchange** to include one earlier question and reply in a new request. The selection under the title shows the current workspace context. Each past message retains its own original context.
- In [New project](docs/studio-plan/evidence/locations-preview.png), leave **Save in** empty for the default folder, or paste an existing local parent path. **Browse** opens the Windows picker. Adjust **Folder name** and check the destination before creating. Studio creates a fresh folder and refuses to overwrite an existing one.
- Click the project name to see **Project overview → Project folder**. Copy the path or choose **Open in File Explorer**. The **⋯** menu beside a saved project in **My projects** also opens the folder. This folder holds the Studio plan, assets, private communications and attachments. Choose an engine output folder separately under **Engine files**.

## Remove or rename a project

Open [My projects](http://127.0.0.1:5173/?projects=1) and choose [⋯ beside the saved project](docs/studio-plan/evidence/project-actions.png).

- **Rename project** changes the name shown in Studio. The project ID, folder and conversation history stay in place.
- **Remove from list** hides the entry and keeps the entire folder. Use **Undo** immediately, or open **Removed projects → ⋯ → Restore to list** later. A project already open in an editor remains usable.
- **Delete project and files** permanently deletes the displayed folder and everything inside it, including chat history, attachments and manually added files. Check the full path, type the exact name and press **Delete permanently**. Game files and exports outside that folder stay in place. If another tab changes the project, review the files again before confirming.

## Choose a model and asset providers

In a saved project open **Chat**. Use the [bottom-right picker](docs/studio-plan/evidence/chat-live-recent.png) to choose a recent model, set the thinking effort or search **All models** across providers. [Versioned options](docs/studio-plan/evidence/chat-live-versions.png) pass the exact model ID. Default and Latest may change at the provider. Studio checks setup automatically on first send and remembers verified providers separately for this session and project.

- **Settings → Providers** controls browser defaults and [per-project permissions](docs/studio-plan/evidence/chat-live-settings.png). **Check setup** is optional. Codex uses the local ChatGPT login. Claude Code can return resolved model IDs. AGY lists variants by effort. AGY chat and DeepSeek V4 Pro are text-only.
- Add images or UTF-8 documents with **+**, paste or drop. Preview attachments before sending. Press Enter to send and Shift+Enter for a newline. **…** opens the message review, scope and handoff controls. A direct attachment stays with that message in local history, outside portable project backups.
- The shield menu has **Ask** for read-only advice, **Plan** for reviewed changes and **Auto** for supported edits. Open the [activity timeline](docs/studio-plan/evidence/chat-v2-progress.png) to follow work. [Formatted answers](docs/studio-plan/evidence/chat-v2-reply.png) use Markdown parsed locally with the MIT-licensed Marked lexer. React renders a limited set of elements and treats raw HTML as text. The two examples use simulated provider replies.
- **DeepSeek** accepts a temporary key through the key icon. It is held in the local server's browser session. Reloading starts a new session. **Forget key** removes the current session key. For a persistent setup define `STUDIO_DEEPSEEK_API_KEY` in the host environment before starting Studio. Never put a key in a Vite client variable, the project or a chat message.
- **Images** can start with Codex Image, Antigravity Image, Gemini API or manual import. Override the starting choice inside the asset, sprite or UI reference editor. **3D model** and **Audio** choose the primary library action. Save a local WAV candidate from a Sounds Lab cue or import a clip. No video generation adapter is installed.

[Traditional Chinese provider guide](docs/studio-plan/providers.zh-Hant.md) · [Image providers](docs/studio-plan/evidence/studio-provider-images.png)

## Take one design change into a playable test

In **My projects**, choose **Hotaru · Linked workshop**. Select **Perfect guard** on the [system board](docs/studio-plan/evidence/workshop-system.png). In **Studio chat → Local planner → Plan**, ask `What if I set Window to 200 ms?`. To try the change, send `Set Window to 200 ms` and [review the plan](docs/studio-plan/evidence/values-guard-plan.png). Approval moves the opening from 440 to 400 ms, keeps impact at 600 ms and updates the linked rule. Undo restores the group.

- Use **Inspect → Edit properties → Link or calculate** to follow a formula. Try raising the price of cedar on **Lantern market** or adding a sixth lantern on **Palette & budget**. Inspect cost, profit and triangle warnings before committing to a design.
- **Save as decision** lets you curate what Chat recalls. Check **Use in project memory** to include a relevant decision in future messages. Inspect or turn off recall for one message in **Review message**. A change to the linked design pauses recall until you review the source.
- Open **Plugins → Lantern Guard → Play guard test**. Press Space to start, Space again during the diamond and J to counter. Use **Save report** and **Check game file** to compare seven game values. **Compare capture** takes the screenshot into the existing visual review. Download the [Three.js](docs/studio-plan/evidence/guard-three-win.png) or [Godot](docs/studio-plan/evidence/guard-godot-500.png) starter for a separate game folder.
- **Plugins → Install from JSON** accepts project-specific field mappings. Games on Unity, Unreal and custom engines need a compatible reader. In **Built-in tools** you can control each project's access to Codex, Claude Code, AGY, DeepSeek, Gemini, Blender and Aseprite.

[Traditional Chinese walkthrough](docs/studio-plan/linked-workshop.zh-Hant.md) · [Plugin contract and Godot setup](studio-template/engines/guard/plugins.md) · [Merchant example](studio-template/engines/guard/merchant.studio-plugin.json)

## Test one game mechanic and its art direction

In **My projects**, choose **Hotaru · Lantern Guard**. Open [Guard & counter](docs/studio-plan/evidence/guard-system-live.png) to see the guard, the input window and the light that tells the player when to act. Try **Follow flow** on **Try both responses** and **Edit timeline** on **Attack timing**. Fresh copies link the timing and rule to the shared properties. Existing projects keep their manual values until you link them. Choose **Linked workshop** for the playable version.

- **Hide from AI** keeps an idea readable on the board while excluding it from new Studio agent requests and briefs. Open the card’s status icon or use the eye icon beside a Bible section. A shared source applies to all its pins. Hiding a board also covers its child boards. Use **Human only** again to restore access. Backups include the private material. The setting cannot recall earlier messages or identify separately copied prose.
- **Art direction** uses a single Game Bible section. Open the palette on Canvas to pick, create or promote a source. In **Assets → Guard lantern · prop → Prompt & handoff**, inspect [the included rules and colours](docs/studio-plan/evidence/guard-prompt-live.png). You can omit the guidance for one prompt. Choose **Art direction image** explicitly to include its picture.

[Traditional Chinese study and instructions](docs/studio-plan/lantern-guard.zh-Hant.md) · [Example prompt](docs/studio-plan/evidence/guard-lantern.md)

## Sketch a village and discuss it on Canvas

Open [My projects](http://127.0.0.1:5173/?projects=1) and choose **Willowbank Village** for an editable local copy. Follow **World → River valley → Willowbank** to the [arrival sketch](docs/studio-plan/evidence/willowbank.png). Drag a board onto a parent or set **Parent board** in **Board settings**. Deleting a parent moves its children up one level.

1. Select the **Willowbank Village** card. Use **Edit sketch** to change the route or **Attach image** to add a reference. Start with an **Idea Card** for a place or mechanic, a **Pink Note** for a quick reminder, or **Reference image** for a standalone picture. **Sketch → Village layout** also works on a blank board.
2. Choose **Ask agent → Local planner → Plan**. Send `Develop this idea` to propose [three linked cards](docs/studio-plan/evidence/willowbank-connected.png) and an open question. The offline planner works from text. With an image-capable Codex connection, you can include up to four chosen pictures or sketches. Ask agent prepares the draft. You decide when to send it.
3. Use the status icon on the card to [post a comment or mark progress](docs/studio-plan/evidence/willowbank-follow.png). Clear the selection for the whole board. A progress label records a design decision or reported implementation state. Verify the actual game separately.

[Walkthrough in Traditional Chinese](docs/studio-plan/willowbank.zh-Hant.md) · [Sketch tools](docs/studio-plan/evidence/willowbank-edit.png) · [Inspector](docs/studio-plan/evidence/willowbank-inspector.png)

## Design a game without a story

Open **My projects → Harbour Sprint** for a new local copy of a hydrofoil time trial. Select **Kite 07** on [Boat & handling](docs/studio-plan/evidence/sprint-live-main.png). Use the [Inspector](docs/studio-plan/evidence/sprint-live-inspector.png) to change Grip from 72 to 78. Open Visual references or [Game Bible](docs/studio-plan/evidence/sprint-live-bible.png) to see the same value. Open Assets and select the second hull version for export to switch the artwork across its references.

- Keep a loose sketch on Canvas, use **Promote** to turn it into a shared object, or start with **New object** in a Bible document. **Pin existing** places another instance. Annotations and placement stay local.
- **New Board** offers Freeform, Moodboard, Flowchart, Spatial, System, Timeline and Custom. Try **Lap loop → Follow flow** or **Boost sequence → Edit timeline**. **Board brief** and **Selection brief** prepare exportable text with the selected sources and arrows.
- Open **Project Intelligence** from the top bar to trace dependencies and review warnings. Project Overview sets progression and room checks separately. Old scene, map and rule URLs still open through Canvas.
- In **Chat → Local planner → Plan**, select the vehicle and try “Set Grip to 80”. Inspect where that value is used before approval. See the [Traditional Chinese guide](docs/studio-plan/canvas.zh-Hant.md) for the complete exercise.

## Walk a world and check design decisions

Open **My projects → Hotaru · Lantern paths** to create a separate six-room example. Choose **Canvas → Project tools → World Editor → Play world**. Click a floor tile or use WASD or the arrow keys. Press **E** beside an object or exit. Talk to the keeper, follow the bridge or the bamboo path, then read the inscriptions. Each offering opens a different ending. Backspace retraces a step and R restarts.

- **World Editor** lets you arrange [rooms](docs/studio-plan/evidence/lantern-world.png), connect exits and place [walls, cameras, people and objectives](docs/studio-plan/evidence/lantern-shrine.png). Blank projects can start with **Sketch routes**. Type `Gate > Bridge > Shrine` on one line and `Gate > Forest > Shrine` on another.
- **Project Intelligence** checks [routes and design constraints](docs/studio-plan/evidence/lantern-checks.png), traces [dependencies](docs/studio-plan/evidence/lantern-impact.png), records decisions and compares estimates with available hours. Try linking the unused echo mechanic to the bamboo path. In Chat, the Local planner can answer “Check project” and “What depends on this?” offline.
- **World brief** prepares selected implementation details for another agent. **Engine files → Room layouts and placements** adds map data to the story manifest on request. In Studio, **Play world** tests tile movement, walls, required interactions and inventory. A native game still needs its own implementation of those mechanics.

The project picker creates a fresh icon-based example. The separately delivered `HotaruLanternPaths.zip` also contains the earlier Hotaru concept art and three Blender models. Import its Studio backup for the illustrated version. See the [Traditional Chinese walkthrough](docs/studio-plan/world.zh-Hant.md).

## Plan a scene and hand it to another agent

1. Open a saved project. In **Chat → Local planner → Plan**, try “Add a scene after the player walks into the temple.” With several possible entrances, choose **Choose scene connection**. Expand the [proposal](docs/studio-plan/evidence/project-planner.png), try **Rehearse before approval**, then approve or cancel. The approved plan can link a scene, card, Bible section, asset brief and task. Use **Undo this change** to restore the affected data.
2. Highlight a requirement in Game Bible, then choose [Export brief](docs/studio-plan/evidence/implementation-brief.png). Set the goal and acceptance criteria. Review the exact text before copying it or saving Markdown. **To chat** stages the text alone. An agent working in your game repository can use the brief to implement and test the feature.
3. In [Asset library](docs/studio-plan/evidence/temple-library.png), **Prompt & handoff** can copy a prompt for a web chat or download a ZIP with an optional reference. Image providers include the Windows AGY handoff, Gemini API and Codex. Blender can create or edit a model locally. **Select for export** chooses the version to deliver.
4. Open **Engine files** to choose Three.js, Godot, Unity, Unreal Engine or custom folders. **Prepare files** lists only selected deliverables. Download a data ZIP or inspect and confirm a browser-selected game folder. The last install can be restored during the current session if the affected files still match. Keep independent backups.
5. **Play story preview** opens a [Three.js walkthrough](docs/studio-plan/evidence/project-player-3.png). Three.js, Godot and Unity also offer separate starter projects. Unreal offers source assets and an optional Python importer. The walkthrough checks routes, item gates and linked assets. Implement gameplay, object placement and bespoke engine behaviour in the game itself.

Import the separate `Hotaru-Temple.studio.json` backup to try the [four-scene example](docs/studio-plan/evidence/temple-graph.png). Rebuild it from `studio-template` with `npm run pack:temple -- ../../MyTempleStudy`, an unused output name, Blender and the verified sibling Hotaru game. See the [Traditional Chinese guide](docs/studio-plan/project-agent.zh-Hant.md) and [engine notes](studio-template/engines/temple-study.md) for setup, capabilities and test coverage.

## Connect a design decision to its visual reference

1. Open **Studio ▾ → Hotaru Crossing**, then **Canvas**. On **山驛 · Art direction**, select the **Game Bible · 螢火橋 · 入場構圖** tag. The matching section opens beside the board. In compact windows the editor opens full-page.
2. Select **Game Bible** in the header to write directly in the full editor. Click the thumbnail above the paragraph to return to the board. The board and section have separate content and stable links. Renaming either one updates its tag.
3. Use the chain icon to manage references. Check a section or board and choose **Save links**. The arrow on a row opens that target. **New linked section** and **New linked board** create and connect an item in one step. Links survive project backup and import.
4. In **Chat → …**, hover over the question mark, focus it, tap it or press **?** on the checkbox for details. **Esc** closes the hint first. Changing an option does not send a message.
5. Use the **Settings** gear to select **English** (default) or **繁體中文** and light or dark mode. Preferences are saved in this browser. Project text, game content and existing conversations keep their original language.

[Board and section](docs/studio-plan/evidence/canvas-section.png) · [Full editor](docs/studio-plan/evidence/bible-rich-edit.png) · [Settings](docs/studio-plan/evidence/settings.png) · [Visual Review](docs/studio-plan/evidence/workbench-review.png)

## Start Studio

On a configured Windows checkout, double-click [Studio.cmd](Studio.cmd). It opens the running local workspace or starts it on port 5173. It does not install packages. Keep the server window open while working. Use Ctrl+C there to stop it. Automatic captures and browser checks need installed Google Chrome with WebGL support.

Use a reviewed local checkout. The Markdown files in [skills](skills/stream-game-studio/SKILL.md) are optional design references. Opening the interface does not require installing any of them or changing Codex settings.

Review `studio-template/package.json`, its lockfile and the Vite config first. The following steps install locked dependencies in the template directory and serve a local preview. Use Node.js 22.12+ or a current LTS version. The first command after changing folders may fetch missing packages from the public npm registry. It disables lifecycle scripts and npm audit submissions. Use a clean checkout because npm ci replaces an existing node_modules directory.

```sh
cd studio-template
npm ci --ignore-scripts --no-audit --no-fund
npm run dev
```

Open [Studio](http://127.0.0.1:5173/). Use the numeric loopback address. Both the development and built preview need the local Node service. Copying `dist/` alone cannot provide project storage, engine controls or chat.

## Play the external RPG

Extract the separately delivered `HotaruCrossing-creative.zip` so the `HotaruCrossing` folder sits beside `xqc-ai-game-studio`. The original release still supports captures. The sprite, UI and creative editions progressively add character overrides, UI design, scene animation and sound. See [upgrade steps](examples/hotaru-ui/README.md). On the sample Canvas, **Play · Hotaru Crossing** launches the game in a new window and opens its comparison in Studio. **Studio ▾ → Hotaru Crossing** opens the saved project directly. The game renders in Three.js. A is the generated visual target, B a real WebGL frame.

- Start with E or the title button, or move directly with WASD or arrows. **E** guides you to the current objective, interacts or continues the dialogue. Take the fire from the keeper, cross the bridge, light the stone lantern, then make a wish. **R** restarts.
- Press **C** in the game launched by Studio. One clean frame returns to Compare. Closing the game without taking a picture leaves B unchanged. To run independently use `node serve.mjs` from the game folder. The standalone version has no Studio link.
- Add numbered pins on either picture and choose **Chat**. The compact A + B chip includes both images with the open annotations on each displayed version. Click it to inspect the pair, or remove it for a text conversation. Only an explicit send invokes the chat model. **Generate with Codex** is a separate cloud request.
- **Tasks** makes room for the Game Bible side panel, Chat or Queue by folding away its task details. Select a card to return to the task. Compact boards use a two-by-two layout.

[操作及測試方法](docs/studio-plan/guide.zh-Hant.md) · [RPG comparison](docs/studio-plan/evidence/hotaru-review.png) · [Focused Tasks](docs/studio-plan/evidence/tasks-focus.png)

## Try the teahouse study

1. Open **Studio ▾ → Hotaru Crossing → Game UI → At the teahouse**. Click **Add reference** or the thumbnail beside **Reference A**. Choose **Teahouse · Local study → Load sample draft**. This reuses the saved Codex analysis offline. The local study was drawn using the game's renderer and a design stylesheet. The image service rate-limited the single generation request.
2. Select **Quest tracker**, then open **Chat**. [The header](docs/studio-plan/evidence/teahouse-chat.png) identifies the screen and layer. Try “Add a lantern label reading 茶屋 at the top centre.” **Study & draft** attaches A and opens a prepared prompt. **Plan** offers a live preview before approval. **Auto** can update only the editable draft. Replacing the live UI always requires **Apply & compare**.
3. Choose **Draft** or **In game**, then **Compare & mark**. [Reference A stays in place](docs/studio-plan/evidence/teahouse-comparison.png) while B records another capture. **Discuss** includes open marks on both images. Use **Create task** to keep a follow-up linked to the displayed pair.
4. **Screens → New catalog** groups existing game states. **Layers → New layer** adds a label, game sprite or 48 × 48 project icon. **Icon only** uses the text as an accessible description. The icon travels inside `ui.json`.
5. **Animations → Load game sprites** brings in the two supplied characters on a fresh project. Shift-click a range, retime it, compare and **Save as new version**. **Sounds** lets you audition cues and **Test mix**. Press **M** in the game to enable audio. Only **Apply mix** changes the next playtest.

[完整操作及限制](docs/studio-plan/creative.zh-Hant.md) · [Timeline](docs/studio-plan/evidence/creative-timing.png) · [Scene](docs/studio-plan/evidence/creative-scene.png) · [Sounds](docs/studio-plan/evidence/creative-sounds.png) · [Tasks](docs/studio-plan/evidence/creative-tasks.png)

## Design the game interface

Open **Studio ▾ → Hotaru Crossing → Game UI**. The [editor](docs/studio-plan/evidence/game-ui-editor.png) uses the game's own scene and controls. The two example projects also offer a shortcut to Hotaru from the Game UI tab.

1. Choose **Keeper dialogue**. Click the dialogue box in the game or select it from **Layers**. Drag it or move it with the arrow keys. Tick **This screen only** for a separate position and size.
2. Edit the text, choose Indigo, Cedar or Rice paper, and use **Add text** for a screen-specific caption. **Pick** hides or shows the editing outlines. **Test here** runs the game from the selected state. **Stop test** returns to the draft.
3. Use **Compare draft** for an [annotatable pair](docs/studio-plan/evidence/game-ui-compare.png) without changing Play. **Apply & compare** checks all nine screens at four sizes before switching the project to the new layout. **… → Load previous as draft** brings the preceding version back for review.
4. Export a screen PNG or **Download ui.json** from **…**. The separate game folder stays unchanged by normal editing. To use an export independently, place the file in a copy of the game. The [shipped layout](examples/hotaru-ui/ui.json) was authored and exported from Studio.

In-game **C** still sends a clean scene to the art review. Game UI comparisons include the interface and have their own history for each screen. All editing and validation run locally. See the [Traditional Chinese walkthrough](docs/studio-plan/game-ui.zh-Hant.md).

## Make and try a character

1. In a local project open **Assets** or choose **Create character** in Compare. In the connected Hotaru sample, choose **Create traveler → Generate animation** or select an existing character. To use your own art, trace a silhouette from a reference or import a cutout. A walking character needs right, front and back views in one row. A stationary character needs one full-body view.
2. With Aseprite 1.3+ installed, **New version** creates another candidate. **Edit in Aseprite** opens a local working copy. Save it, then choose **Sync changes**. The [optional extension](studio-template/aseprite/Studio-Characters.aseprite-extension) adds commands inside Aseprite. Studio does not install it. If detection fails set `STUDIO_ASEPRITE` to the executable's absolute path before starting the server.
3. In the sprite-enabled Hotaru project, choose **Try in game** to render the candidate, then **Apply and capture** to select it and record a new game frame. Launch Play again. The restore button switches back to the bundled character. The external folder is unchanged.
4. Built-in artwork, tracing, import, animation, editing and preview run locally. The separate **Generate with Codex** button explicitly submits one character description, layout instructions and at most one selected image to a cloud model. This experimental option uses account allowance. The live CLI check returned no verifiable PNG. Studio does not retry the request automatically.

[Character workflow](docs/studio-plan/characters.zh-Hant.md) · [Reference and gameplay](docs/studio-plan/evidence/character-match.png) · [Earlier and current game frames](docs/studio-plan/evidence/character-upgrade.png)

## Try an authorised scene edit

1. Choose **Studio ▾ → Create example and capture** for an independent ferry project. Its Play button opens that project directly. C in this older game switches the camera.
2. Circle the crate in B and choose **Add to chat**. All open marks in the pair travel together. The selected mark identifies the edit target.
3. Choose the Codex model in the Chat picker. Try “Move the marked decorative crate right to X = 6.37 m. Keep the spawn, camera and both routes.” Under **…** allow that specific change. Only the explicit send starts the model request.
4. **Plan** shows the proposed position and waits for **Approve plan**. **Auto** tests and applies an authorised change directly. Verify the new frame or choose **Undo this change**. Chat cannot modify the external Hotaru game.

Original Codex verification, captured before the workspace was integrated — [Plan preview](docs/studio-plan/evidence/real-plan.png) · [Before and after](docs/studio-plan/evidence/real-comparison.png) · [Actual change](docs/studio-plan/evidence/crate-change.diff)

## Offline reference library

Open [Library](http://127.0.0.1:5173/?library=1&notour=1) from the top bar. The included copies contain 451 TexelAtlas rendering techniques, 203 Blueprint Bin implementation guides and 13 packs, and 216 distinct Modern Web Guidance documents. Try `water reflection`, `鏡頭震動` or `無障礙`. The original articles are in English. See [使用說明及授權](docs/offline-library.zh-Hant.md).

Reading and searching work without internet after dependencies are installed. Local copies live in [library/snapshots](studio-template/library/snapshots). Both the dev and preview servers supply the library API. A standalone copy of `dist/` does not include this Node service.

**Check for updates** opens a manager without contacting any provider. **Check GitHub** requests only that repository's main revision from `api.github.com`. **Download preview** requests the archive by exact revision from `codeload.github.com`. Only allowlisted reference files are decoded in memory. Review additions, edits and removals, then apply or discard. Approved updates are stored per collection with one rollback version under the ignored `.studio/library/`. Choose **Restore previous** to switch back. A failed update leaves the existing content in place. A detected cache integrity error falls back to the bundled copy with a warning. If necessary, stop the server and set aside that collection's cache file before restarting.

From `studio-template`, use `node scripts/library.mjs blueprint "camera shake"` to search or `node scripts/library.mjs texel --read screen-space-reflections` to read. [Optional read-only MCP](studio-template/scripts/library-mcp.mjs) uses the same data over standard input/output. No server is registered automatically. Neither interface has an update tool. This replaces the need for a remote catalogue connection for local lookups. Upstream installers, executable skills, telemetry, scanners and third-party programs are excluded.

## Privacy and rollback

- Keep keys, recordings, unreviewed files and other projects outside the template directory. The local server does not provide per-user authentication. Use it only on a trusted machine.
- Studio stores projects in the Git-ignored `.studio/projects/<id>/` by default. Custom project folders keep a private registration in `.studio/projects/<id>.location.json`. Choose a private destination outside published builds and shared repositories. Project folders have no Studio encryption or per-user access controls. Changing the game name leaves its folder in place. Export a `.studio.json` backup from the header. Import always makes a new copy. Backups contain project data, shared design objects, board types, timings, room layouts, dependencies, decision revisions, estimates, storyboard links, asset briefs and candidate files, relative engine folders, task links, saved character sources, timing drafts, sound takes and clips, and the draft, active and previous layouts and mixes. Sync your edits first. Unsynced working copies, connections, execution history, chat and game files stay separate. Use **Export scene settings** in Connections to save the ferry scene. For a complete local backup, stop the service and preserve both the private Studio directory and all custom project folders. Keep their locations stable. Studio refuses to write through a missing or replaced directory.
- Project text, assets and feedback are untrusted content. A card cannot authorise a task. The Review Queue can copy text into Tasks for manual review. Nothing monitors the clipboard or injects text into a running chat.
- Model requests are explicit. Studio uses isolated Codex turns, Claude Code in restricted safe mode, AGY text turns with file, command, web and MCP operations denied, or the fixed DeepSeek API endpoint. Each provider has its own account and retention policy. Studio validates structured replies before any supported operation. Click the selection chip or the message menu to inspect its excerpt, image pair and any quoted exchange before sending. Game UI generation uses a fresh capture of the selected screen with the applied layout. Codex uses a cloud model. The local service records submitted context, attachment identifiers, replies and results in the project. Disconnecting or closing a tab does not recall submitted data.
- AGY image handoff opens a separate interactive session in a temporary working directory. Gemini API uses the host's `STUDIO_GEMINI_API_KEY` and optional `STUDIO_GEMINI_IMAGE_MODEL`. Keep credentials out of prompts and project files. Cloud requests can use account allowance. The current verification used local substitutes for AGY and Gemini. Unreal's helper passed an offline source check only.
- The workflow creates no user-wide skills, trust entries or background services. After installation, provider connection and model checks, model requests, manual library checks and downloads, and external links can require internet. Browser preferences can be cleared for the Studio origin after saving any work. Do not clear unrelated site data.
- If you previously followed other setup instructions, separately review project trust, editor configuration, plugins, integrations, startup tools, project rules and backups with the owner. Removing this folder cannot undo those changes. Compare with a known-good configuration before restoring individual settings.
- For a code comparison, use `git diff d1836f8 -- README.md skills studio-template`. Keep the original revision for reference. Review future updates as changes to both code and instructions before running them.

## Original `OPEN_STUDIO` demo tour

These upstream screenshots illustrate the intended workflow. Some original images, models and sounds were absent from the checkout. The [local preview service](studio-template/demo/previews.mjs) displays fixed regions of those bundled reference sheets in missing demo image slots. Missing GLBs use labelled 2D previews. These approximations can be low-resolution. They never supply private project media or verified captures.

<p align="center">
  <img src="docs/studio-ideas-canvas.png" alt="Live Multi-Board Ideas Canvas faithful to Thariq (@trq212) with pink prompt notes, inline Ask AI, per-option Risk notes, draggable left toolbar, and + branch connectors" width="100%" /><br/>
  <sub><strong>Live Ideas Canvas (<code>@trq212</code> Craft)</strong> — Pure Thariq pink prompt notes with inline <strong>✦ Ask AI</strong>, per-option lavender <strong>Risk:</strong> critique cards, draggable left toolbar, <strong>✓ Pick</strong> / <strong>✕ Cross out</strong>, click-to-add &amp; <strong>+</strong> connectors.</sub>
</p>

<p align="center">
  <img src="docs/studio-game-bible.png" alt="Visual Obsidian-style Multi-Doc Game Bible Vault with Doc/Map Concept Map, embedded visuals, WikiLinks, Backlinks, collapsible AI chat, and Highlight-to-Cite" width="100%" /><br/>
  <sub><strong>Visual Multi-Doc Game Bible &amp; Concept Map</strong> — Auto-syncs from Canvas with embedded visuals/models, <strong>Doc | Map</strong> visual concept navigation, clickable <strong>[[WikiLinks]]</strong>, Backlinks, minimizable AI chat, and <strong>highlight → Cite</strong>.</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-gallery.png" alt="Scene-organized Assets Gallery with multi-expand categories and Character Dossiers" width="100%" /><br/>
  <sub><strong>Assets &amp; Character Dossiers</strong> — Filter by <strong>Scene / Place</strong> (<code>In Current Scene</code>), expand multiple categories at once, and open any character's 1-stop <strong>Model · Anim · Audio</strong> Dossier.</sub>
</p>

<p align="center">
  <img src="docs/studio-3d-markup.png" alt="3D Inspector with v1 vs v2 Compare, bottom Drawing Dock, and Drop-at-Caret inline media chips" width="100%" /><br/>
  <sub><strong>3D/2D Inspector &amp; Draw-Over Markup</strong> — Compare <strong>v1 vs v2</strong> side-by-side, circle fixes right on the model, drop images/videos/GIFs <strong>at your cursor</strong>, or use the local markup tools.</sub>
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
  <img src="docs/studio-anim-mocap.png" alt="Body Mocap, Google GNM 68-Expression Face Capture, and Dual-Angle Kling 4.5 Video-to-Rig" width="100%" /><br/>
  <sub><strong>Body Mocap, Face Capture (GNM) &amp; Video-to-Rig</strong> — Zero-suit body tracking across 4 synced views, <strong>Google GNM</strong> webcam face capture (68 expressions), and dual-angle <strong>Kling 4.5</strong> creature motion fitting.</sub>
</p>

<p align="center">
  <img src="docs/studio-sounds-lab.png" alt="Sounds Lab with Game Sounds, Live Mix Audition over Music, and Take Shortlist" width="100%" /><br/>
  <sub><strong>Sounds Lab</strong> — Audition game music, SFX, and voice clips by scene with <code>Space</code>, layer SFX live over music, and collect feedback for review.</sub>
</p>

---

## Working with the sample

- [Design and production guidance](skills/stream-game-studio/SKILL.md) covers starting points, scene comparisons and playtest notes.
- [Studio and playtest reference](skills/stream-game-studio/references/studio-and-playtest.md) distinguishes interface ideas from implemented behavior.
- For a production build run `npm run build` from `studio-template`, then `npm run preview` and open [the built preview](http://127.0.0.1:4173). Keep the security headers in the Vite config if using a different local server.
- After building, run `npm run check:writing`, `npm run check:markdown`, `npm run check:project-menu`, `npm run check:history`, `npm run check:blank-project`, `npm run check:local` and `npm run check:workspace` with installed Chrome. The checks use disposable browser storage, intercept external requests and exercise both demo and saved views. See [the full test list](docs/studio-plan/progress.md).

The historic links below are credits only. The demo does not require any of these external services.

### Built on Public AI Game-Dev Research
Credit & inspiration from public workflows, open-source tools, and demo game assets shown in the `OPEN_STUDIO` preview screenshots: **[`@poteto`](https://www.twitch.tv/potetochipz)** (4.5h live UE5 AI game-dev stream & Markdown Game Bible), **[`kevintngo`](https://kevintngo.github.io/game-dev-guide/)** (`space-hoops`, `cinderwatch`, `handcraft`, `game-dev-guide` & *The Last Lantern* assets featured in the Studio previews), **[`@trq212`](https://x.com/trq212)** (Animation Lab, Spatial Ideas Canvas & HTML Playgrounds), **[`@addyosmani`](https://x.com/addyosmani/status/2132737146096353512)** (*Shred The Halls* Pick & Tune cards, Moment Bookmarks, 3-Bot Matrix & fresh-eyes QA), **[`TexelAtlas`](https://texelatlas.wrong.systems/)**, **[`Blueprint Bin`](https://blueprintbin.com/browse)**, **[`GameDev Cheatsheet`](https://gamedev-cheatsheet.com/)**, **[`Google GNM`](https://github.com/google/GNM)**, **[`Angelo`](https://angelo.studio/)**, **[`GameFactory-3A`](https://github.com/OpenDCAI/GameFactory-3A)**, **[`JoltPhysics`](https://github.com/jrouwe/JoltPhysics)**, **[`ozz-animation`](https://github.com/guillaumeblanc/ozz-animation)**, **[`Recast Navigation`](https://github.com/recastnavigation/recastnavigation)**, **[`meshoptimizer`](https://github.com/zeux/meshoptimizer)**, **[`AnyWater`](https://github.com/apekshik/anywater)**, **[`charpipe`](https://github.com/bakboem/ai-3d-character-pipeline)**, **[`gamedev-craft`](https://github.com/ndragun92/gamedev-craft)**, **[`Chatterbox`](https://github.com/resemble-ai/chatterbox)** / **[`Seed-VC`](https://github.com/Plachtaa/seed-vc)** / **[`Voicebox`](https://github.com/jamiepine/voicebox)** / **[`Qwen3-TTS`](https://github.com/QwenLM/Qwen3-TTS)**, **[OpenAI *Afterlight*](https://developers.openai.com/blog/building-afterlight-with-astra)** & **[*Void Explorer*](https://developers.openai.com/blog/how-to-build-games-with-astra)**, **[`@BlendiByl` (`Motion Lab`)](https://patch.gg/blendi/motion-lab)**, **`@0xMovez`**, **`@offsyntax`**, **`@Stefan_3D_AI`**, **[`humanoit`](https://github.com/azakhary/humanoit)** (MIT browser 3D human creator & MCP), **[`pixel-agents`](https://github.com/pixel-agents-hq/pixel-agents)** / **[`claw-empire`](https://github.com/GreenSheep01201/claw-empire)** / **[`claude-office`](https://github.com/paulrobello/claude-office)** / **[`bulletproof-sh.ctrl`](https://marketplace.visualstudio.com/items?itemName=bulletproof-sh.ctrl)** (live pixel-art agent office engines), plus open-source patterns from **[`satura-space`](https://github.com/saturadev/satura-space)**, **[`playtest-lab`](https://github.com/miandbits/playtest-lab)**, **[`draum`](https://github.com/prometheion/draum)**, **[`ludo-npc-ai`](https://github.com/koronto11/ludo-npc-ai)**, **[`Juicee`](https://github.com/Kelpekk/Juicee)**, **[`xikhar/pixelcore`](https://github.com/xikhar/pixelcore)**, **[`theisegoria`](https://github.com/theisegoria/game-development-studio)**, **[`GATalk`](https://github.com/WrayMark/GATalk)**, **[`glitchless`](https://github.com/glitchless-gg/glitchless)**, and **[`ohmygame`](https://github.com/WhiteTowerAI/ohmygame)**. Independent open-source MIT playbook — not affiliated.
