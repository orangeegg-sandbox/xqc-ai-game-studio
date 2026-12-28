# Move a Studio project safely

[繁體中文](#專案封存與還原) · [Studio guide](guide.md) · [Design versions](design-versions.md) · [Project files](project-files.md)

Use **Overview → Project archive** to move a design to another computer or keep a milestone with its history. Studio makes a local `.studio.zip` file. Importing it creates a new project and leaves the original in place.

| Choose | What you keep |
| --- | --- |
| **Export backup** or **Export draft** | A quick copy of the current design and its media, including unsaved design edits when the editor offers draft recovery. Uses `.studio.json` up to 60 MiB of media and a design-only `.studio.zip` above that. |
| **Project archive** | A reviewed copy of the saved design and its media. Optionally include saved versions and conversations. |
| [Open Studio folder](project-files.md#open-an-existing-studio-folder) | Continue editing an existing folder in place. Changes write back to that folder. |

## Create an archive

1. Open a saved project as the host. Finish active jobs and resolve [external Markdown changes](project-files.md#sync-and-recovery). For a newly linked folder, complete the first sync.
2. Click the project name in the top bar, then **Project archive**.
3. **Version history** starts on. It includes named versions, automatic snapshots from before restores and the media those versions need. **Chats and attachments** starts off. Enable it to include both private and shared conversations, their titles, categories, pins and direct attachments.
4. Click **Review archive**. Check the [size and contents](studio-plan/evidence/project-archive-review.png). Use **Back** to change the selection. Choose **Download archive** to save the ZIP.

![The project archive options for the Lantern Guard example, with chats explicitly selected.](studio-plan/evidence/project-archive-options.png)

**Keep the ZIP private.** Archives are unencrypted. Human only material is part of a design backup, including older versions. Notes, messages and attachments can contain confidential information you typed or imported. Review the contents before sharing.

The ZIP excludes game folders, external working files, provider settings, sign-ins, approvals, native agent sessions, installed skill files and unsent Chat drafts. Keep separate backups of your game and original working files. Studio preserves [project skills and rules](project-intelligence.md) in the design.

## Restore a separate copy

1. Choose **My projects → Import backup**. Select the original `.studio.zip` from Studio without unpacking or recompressing it. Choose archives from trusted sources.
2. Review the project name, file size and counts. **Cancel** returns to the list without creating a project. **Create separate copy** restores it into this Studio profile under a fresh project ID. If you picked a legacy `.studio.json`, the usual design import creates its copy directly.
3. Open **Overview → Version history** to inspect saved milestones. Imported Chat messages are read-only. Their previous approvals and agent sessions cannot resume or modify your project. Studio recreates the Markdown workspace from the restored design.
4. Check **Skills & rules** before asking an agent to work with an imported design. Reconnect a trusted game and review any [native skill installation](project-intelligence.md#install-a-copy-for-a-coding-agent) separately. Earlier game captures remain reference images.

![The import review shows the new copy's contents before confirmation.](studio-plan/evidence/project-archive-import.png)

## Limits and recovery

One design can reference **256 MiB of media and up to 350 images**. The ZIP can hold **384 MiB and 16,000 entries** including history and attachments. Multiple versions share unchanged design media. Existing per-file and plan size limits still apply. If a ZIP would exceed its limit, try omitting chats or version history. Keep the original folder and the Studio profile for anything outside that copy.

Review is valid for five minutes in the same session. A changed revision, missing file or changed archive requires a fresh review. On an interrupted import, check **My projects** first. If the copy is absent, choose the original ZIP again. Studio stages files privately before adding the copy to the project list.

## 專案封存與還原

如要保留設計里程碑或搬到另一台電腦，請用「總覽 → 專案封存檔」。匯入後會在目前的 Studio 儲存區建立新企劃，原有專案保持不變。

1. 由主機開啟企劃，等候工作完成並處理外部 Markdown 修改。首次連結資料夾時先完成同步。
2. 按頂部的專案名稱，再按「專案封存檔」。「版本紀錄」預設已開啟，包括命名版本、還原前的自動快照及相關媒體。「對話與附件」預設關閉，開啟後會包含私人及共用對話、標題、分類、釘選和直接附加的檔案。
3. 按「檢閱封存檔」，在[檢閱畫面](studio-plan/evidence/project-archive-zh.png)核對大小和內容。按「返回」可調整選項，確認後按「下載封存檔」。
4. 在「我的專案 → 匯入備份」選擇可信的原始 `.studio.zip`，毋須解壓或重新壓縮。核對內容後按「建立獨立副本」。取消不會建立新專案。
5. 到「總覽 → 版本紀錄」查看[已保存的設計](design-versions.md#比較與還原設計版本)。已匯入的對話只供閱讀，舊審批不會生效。Studio 會根據已還原的設計重建 Markdown。使用助理前請核對[技能與規則](project-intelligence.md#專案技能與規則)，另行連接遊戲和檢閱原生技能安裝。

**封存檔未經加密。** 僅供人員參考的資料亦會存入備份。舊版本、對話和附件可能包括私人資料。封存檔不包括遊戲資料夾、外部工作檔案、登入與供應商設定、操作授權、原生助理會話、已安裝的技能檔案或未送出的對話草稿。請另外備份遊戲和工作檔案。

每個設計版本最多可有 350 張圖片和 256 MiB 媒體，完整 ZIP 上限為 384 MiB 和 16,000 個檔案。舊版本可共用相同媒體。超出限制時可取消選取對話或版本紀錄，另行保留原有企劃資料夾及 Studio 設定檔。快速「匯出備份」只保留目前設計及媒體，媒體總量在 60 MiB 以內會使用 `.studio.json`，超出時自動改用不含歷史紀錄的 `.studio.zip`。

檢閱只在同一工作階段內有效，五分鐘後到期。如企劃或檔案有變，請重新檢閱。匯入中斷時，先在「我的專案」核對是否已建立副本，沒有副本才重新選擇檔案。

## Local verification

From `studio-template/`, run `node --test tests/project-archive.test.mjs` and, after a production build, `npm run check:project-archive`. Use `npm run check:project-archive -- --dev` for the development UI. To include the larger round trip, set `STUDIO_TEST_LARGE_ARCHIVE=1` for the Node test.

The [larger test](../studio-template/tests/project-archive.test.mjs) saved 11 PNGs totalling 69,228,533 bytes, recovered a previous revision, restored a named version, and imported a 69,240,359-byte ZIP with two historical designs. It compared each restored image byte-for-byte and checked a separate design-only ZIP with unsaved edits. The [browser check](../studio-template/scripts/check-project-archive.mjs) exercises cancellation, interrupted transfers, malformed files, private content notices, read-only Chat history, both themes and a 390-pixel Traditional Chinese view using a disposable Lantern Guard project.

The test also opens a legacy conversation with a missing activity timeline. It verifies that an incomplete plan has no approval controls. The ZIP contains the sent file and question. A second, unsent message and its attachment remain available after reloading the original project and are absent from the ZIP and request bodies.
