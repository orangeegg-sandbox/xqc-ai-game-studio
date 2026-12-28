# Pick up where you left off

[繁體中文](#繼續上次的工作) · [Studio guide](guide.md) · [Link references](workspace-references.md) · [Project archives](project-archive.md)

## Start a game

Choose **My projects → New project**. The **Get started** strip offers a short checklist. Each step opens a real editor. Try **Define the player goal** to open Overview, or **Sketch an idea** to open Canvas. You can start anywhere and dismiss the strip at any time. Open **Get started** from the command palette to see which steps have content.

![An empty Lantern Harbour project with five suggested first steps.](studio-plan/evidence/studio-first-steps.png)

Reopen a saved project from **My projects** to return to its last workspace. Studio remembers the current Game Bible page or section, Canvas board, selected cards and zoom, assets, screen and layer, clips, audio, tasks and reviews when available. A direct link takes priority. Missing items fall back to the available view. Studio leaves providers, running games and approval decisions alone.

## Find an action or open a record

| Default shortcut | Action |
| --- | --- |
| **Ctrl+K** | Search project items and commands. Try a card name or `#Core`. In a formatted editor this edits a web link. |
| **Ctrl+Shift+P** | Open **Actions**, including while writing in a formatted editor. |
| **Ctrl+,** | Open Studio settings. |
| **Ctrl+Alt+I** | Focus Chat. |
| **Ctrl+Shift+Enter** | Maximize Chat or return to the side. |
| **Shift+F10** | Open the focused item's context menu, like a right-click. |

Use **↑** and **↓** to choose a result, **Enter** to open it and **Esc** to cancel. Switch between **Everything** and **Actions**, or start a search with `>`. A normal search also finds animation clips, sound cues, project decisions and tasks.

![The command palette showing Chat, projects, archives, skills and device settings.](studio-plan/evidence/studio-commands.png)

In [Settings](studio-plan/evidence/settings.png) choose [Keyboard shortcuts](studio-plan/evidence/studio-keyboard.png). Click a binding, press your new key combination, then choose **Save shortcuts**. Use Ctrl or Cmd with Alt or Shift and a letter. Conflicting or reserved combinations show a warning. **Reset all** restores the defaults after saving. The operating system or browser may intercept a shortcut before Studio sees it.

**Reading size** adjusts body text in Game Bible, Canvas and Chat. It leaves the game's interface and exports unchanged. Studio respects the device's reduced motion preference for workspace controls.

Right-click a project, document, board, asset or [task](studio-plan/evidence/studio-task-menu.png) to act on that item. Within a menu, use **Home** and **End** to jump to the first and last available action. To connect design material, drag a chain handle to another workspace or use **Link current selection**. [Reference walkthrough](workspace-references.md)

## Resize the side panels

Drag the divider beside the Game Bible document tree to the right or the one beside Chat to the left. Each can take the space left by the other panels. Game Bible keeps at least one 344 px writing column when docked. A narrow workspace folds the document tree into **Expand table of contents**. The **⋯** button beside a heading opens the section actions.

![A 1920 × 1080 design session with a 420 px document tree and an 860 px Chat dock. The reply is simulated.](studio-plan/evidence/panel-docks.png)

- **Double-click a side divider** to reset that panel. To resize without a mouse, Tab to the divider and press **←** or **→**. Hold **Shift** for single pixels. **Home** sets the smallest width and **End** the largest available width.
- **Maximize Chat** or open it in a separate window to resize its [conversation list](studio-plan/evidence/panel-history.png). The list folds away below 830 px. Use the conversation title to open history at any width.
- **Reopen the project** in the same browser or desktop profile. Studio remembers each preferred width locally. A smaller window fits the panels temporarily. Growing the window restores the preferred widths unless you changed them in the meantime. Resizing leaves design history and other editors’ layouts alone.

The same gestures work on the Canvas sidebar, inspectors, the Game Bible side view and the review queue. [Split editors](guide.md#split-the-editor) keep their own layout. Double-click their internal divider to balance the two panes.

## Recover a private draft

1. Select a saved project item, open Chat and start a message. For example, ask how to signal boarding without sound. Add a screenshot or a Markdown file using **+**, paste or drop.
2. Wait until the attachment appears. Close and reopen Studio in the same browser profile at the same address. Reopen the same project, conversation and selection. **Draft restored on this device** appears when the message is available. Review the selected item, files, model and mode before sending.
3. To find another draft, open **Settings → Local drafts**, **Chat history → Local drafts** or the draft icon beside the project in maximized Chat. Preview a file, copy the text, or open Local drafts from an empty private composer and choose **Copy into this message**.
4. Use the trash button to remove one draft. **Clear drafts → Confirm clear drafts** removes this project's local drafts across open windows on this device. Sent messages remain in history.

![An unsent question with its image and Markdown attachment restored after reopening Chrome.](studio-plan/evidence/studio-recovered-draft.png)

If two windows edit the same draft, check [Local drafts](studio-plan/evidence/studio-drafts.png) for both versions. A failed submission keeps the draft. If the connection dropped during a send, check the conversation for an accepted turn before retrying. Restoring a draft never calls a model or replays a send.

Private drafts use local browser storage (IndexedDB) in this browser or desktop profile. Shared Chat, restricted selections and standalone briefs are excluded from persistent recovery. Recheck Canvas images, comparisons and quotes before sending. An upload that is still being processed cannot be recovered. Clearing site data, changing the service address or port, or using another profile may make drafts unavailable. Deleting or detaching a project clears its local drafts here. Keep a separate copy of important text if Studio reports a storage problem.

## Use two monitors

**Shift-click Chat** and choose **Open Chat in a separate window** beside **Dock**. Alternatively, search for the command in the palette. Move the new window to the second monitor. The detached panel shares the same drafts and [running conversations](guide.md#run-chats-in-parallel). Moving it never sends a second request. Selecting a different project item changes the context and the corresponding draft. Check the selection chip above the message.

![Detached Chat showing the selected Game Bible section, a sample reply and a new draft.](studio-plan/evidence/studio-chat-window.png)

**Dock** or close the separate window to return to the editor. Keep the original Studio window open. The host can detach Chat. Guests can still maximize their shared conversation. If a browser blocks the window, allow pop-ups for the local Studio site or continue in the dock.

## If something goes wrong

- **A workspace cannot open.** Switch to another tab or retry. **Save and reopen** waits for the pending design save. If a conflict blocks saving, preserve a draft backup and review the conflict first.
- **A large project needs a backup.** Use **Overview → Project archive** for saved versions and optional read-only chat history. Quick design backups switch from JSON to ZIP above 60 MiB of media. The design media limit is 256 MiB and a complete archive can be up to 384 MiB. Keep ZIPs private. Back up separate game folders, active working files and unsent drafts independently. [What travels in an archive](project-archive.md)
- **The board feels slow.** Open [the large workspace notes](studio-plan/large-workspace.md) for the test setup, timings and remaining first-open cost.

---

## 繼續上次的工作

在「我的專案」建立新企劃後，按[快速入門](studio-plan/evidence/studio-first-steps-zh.png)即可開始。你可以先在企劃總覽寫下玩家目標，或先在畫布畫出構思。進度按實際內容更新。隨時可關閉提示，再從指令選單開啟。

從「我的專案」重開企劃時，Studio 會還原上次的工作區、文件、白板位置與縮放、選取的卡片、素材、圖層或任務。直接連結會優先開啟指定項目。已刪除的項目會略過。

### 指令、快捷鍵及閱讀字級

- **Ctrl+K** 搜尋企劃內容或指令，例如卡片名稱或 `#Core`。在格式化編輯器內，這組按鍵會編輯網頁連結。
- **Ctrl+Shift+P** 開啟[指令選單](studio-plan/evidence/studio-commands-zh.png)的操作清單。按方向鍵選擇，Enter 執行，Esc 取消。搜尋時亦可先輸入 `>`。
- **Ctrl+,** 開啟設定。在「鍵盤快捷鍵」按要更改的項目，再按新組合及「儲存快捷鍵」。如組合已被佔用，畫面會提示相關操作。「閱讀字級」可調整 Game Bible、畫布和對話的正文，遊戲介面及匯出尺寸維持原樣。
- **Shift+F10** 或按右鍵開啟專案、文件、白板、素材或任務的選單。按 Home 或 End 跳到第一項或最後一項。把連結圖示拖到另一工作區，或選「連結目前選取項目」即可[建立跨工作區參考](workspace-references.md#跨工作區連結參考)。

### 調整側欄寬度

把 Game Bible 文件樹旁的分隔線向右拖，或把對話旁的分隔線向左拖，即可用盡其他面板以外的空間。並排顯示時會保留至少 344 像素的編輯區。工作區變窄時，按「展開目錄」查看文件樹，按段落旁的「⋯」查看操作。

![1920 × 1080 的示範企劃，文件樹寬 420 像素，對話寬 860 像素。回覆為模擬內容。](studio-plan/evidence/panel-docks-zh.png)

按兩下分隔線即可還原該側欄的預設寬度。也可按 Tab 選取分隔線，再按 **←** 或 **→** 調整，按住 **Shift** 每次移動一個像素。**Home** 收至最窄，**End** 展至目前可用的最大寬度。

放大對話或開啟獨立視窗後，也可調整左方的對話紀錄。視窗寬度不足 830 像素時，按對話標題仍可開啟紀錄。Studio 按企劃在本機記住各欄寬度。只縮小視窗再放大，原本的寬度會自動還原。操作不會改動設計或隊友的版面。

### 本機草稿及獨立對話視窗

按 **Ctrl+Alt+I** 聚焦對話。私人訊息和已處理好的直接附件會儲存在本機。重開同一企劃、對話及選取項目後，可繼續編輯。Studio 不會自行送出、重試或還原上次的操作授權。傳送時如遇斷線，請先查閱對話紀錄，確認助理有否收到要求。

在「設定 → 本機草稿」或對話紀錄查看其他草稿、預覽附件或複製文字。兩個視窗同時編輯時，請在此核對兩個版本。從空白私人訊息開啟草稿清單，可把另一份草稿複製到目前訊息。按垃圾桶逐項刪除，或按「清除草稿」並確認。已送出的訊息會保留。

草稿保存在目前瀏覽器或桌面版設定檔的 IndexedDB。共用對話、受限制的選取項目及獨立工作稿不會自動還原。切換裝置、瀏覽器、網址或連接埠，清除網站資料，或解除專案連結都可能令草稿無法取回。遇到儲存警告時，請先另存重要內容。傳送前請重新核對比較圖片、引用內容、模型及操作模式。

按住 Shift 點擊「對話」放大面板，再選「用獨立視窗開啟對話」。將視窗移到另一螢幕，原本工作區仍可編輯。切換項目後，請留意訊息框上方的選區。關閉獨立視窗或按「還原側欄」即可返回原視窗。主持人可以分離視窗，受邀編輯者可以放大共用對話。瀏覽器如封鎖彈出式視窗，可繼續使用側欄。如需並行工作，可[另開對話](studio-plan/providers.zh-Hant.md#同時處理多個對話)並獨立停止各個回合。

### 復原與搬移

畫面如未能載入，可切換到其他工作區再試。「儲存並重新開啟」會先等待目前設計儲存。遇到衝突時，先匯出草稿並處理衝突。

在「總覽 → 專案封存檔」選擇是否加入版本紀錄及唯讀對話。快速備份如超過 60 MiB 媒體便會改用 ZIP。設計媒體上限為 256 MiB，封存檔上限為 384 MiB。封存檔未經加密。未送出的對話、獨立遊戲和未同步原稿請另存。[專案封存與還原](project-archive.md#專案封存與還原) · [大型企劃的編輯操作](studio-plan/large-workspace.md#大型企劃的編輯操作)
