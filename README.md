# xQc AI Game Studio

Design a game in **Game Bible** and **Canvas**, test it in your own game folder and compare the result with your references. Studio saves the project locally. The offline planner, editor and asset tools work without an AI account.

[Windows app](docs/windows-desktop.md) · [User guide](docs/guide.md) · [繁體中文指南](docs/studio-plan/guide.zh-Hant.md) · [Chat controls](#focus-on-a-conversation) · [Examples](#try-an-example) · [Contributor guide](AGENTS.md) · [Credits and licences](CREDITS.md)

![Lantern Harbour in Studio with the Boarding bell section selected in Game Bible and a conversation about the same design open on the right.](docs/studio-plan/evidence/chat-panel-dock-en.png)

*How will players know when to board if the sound is muted? Select a Game Bible section and open **Chat** to discuss it. Use the diagonal arrows beside **×** to [expand the conversation](#focus-on-a-conversation). The example uses a simulated reply.*

## Run Studio

**Windows app.** [Build a local package](docs/windows-desktop.md#build-and-check-a-local-package) or use a trusted release when available. Run the per-user installer or extract the entire portable ZIP and open `GameStudio.exe`. Both packages include Node.js. A source checkout contains the build scripts and requires the setup below.

**From source.** Install [Node.js](https://nodejs.org/) **22.12 or newer** with npm. Windows is the primary tested platform. Chrome with WebGL is needed for automated browser captures and checks.

A normal clone checks out the default branch, `main`. When using a development build, follow the guide in that checkout.

```sh
git clone https://github.com/orangeegg-sandbox/xqc-ai-game-studio.git
cd xqc-ai-game-studio/studio-template
npm ci --ignore-scripts --no-audit --no-fund
npm run dev
```

Already have a checkout? [Update it in place](docs/guide.md#update-an-existing-checkout) to keep using the same local projects.

Open [My projects](http://127.0.0.1:5173/?projects=1) and choose **New project**. The [Studio home page](http://127.0.0.1:5173/) opens the temporary demo workspace. Use **Studio ▾** to return to your saved projects.

On Windows, [Studio.cmd](Studio.cmd) starts or reopens Studio after the dependencies are installed. Keep the server running while you work. The local Node service handles project storage, chat and engine connections.

Already have a game design in a custom folder? Close its previous editor and choose [My projects → Open Studio folder](docs/project-files.md#open-an-existing-studio-folder). Choose **Review folder → Link and open**, then **Review files → Sync now**. Edits go back to the same folder. Use an exported backup to copy a project from another profile’s internal storage.

## Work with a teammate

Open a saved project and choose **Settings → Collaboration**. Choose the invitation role before hosting. Try **This computer only** in a second browser or use **Internet** for a temporary HTTPS link with [cloudflared](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/). Share the link and access code separately.

A **Viewer** reads the shared design. A **Reviewer** can also leave comments and [pin feedback](docs/studio-plan/evidence/reviewer-pin.png). The default **Editor** role can read, change and export the entire design, including Human only pages. Reserve it for trusted co-designers. Editors can share cursors on Canvas and in Game Bible.

**Guest AI access starts off.** Editors can use the offline planner and [shared Chat](#focus-on-a-conversation). The host’s private conversations remain hidden from guests. The host can enable provider use for the session and keep individual editors on **Local only**. [Roles, permissions and revocation](docs/shared-workspace.md)

## Make your first game plan

In a new project, choose [Get started](docs/studio-ux.md#start-a-game) to open a short checklist. Each step opens the editor where you can do the work.

1. **Game Bible** — Write one player goal and one way to test it in **Overview & Core Loop**. [Paste a screenshot](docs/guide.md#paste-images-in-game-bible) beside the goal. Edit formatted text directly, switch to [Markdown](docs/studio-plan/evidence/bible-md-source.png) or use Preview to read and cite it.
2. **Canvas** — Create a board for a location or mechanic. Add an Idea Card, a sketch or a reference image. [Drag the chain icon](docs/workspace-references.md) onto **Game Bible** and choose a section. A story is optional.
3. **Chat** — Select a card, choose **Local planner → Plan** and try `Develop this idea`. Inspect the proposed changes before approving. Use [chat history](docs/guide.md#find-a-conversation-or-a-project-folder) to organise separate conversations.
4. **Assets and Game UI** — [Prepare images and models](docs/asset-batch.md), then [build a responsive menu](docs/studio-plan/responsive.md). [Bind a sprite frame to sound and UI feedback](docs/studio-plan/clips-and-cues.md) and try it in a browser or Godot.
5. **Compare and Tasks** — Place a concept beside a screenshot, mark the differences and create a task with a clear acceptance check.
6. **Test in the game** — Save a [named version](docs/design-versions.md), pick a requirement and [review a code change](docs/game-code.md). Connect a trusted game to compare an actual frame with the brief.

![Lantern Harbour in Game UI Preview with a Board ferry button anchored inside the safe area.](docs/studio-plan/evidence/harbour-menu.png)

*In [Lantern Harbour](examples/lantern-harbour/README.md), click **Board ferry**, then try the portrait and ultrawide previews. The menu works offline.*

## Organize the Game Bible

Hover over **Overview & Core Loop** and choose **+** to create a child page. Use **New document** for an independent page. Drag a page onto a new parent or choose **⋯ → Move document**. Its Markdown file and references stay in place.

In a saved project's full-page **Game Bible**, drag a document from the tree to the middle of an editor to add a tab. Drop it on any edge to split that pane, or drag a tab between panes. The highlighted area shows where it will open. Right-click a document and choose **Rename document** or press **F2** to rename its Markdown file. [Tabs, split panes and shortcuts](docs/guide.md#split-the-editor)

![Game Bible with three tabs on the left, Mira’s character notes selected and two reference panes stacked on the right.](docs/studio-plan/evidence/bible-tabs.png)

*Keep the rules in sight while writing a character. In this [three-pane example](docs/guide.md#split-the-editor), the left editor, Markdown source and preview each scroll independently.*

Switch between [Doc](docs/studio-plan/evidence/document-inspector.png) and [Map](docs/studio-plan/evidence/document-map.png). In either view, [search and filter by tag](docs/studio-plan/evidence/document-filters.png) to find a decision without losing its parent pages. **Map → Local** shows the selected page and its nearest connections. **Project** brings the whole map back.

## Return to your work

Reopen a saved project to continue on the same page, board or selection. Press **Ctrl+K** to find a record or **Ctrl+Shift+P** to [search commands](docs/studio-ux.md#find-an-action-or-open-a-record). Right-click an item or press **Shift+F10** to see its actions.

Use the sun or moon button to switch themes. In [Settings](docs/studio-plan/evidence/settings.png), choose your language, reading size and keyboard shortcuts. Preferences stay in the current browser or desktop profile. [Large project performance](docs/studio-plan/large-workspace.md)

## Focus on a conversation

[Drag either divider](docs/studio-ux.md#resize-the-side-panels) to give the document tree or Chat more room. Double-click to reset a panel. Studio remembers the widths for each project on this device.

In a saved project, **Shift-click Chat** to fill the Studio window. Pin a discussion you want to revisit. Search by keyword or filter by category in the sidebar. Click the conversation title to open [Chat history](docs/guide.md#find-a-conversation-or-a-project-folder).

**Run agents side by side.** Start a request, then choose **Running chats → New parallel chat**. Select the provider for your second task. The [running list](docs/guide.md#run-chats-in-parallel) shows each conversation with its own Stop button.

![The same Boarding signal conversation maximized, with project history on the left and the selected Game Bible section above the draft.](docs/studio-plan/evidence/chat-panel-en.png)

Use **Ctrl+Alt+I** to focus the message box. In Chat, **Ctrl+Shift+Enter** switches layouts. To work across two monitors, choose [Open Chat in a separate window](docs/studio-ux.md#use-two-monitors) beside **Dock**. Closing the second window returns the same conversation to Studio.

Private Chat restores unsent text and direct attachments for the same conversation and selection on this device. Open **Settings → Local drafts** to [review, copy or clear them](docs/studio-ux.md#recover-a-private-draft). Studio never sends a restored draft automatically. Shared Chat and restricted selections are excluded. [All Chat controls](docs/guide.md#focus-and-maximize-chat)

## Try an example

For a complete practice project, run `npm run pack:harbour` from `studio-template/`. Extract `.studio/Lantern-Harbour.zip` outside the repository. Use **My projects → Import backup** to open `Lantern Harbour.studio.json`. The [walkthrough](examples/lantern-harbour/README.md) connects the separate `Game` folder, checks a timed cue and restores a change. No account is required.

For a shorter exercise, open **My projects** to create a local copy of one of the first six examples below.

| Example | What to try |
| --- | --- |
| [Harbour Sprint](docs/guide.md#design-a-game-without-a-story) | Change a boat’s handling and check the value in Game Bible and its Canvas cards. |
| [Willowbank Village](docs/guide.md#sketch-a-village-and-discuss-it-on-canvas) | Sketch an arrival route and ask the local planner to develop the village. |
| [Hotaru · Lantern paths](docs/guide.md#walk-a-world-and-check-design-decisions) | Walk through six rooms and test two endings. |
| [Hotaru · Lantern Guard](docs/guide.md#test-one-game-mechanic-and-its-art-direction) | Link combat timing to the visual cue that tells the player when to act. |
| [Hotaru · Linked workshop](docs/guide.md#take-one-design-change-into-a-playable-test) | Change the guard window and test the timing in a Three.js scene. |
| [Create example and capture](docs/guide.md#try-an-authorised-scene-edit) | Inspect the ferry scene and compare a fixed camera capture against its target. The optional crate edit uses Codex. |
| [Hotaru Crossing](examples/hotaru-ui/README.md) | Try the external RPG's live UI, sprite and sound editors. The full game must be supplied separately. |

![Harbour Sprint in charcoal mode with the Boat & handling board on the left and the same design records open in Game Bible on the right](docs/studio-plan/evidence/harbour-workspace.png)

*In [Harbour Sprint](docs/guide.md#design-a-game-without-a-story), use **Open Game Bible alongside** to see the boat and its handling rule together. Change Grip on the board and check the same value in the document.*

## Agents and engine support

**Working on pixel art?** Attach a `SKILL.md` in Chat and type `Add this project skill`. Save a rule with `/rule Character height = 64 px`. Try asking for a 96 px hero. Studio pauses for a decision, even in Auto. [Project Intelligence, native skill previews and resumable plans](docs/project-intelligence.md)

**Working on your game?** Open **My projects → ⋯ → Open in File Explorer**. In that folder, start with `AGENTS.md` or `CLAUDE.md`, then open `.gamestudio/README.md` for the design index and Canvas references. Edit [Game Bible Markdown](docs/project-files.md) in `.gamestudio/game-bible/`. Studio imports compatible edits automatically and shows conflicts for review.

**Working on Studio itself?** The [repository's AGENTS.md](AGENTS.md) maps features to implementation files and checks. Keep private game folders separate from the application source.

Use **Ctrl+K** with `#Core` to [find tagged decisions](docs/project-files.md#organise-with-tags) across the Game Bible and Canvas. In Chat, the planner can [split a long document](docs/project-files.md#split-a-long-overview) into linked pages while retaining the original sections.

**Settings → Providers** configures Codex, Claude Code, Antigravity (AGY), DeepSeek API and asset tools. Choose a model in Chat. Provider requests may use your account allowance. [Provider setup](docs/guide.md#choose-a-model-and-asset-providers)

**Build a playable prototype.** In a private host conversation, choose [Chat → Project access → Edit game files](docs/game-code.md#write-game-files-in-chat). Select an external game folder and review the files. For a new web game, choose **Web / Three.js** and an empty folder. **Plan** and **Ask** show the diff before writing. **Auto** can write the approved files after you send a message. **Test in game** opens the preview controls for supported games.

Use [Chat → Project access → Edit project](docs/guide.md#give-chat-project-access) to work across tabs without selecting cards. Try `Collect board "Combat" into Game Bible "Combat Design"` with the name of your board. **Ask** defaults to read-only. With editing enabled, Ask and Plan wait for approval. Auto applies validated changes and confirms removals. [Local asset edits](docs/guide.md#edit-assets-and-review-generation) create new candidates. Each request to an image provider still needs a separate click.

Open [Remaining](docs/guide.md#check-remaining-usage) below the Chat composer to check five-hour and weekly allowances, model-specific limits or an API balance where available. [Compare providers](docs/studio-plan/evidence/chat-usage-compare.png) keeps your draft intact. Account checks can contact a provider without sending a chat message.

New Claude Code conversations normally keep a separate native transcript. Use the terminal icon in Chat for the [resume command and opt-out](docs/project-files.md#resume-in-claude-code).

### Test your design in an existing game

| Goal | In Studio |
| --- | --- |
| Check an existing scene | [Project connections → Open existing game](docs/engine-bridge.md) inspects a local folder. Run and capture Godot scenes or a static Three.js build. Compare two sizes, edit a supported Godot property and restore it. |
| Implement a requirement | [Game Bible → Implement in game](docs/game-code.md) opens the file picker. Check local impact, choose a configured code provider or edit locally, then review the proposed changes and test them in the game. |
| Bring a screenshot and values back | [Capture kits](docs/engine-bridge.md) include helpers for Unity, Unreal and custom engines. Import the returned PNG and report alongside the design. |
| Deliver selected assets | [Engine files](docs/guide.md#plan-a-scene-and-hand-it-to-another-agent) exports the chosen candidates, data and optional starter projects. |

![A real Godot capture compared with the Game Bible reference after editing a harbour sign.](docs/studio-plan/evidence/engine-bridge-compare.png)

The [workspace review](docs/workspace-review.md) covers verification and limits. The [original demo gallery](docs/upstream-gallery.md) shows the upstream concept screens.

## Your data

- The source checkout uses `.studio/projects/<id>/` by default. The Windows app keeps a separate [desktop profile](docs/windows-desktop.md). Choose another parent with **Save in**, or find a saved folder through **My projects → ⋯ → Open in File Explorer**.
- **Remove from list** is reversible. **Delete project and files** permanently deletes the entire confirmed managed folder, including chat history, attachments and manually added files. An existing folder linked into another profile can only be detached there.
- **Export backup** saves the current design and media as JSON, switching to a design-only ZIP above 60 MiB of media. **Overview → [Project archive](docs/project-archive.md)** can also include [saved versions](docs/design-versions.md) and read-only Chat history with attachments. Chat starts off. Both formats are unencrypted.
- Unsent Chat drafts, external game folders and unsynced working files need separate care. [Storage and recovery](docs/guide.md#what-to-back-up)

## Documentation and credits

[English walkthroughs](docs/guide.md) · [繁體中文操作指南](docs/studio-plan/guide.zh-Hant.md) · [Offline library](docs/guide.md#offline-reference-library) · [Development and checks](docs/guide.md#development-and-checks) · [Roadmap](docs/studio-plan/README.md)

This independent fork builds on [teovg/xqc-ai-game-studio](https://github.com/teovg/xqc-ai-game-studio). The repository retains the [MIT licence](LICENSE). See [Credits and licences](CREDITS.md) or **Settings → Credits and licences** for third-party software, fonts, CC BY 4.0 guides, artwork and research references.
