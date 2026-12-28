# Studio user guide

[README](../README.md) · [繁體中文](studio-plan/guide.zh-Hant.md) · [Credits and licences](../CREDITS.md)

| I want to… | Start here |
| --- | --- |
| Make my first plan | [Start Studio](#start-studio) · [Saved projects](#start-a-saved-project) · [Write and format](#write-directly-in-game-bible-and-canvas) |
| Resume a project | [Commands and preferences](studio-ux.md) · [Local drafts](studio-ux.md#recover-a-private-draft) · [Second monitor](studio-ux.md#use-two-monitors) · [Link references](workspace-references.md) · [Archive or restore](project-archive.md) |
| Work with a teammate | [Host and join](#work-with-a-teammate) · [Roles and private feedback](shared-workspace.md) · [Concurrent edits and shared AI](#edit-and-play-together) |
| Design a menu | [Create and link screens](#prototype-a-menu-in-game-ui) · [Edit layers with Chat](#edit-a-layout-in-chat) · [Anchors, components and device previews](studio-plan/responsive.md) |
| Organise my work | [Document tree and map](#organize-game-bible-documents) · [Split the editor](#split-the-editor) · [Maximize Chat](#focus-and-maximize-chat) · [Chat history and folders](#find-a-conversation-or-a-project-folder) · [Delete a document](#delete-a-game-bible-document) · [Rename or remove a project](#remove-or-rename-a-project) · [Backups](#privacy-and-rollback) |
| Work outside Studio | [Markdown files](project-files.md) · [Split a page](project-files.md#split-a-long-overview) · [Tags](project-files.md#organise-with-tags) · [Claude Code sessions](project-files.md#resume-in-claude-code) |
| Design on Canvas | [Racing game](#design-a-game-without-a-story) · [Village sketch](#sketch-a-village-and-discuss-it-on-canvas) · [World and routes](#walk-a-world-and-check-design-decisions) |
| Test an idea | [Combat and art direction](#test-one-game-mechanic-and-its-art-direction) · [Linked workshop](#take-one-design-change-into-a-playable-test) · [Ferry comparison](#try-an-authorised-scene-edit) |
| Prepare artwork and feedback | [Asset batch and consistency checks](asset-batch.md) · [Animation and event mixing](studio-plan/clips-and-cues.md) |
| Test your own game | [Connect an engine](engine-bridge.md) · [Implement a requirement](game-code.md) · [Compare and restore design versions](design-versions.md) |
| Work with an agent | [Project access](#give-chat-project-access) · [Edit assets](#edit-assets-and-review-generation) · [Models](#choose-a-model-and-asset-providers) · [Remaining usage](#check-remaining-usage) · [Engine files](#plan-a-scene-and-hand-it-to-another-agent) · [Offline guides](#offline-reference-library) |
| Try the separate Hotaru game | [Setup and play](#play-the-external-rpg) · [Links](#connect-a-design-decision-to-its-visual-reference) · [UI](#design-the-game-interface) · [Teahouse, animation and sound](#try-the-teahouse-study) · [Characters](#make-and-try-a-character) |
| Work on Studio | [Contributor guide](../AGENTS.md) · [Development and checks](#development-and-checks) · [Original demo gallery](upstream-gallery.md) · [Test history](studio-plan/progress.md) |

## Start Studio

**Windows desktop.** The [Windows app](windows-desktop.md) runs from a per-user installer or an extracted portable ZIP. It uses its own local profile and includes the runtime. Close the host application when you finish. Use **Settings → Check for updates** to check a trusted published release when available. Downloads and installation require separate choices.

**From source**

For a first install, follow [Run Studio](../README.md#run-studio). A normal clone opens the default branch, `main`. Use Node.js 22.12 or newer and npm. Review the [package manifest](../studio-template/package.json), [lockfile](../studio-template/package-lock.json) and [Vite configuration](../studio-template/vite.config.ts) before installing. `npm ci` replaces the local `node_modules` folder and can download packages from npm. The flags in the setup command disable lifecycle scripts, audits and funding prompts.

To restart Studio after installation, run these commands from the repository root.

```sh
cd studio-template
npm run dev
```

On a configured Windows checkout, double-click [Studio.cmd](../Studio.cmd). It opens the running local workspace or starts it on port 5173. It does not install packages. Keep the server window open while working. Use Ctrl+C there to stop it. Automatic captures and browser checks need installed Google Chrome with WebGL support.

Open [Studio](http://127.0.0.1:5173/). Use the numeric loopback address. Both the development and built preview need the local Node service. Copying `dist/` alone cannot provide project storage, engine controls or chat.

Use the sun or moon in the top bar to switch between light and charcoal dark mode. In [**Settings**](studio-plan/evidence/settings.png), choose **English** (default) or **繁體中文**. Your browser saves both choices. Project text and existing chats keep their original language. **Settings → Credits and licences** opens [the attribution page](http://127.0.0.1:5173/?credits=1) in another tab. The licence texts are available locally. Following an external source link opens the corresponding website.

### Update an existing checkout

Keep your existing checkout so Studio can find its local projects. Wait for **Saved**, resolve any Markdown conflicts, copy unsent drafts and stop the server. [Back up your project](#what-to-back-up) before changing versions. Save any local code changes separately.

From the repository root, check that `origin` points to `orangeegg-sandbox/xqc-ai-game-studio`. The first line of `git status -sb` shows your branch and its tracking branch.

```sh
git remote -v
git fetch origin
git status -sb
```

- **Already on `main`?** Run `git pull --ff-only origin main`. This includes [full-window Chat](#focus-and-maximize-chat) and [Game Bible split editors](#split-the-editor).
- **On a development branch?** Run `git log --oneline origin/main..HEAD` to check for commits unique to your branch. If your work is saved and the list is empty, run `git switch main` followed by `git pull --ff-only origin main`. If you still rely on unmerged changes, stay on your branch until you have reviewed them. Older builds can reject newer project formats.

If Git reports a missing tracking branch or divergent history, review your local commits before continuing. After updating, repeat the [installation and launch steps](../README.md#run-studio) from inside `studio-template`, starting with `npm ci`. Refresh any open Studio tabs and re-enter temporary provider keys if needed.

## Start a saved project

The home page opens a temporary demo. To keep your work, choose **Studio ▾ → My projects → New project** or open [My projects](http://127.0.0.1:5173/?projects=1) directly. Give your project a name. You can [choose a parent folder](#find-a-conversation-or-a-project-folder) or use the default.

New projects offer **Get started**. Each step opens the relevant editor. Reopening a saved project restores your workspace and selection when they still exist. A direct link takes priority. **Ctrl+Shift+P** opens [Actions](studio-ux.md#find-an-action-or-open-a-record) and **Ctrl+K** searches across the project. In a formatted editor, **Ctrl+K** edits a web link. Use **Ctrl+,** to adjust keyboard shortcuts, language and reading size.

For a project saved to a custom folder, close the previous editor and choose [My projects → Open Studio folder](project-files.md#open-an-existing-studio-folder). Select the folder containing `project.json`, then **Review folder → Link and open → Review files → Sync now**. Changes are saved in place. For an independent copy or a project inside another profile’s private storage, use **Export backup** or [Project archive](project-archive.md) in the original profile and **Import backup** in this one.

Try one small design decision first. In Game Bible, write “The player can see the bridge before choosing a path.” Drag the [chain icon](workspace-references.md) to Canvas or choose **Link current selection** in Actions. Pick a board, sketch two routes and add a task to check the sightline from the spawn point. You can now change the sketch, discuss the rule and record a test without choosing an engine.

For a prepared exercise, [Lantern Harbour](../examples/lantern-harbour/README.md) includes a design and a separate game folder. Run `npm run pack:harbour` in `studio-template/` to create the ZIP. Extract it outside Studio, import `Lantern Harbour.studio.json` and preview **Game UI → Departure gate**.

### The seven workspaces

- **Game Bible** opens the full-page editor for your saved project. Organise requirements into documents and sections. Use **Preview** to read or cite text. The separate panel icon beside Game Bible opens the same document alongside another workspace.
- **Canvas** shows the visual references for your design. Use **New Board** for a top-level board or **+** beside an existing board for a child. Click empty space to add a card. **Link to Game Bible** connects a board to one or more sections. A section can also open or create its own board.
- **Assets → Asset library** links design briefs, image, sprite, static GLB and audio candidates to scenes and Bible sections. **Character sprites** edits and exports PNG sheets, JSON timings and layered Aseprite documents. Start at **Character sprites → New character** to trace or import your own artwork.
- **Game UI → [New screen](studio-plan/evidence/project-ui-empty.png)** creates an **Interface** in Game Bible. [Compose layers and preview navigation](#prototype-a-menu-in-game-ui), pin the design to Canvas or compare the draft with its reference. Connected Hotaru projects have a [dedicated in-game editor](#design-the-game-interface).
- **Animations** creates [sprite clips](studio-plan/clips-and-cues.md) from PNG sheets. Set a frame range, adjust timing and bind feedback to a frame. Existing character timelines and layered Aseprite exports remain available.
- **Sounds** provides a sound library and an [event mixer](studio-plan/clips-and-cues.md#mix-an-event). Import audio or save a local preset. Mix up to eight tracks and trigger a UI pulse, flash or shake. The seven-event Hotaru mix remains available to compatible projects.
- **Tasks** saves a four-column board with links to reviews, UI layers, designs, scenes, clips and sounds. **Queue → Copy notes to Tasks** keeps the text in the project. Attachment previews and the manual queue stay in the browser session.

### Tools shared across workspaces

- **Canvas → Project tools** opens Flow, World Editor and Rules when you need routes, room layouts or gameplay rules. **Compare** still connects the design and gameplay with the same versioned image review.
- **Chat** shows the selection and project excerpts for each message. Use **Local planner** offline or choose **Codex**, **Claude Code**, **Antigravity (AGY)** or **DeepSeek API** for a model response. Review linked changes across tabs, rehearse a route before approval, or use Auto for supported edits. Chat can also propose Hotaru UI drafts and a specific change to the ferry crate.
- **Last Lantern** and **Space Hoops** are the original temporary demos. Opening a tab in a saved project never adds those games’ screens, tracks or artwork. See the [original gallery](upstream-gallery.md) for the prototype designs.

[Editing a large project](studio-plan/large-workspace.md) covers searching offscreen cards, the collapsible document tree, Chat at laptop widths and how to measure interaction speed.

## Prototype a menu in Game UI

In a saved project, create **Ticket counter** and **Ferry gate** using **Game UI → New screen**. Give each a short description of the player's next action. The screens are Game Bible sections. Rename one in Game Bible and its name changes here too. Opening Layout or Preview alone leaves a blank project untouched.

![Ferry gate in Layout. The button layer opens Ticket counter.](studio-plan/evidence/screen-layout.png)

1. On **Ticket counter**, use **Start layout → Text** and type `Choose a ticket` in **Display text**. Return to **Ferry gate**. In [Reference](studio-plan/evidence/project-ui-owned.png), upload a picture with **Add reference**, then choose **Use as background** for a locked, full-frame copy. You can also start with a blank layout. **Image** accepts local uploads, reference art and library versions.
2. In **Layout**, add a panel, a text label, a meter or a button. Drag a layer to move it. Drag its corner to resize. The arrow keys move a focused layer by one pixel, or ten with **Shift**. Use the inspector for exact values, colour, opacity, visibility, locking, duplication and stacking order. Undo and redo use Studio's project history.
3. Select the button and enter `Buy a ticket`. Set **Open screen → Ticket counter**. In **Preview**, click the button, then the back arrow. This tests navigation within Studio. It does not run game logic or change engine files.
4. Choose [Compare draft](studio-plan/evidence/screen-compare.png) to save the reference as A and a clean layout picture as B. With no reference, add A in Compare. Annotate the pair and use **Edit layout** to return. A changed draft adds a version and keeps earlier marks. **Reference → Compare** also accepts your own gameplay screenshot. **Export PNG** downloads the current frame without editing handles.

The editor supports 64 layers per screen and frame dimensions from 240 to 1,920 pixels. Select the frame size below the canvas to edit the background or resize all layers. In a narrow workspace, use the screen selector above the canvas and the layer selector below. The same layout is saved in project backups. Keep the backup if you need to edit the layers again.

Use [responsive layouts](studio-plan/responsive.md) to keep a timer inside the safe area, group its parts into a panel and reuse it on another screen. Try a long label in portrait and ultrawide Preview. **Checks** takes you back to clipping, size and button issues without resizing the saved design.

To [share a style across screens](studio-plan/responsive.md#share-a-style-across-screens), mark a panel as a **Reusable component**. On the second screen choose **Components → Link styles for manual updates → Insert linked copy**. After changing the source, select the copy and choose **Review styles → Apply styles**. The copy keeps its wording, layout and button destinations. Use **Detach styles** to keep its current look independently.

Use **Open in Game UI** on an Interface in Game Bible to return to the design. To follow up on a control, select it and choose **Create task** in the inspector. **Tasks → Open linked item** returns to the same layer, even after a rename. A deleted layer makes that link unavailable.

### Edit a layout in Chat

Choose **Local planner → Plan → Project access → Edit project** with a screen selected. Try `Add button "Continue"`. Approve the proposal, select the new button and try `Set layer text to "Board the ferry"`. Check the screen and layer in the Chat selection before sending. **Ask** with editing enabled and **Plan** require review. **Auto** applies supported layer changes directly.

With project access, a connected model can also propose placement, colours, type size, meter values, links and existing PNG candidates. It receives a bounded description of visible layers. To discuss the pixels, explicitly attach an image or use Compare. Locked layers must be unlocked in Studio. **Human only** excludes the screen from agent context. Marking source artwork private also protects linked draft pictures. The generated section of the [Markdown page](project-files.md) describes visible layers and is edited through Studio.

## Work with a teammate

Sharing starts off. A host can share one saved project with up to 12 guests for up to 12 hours. Keep the host's Node service running. You can reload the host tab or move to another workspace while someone else writes.

**Choose the invitation role before hosting.** Viewer and Reviewer get a filtered reading view. Reviewers can also comment and pin feedback to images. The default Editor role permits editing and exporting the entire design, including **Human only** content. Reserve Editor for people you trust. See the [role table and review workflow](shared-workspace.md).

**Guest AI access** starts off for every session. Editors can still use the offline planner. The host can enable account use for eligible editors and choose **Local only** for an individual. A participant promoted to Editor starts with local tools. Revocation cancels pending requests where possible. Requests already processed may count towards usage. Viewers and Reviewers cannot use the host account.

1. Open a saved project and choose [**Settings → Collaboration**](studio-plan/evidence/settings.png).
2. Pick [**This computer only** or **Internet**](studio-plan/evidence/collaboration-start.png). The first option works in another browser on the host. For **Internet**, install [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) on the host and make sure `cloudflared --version` works. Restart Studio after installing it. No router changes are needed.
3. Check **Invitation role** and click **Host session**. Allow time for the guest interface to start. Copy the invite link and send the access code separately. Use **Copy access code** to keep it masked while screen sharing. **Show code** reveals it in the host panel. The host terminal also prints the link and code, so keep that window off your stream.
4. Your teammate opens the link, enters a display name and code, and chooses **Join Studio**. Refreshing the same browser keeps the session. The name identifies activity and is not a verified identity.

![Guest entry screen with a display name and a separate masked access code](studio-plan/evidence/collaboration-join.png)

Internet sessions use a [Cloudflare Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/). This temporary testing service has no uptime guarantee. Cloudflare handles HTTPS traffic, including the code and project data. Share only material suitable for this service. Studio creates a separate guest server. Keep the normal Studio ports and your game folders private.

### Edit and play together

The following editing features are for the host and trusted Editors. On the same Game Bible section or Canvas board, **Participants → Share my cursor** controls live pointer sharing. Positions expire when idle and stay out of the project history.

- **Game Bible, Canvas, Game UI and Tasks** save to the host. Each browser keeps its own selection and workspace layout. Studio merges independent edits by record ID. Content appears after saving. Overlapping edits open a [side-by-side review](studio-plan/evidence/collaboration-conflict.png). Pick a version for each conflict and choose **Apply choices**. If linked records cannot be merged safely, **Export draft** before reopening. Undo skips edits that would overwrite a teammate's changes.
- **Assets** accepts images, audio and static GLB files. The same project size limits apply. The guest service also limits uploads and chat request bodies to 128 MB per joined session. The host handles native tool windows, engine connections, external Markdown conflict review and project deletion.
- **Shared chat** starts a fresh conversation. Editors see it by default. The host can switch to it from the Chat header. Messages and attachments in this conversation are visible to the host and Editors and remain in the host's project history. Other host conversations, native transcripts, folder paths, account settings and usage stay private. Provider and model selection, [project access](#give-chat-project-access), approvals and one-click generation still apply. A temporary DeepSeek key stays with its original browser session.
- **Preview → Play story preview** runs a Three.js snapshot in the guest browser if the project has a start scene. Launch it again for later edits. [Engine files](#plan-a-scene-and-hand-it-to-another-agent) also provides downloads. A hosted session does not synchronise native engine folders or stream the host's game.

Open the [**Participants** panel](studio-plan/evidence/collaboration-host.png) from the top bar to see who joined, the current workspaces and recent activity. **New code** keeps existing participants connected. **Disconnect** removes one participant and rotates the code. Guests can **Leave session**. **End session** closes the invite for everyone. Wait for **Saved** before ending. Closing the host browser alone leaves the session running. Ending access cannot recall a copy already downloaded or reverse provider charges.

## Organize Game Bible documents

Save a [named version](design-versions.md) under **Overview → Version history** before a large reorganisation. Compare two milestones or restore selected records while keeping later work elsewhere. A restore creates its own recovery point.

In **Game Bible**, the left panel shows a collapsible document tree. **Overview & Core Loop** is the home page. Direct links to `[[Battle System]]` and `[[Character System]]` from Overview put both pages on the same level. A link from Battle to Character appears as a dashed arrow. This example uses sample text and tags.

![The four child pages share one row in Map. The selected page’s outline, tags and children appear on the right.](studio-plan/evidence/document-map.png)

- **Add a page.** Hover over a row and choose **+** to create a child. **New document** creates an independent page that can later follow wiki links. Use the arrow keys on document names to navigate. Studio remembers collapsed branches in this browser.
- **Rename a page.** Right-click a document in the tree, on the map or in the tab bar and choose [Rename document](studio-plan/evidence/bible-document-menu.png). You can also focus its name and press **F2**. Enter a unique name in the [rename dialog](studio-plan/evidence/bible-rename.png) and press **Enter**. **Esc** cancels and **Ctrl+Z** undoes a rename. Studio updates the [managed Markdown file and links](project-files.md#open-a-saved-project). **Overview & Core Loop** keeps its fixed name.
- **Move a page.** Drag it onto its new parent or use **⋯ → Move document**. **Top level** keeps it separate. **Automatic from wiki links** restores the inferred position. A manual position is saved in the project and its backups. Moving a page keeps its Markdown text, links and visibility settings. Use **Ctrl+Z** to undo.
- **Find a page.** Search names and notes, or use **Filter**. All selected tags must appear on the page or its sections. **Untagged** finds pages with no tags on either. [Filtered results](studio-plan/evidence/document-filters.png) keep their ancestors visible, even under a collapsed branch. Remove a chip to change the filter.
- **Inspect a page.** Click a card in **Map** to inspect its outline, tags, children and incoming links. Double-click a card, press **Enter** on it or choose **Open Doc** to edit. The [right inspector](studio-plan/evidence/document-inspector.png) also works in **Doc**. On narrow screens, use the panel button to open it.
- **Explore the map.** **Project** shows every page. **Local** limits the view to the active page, its parent, children and directly linked pages. Switch between top-down and left-to-right, drag the background to pan or use **Fit**. **Links** toggles dashed references. Solid lines always show the same parents as the tree.

Existing pages follow the shortest route from Overview. Stable document order settles ties. An unlinked page stays at the top level. A loop gets one route through the tree and the remaining references stay visible as links. A manual parent takes priority over automatic placement. Deleting a page keeps its child documents.

In **Doc**, the left tree switches pages. The right inspector lets you jump to a section or heading within the current page. Use **Add tag** below the title or in the inspector. The **Edit**, **Markdown** and **Preview** controls appear in **Doc**.

![Doc view showing the same four linked pages, editable Markdown and an outline in the right inspector](studio-plan/evidence/document-inspector.png)

## Split the editor

Open a saved project's **Game Bible** in the top bar. If you are reading in the Canvas drawer, choose **Full Page** first.

1. Open a character page. Drag **Party System** from the tree to the middle of that editor or onto its tab strip to open another tab. Use **+** beside the tabs to switch tabs, open an existing document or choose **New document** for a blank page.
2. Switch back to the character tab. Drag **Character System** onto the right edge of the editor. Drop when the right half lights up. You can also choose **Open parent to the right** beside the character’s breadcrumb.
3. Drag **Overview & Core Loop** onto the [lower edge of the right pane](studio-plan/evidence/bible-tabs-drop.png). Only that pane splits. Choose **Preview** in the lower pane, then return to the character tab on the left.

![A character draft on the left, its parent in Markdown on the upper right and the game overview on the lower right](studio-plan/evidence/bible-splits.png)

The accent line marks the active tab. Clicking a tree entry switches to its tab in the active pane or replaces that pane’s current tab. Dragging onto another **tree row** changes the hierarchy. Dropping in the **editor** only changes your layout. The inspector and Chat follow the active page. Two views of one document share edits immediately.

| Action | Control |
| --- | --- |
| Open another tab | **Ctrl+click**, middle-click or right-click a tree entry and choose **Open in new tab**. On macOS use Command in place of Ctrl. |
| Arrange tabs | Drag a tab to a gap in the strip or to another pane. Hold **Ctrl** while dragging to keep a copy in the original pane. Drop at the left, right, top or bottom edge to split. |
| Use the keyboard | Focus a tab. **Left/Right** switches tabs, **Home/End** jumps to the first or last tab, and **Alt+Left/Right** reorders tabs. **Shift+F10** opens the document menu. |
| Close a tab | Click its **×**, middle-click the tab or press **Delete** on the focused tab. The document stays in the tree. One editor always stays open. |
| Show the current page twice | **Split right** (`Ctrl+Backslash`) or **Split down** (`Ctrl+Shift+Backslash`). |
| Open another page beside the current one | **Alt+click** its name in the tree or breadcrumb. **Alt+Shift+click** opens it below. |
| Resize or balance | Drag a divider, or focus it and use the arrow keys. Double-click it to divide the space equally. |
| Concentrate on one page | **Maximize pane** keeps the others open. Choose **Restore panes** to bring them back. |
| Remove a view | **Close pane** (×) leaves the document intact. Close all but one to return to the normal editor. |

Studio supports up to eight panes. This browser remembers tab order, editing modes, the active document in each pane and divider sizes. A saved map pane returns to its document when reopened. Layout changes stay outside the Markdown files and project backup. On small screens, scroll the tab strip with the mouse wheel or maximize a pane.

## Write directly in Game Bible and Canvas

Open a saved project's **Game Bible**. [Edit](studio-plan/evidence/bible-rich-edit.png) keeps headings, bold text, tables and lists rendered while the cursor is in the page. Type `##` and a space for a heading or `1.` and a space for an ordered list. The outline includes headings inside sections. Select a short line and choose **Heading** to promote it without formatting the following text.

- Use **Ctrl+B** or **Ctrl+I** for emphasis. **Ctrl+K** inside a Game Bible paragraph edits a web link. Use **Link Doc** or `[[Balance]]` to reference another document.
- **Tab** indents the current line or selected items. **Shift+Tab** moves them back one level. To put four numbered systems under a bullet called “Systems”, select those four items and press **Tab** once. This works in Edit, Markdown source, Canvas cards and Chat. [See the nested list and a chat draft](studio-plan/evidence/outlines-chat.png).
- In a visual table, **Tab** moves to the next cell. In a code block it indents code. Press **Esc** to leave the editor and use **Tab** to reach the next control.
- [Markdown](studio-plan/evidence/bible-md-source.png) opens the section source with a live preview. Insert a UTF-8 Markdown file at the caret, copy the source or download that section as `.md`. [Preview](studio-plan/evidence/bible-md-preview.png) hides the toolbar for reading and citing.
- Click an [Idea Card or Pink Note](studio-plan/evidence/canvas-typography.png) to type directly into formatted text. For a numbered list, **Enter** continues the list. The card and its connectors adjust to the text. [Agent comments](studio-plan/evidence/canvas-agent-notes.png) and pinned designs use the same reading styles.
- Existing sections stay intact when switching views. A visual edit saves the body as Markdown and can normalise list formatting, whitespace and escaping. Structured tables, attached images, links between boards and sections, and access settings remain project data. Use **Export backup** to keep those alongside the text.
- The editor uses Tiptap and ProseMirror. Inter and Noto Sans TC cover interface text and notes, with JetBrains Mono for code. [Editor and font licences](../studio-template/public/editor-licenses.txt) are bundled locally.

### Paste images in Game Bible

1. Copy a screenshot or picture. In a saved project, click inside a section in **Edit** or **Markdown** and press **Ctrl+V** or **⌘V**. You can also choose **Insert Media**. An image replaces any selected text. Studio accepts PNG, JPEG and WebP files up to 16 MB each.
2. In **Edit**, click the picture to open [Image settings](studio-plan/evidence/bible-image-settings.png). Give it alternative text and choose left, center or right alignment. Set width or height in pixels to keep the original proportions. Set both to choose an exact shape. **Reset size** restores the stored dimensions. Pictures scale down to fit the page.
3. Choose **Save**, then **Preview** to read the page or **Markdown** to inspect the link. **Remove image** removes that occurrence. **Ctrl+Z** undoes the edit.

Studio stores a local PNG in the project's [media folder](project-files.md#inline-images), with a maximum long edge of 1,920 pixels. Pasting requires no AI provider. A remote image link displays its label. **Download Markdown** saves the section text and relative links. Use **Export backup** to take the referenced images with you.

## Delete a Game Bible document

Right-click the document name or click **⋯** beside it, then choose [Delete document](studio-plan/evidence/bible-document-menu.png). You can also press **Shift+F10** on a focused document. The same menu works in the docked Game Bible and on document nodes in **Map**. **Overview & Core Loop** is the permanent home document.

Check the document name and section count in the [confirmation](studio-plan/evidence/bible-document-confirm.png). By default, deleting an unlinked document removes its sections. Select **Keep sections in Overview & Core Loop** to retain them. If another part of the project uses any section, Studio offers **Move sections and delete document** to preserve all the sections, links and privacy settings. Wiki links to the deleted document remain in the original text.

In a saved project, **Ctrl+Z** restores the document and its sections during the same session. **Ctrl+Shift+Z** reapplies the change. Reloading clears the undo history.

## Focus and maximize Chat

In a saved project, select a Game Bible section and click **Chat**. Its title appears under the conversation name. [Drag the side dividers](studio-ux.md#resize-the-side-panels) to resize the document tree and Chat. Double-click either divider to reset it. In this example, the designer is checking whether players can recognise the boarding signal with the sound muted.

![Docked Chat beside the Boarding bell section. The maximize button is just to the left of the close button at the top right of the dock.](studio-plan/evidence/chat-panel-dock-en.png)

Click the diagonal arrows beside **×** to give the conversation the entire Studio window. You can also **Shift-click Chat** in the toolbar to open this view directly. The selected section moves above the input box. The unsent line about keyboard focus stays in the draft.

![A full Studio conversation with the project’s pinned and recent chats on the left, a formatted answer in the centre and the active Game Bible section above the composer. The reply is from an offline test.](studio-plan/evidence/chat-panel-en.png)

| Action | Shortcut |
| --- | --- |
| Open Chat or focus the message box | **Ctrl+Alt+I** |
| Maximize or restore while in Chat | **Ctrl+Shift+Enter** |
| Restore the dock from the full panel | **Esc** or **Dock**. Close any open menu or dialog first. |
| Close Chat and return to the Studio toolbar | **×** in the top right |
| Move Chat to a second monitor | Choose **Open Chat in a separate window** beside **Dock**. Keep the main window open. |

- Use **New chat** for a different topic. Search the current project, select a category, or hover over a conversation to pin or rename it. The icon next to the title hides the sidebar. In a narrow window the sidebar folds away. Click the conversation title to open the [full catalogue](#find-a-conversation-or-a-project-folder).
- The same conversation stays open as you resize it. Your unsent text, attachments, model, approval mode and reading position carry across. A [running reply](studio-plan/evidence/chat-panel-working.png) continues without a second request. A [plan awaiting approval](studio-plan/evidence/chat-panel-plan.png) still requires your decision.
- **Dock** or closing the [separate window](studio-ux.md#use-two-monitors) returns to the editor. The same request and message stay open.
- Private Chat restores unsent text and ready direct attachments for each project, conversation and selection in the same browser or desktop profile at the same address. Use **Settings → Local drafts** or **Chat history → Local drafts** to [review, copy or clear drafts](studio-ux.md#recover-a-private-draft). Restoring never sends a request. Save important text separately if storage is unavailable. Shared Chat, restricted selections and standalone briefs are excluded.
- An invited editor can expand the shared chat. The host’s private conversations stay out of the guest window.

### Run chats in parallel

Start a request and select **Running chats → New parallel chat**. You can also choose **New chat** in the sidebar. Select the model and approval mode for the second conversation. For example, one agent can work on a playable scene while another prepares an asset brief. Each request may use provider allowance.

![Three conversations active in the same project. Each row shows its provider, mode and Stop button.](studio-plan/evidence/chat-parallel.png)

Click a row in **Running chats** to switch conversations. Press **Stop** beside a specific row to stop only that turn. You can draft the next message while one turn runs in the same conversation. The other conversations keep working when you switch. A shared room has one shared conversation.

Give each agent a distinct task. Studio checks independent design edits against the latest saved version. If the same file or record changes and Studio cannot safely apply the result, review the latest version before resending. Stopping a turn cannot reverse a completed write or usage already incurred.

## Keep a workflow and its rules with one game

Open **Settings → Skills & rules** or type `/skills` in Chat. Attach a Markdown reading and type `Add this project skill`. Try `/rule Character height = 64 px` to save a confirmed value in Game Bible. The [project intelligence walkthrough](project-intelligence.md) covers automatic matches, one-time exceptions, native installation for Codex and Claude Code, and resuming an implementation plan from Tasks.

## Write a formatted chat message

In a saved project, open **Chat**. Type `##` and a space for a heading or `-` and a space for a bullet. **Shift+Enter** continues a list or starts a new line. Press **Tab** on the new item to nest it and **Shift+Tab** to move it back. **Enter** sends the message.

Use **Ctrl+B**, **Ctrl+I** and **Ctrl+K** for bold, italic and a link. The **`</>`** button switches to Markdown source. Use it to check literal code or paths, then choose **Edit formatted message** to return. An exported brief starts in source mode. **Review message** shows the outgoing text before you send.

[Sent messages and replies](studio-plan/evidence/outlines-history.png) keep their formatting when you reopen the chat. **View sent content** shows the original Markdown. The example reply is from an offline test.

## Find a conversation or a project folder

Use **Project overview → Markdown files** to open the design index and check sync status. Outside agents can follow the project's `AGENTS.md` or `CLAUDE.md`. See [file structure, automatic imports and recovery](project-files.md).

- Click the title at the top of **Chat** to open [Chat history](studio-plan/evidence/chat-catalogue.png). Search messages or attachment names, filter by workspace, pin a conversation or use the pencil to edit its title and category. **New chat** starts a separate conversation. Earlier Studio messages remain together in the original conversation.
- Reopening a chat loads local history without replaying messages. The [usage indicator](#check-remaining-usage) can check account limits separately. Use **Quote this exchange** to include one earlier question and reply in a new request. Check the current selection under the title in the dock or above the input in the full panel. Each past message retains its own original context.
- **Claude Code** also retains a native conversation by default for new chats. The terminal icon shows its name, project folder and resume command. Turn this off in **Chat → … → Keep this chat in Claude Code**. See [what the CLI remembers](project-files.md#resume-in-claude-code).
- In [New project](studio-plan/evidence/locations-preview.png), leave **Save in** empty for the default location or paste an existing local parent path. On Windows, **Browse** opens the File Explorer folder picker. Search or press **Alt+D** to paste a path in the address bar, then press **Enter** and choose **Select Folder**. **Cancel** keeps the previous path.
- Adjust **Folder name** and check the destination before choosing **Create project**. Studio creates a fresh folder and refuses to overwrite an existing one. If the picker stops responding, use **Cancel picker** and paste the path into **Save in**.
- To continue with an existing Studio project in another profile, close the previous service first and use the [existing project folder workflow](windows-desktop.md). Its past chats are reference material. Reconnect external games and providers explicitly. Detaching keeps the original folder intact.
- Click the project name to see **Project overview → Project folder**. Copy the path or choose **Open in File Explorer**. The **⋯** menu beside a saved project in **My projects** also opens the folder. This folder holds the Studio plan, assets, private communications and attachments. Choose an engine output folder separately under **Engine files**.

## Remove or rename a project

Open [My projects](http://127.0.0.1:5173/?projects=1) and choose [⋯ beside the saved project](studio-plan/evidence/project-actions.png).

- **Rename project** changes the name shown in Studio. The project ID, folder and conversation history stay in place.
- **Remove from list** hides the entry and keeps the entire folder. Use **Undo** immediately, or open **Removed projects → ⋯ → Restore to list** later. A project already open in an editor remains usable.
- **Delete project and files** permanently deletes the displayed folder and everything inside it, including chat history, attachments and manually added files. Check the full path, type the exact name and press **Delete permanently**. Game files and exports outside that folder stay in place. If another tab changes the project, review the files again before confirming.

## Choose a model and asset providers

In a saved project open **Chat**. Use the [bottom-right picker](studio-plan/evidence/chat-live-recent.png) to choose a recent model, set the thinking effort or search **All models** across providers. [Versioned options](studio-plan/evidence/chat-live-versions.png) pass the exact model ID. Default and Latest may change at the provider. Studio checks setup automatically on first send and remembers verified providers separately for this session and project. The screenshots use simulated providers. Your model list and available effort levels depend on your setup.

- **Settings → Providers** controls browser defaults and [per-project permissions](studio-plan/evidence/chat-live-settings.png). **Check setup** is optional. Codex uses the local ChatGPT login. Claude Code can return resolved model IDs. AGY lists variants by effort. AGY chat and DeepSeek V4 Pro are text-only.
- Add images or UTF-8 documents with **+**, paste or drop. Preview attachments before sending. Press Enter to send and Shift+Enter for a newline. **…** opens the message review, scope and handoff controls. A direct attachment stays with that message in local history. Only a [project archive](project-archive.md) with **Chats and attachments** selected carries it to another profile.
- Use the [shield menu](studio-plan/evidence/chat-live-mode.png) to choose **Ask**, **Plan** or **Auto**. [Project access](#give-chat-project-access) controls whether Chat can propose edits. Open the [activity timeline](studio-plan/evidence/chat-v2-progress.png) to follow work. [Formatted answers](studio-plan/evidence/chat-v2-reply.png) use Markdown parsed locally with the MIT-licensed Marked lexer. React renders a limited set of elements and treats raw HTML as text.
- **DeepSeek** accepts a temporary key through the key icon. It is held in the local server's browser session. Reloading starts a new session. **Forget key** removes the current session key. For a persistent setup define `STUDIO_DEEPSEEK_API_KEY` in the host environment before starting Studio. Never put a key in a Vite client variable, the project or a chat message.
- **Images** can start with Codex Image, Antigravity Image, Gemini API or manual import. Override the starting choice inside the asset, sprite or UI reference editor. **3D model** and **Audio** choose the primary library action. Save a local WAV candidate from a Sounds Lab cue or import a clip. No video generation adapter is installed.
- **Assets → Asset batch** provides [local pixel conversions, 3D reliefs and individually approved provider requests](asset-batch.md). Meshy uses an optional host installation. Check the active generator, model, reference and final prompt on each item.

[Traditional Chinese provider guide](studio-plan/providers.zh-Hant.md) · [Image providers](studio-plan/evidence/studio-provider-images.png)

### Give Chat project access

In a saved project, open **Chat** from any tab. Choose a provider and mode, then open [Project access](studio-plan/evidence/access-menu.png) at the top of Chat. The button shows your current choice. No card selection is required.

| Access | What happens |
| --- | --- |
| Smart | Studio picks relevant context from the request and selection. Ask defaults to discussion. Plan and Auto can use supported project tools. |
| Selection only | A connected model receives the specific selection and any explicit attachments or references. Cross-workspace project tools are off. |
| Read project | Discuss shared documents, boards, assets and other records. Studio blocks project writes even in Auto. |
| Edit project | Ask and Plan show a [proposal](studio-plan/evidence/access-ask.png). Approve, revise or cancel it. Auto applies validated changes directly, with approval still required for removals. |
| Edit game files | In a private host chat, choose an external game folder and approve the exact files. Ask and Plan require a diff. Auto needs explicit permission to write those files. [Build a web prototype](game-code.md#write-game-files-in-chat) |

The choice follows you across workspaces in the current chat. Check it again after changing chat or provider, reloading Studio or opening an isolated brief. Switching into Ask from Edit project starts with read access. Select **Edit project** in Ask to allow proposals again.

If a change conflicts with newer work, Chat keeps the reply and marks the attempted edit [**Not applied**](studio-plan/evidence/chat-recovered.png). Check the latest project, then choose **Reuse prompt** on the blocked turn to copy its text into an empty draft. Check the current selection and reattach any files you need. Studio waits for you to send the new request.

**Try the Canvas to Game Bible workflow.** In **Local planner**, choose **Edit project** and use `Collect board "Combat" into Game Bible "Combat Design"`. Substitute your board name. This groups the visible notes under card headings, creates or reuses the document and links the new section to the board. For a smaller set, select cards and use `Collect selected cards into Game Bible "Combat Design"`.

For an AI-written synthesis, try this with a connected model.

> Summarise the agreed rules on the Combat board. In Combat Design, group them by mechanic, list open questions separately, and link the new section back to Combat. Preserve the original cards.

Use **… → Project context** to check the records in the message. Large designs use ranked excerpts. Name the board, document or asset explicitly to prioritise it. Human-only items stay excluded. A summary captures the current decisions. Later brainstorming needs another update. Use **Pin existing** when you want the same record displayed on Canvas. Approved Game Bible edits also update the [project Markdown](project-files.md). Studio grants access to supported project records only, with no general file or shell access.

### Edit assets and review generation

To bring in a local file, select an asset in **Assets → Asset library** and choose **Import Image** or **Import GLB**. The file picker filters by the asset type. Select the file and choose **Open**. Cancelling leaves the asset unchanged.

Choose **Edit project** to create, rename and revise briefs, link them to scenes or sections, reuse reviewed media, or choose a version for export. An attached image can become a library candidate or reference. The agent can use candidate names, formats and version numbers. Attach a picture explicitly when the model needs to see its pixels.

| Existing candidate | Local changes available through Chat |
| --- | --- |
| PNG image or sprite | Crop, resize with nearest-neighbour sampling, mirror or tint an 8-bit non-interlaced PNG |
| Studio WAV | Adjust volume or trim the clip in milliseconds |
| Static GLB | Scale the whole model uniformly while retaining its mesh data |

Local changes produce additional candidates. The original and export selection stay intact unless you explicitly change the selection. **Engine files** remains a separate delivery step. **Undo this change** restores a project edit when the affected data still matches.

For the **Local planner**, try `Update asset brief "Gate lamp": A warm beacon`, `Resize asset "Gate lamp" v1 to 64x36` or `Prepare image for "Gate lamp": A copper light`. Use the exact asset name and an existing version. Connected models can also interpret natural-language requests.

For an image or sprite, ask the agent to prepare a prompt. Open **Review generation** on the applied proposal, or **Assets → Prompt & handoff**. Verify the [asset, provider and editable prompt](studio-plan/evidence/access-generation.png). **Generate once with Codex** or **Generate once with Gemini** submits one request. Cancelling or approving a plan makes no generation request. AGY opens a separate session for manual handoff. You can also copy the prompt and import a result. The [batch example](asset-batch.md) shows how to use a local PNG to create a textured model and check its triangle count.

### Check remaining usage

In a saved project's **Chat**, look below the message box. **5h** and **Week** show the percentage of your account allowance **left** in each reported window. For example, **5h 12% · Week 58%** means the five-hour window is closer to running out. At 15% or less the value turns amber. Zero appears in red.

Open **Remaining** (or **Usage** while a reading is unavailable) to see reset countdowns, local times and the last check. Choose **Compare providers** and click a provider to switch with your draft intact. You can also use ↑ and ↓, then Enter. Switching never sends or retries a message. [See a comparison with sample figures](studio-plan/evidence/chat-usage-compare.png).

- **Codex** shows the windows and any credit balance available to the installed CLI. Some accounts report only a weekly limit.
- **Claude Code** can report a shared limit plus weekly limits for particular models. The summary shows the lower applicable percentage. The panel lists the separate limits.
- **Antigravity** groups Gemini separately from Claude and GPT. With an unspecified model you may see both groups. AGY quotas belong to the AGY account.
- **DeepSeek** shows an API balance in the reported currency. The first lookup requires opening its usage panel or choosing **Compare providers**. Saving a key alone makes no balance request. **Local planner** needs no account.

While Chat is visible, Studio checks the selected CLI on opening, after a turn and about every five minutes. Use **Refresh usage** for a fresh check. Comparing also checks other configured providers allowed by this project. A check can contact the provider's account service. It sends no project text, attachments or prompts. Studio keeps readings in session memory and excludes them from chat history and exports.

An unsupported CLI, missing sign-in or failed lookup can show **Unavailable**. A dash after reset means Studio is waiting for a new figure. Studio never guesses how many messages are left from context tokens, assumes a reset restored the full allowance or switches providers automatically.

## Design a game without a story

Open **My projects → Harbour Sprint** for a new local copy of a hydrofoil time trial. Select **Kite 07** on [Boat & handling](studio-plan/evidence/sprint-live-main.png). Use the [Inspector](studio-plan/evidence/sprint-live-inspector.png) to change Grip from 72 to 78. Open Visual references or [Game Bible](studio-plan/evidence/sprint-live-bible.png) to see the same value. Open Assets and select the second hull version for export to switch the artwork across its references.

Use **Open Game Bible alongside** in the top bar to [compare the board and its records](studio-plan/evidence/harbour-workspace.png) side by side. Select the boat’s name on the card to open its full entry.

- Keep a loose sketch on Canvas, use **Promote** to turn it into a shared object, or start with **New object** in a Bible document. **Pin existing** places another instance. Annotations and placement stay local.
- **New Board** offers Freeform, Moodboard, Flowchart, Spatial, System, Timeline and Custom. Try **Lap loop → Follow flow** or **Boost sequence → Edit timeline**. **Board brief** and **Selection brief** prepare exportable text with the selected sources and arrows.
- Open **Project Intelligence** from the top bar to trace dependencies and review warnings. Project Overview sets progression and room checks separately. Old scene, map and rule URLs still open through Canvas.
- In **Chat → Local planner → Plan**, select the vehicle and try “Set Grip to 80”. Inspect where that value is used before approval. See the [Traditional Chinese guide](studio-plan/canvas.zh-Hant.md) for the complete exercise.

## Sketch a village and discuss it on Canvas

Open [My projects](http://127.0.0.1:5173/?projects=1) and choose **Willowbank Village** for an editable local copy. Follow **World → River valley → Willowbank** to the [arrival sketch](studio-plan/evidence/willowbank.png). Drag a board onto a parent or set **Parent board** in **Board settings**. Deleting a parent moves its children up one level.

1. Select the **Willowbank Village** card. Use **Edit sketch** to change the route or **Attach image** to add a reference. Start with an **Idea Card** for a place or mechanic, a **Pink Note** for a quick reminder, or **Reference image** for a standalone picture. **Sketch → Village layout** also works on a blank board.
2. Choose **Ask agent → Local planner → Plan**. Send `Develop this idea` to propose [three linked cards](studio-plan/evidence/willowbank-connected.png) and an open question. The offline planner works from text. With an image-capable Codex connection, you can include up to four chosen pictures or sketches. Ask agent prepares the draft. You decide when to send it.
3. Use the status icon on the card to [post a comment or mark progress](studio-plan/evidence/willowbank-follow.png). Clear the selection for the whole board. A progress label records a design decision or reported implementation state. Verify the actual game separately.

[Walkthrough in Traditional Chinese](studio-plan/willowbank.zh-Hant.md) · [Sketch tools](studio-plan/evidence/willowbank-edit.png) · [Inspector](studio-plan/evidence/willowbank-inspector.png)

## Walk a world and check design decisions

Open **My projects → Hotaru · Lantern paths** to create a separate six-room example. Choose **Canvas → Project tools → World Editor → Play world**. Click a floor tile or use WASD or the arrow keys. Press **E** beside an object or exit. Talk to the keeper, follow the bridge or the bamboo path, then read the inscriptions. Each offering opens a different ending. Backspace retraces a step and R restarts.

- **World Editor** lets you arrange [rooms](studio-plan/evidence/lantern-world.png), connect exits and place [walls, cameras, people and objectives](studio-plan/evidence/lantern-shrine.png). Blank projects can start with **Sketch routes**. Type `Gate > Bridge > Shrine` on one line and `Gate > Forest > Shrine` on another.
- **Project Intelligence** checks [routes and design constraints](studio-plan/evidence/lantern-checks.png), traces [dependencies](studio-plan/evidence/lantern-impact.png), records decisions and compares estimates with available hours. Try linking the unused echo mechanic to the bamboo path. In Chat, the Local planner can answer “Check project” and “What depends on this?” offline.
- **World brief** prepares selected implementation details for another agent. **Engine files → Room layouts and placements** adds map data to the story manifest on request. In Studio, **Play world** tests tile movement, walls, required interactions and inventory. A native game still needs its own implementation of those mechanics.

The project picker creates a fresh icon-based example. The separately delivered `HotaruLanternPaths.zip` also contains the earlier Hotaru concept art and three Blender models. Import its Studio backup for the illustrated version. See the [Traditional Chinese walkthrough](studio-plan/world.zh-Hant.md).

## Test one game mechanic and its art direction

In **My projects**, choose **Hotaru · Lantern Guard**. Open [Guard & counter](studio-plan/evidence/guard-system-live.png) to see the guard, the input window and the light that tells the player when to act. Try **Follow flow** on **Try both responses** and **Edit timeline** on **Attack timing**. Fresh copies link the timing and rule to the shared properties. Existing projects keep their manual values until you link them. Choose **Linked workshop** for the playable version.

- **Hide from AI** keeps an idea readable on the board while excluding it from new Studio agent requests and briefs. Open the card’s status icon or use the eye icon beside a Bible section. A shared source applies to all its pins. Hiding a board also covers its child boards. Use **Human only** again to restore access. Backups include the private material. The setting cannot recall earlier messages or identify separately copied prose.
- **Art direction** uses a single Game Bible section. Open the palette on Canvas to pick, create or promote a source. In **Assets → Guard lantern · prop → Prompt & handoff**, inspect [the included rules and colours](studio-plan/evidence/guard-prompt-live.png). You can omit the guidance for one prompt. Choose **Art direction image** explicitly to include its picture.

[Traditional Chinese study and instructions](studio-plan/lantern-guard.zh-Hant.md) · [Example prompt](studio-plan/evidence/guard-lantern.md)

## Take one design change into a playable test

In **My projects**, choose **Hotaru · Linked workshop**. Select **Perfect guard** on the [system board](studio-plan/evidence/workshop-system.png). In **Studio chat → Local planner → Plan**, ask `What if I set Window to 200 ms?`. To try the change, send `Set Window to 200 ms` and [review the plan](studio-plan/evidence/values-guard-plan.png). Approval moves the opening from 440 to 400 ms, keeps impact at 600 ms and updates the linked rule. Undo restores the group.

- Use **Inspect → Edit properties → Link or calculate** to follow a formula. Try raising the price of cedar on **Lantern market** or adding a sixth lantern on **Palette & budget**. Inspect cost, profit and triangle warnings before committing to a design.
- **Save as decision** lets you curate what Chat recalls. Check **Use in project memory** to include a relevant decision in future messages. Inspect or turn off recall for one message in **Review message**. A change to the linked design pauses recall until you review the source.
- Open **Plugins → Lantern Guard → Play guard test**. Press Space to start, Space again during the diamond and J to counter. Use **Save report** and **Check game file** to compare seven game values. **Compare capture** takes the screenshot into the existing visual review. Download the [Three.js](studio-plan/evidence/guard-three-win.png) or [Godot](studio-plan/evidence/guard-godot-500.png) starter for a separate game folder.
- **Plugins → Install from JSON** accepts project-specific field mappings. Games on Unity, Unreal and custom engines need a compatible reader. In **Built-in tools** you can control each project's access to Codex, Claude Code, AGY, DeepSeek, Gemini, Blender and Aseprite.

[Traditional Chinese walkthrough](studio-plan/linked-workshop.zh-Hant.md) · [Plugin contract and Godot setup](../studio-template/engines/guard/plugins.md) · [Merchant example](../studio-template/engines/guard/merchant.studio-plugin.json)

## Connect and test an existing game

1. Save a [design milestone](design-versions.md). Under **Project connections → Open existing game**, select the engine and its game folder. The folder must be separate from both Studio and the design project. When connected, choose [**Inspect scenes**](studio-plan/evidence/harbour-connection.png) in the same menu to return to the game or disconnect.
2. [Inspect a scene](engine-bridge.md), choose a Game Bible requirement and run a trusted Godot scene or static web build. **Capture & compare** can add frames at two resolutions. Capture kits let Unity, Unreal and custom projects return a screenshot with observed values.
3. For a supported Godot property, review the old and new values and apply the scene edit. For source files, use [**Implement in game**](game-code.md) on the requirement, choose up to six files and inspect the draft before applying. Ordinary Chat approval modes do not grant automatic game-file access.
4. Re-run the scene and inspect the result. Use **Restore previous value** in the engine inspector for the last Godot property edit. Use **Restore original files** in the source workflow for the last code change. Both require unchanged game files. Design history is separate.

![Checked code proposal before writing to the disposable game](studio-plan/evidence/game-code-review.png)

## Plan a scene and hand it to another agent

1. Open a saved project. In **Chat → Local planner → Plan**, try “Add a scene after the player walks into the temple.” With several possible entrances, choose **Choose scene connection**. Expand the [proposal](studio-plan/evidence/project-planner.png), try **Rehearse before approval**, then approve or cancel. The approved plan can link a scene, card, Bible section, asset brief and task. Use **Undo this change** to restore the affected data.
2. Highlight a requirement in Game Bible, then choose [Export brief](studio-plan/evidence/implementation-brief.png). Set the goal and acceptance criteria. Review the exact text before copying it or saving Markdown. **To chat** stages the text alone. An agent working in your game repository can use the brief to implement and test the feature.
3. In [Asset library](studio-plan/evidence/temple-library.png), **Prompt & handoff** can copy a prompt for a web chat or download a ZIP with an optional reference. Image providers include the Windows AGY handoff, Gemini API and Codex. Blender can create or edit a model locally. **Select for export** chooses the version to deliver.
4. Open **Engine files** to choose Three.js, Godot, Unity, Unreal Engine or custom folders. **Prepare files** lists only selected deliverables. Download a data ZIP or inspect and confirm a browser-selected game folder. The last install can be restored during the current session if the affected files still match. Keep independent backups.
5. **Play story preview** opens a [Three.js walkthrough](studio-plan/evidence/project-player-3.png). Three.js, Godot and Unity also offer separate starter projects. Unreal offers source assets and an optional Python importer. The walkthrough checks routes, item gates and linked assets. Implement gameplay, object placement and bespoke engine behaviour in the game itself.

Import the separate `Hotaru-Temple.studio.json` backup to try the [four-scene example](studio-plan/evidence/temple-graph.png). Rebuild it from `studio-template` with `npm run pack:temple -- ../../MyTempleStudy`, an unused output name, Blender and the verified sibling Hotaru game. See the [Traditional Chinese guide](studio-plan/project-agent.zh-Hant.md) and [engine notes](../studio-template/engines/temple-study.md) for setup, capabilities and test coverage.

## Try an authorised scene edit

1. Choose **Studio ▾ → Create example and capture** for an independent ferry project. Its Play button opens that project directly. C in this older game switches the camera.
2. Circle the crate in B and choose **Add to chat**. All open marks in the pair travel together. The selected mark identifies the edit target.
3. Choose the Codex model in the Chat picker. Try “Move the marked decorative crate right to X = 6.37 m. Keep the spawn, camera and both routes.” Under **…** allow that specific change. Only the explicit send starts the model request.
4. **Plan** shows the proposed position and waits for **Approve plan**. **Auto** tests and applies an authorised change directly. Verify the new frame or choose **Undo this change**. The ferry permission applies only to the ferry example.

Original Codex verification, captured before the workspace was integrated — [Plan preview](studio-plan/evidence/real-plan.png) · [Before and after](studio-plan/evidence/real-comparison.png) · [Actual change](studio-plan/evidence/crate-change.diff)

## Play the external RPG

This example needs a separate game folder. The repository includes the [adapter](../examples/hotaru-ui/README.md) and design examples. If you have the full game, extract `HotaruCrossing-creative.zip` so the `HotaruCrossing` folder sits beside `xqc-ai-game-studio`. The original release supports captures. The sprite, UI and creative editions progressively add character overrides, UI design, scene animation and sound. See [upgrade steps](../examples/hotaru-ui/README.md). On the sample Canvas, **Play · Hotaru Crossing** launches the game in a new window and opens its comparison in Studio. **Studio ▾ → Hotaru Crossing** opens the saved project directly. The game renders in Three.js. A is the generated visual target, B a real WebGL frame.

- Start with E or the title button, or move directly with WASD or arrows. **E** guides you to the current objective, interacts or continues the dialogue. Take the fire from the keeper, cross the bridge, light the stone lantern, then make a wish. **R** restarts.
- Press **C** in the game launched by Studio. One clean frame returns to Compare. Closing the game without taking a picture leaves B unchanged. To run independently use `node serve.mjs` from the game folder. The standalone version has no Studio link.
- Add numbered pins on either picture and choose **Chat**. The compact A + B chip includes both images with the open annotations on each displayed version. Click it to inspect the pair, or remove it for a text conversation. Only an explicit send invokes the chat model. **Generate with Codex** is a separate cloud request.
- **Tasks** makes room for the Game Bible side panel, Chat or Queue by folding away its task details. Select a card to return to the task. Compact boards use a two-by-two layout.

[操作及測試方法](studio-plan/guide.zh-Hant.md) · [RPG comparison](studio-plan/evidence/hotaru-review.png) · [Focused Tasks](studio-plan/evidence/tasks-focus.png)

## Connect a design decision to its visual reference

1. Open **Studio ▾ → Hotaru Crossing**, then **Canvas**. On **山驛 · Art direction**, select the **Game Bible · 螢火橋 · 入場構圖** tag. The matching section opens beside the board. In compact windows the editor opens full-page.
2. Select **Game Bible** in the header to write directly in the full editor. Click the thumbnail above the paragraph to return to the board. The board and section have separate content and stable links. Renaming either one updates its tag.
3. Use the chain icon to manage references. Check a section or board and choose **Save links**. The arrow on a row opens that target. **New linked section** and **New linked board** create and connect an item in one step. Links survive project backup and import.
4. In **Chat → …**, hover over the question mark, focus it, tap it or press **?** on the checkbox for details. **Esc** closes the hint first. Changing an option does not send a message.
5. Use the **Settings** gear to select **English** (default) or **繁體中文** and light or dark mode. Preferences are saved in this browser. Project text, game content and existing conversations keep their original language.

[Board and section](studio-plan/evidence/canvas-section.png) · [Full editor](studio-plan/evidence/bible-editor.png) · [Settings](studio-plan/evidence/settings.png) · [Visual Review](studio-plan/evidence/workbench-review.png)

## Design the game interface

Open **Studio ▾ → Hotaru Crossing → Game UI**. The [editor](studio-plan/evidence/game-ui-editor.png) uses the game's own scene and controls. The two example projects also offer a shortcut to Hotaru from the Game UI tab.

1. Choose **Keeper dialogue**. Click the dialogue box in the game or select it from **Layers**. Drag it or move it with the arrow keys. Tick **This screen only** for a separate position and size.
2. Edit the text, choose Indigo, Cedar or Rice paper, and use **Add text** for a screen-specific caption. **Pick** hides or shows the editing outlines. **Test here** runs the game from the selected state. **Stop test** returns to the draft.
3. Use **Compare draft** for an [annotatable pair](studio-plan/evidence/game-ui-compare.png) without changing Play. **Apply & compare** checks all nine screens at four sizes before switching the project to the new layout. **… → Load previous as draft** brings the preceding version back for review.
4. Export a screen PNG or **Download ui.json** from **…**. The separate game folder stays unchanged by normal editing. To use an export independently, place the file in a copy of the game. The [shipped layout](../examples/hotaru-ui/ui.json) was authored and exported from Studio.

In-game **C** still sends a clean scene to the art review. Game UI comparisons include the interface and have their own history for each screen. All editing and validation run locally. See the [Traditional Chinese walkthrough](studio-plan/game-ui.zh-Hant.md).

## Try the teahouse study

1. Open **Studio ▾ → Hotaru Crossing → Game UI → At the teahouse**. Click **Add reference** or the thumbnail beside **Reference A**. Choose **Teahouse · Local study → Load sample draft**. This reuses the saved Codex analysis offline. The local study was drawn using the game's renderer and a design stylesheet. See the [study notes](../examples/hotaru-ui/design/teahouse-study.md) for its origin.
2. Select **Quest tracker**, then open **Chat**. [The header](studio-plan/evidence/teahouse-chat.png) identifies the screen and layer. Try “Add a lantern label reading 茶屋 at the top centre.” **Study & draft** attaches A and opens a prepared prompt. **Plan** offers a live preview before approval. **Auto** can update only the editable draft. Replacing the live UI always requires **Apply & compare**.
3. Choose **Draft** or **In game**, then **Compare & mark**. [Reference A stays in place](studio-plan/evidence/teahouse-comparison.png) while B records another capture. **Discuss** includes open marks on both images. Use **Create task** to keep a follow-up linked to the displayed pair.
4. **Screens → New catalog** groups existing game states. **Layers → New layer** adds a label, game sprite or 48 × 48 project icon. **Icon only** uses the text as an accessible description. The icon travels inside `ui.json`.
5. **Animations → Load game sprites** brings in the two supplied characters on a fresh project. Shift-click a range, retime it, compare and **Save as new version**. **Sounds** lets you audition cues and **Test mix**. Press **M** in the game to enable audio. Only **Apply mix** changes the next playtest.

[完整操作及限制](studio-plan/creative.zh-Hant.md) · [Timeline](studio-plan/evidence/creative-timing.png) · [Scene](studio-plan/evidence/creative-scene.png) · [Sounds](studio-plan/evidence/creative-sounds.png) · [Tasks](studio-plan/evidence/creative-tasks.png)

## Make and try a character

1. In a local project open **Assets** or choose **Create character** in Compare. In the connected Hotaru sample, choose **Create traveler → Generate animation** or select an existing character. To use your own art, trace a silhouette from a reference or import a cutout. A walking character needs right, front and back views in one row. A stationary character needs one full-body view.
2. With Aseprite 1.3+ installed, **New version** creates another candidate. **Edit in Aseprite** opens a local working copy. Save it, then choose **Sync changes**. The [optional extension](../studio-template/aseprite/Studio-Characters.aseprite-extension) adds commands inside Aseprite. Studio does not install it. If detection fails set `STUDIO_ASEPRITE` to the executable's absolute path before starting the server.
3. In the sprite-enabled Hotaru project, choose **Try in game** to render the candidate, then **Apply and capture** to select it and record a new game frame. Launch Play again. The restore button switches back to the bundled character. The external folder is unchanged.
4. Built-in artwork, tracing, import, animation, editing and preview run locally. The separate **Generate with Codex** button explicitly submits one character description, layout instructions and at most one selected image to a cloud model. This experimental option uses account allowance. The live CLI check returned no verifiable PNG. Studio does not retry the request automatically.

[Character workflow](studio-plan/characters.zh-Hant.md) · [Reference and gameplay](studio-plan/evidence/character-match.png) · [Earlier and current game frames](studio-plan/evidence/character-upgrade.png)

## Offline reference library

Open [Library](http://127.0.0.1:5173/?library=1&notour=1) from the top bar. The included copies contain 451 TexelAtlas rendering techniques, 203 Blueprint Bin implementation guides and 13 packs, and 216 distinct Modern Web Guidance documents. Try `water reflection`, `鏡頭震動` or `無障礙`. The original articles are in English. See [collection credits and licences](../CREDITS.md#offline-reference-library) and [使用說明及授權](offline-library.zh-Hant.md).

Reading and searching work without internet after dependencies are installed. Local copies live in [library/snapshots](../studio-template/library/snapshots). Both the dev and preview servers supply the library API. A standalone copy of `dist/` does not include this Node service.

**Check for updates** opens a manager without contacting any provider. **Check GitHub** requests only that repository's main revision from `api.github.com`. **Download preview** requests the archive by exact revision from `codeload.github.com`. Only allowlisted reference files are decoded in memory. Review additions, edits and removals, then apply or discard. Approved updates are stored per collection with one rollback version under the ignored `.studio/library/`. Choose **Restore previous** to switch back. A failed update leaves the existing content in place. A detected cache integrity error falls back to the bundled copy with a warning. If necessary, stop the server and set aside that collection's cache file before restarting.

From `studio-template`, use `node scripts/library.mjs blueprint "camera shake"` to search or `node scripts/library.mjs texel --read screen-space-reflections` to read. [Optional read-only MCP](../studio-template/scripts/library-mcp.mjs) uses the same data over standard input/output. No server is registered automatically. Neither interface has an update tool. This replaces the need for a remote catalogue connection for local lookups. Upstream installers, executable skills, telemetry, scanners and third-party programs are excluded.

## Privacy and rollback

- Keep keys, recordings, unreviewed files and other projects outside the template directory. The local host interface trusts this computer. For [collaboration](#work-with-a-teammate), use the guest invite link and a separate code. Never expose the local Studio interface directly.
- Project text, assets and feedback are untrusted content. A card cannot authorise a task. The Review Queue can copy text into Tasks for manual review. Nothing monitors the clipboard or injects text into a running chat.
- Model requests are explicit. Studio uses isolated Codex turns, Claude Code in restricted safe mode, AGY text turns with file, command, web and MCP operations denied, or the fixed DeepSeek API endpoint. Each provider has its own account and retention policy. Studio validates structured replies before any supported operation. Click the selection chip or the message menu to inspect its excerpt, image pair and any quoted exchange before sending. Game UI generation uses a fresh capture of the selected screen with the applied layout. Codex uses a cloud model. The local service records submitted context, attachment identifiers, replies and results in the project. Disconnecting or closing a tab does not recall submitted data.
- AGY image handoff opens a separate interactive session in a temporary working directory. Gemini API uses the host's `STUDIO_GEMINI_API_KEY` and optional `STUDIO_GEMINI_IMAGE_MODEL`. Keep credentials out of prompts and project files. Cloud requests can use account allowance. The optional Meshy connector uses a separate host CLI. [Verification notes](workspace-review.md) distinguish real local renders, simulated provider calls and manual editor steps.

### What to back up

Choose **Overview → [Project archive](project-archive.md)** for saved designs with optional history. Check the contents before downloading or importing. ZIPs are unencrypted and may contain Human only material. **My projects → Import backup** creates a separate project. A design can reference up to 350 images and 256 MiB of media. A ZIP can hold up to 384 MiB and 16,000 entries.

| Data | How to keep it |
| --- | --- |
| Design, links, assets, tasks and decisions | **Export backup** saves the current design and media as JSON up to 60 MiB of media, then switches to a design-only ZIP. Use **Export draft** for unsaved design changes when available. |
| Named versions and restore points | **Project archive → Version history** starts on. [Design version history](design-versions.md) is separate from [game source recovery](game-code.md). |
| Character sources, audio, saved design drafts and UI layouts | Both backups include the saved design and referenced media. Sync working copies first. |
| Sent Chat messages and direct attachments | **Project archive → Chats and attachments** starts off. Selecting it includes private and shared conversations as read-only history. |
| Unsent Chat drafts | [Local drafts](studio-ux.md#recover-a-private-draft) stay in the current browser or desktop profile. Copy important text and files separately. |
| Execution logs, connections, source recovery and unsynced work | Keep your original project folder, game files, working copies and host profile. Reconnect a trusted game separately. |
| External Markdown and tags | Resolve pending file conflicts before backing up. Studio recreates pages from the saved design when you import a backup. Save unimported edits separately. |
| Native Claude Code sessions | Claude Code manages its own transcripts. They remain outside Studio backups and project deletion. |
| Ferry Gate and other game files | Use **Export scene settings** in Project connections for Ferry Gate. In a project without a game connection, expand **Import scene settings** to bring back `dock.scene.json`. Back up other game folders separately. |

To preserve the underlying project files and host records, stop the service and copy the private `.studio/` directory and any custom project folders. The default location is `.studio/projects/<id>/`. A custom location is registered in `.studio/projects/<id>.location.json`. Preserve the original locations. Studio refuses to write through a missing or replaced directory. Keep these folders outside published builds and shared repositories. Studio does not encrypt them or manage access per user.

### Reset local preferences

- The workflow creates no user-wide skills, trust entries or background services. After installation, provider connection and model checks, model requests, manual library checks and downloads, and external links can require internet. Browser preferences can be cleared for the Studio origin after saving any work. Do not clear unrelated site data.
- If you previously followed other setup instructions, separately review project trust, editor configuration, plugins, integrations, startup tools, project rules and backups with the owner. Removing this folder cannot undo those changes. Compare with a known-good configuration before restoring individual settings.

## Development and checks

Run the following in `studio-template`. The browser checks need installed Chrome. Build first so they exercise the current production bundle.

```sh
npm test
npm run build
npm run check:local
npm run check:workspace
npm run check:usage
npm run check:chat-panel
npm run check:chat-panel -- --dev
npm run check:parallel-chat
npm run check:parallel-chat -- --dev
npm run check:studio-ux
npm run check:workspace-controls
npm run check:panel-widths
npm run check:workspace-references
npm run check:project-archive
npm run check:workspace-media
npm run check:large-workspace -- --switches
npm run check:project-skills
npm run check:project-skills -- --dev
npm run check:chat-access
npm run check:collaboration
npm run check:shared-roles
npm run check:versions
npm run check:asset-batch
npm run check:creative
npm run check:responsive
npm run check:game-code
npm run check:engine-bridge
npm run check:capture-kit
npm run check:screen-layout
```

Use `npm run preview` to open [the built preview](http://127.0.0.1:4173/). Keep the security headers in the Vite config if you use a different local server. Run `npm run check:document-graph` for the tree, inspector and map, or `npm run check:chat-recovery` for conversations interrupted by project changes. The [contributor guide](../AGENTS.md#verify-and-hand-off), [scripts](../studio-template/package.json) and [test history](studio-plan/progress.md) describe other checks. Some checks require the external RPG, Aseprite, Blender or a game engine.

`npm test` checks the collection credits and bundled notices against the snapshots, lockfile and installed licence files. `check:local` exercises the credits page in development and production, including the English and Traditional Chinese controls. `check:usage` uses simulated accounts to check quota display and switching without contacting live providers.

### Original playbook and project history

You can read the playbook without installing any skills or changing agent settings.

- [Design and production guidance](../skills/stream-game-studio/SKILL.md) covers starting points, scene comparisons and playtest notes.
- [Studio and playtest reference](../skills/stream-game-studio/references/studio-and-playtest.md) distinguishes interface ideas from implemented behavior.
- For a code comparison, use `git diff d1836f8 -- README.md skills studio-template`. Keep the original revision for reference. Review future updates as changes to both code and instructions before running them.
- See [Credits and licences](../CREDITS.md) for the source repositories, changes, usage terms and third-party notices.
