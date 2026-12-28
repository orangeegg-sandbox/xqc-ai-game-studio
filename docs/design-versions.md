# Compare and restore design versions

[繁體中文](#比較與還原設計版本) · [Studio guide](guide.md) · [Game code](game-code.md)

Save a version before making a change you might want to revisit. A useful name records the decision you are testing, such as `First playtest · guard costs 10`.

## Compare two designs

1. Open a saved project and choose **Overview → Version history**. Give the milestone a name and click **Save version**. The host can keep up to 500 versions per project, including automatic recovery points.
2. Edit the project. Reopen **Version history** and choose a **Saved version** on the right. The left side starts with **Current design**. Select a change to see the old and new values side by side. The labels above the columns identify which version each side represents.
3. Use **Filter changes** to find a board, document, clip or task. The summary highlights changed text and fields. **Full record** shows structured data when you need to check an exact value or ID.
4. Choose another milestone under **Compare from** to review two saved versions. Restore controls are available when the left side shows the current design.

![Comparison with a saved playtest, with just the core loop selected for restoration.](studio-plan/evidence/version-history.png)

## Recover a decision

- To keep a newer pitch while restoring a previous rule, check the rule and choose **Restore selected**. Selecting a board restores its cards together. Clips and events can be restored independently.
- To return the whole design to a milestone, choose **Restore entire version**. Check the version name and click **Confirm restore**. Studio saves the pre-restore design as **Before restore**. Undo is also available while the saved revision is current.
- If another record depends on the change, include it too. An event that refers to a deleted animation needs that clip. Studio will block an invalid combination. Resolve pending Markdown changes and simultaneous edits before trying again.
- **Delete version** removes only the selected snapshot after confirmation. A deleted snapshot cannot be recovered from the version list.

## What stays separate

Versions are local to the project, under `work/versions/`. They refer to the project's existing media. Keep that media with the project. Restoring checks that dependencies are readable and keeps **Human only** restrictions in place. Current tool permissions, native character work, applied game settings, conversations and game source files have separate lifecycles.

Use [game code recovery](game-code.md) or [scene recovery](engine-bridge.md) to reverse a game edit. To move milestones, choose [Overview → Project archive](project-archive.md) and leave **Version history** on. Chats and direct attachments are optional. **Export backup** keeps only the current design and its media. Neither option carries local permissions or game connections. Keep separate backups of working files and the game folder.

---

## 比較與還原設計版本

在改動一項可能要重新考慮的設計前，開啟已儲存的專案，選擇「總覽 → 版本紀錄」。輸入能說明決策的名稱，例如「第一次試玩 · 防禦消耗 10 點體力」，再儲存版本。每個專案最多保留 500 個版本，包含還原前自動建立的備份。只有主機可使用版本紀錄。

1. 左欄預設顯示目前設計，右欄選擇要比對的已存版本。篩選白板、段落、動畫或任務名稱，再按項目即可看到變更的欄位和文字。展開「完整記錄」可核對精確數值及 ID。
2. 在左欄改選舊版本，即可比對兩個存檔。要執行還原，請先把左欄切回目前設計。
3. 勾選要還原的項目，例如只取回核心玩法，保留最新的遊戲簡介。還原一個白板會連同其卡片一起還原，動畫與聲音事件則可分別選擇。也可還原整個設計。
4. 確認前先核對版本名稱。Studio 會自動保留還原前的版本。若事件需要已刪除的動畫，請一併勾選相依項目。若有外部 Markdown 或多人編輯衝突，請先處理衝突。
5. 刪除版本只會移除該快照。確認後無法從清單找回已刪除的版本。

![在小型螢幕上比較設計版本](studio-plan/evidence/version-history-zh.png)

版本存於專案的 `work/versions/`，沿用現有媒體。還原時保留「僅供人員參考」的限制、工具權限、目前實機設定和角色製作資料。遊戲程式、場景、對話和版本紀錄各有獨立的儲存及復原方式。

在[總覽 → 專案封存檔](project-archive.md#專案封存與還原)保留「版本紀錄」即可帶走已儲存的版本，亦可選擇加入唯讀對話及附件。「匯出備份」只包含目前設計和需要的媒體。請另外備份遊戲和工作檔案。還原程式或場景請參閱[程式修改](game-code.md#從遊戲聖經實作需求)及[引擎連接指南](engine-bridge.zh-Hant.md)。
