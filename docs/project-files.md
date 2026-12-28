# Work on a design in Studio and in files

[Studio guide](guide.md) · [繁體中文](studio-plan/project-files.zh-Hant.md)

## Open an existing Studio folder

If you saved a project at a custom location, you can open it from another browser-based Studio installation or the [Windows desktop app](windows-desktop.md).

1. Wait for **Saved** and close the original editor. Only link a local folder you trust. Keep a separate backup.
2. In the new profile select **My projects → Open Studio folder**. Paste the full project path or use **Browse** on Windows. Select the folder containing `project.json`, one level above `.gamestudio`.
3. Choose **Review folder**. Check its path, project name and content counts. Only **Link and open** registers it. The profile remembers this folder by its identity. Studio never searches other drives for matches.
4. Choose **Review files → Sync now** before editing. Existing Markdown stays untouched until this first sync. Studio imports safe edits and presents conflicts. Future automatic sync uses the existing workspace rules.
5. To unlink, use **Project actions → Detach folder**. Only the list entry is removed. You can detach even if the drive is offline. A linked entry has no permanent folder deletion action. The original profile still controls its own project.

**Edits are in place.** Both profiles see the same design, media, messages and saved versions. File locks and revision checks reject stale design writes. They cannot reconcile active work across two separate services. To edit simultaneously, host a [shared session](shared-workspace.md) in one Studio.

Previous conversations appear as read-only transcripts. Old plans, approvals, native chat IDs, provider receipts, capture proofs and engine recovery permissions cannot be used as new authorization. Reconnect the game and choose a provider separately in the new profile. An active proposal in a linked workspace needs a fresh request after restarting the service. Detaching and linking again issues a new permission scope.

Folders with symbolic links, junctions, hard-linked files, nested projects, duplicate IDs, missing current media, or a mismatched index are rejected. A pending save also blocks linking. Use **Import backup** to create an independent copy from a design JSON or [Studio ZIP](project-archive.md). Quick backups carry the design and media. A reviewed archive can also include saved versions and read-only conversations. Live permissions stay with the original workspace.

## Open a saved project

Click the file icon beside **Documents** in Game Bible or choose **Project overview → Markdown files**. Use **Open in File Explorer** to reach the saved game's folder. Its `AGENTS.md` points a coding agent to the design index. You can read the Markdown in any editor with Studio closed. The [application contributor guide](../AGENTS.md) covers changes to Studio itself.

For a design-only handoff, share just the reviewed pages and approved references. Access to the whole project folder also exposes private history and files. See [Privacy boundary](#privacy-boundary).

```text
My game/
  AGENTS.md
  CLAUDE.md
  .gamestudio/
    README.md
    game-bible/
      Overview & Core Loop.md
      Battle.md
    canvas/
      World.md
    .state.json
  media/
  project.json
  previous.json
  work/
```

- **AGENTS.md** and **CLAUDE.md** point to the design index. Studio creates missing guides. Existing files with these names are left alone. If you have your own guide, link it to `.gamestudio/README.md`.
- **.gamestudio/README.md** lists the visible Game Bible pages, sections, boards and tags. The exact filenames depend on the project. Reserved characters are replaced, and duplicate names get a suffix.
- **game-bible/** is editable. Each page is a UTF-8 Markdown file. Studio comments identify documents and sections across saves. Keep these lines intact when editing prose. Use Studio to move or delete sections, change structured fields and manage attachments.
- **Rename document** in [Game Bible](guide.md#organize-game-bible-documents) changes the title, the managed `.md` filename, the generated index and Canvas links. Studio updates wiki targets while preserving custom link labels and code examples. Section headings remain independent. A conflicting file stays in place for review. A filename you chose in Explorer survives normal edits. The new title of a **Human only** page stays out of shared text.
- A document’s optional `parentId` in `project.json` stores its manual parent. A `null` parent keeps it at the top level. Without this field Studio uses wiki links. Use **Move document** in Studio to change it. Moving documents does not create folders or change the location of their Markdown files.
- **canvas/** contains generated reference pages with board hierarchy, card text, coordinates, connections and links. Edit boards in Canvas. A drawing or export still requires its referenced media.
- **project.json** holds the full structured design, IDs, relationships and settings. **previous.json** holds the preceding saved revision when available. **.state.json** tracks sync hashes. Leave these to Studio. **work/** can contain private conversations, attachments, change records and recovery copies.

New projects get their pages at creation. Opening an existing project starts sync. For a complete backup, keep the whole project folder and Studio's location registrations. A portable Studio backup includes saved tags and design data. Resolve external edits before exporting one.

## Inline images

[Paste a picture in Game Bible](guide.md#paste-images-in-game-bible) to save a local PNG under `media/`. Identical PNGs share one file. Each occurrence in `.gamestudio/game-bible/` has its own alternative text and optional layout. For example, a page might contain the following.

```markdown
![Ferry gate](../../media/0dea592c650a59a45bbf90b1084dd790f3c916beffe8e23c6eb29167c0baedf8.png "width=480 align=center")
```

Keep the filename Studio writes. The Markdown title can contain `width` and `height` in pixels (1–4,096) and `align=left`, `align=center` or `align=right`. Other Markdown viewers may display the title as a tooltip and use their own layout. You can reuse a shared project image link in another page. Add new files through Studio. A missing or private reference requires review.

Removing a link leaves the local PNG available for undo and previous revisions. Portable backups include referenced images. When sharing a single page, keep its relative path to the approved PNGs. The media folder may also contain private or unused files.

## Create a page from another editor

Create `.gamestudio/game-bible/Battle.md` with the following contents. No tool installation or model call is required.

```markdown
# Battle
<!-- studio:tags ["Core"] -->

## Goal

Protect the lantern until the ferry docks. See [[Overview & Core Loop]].

## Guard timing

- Watch the red flash.
- Guard within 160 ms.
```

The top heading names the page. A new file can omit the tag line. The first import treats level-two headings as sections and adds stable IDs. The tag line accepts a JSON array of names. A new tag starts in red. Set its color in Studio.

On a managed page, keep existing identity and tag comments. You can add a section by appending this block.

```markdown
<!-- studio:section new -->
## First playtest

Check whether players notice the flash without a tutorial.
```

An ordinary heading inside an existing section stays part of its Markdown body. A block starting with `<!-- studio:reference -->` is generated from structured project data. Edit those properties, tables and media in Studio. Legacy rich text is preserved until you edit the section in Studio.

## Sync and recovery

Studio publishes pages when it saves the plan. An active project checks for outside edits on open, when Studio regains focus and about every five seconds. **Sync now** requests a full scan. The check waits for local edits to save. When Studio is closed, changes remain on disk until the project opens again.

Studio can merge independent edits to different sections. For simultaneous edits to the same section, choose [Review files](studio-plan/evidence/organize-conflict.png). Compare the text and select **Keep Studio version** or **Use Markdown version**. Studio checks the file and project version again before applying. The preview is an excerpt. Inspect the file directly for long changes. Replaced external content is preserved in `work/markdown-recovery/`.

Removing a file in Explorer never deletes its Game Bible document. Restore the Studio copy or use [Delete document](guide.md#delete-a-game-bible-document) in Studio. Restore lost ID lines, move duplicate files outside the workspace, or correct the format before syncing again. A file rename retains the page identity if its original path disappeared and the ID is unique.

## Split a long Overview

In **Chat → Local planner → Plan**, try this with an Overview that has at least six visible sections.

```text
Split sections 3–6 into separate documents and link them from Overview & Core Loop.
```

Check the [proposal](studio-plan/evidence/organize-split.png) before approving. Studio keeps the first two sections, moves the four complete sections into their own pages, and adds a list of links in Overview. Existing section IDs stay the same. Use **Undo this change** to restore the group while the revision still matches. The offline command handles up to six consecutive visible sections at once.

In **Game Bible**, expand **Overview & Core Loop** to see the four child pages. Open **Battle** and look under **Backlinks** in the inspector to return to Overview. All the pages stay in the same `game-bible/` folder. [Moving a page in the tree](guide.md#organize-game-bible-documents) changes its placement without rewriting those links.

![After the split, Battle appears under Overview alongside Town Interaction, Character and Party. The right inspector links back to Overview.](studio-plan/evidence/organize-result.png)

Other examples include `Create document "Weather" and link it to Overview` and `Move section "Wind" to "Weather"`. The built-in planner recognises specific phrases. Connected agents can use normal language in **Project** scope. They get a bounded list of visible pages, section positions, reviewed excerpts and tags.

The [structured operations](../studio-template/projects/project-tools.mjs) below run through Studio's proposal validator. They are useful when implementing a provider. A coding agent outside Studio can use the Markdown format above.

| Operation | Fields and effect |
| --- | --- |
| `document` | `title`, `linkFrom` (a visible page ID or null). Creates a page and optionally links it from another. |
| `moveSection` | `section`, `document`. Moves a reviewed section by ID, retaining its text and relationships. |
| `writeSection` | `document`, `title`, `text`. Adds a Markdown section to a named page by ID. |
| `linkDocument` | `from`, `to`. Adds a wiki link to a related-documents list. |
| `tag` | `subject`, `name`, `color` (hex or null), `enabled`. Attach, create and attach, or detach a tag. |

Use `overview` for the home page, `@document` for the last new page and `@section` for a section just written or moved. Each proposal accepts up to 12 operations. [Ask requires explicit edit access and review](guide.md#give-chat-project-access). Studio validates the reviewed scope, IDs and current revision before applying.

`linkBoard` connects a board to a Game Bible section without adding a card. `pin` creates a reference card. `editOverview` can update the pitch, audience, platform, core loop, scope, budget or playtest question when those fields are in the reviewed context.

The asset tools use `@asset` for a newly created brief and `@version` for the most recent added candidate. `linkAsset` associates a section or scene, `useMedia` reuses reviewed media, `editMedia` creates a local derivative and `chooseVersion` changes the export selection. `prepareImage` only stores a proposed prompt. Provider dispatch stays in the [manual generation review](guide.md#edit-assets-and-review-generation).

## Organise with tags

In Game Bible, choose **Add tag** under the document title or in the inspector. Use the tag icon beside a section to tag just that section. On [Canvas](studio-plan/evidence/organize-canvas.png), clear the selection to tag the board, or select one or more cards to tag them together. Enter a name, pick a swatch or custom color and choose **Create and apply**. Click an existing tag to toggle it. Editing a tag updates its name and color everywhere. Deleting a tag removes that label from every item after confirmation.

In Game Bible, **Filter** combines several tags and preserves the [document hierarchy](guide.md#organize-game-bible-documents). In Canvas, use **Filter by tag**. Use **Ctrl+K** for [project-wide search](studio-plan/evidence/workspace-filter.png). Try `#Essential` as pictured, or combine `#Core` with a page name. In Chat, `Tag this "Core" #dc2626` applies a named tag to the selection. `List #Core` limits project results to tagged items, including sections in tagged documents. The selection and attachments shown in Chat remain explicit inputs. Check **… → Project context** before sending. A project can have 100 tags, with up to 16 on an item.

## Resume in Claude Code

New Claude Code messages in Studio normally use a named native session for that project and chat. Click the terminal icon in Chat or type `/resume` in Studio for the command. In a terminal opened at the Studio project folder, start Claude Code and use `/resume`, or run the exact `claude --resume <session-id>` command Studio displays. The CLI may ask whether you trust the directory. Finish one client before continuing in the other.

Claude Code stores its own transcript outside the Studio backup. Later Claude messages in the same saved session can use its earlier turns. External terminal exchanges do not become Studio history entries. The CLI has its own permissions outside Studio. Studio's provider continues to run in restricted safe mode with file and command tools disabled.

Use **Chat → … → Keep this chat in Claude Code** to turn persistence off for future messages in this project and browser. **Selection only** and isolated handoff briefs run separately. Changing privacy or tag scope starts a new session. Removing a Studio project does not remove Claude's transcripts. Older Studio-only conversations have no native session ID. Use **Quote this exchange** to carry one permitted exchange into a new Claude message.

## Privacy boundary

The Markdown view and the planner omit **Human only** sources. An external agent with file access can still read other files if you grant it the entire project folder. A guide is not an access control. For a strict handoff, share only the reviewed Markdown and any permitted supporting files. Previously copied text, cloud submissions and Claude transcripts cannot be recalled by hiding a record later.
