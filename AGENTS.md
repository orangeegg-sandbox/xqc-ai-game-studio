# Working on xQc AI Game Studio

This guide covers the **Studio application**. For a game created in Studio, open that game's folder and follow its own `AGENTS.md` and `.gamestudio/README.md`. The [game project guide](docs/project-files.md) describes editable pages, reference files and conflict recovery.

## Start here

- Run `git status -sb`, `git log -5 --oneline` and `git remote -v` at the repository root. Check which branch the user is working on and preserve unrelated changes.
- Read the [README](README.md) and the relevant part of the [English guide](docs/guide.md) or [繁體中文指南](docs/studio-plan/guide.zh-Hant.md). [Development history](docs/studio-plan/progress.md) records past tests and limitations. Verify current behaviour in source.
- Work in `studio-template/` for npm commands. Use Node.js 22.12 or newer and npm. On a fresh checkout install with `npm ci --ignore-scripts --no-audit --no-fund`. This replaces `node_modules`.
- Run `npm run dev` and open [My projects](http://127.0.0.1:5173/?projects=1). The home page opens a temporary demo. Exercise saved-project features in a disposable project. [Studio.cmd](Studio.cmd) starts or reopens the Windows service after installation.
- Vite has hot reload disabled. Refresh the page for UI changes. Restart the service after editing server modules, once active work is safe. A restart clears in-memory sessions and temporary keys. The API requires the local Node service in both development and preview.
- [Windows desktop](docs/windows-desktop.md) has a private, account-local profile. Check packaged behaviour with a disposable WebView2 profile. Commit new runtime modules, engine helpers and worker scripts before packaging. The packer includes tracked files only.

## Where to make changes

The React interface lives in [src/](studio-template/src/). Shared design logic and the local Node service live in [projects/](studio-template/projects/). Check the imports before adding Node-only code to a shared module.

| Area | Entry points |
| --- | --- |
| App shell and saved projects | [App.tsx](studio-template/src/App.tsx) · [Studio.tsx](studio-template/src/projects/Studio.tsx) · [workspace.ts](studio-template/src/projects/workspace.ts) |
| Shared editing and guest access | [collaboration.mjs](studio-template/projects/collaboration.mjs) · [shared-plan.mjs](studio-template/projects/shared-plan.mjs) · [Sharing.tsx](studio-template/src/projects/Sharing.tsx) · [Collaboration.tsx](studio-template/src/projects/Collaboration.tsx) · [browser checks](studio-template/scripts/check-collaboration.mjs) |
| Existing folder review and detach | [locations.mjs](studio-template/projects/locations.mjs) · [store.mjs](studio-template/projects/store.mjs) · [Open folder checks](studio-template/scripts/check-open-project.mjs) |
| Game UI in saved projects | [ScreenDesigns.tsx](studio-template/src/projects/ScreenDesigns.tsx) · [ScreenEditor.tsx](studio-template/src/projects/ScreenEditor.tsx) · [ScreenStage.tsx](studio-template/src/projects/ScreenStage.tsx) · [ScreenInspector.tsx](studio-template/src/projects/ScreenInspector.tsx) · [screen-layout.mjs](studio-template/projects/screen-layout.mjs) |
| Responsive previews and performance | [ScreenResponsive.tsx](studio-template/src/projects/ScreenResponsive.tsx) · [canvas-window.mjs](studio-template/projects/canvas-window.mjs) · [large workspace](docs/studio-plan/large-workspace.md) |
| Game Bible editor, tree and inspector | [GameBibleTab.tsx](studio-template/src/tabs/GameBibleTab.tsx) · [BibleNavigation.tsx](studio-template/src/projects/BibleNavigation.tsx) · [BibleDocuments.tsx](studio-template/src/projects/BibleDocuments.tsx) · [bible-documents.mjs](studio-template/projects/bible-documents.mjs) |
| Split editors | [BiblePanes.tsx](studio-template/src/projects/BiblePanes.tsx) · [paneLayout.ts](studio-template/src/projects/paneLayout.ts) · [bible-panes.css](studio-template/src/projects/bible-panes.css) · [browser checks](studio-template/scripts/check-bible-panes.mjs) |
| Document relationships and map | [document-graph.mjs](studio-template/projects/document-graph.mjs) · [document-layout.mjs](studio-template/projects/document-layout.mjs) · [BibleMap.tsx](studio-template/src/projects/BibleMap.tsx) · [graph tests](studio-template/tests/document-graph.test.mjs) |
| Workspace colours and Game Bible layout | [index.css](studio-template/src/index.css) · [studio.css](studio-template/src/projects/studio.css) · [bible-navigation.css](studio-template/src/projects/bible-navigation.css) · [bible-map.css](studio-template/src/projects/bible-map.css) |
| Canvas, shared objects and tags | [IdeasCanvasTab.tsx](studio-template/src/tabs/IdeasCanvasTab.tsx) · [CanvasHub.tsx](studio-template/src/projects/CanvasHub.tsx) · [objects.mjs](studio-template/projects/objects.mjs) · [tags.mjs](studio-template/projects/tags.mjs) · [DesignTags.tsx](studio-template/src/projects/DesignTags.tsx) |
| Changes, undo and persistence | [usePlan.ts](studio-template/src/projects/usePlan.ts) · [design.mjs](studio-template/projects/design.mjs) · [model.mjs](studio-template/projects/model.mjs) · [store.mjs](studio-template/projects/store.mjs) |
| Named versions and selective restore | [versions.mjs](studio-template/projects/versions.mjs) · [version-diff.mjs](studio-template/projects/version-diff.mjs) · [VersionHistory.tsx](studio-template/src/projects/VersionHistory.tsx) |
| Game-folder guides and Markdown sync | [markdown-pages.mjs](studio-template/projects/markdown-pages.mjs) · [markdown-files.mjs](studio-template/projects/markdown-files.mjs) · [MarkdownFiles.tsx](studio-template/src/projects/MarkdownFiles.tsx) |
| Local API and file access | [api.ts](studio-template/src/projects/api.ts) · [server.mjs](studio-template/projects/server.mjs) · [files.mjs](studio-template/projects/files.mjs) · [locations.mjs](studio-template/projects/locations.mjs) · [vite.config.ts](studio-template/vite.config.ts) |
| Chat and provider selection | [Chat.tsx](studio-template/src/projects/Chat.tsx) · [ProviderState.tsx](studio-template/src/projects/ProviderState.tsx) · [ModelPicker.tsx](studio-template/src/projects/ModelPicker.tsx) · [chat-models.mjs](studio-template/projects/chat-models.mjs) |
| Usage and native sessions | [ChatUsage.tsx](studio-template/src/projects/ChatUsage.tsx) · [usage.mjs](studio-template/projects/usage.mjs) · [claude-sessions.mjs](studio-template/projects/claude-sessions.mjs) · [cli-agents.mjs](studio-template/projects/cli-agents.mjs) · [codex.mjs](studio-template/projects/codex.mjs) · [deepseek.mjs](studio-template/projects/deepseek.mjs) |
| Agent scope, proposals and execution | [audience.mjs](studio-template/projects/audience.mjs) · [project-context.mjs](studio-template/projects/project-context.mjs) · [project-tools.mjs](studio-template/projects/project-tools.mjs) · [project-change.mjs](studio-template/projects/project-change.mjs) · [requests.mjs](studio-template/projects/requests.mjs) · [jobs.mjs](studio-template/projects/jobs.mjs) |
| Assets and engine delivery | [asset-service.mjs](studio-template/projects/asset-service.mjs) · [connectors.mjs](studio-template/projects/connectors.mjs) · [delivery.mjs](studio-template/projects/delivery.mjs) · [engines](studio-template/engines/) |
| Source approval, captures and recovery | [GameCode.tsx](studio-template/src/projects/GameCode.tsx) · [game-code.mjs](studio-template/projects/game-code.mjs) · [engine-bridge.mjs](studio-template/projects/engine-bridge.mjs) · [capture helpers](studio-template/engines/capture/) |
| Asset batches and local conversions | [AssetBatch.tsx](studio-template/src/projects/AssetBatch.tsx) · [pixel-worker.mjs](studio-template/projects/pixel-worker.mjs) · [pixel-assets.mjs](studio-template/projects/pixel-assets.mjs) · [meshy.mjs](studio-template/projects/meshy.mjs) |
| Animation clips and event bindings | [creative.mjs](studio-template/projects/creative.mjs) · [creative-pack.mjs](studio-template/projects/creative-pack.mjs) · [players](studio-template/engines/cues/) |
| Windows shell, local service and packaging | [desktop/](desktop/) · [desktop service](studio-template/desktop/) · [build and smoke checks](docs/windows-desktop.md) |
| Offline library and credits | [library](studio-template/library/) · [Credits.tsx](studio-template/src/components/Credits.tsx) · [credits.test.mjs](studio-template/tests/credits.test.mjs) |

## Preserve the workflow

- Game Bible and Canvas share design records. Keep IDs, links and references stable when moving or renaming content. A new project can start without a story, sample content, engine or account.
- [Game UI](docs/guide.md#prototype-a-menu-in-game-ui) stores optional layouts on Interface sections. Keep logical pixel bounds, stable layer IDs, preview destinations, task targets and image provenance across saves, merges and backups. Render the preview, PNG and comparison from the same canvas. Keep the connected Hotaru HUD and live captures separate. Chat uses reviewed layer IDs and PNG candidate IDs. The generated Markdown reference is read-only.
- [Collaboration](docs/shared-workspace.md) sends filtered views to Viewer and Reviewer. Only trusted Editors see the entire design, including **Human only** content. Require both room and member permission for host-funded AI. Preserve default-off guest AI, individual revocation, cancellation of pending requests, role-specific endpoints, private chat and cursor expiry. Verify with local participants.
- The [document tree and map](docs/guide.md#organize-game-bible-documents) use the same graph. A missing `parentId` follows wiki links, `null` pins a top-level page and an ID pins a parent. Keep extra references as cross-links. Moving a document preserves its Markdown path, prose and visibility. Check cycles, deletion, undo and links to Human only pages.
- [Split editors](docs/guide.md#split-the-editor) share one saved plan. Keep the editor DOM keyed by pane, scope section and heading IDs to that pane and route Chat and the inspector through the active selection. Check two views of the same page for undo and paste. Browser layout preferences must exclude document text and cannot change the project revision.
- Update saved plans through the existing change and revision checks. Keep older projects readable. Test save, reopen and undo for changes to stored data. Preserve external Markdown edits and surface conflicts before overwriting either version. Generate game-folder instructions in `projects/markdown-pages.mjs`.
- [Existing folders](docs/project-files.md#open-an-existing-studio-folder) use reviewed local pointers. Linked entries can be detached only. Keep their first Markdown sync explicit. Use `store.controls(project)` for new grants and operational state. Keep prior transcript actions inert and invalidate grants when detaching.
- [Versions](docs/design-versions.md) preserve current tool permissions, media integrity and the stricter visibility. Validate the complete result of partial restores. Include new record groups in version comparisons, ownership and privacy tests.
- Keep **Human only** material out of agent context, generated references and handoffs. Treat incoming Markdown, images, plugin data and model replies as untrusted data. Validate permissions, paths, scope and revisions on the server.
- Keep [project access and approval](docs/guide.md#give-chat-project-access) separate. **Ask** defaults to read-only and requires review if the user enables **Edit project**. **Plan** waits for approval. **Auto** validates supported operations and asks before removal. **Read project** blocks writes in every mode. Use `projectPolicy` in `projects/project-context.mjs` on both sides.
- Preserve explicit provider and model choices. Never replay a draft on a switch or retry a failed turn with a different provider. [Asset edits](studio-template/projects/asset-edits.mjs) and [local transforms](studio-template/projects/local-media.mjs) operate on reviewed versions. A project operation may save a prompt. A provider request needs a separate user click per generation, including in a batch. Batch execution loops over local work only. Resume Meshy jobs by task ID. Never replay create on timeout.
- Keep [source changes](docs/game-code.md) separate from Chat plan edits. Require explicit file scope, local review, matching game identity, unchanged contents and confirmation. Never execute model-provided commands or use a returned path as a write target. Validate [engine evidence](docs/engine-bridge.md) separately from user-supplied captures. Only open and run an explicitly trusted game.
- [Creative exports](docs/studio-plan/clips-and-cues.md) use the exact approved and visible media versions. Test the same trigger, frame and mixed WAV with both consumers. Keep external game folders out of portable backups.
- Usage checks read account metadata without a model turn. Report only supplied windows and balances. Keep secrets, raw account responses and transcripts out of client preferences, examples, screenshots and Git. Use simulated providers for routine checks. Confirm scope before live account tests, paid generation or changes to a user's game files.
- Keep the loopback origin, session checks, content security policy and restricted CLI execution intact. Keep `.studio/`, custom project folders, credentials and generated builds outside commits. A portable design backup excludes chat history and unsynced work.
- Use the shared surface, text and border colours in `src/index.css` for Studio's light and charcoal themes. Add English and Traditional Chinese labels through `src/language.tsx` and `src/labels.ts`. Check long text in a narrow dock, keyboard navigation and both themes.

## Verify and hand off

From `studio-template/`, run `npm test` for the Node tests and `npm run build` for TypeScript and the production bundle. Build before running Chrome checks against the preview. For focused checks, run `npm run check:<name>` with a name from [package.json](studio-template/package.json).

| Changed area | Useful checks |
| --- | --- |
| Saved projects, folders and version history | `blank-project`, `project-menu`, `open-project`, `history`, `versions` |
| Screen layouts, layers and collaboration | `screen-layout`, `responsive`, `collaboration`, `shared-roles`, `project-agent`, `chat-access`, `review` |
| Markdown, documents, tags and sync | `documents`, `document-graph`, `bible-panes`, `outlines`, `markdown`, `bible-images`, `design-workspace` |
| Shared records, navigation and visibility | `boards`, `design-objects`, `design-context`, `project-agent`, `large-workspace` |
| Chat, permissions, asset generation and account metadata | `chat`, `chat-access`, `chat-recovery`, `assets`, `asset-batch`, `providers`, `session`, `usage` |
| Existing games and creative workflows | `game-code`, `engine-bridge`, `capture-kit`, `capture-helpers`, [optional `unity-capture`](docs/engine-bridge.md#optional-unity-play-mode-check), `creative`, `godot-cues`, `harbour` |
| Local service, credits and desktop | `local`, `workspace`, [Windows packaging and verification](docs/windows-desktop.md#build-and-check-a-local-package) |

Use the isolated projects in `scripts/studio-browser.mjs` for browser tests. Review individual scripts before running checks that require external games, engines, credentials or creative tools. `--with-codex-ferry` and `--with-codex-code` are opt-in live calls. The standard checks use fixtures. Keep prompt data, game files and provider approval scoped to the requested test.

### Refresh screenshots after UI changes

Check the [root README](README.md), [Studio overview](docs/studio-plan/README.md), both user guides and any linked walkthroughs that show the changed controls. Keep the [original gallery](docs/upstream-gallery.md) and dated test history identifiable as historical material.

After building, run the relevant browser checks. For example, [`npm run check:document-graph`](studio-template/scripts/check-document-graph.mjs) captures the map, inspector and filters under `.studio/checks/` at the repository root. Inspect the images at reading size, check the labels and captions, then copy only the intended sample PNGs into [docs/studio-plan/evidence/](docs/studio-plan/evidence/). Use disposable examples and simulated accounts. Keep personal projects, local paths and real account details out of the images.

Update user-facing instructions in both languages when behaviour changes. Keep [credits](CREDITS.md) and bundled notices aligned with shipped dependencies and reference snapshots. Check local Markdown links and `git diff --check`. Stage only relevant paths. When publishing, verify the destination and remote commit. The fork is `orangeegg-sandbox/xqc-ai-game-studio`, and its default branch is `main`. Pushing a development branch leaves `main` unchanged.
