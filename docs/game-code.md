# Build a game from Chat or Game Bible

[繁體中文](#從遊戲聖經實作需求) · [Connect an existing game](engine-bridge.md) · [Design versions](design-versions.md)

A host can give Codex, Claude Code, AGY or DeepSeek one design requirement and a small set of game files, inspect the proposed edits and apply them to a connected game. You can also work locally without a provider. Start on a version-controlled test copy.

## Write game files in Chat

1. Open a saved project as the host. Choose a private **Chat**, select a configured model and open **Project access → Edit game files**. **Edit project** covers design records. A request like `Build a playable prototype first` can also open the file picker. **Send as design request** keeps the work in Studio.
2. Choose an external game folder. For a first web prototype, select **Web / Three.js**, browse to an empty folder outside Studio and your design project, then press **Connect game**. Studio suggests `index.html`, `game.js` and `style.css`. Connecting alone creates nothing. For an existing game, select its engine and project root. A previously connected game is shown by path.
3. Select up to six files in total. Enter new relative names one per line in **New files**. Parent directories must exist. Choose **Review files** and inspect the source and provider. In **Ask** or **Plan**, select **Enable reviewed edits**. In **Auto**, select **Allow Auto for these files** only if you accept direct writes. The folder, count and approval mode stay visible in Chat.
4. Return to the draft and send it. Try `Build a one-screen web game. Use drawn placeholders, arrow keys and touch. Show a score and a restart button. Keep everything local.` Studio sends the selected source, relative names and regular message context to that provider. Include your design section or quote a relevant reply. Game-editing turns do not use Claude’s native session history.
5. In **Ask** and **Plan**, click **Review game changes**. Inspect each file, then **Apply reviewed changes** or **Cancel plan**. In **Auto**, Studio applies validated edits to the approved files. A switch from reviewed access to Auto requires fresh approval. An approved scope stays with its chat when you switch conversations.
6. **Test in game** opens the connected preview controls for a supported game. Review the trust prompt before choosing **Play scene**. No generated code runs automatically. Studio cannot execute arbitrary shell commands, install packages, build native binaries or spend a separate asset-generation allowance from this permission.

![A host checks a Claude Code Auto permission for one file in a detached chat.](studio-plan/evidence/chat-game-scope.png)

![Plan shows the proposed HTML and JavaScript before writing to the external folder.](studio-plan/evidence/chat-game-review.png)

**While agents work.** Open [another chat](guide.md#run-chats-in-parallel) for a second task. Each needs its own file permission. If two agents edit the same source, the later write stops when its original no longer matches. Click the file badge to review the latest contents or **×** to revoke access. Changing providers, reloading or disconnecting requires new permission. Disconnecting affects all chats using that game in this window. An expired diff can be cancelled and its prompt reused. Studio never resends it automatically.

**Undo.** The most recent source change for the connected game has one restore point across all chats and manual edits. Choose **Restore original files**, inspect the reverse diff, then **Confirm restore**. Restoring can remove files created in that change. Keep version control for earlier work. A restore cannot overwrite a newer external edit.

## Review a change

1. Open the saved project's **Game Bible** and find the section that defines the change. Hover over its heading and choose the code icon, **Implement in game**. If needed, choose **Connect game folder**, select the engine and connect the folder containing the game. In the engine panel choose the **Game Bible requirement** and **Implement in game**.
2. To open this separate requirement editor from a conversation, select the section in **Chat** and enable **Edit project**. Choose **Implement in game** in an empty conversation or under **Review message**. The unsent text follows that requirement through folder connection. Switching to a different requirement leaves the draft in Chat. Attachments and other messages stay out of the code request. This editor always waits for a reviewed diff.
3. Find up to six source files. **New file** accepts one new relative path inside an existing game directory, such as `scripts/guard.gd`. Choose **Review files**. Open **Game Bible excerpt** and check each source in the numbered list.
4. Enter a precise request. For example, `Only change guardCost from 10 to 15. Keep the cooldown and all other code unchanged.` Inspect **Local impact** and [Skills & rules](project-intelligence.md). Choose **Code provider**, model and effort, then click the draft button for that provider. This sends the visible excerpt, applicable guidance, request, engine type and selected file names and contents. Earlier conversations, the local impact list and other files stay out of the request.
5. For a local change, choose **Edit locally**, edit one file and select **Review changes**. This option works without an account.
6. Inspect each diff and expand **Full proposed file** when necessary. **Apply reviewed changes** writes the displayed changes to the connected game. Studio checks JavaScript and JSON syntax. Other languages require their native tools. Suggested checks are a test plan. Studio does not run commands from a model response.

![The guard cost increases to 15, while the cooldown stays at 20 frames.](studio-plan/evidence/game-code-review.png)

## Verify and recover

Choose **Inspect scenes → Run & compare** for a supported Godot scene or browser build. Run only games you trust. Use **Create verification task** to keep the checks linked to the requirement.

To reverse the latest source change, reopen **Implement in game** and select **Restore original files**. Inspect the reverse diff, including any new files that will be removed, then **Confirm restore**. After a restart, explicitly reconnect the same game folder first. Changing the game folder identity, editing a source file or tampering with a saved original blocks a stale restore. Keep version control for earlier revisions and unsaved changes in other editors.

![Recovery shows the change that will be reversed before any file is written.](studio-plan/evidence/game-code-recovery.png)

- Each existing source must be UTF-8 and at most 64,000 bytes. The combined input is limited to 96,000 bytes. A requirement excerpt can contain up to 16,000 characters. Split larger requirements before sending them.
- Hidden directories, links, generated dependencies and many configuration files are excluded. Studio rejects common credential patterns. Always inspect the selected text for other private information. A **Human only** requirement is unavailable to this workflow.
- Backups of changed source files are sensitive. Managed projects store them under `work/code-recovery/`. Linked folders keep operational records in the attaching profile. Detaching a folder invalidates its grants. Portable design backups omit recovery records. Reconnecting a game requires a fresh local choice.
- In the requirement editor, **Cancel** stops waiting for a proposal. Only **Apply reviewed changes** authorizes a write here. A request already sent to a provider can count towards usage.

---

## 從遊戲聖經實作需求

限主機使用。建議先在有版本控制的遊戲副本試用。

### 在對話編輯遊戲檔案

1. 在主持人的私人對話選擇模型，按「企劃權限 → 編輯遊戲檔案」。原本的「編輯企劃」只處理設計資料。要求製作可玩原型時，Studio 也可提示你選擇資料夾。若只需處理企劃，按「只傳送企劃要求」。
2. 製作第一個網頁遊戲時，選「網頁 / Three.js」，瀏覽至 Studio 和企劃以外的空資料夾，按「連接遊戲」。建議檔名為 `index.html`、`game.js` 及 `style.css`。連接時不會建立任何檔案。已有遊戲則選擇引擎和現有遊戲的根目錄。
3. 共可選六個檔案。「新增檔案」每行填一個相對路徑，上層目錄必須已存在。按「檢閱檔案」核對供應商和內容。Ask 或 Plan 選「啟用需審批的編輯」。Auto 選「允許 Auto 編輯這些檔案」，之後每次送出都可直接寫入已批准的檔案。
4. 回到草稿再送出，例如「先用幾何圖形做一個單畫面網頁遊戲，要有方向鍵、觸控、分數及重玩按鈕。」選定的原始碼、相對檔名及本次訊息內容會傳到所選供應商。可選取 Game Bible 段落或引用較早的回覆。這些程式修改不會接續 Claude 的原生對話。
5. Ask 和 Plan 要先按「檢閱遊戲修改」，核對差異後才套用，亦可取消。從需審批的權限切換到 Auto 要重新確認。支援試玩的遊戲會顯示「在遊戲中測試」。請先確認信任該遊戲，再手動試玩。代理不能自行執行終端指令、安裝套件、編譯原生遊戲或啟動付費素材生成。

![繁體中文窄視窗中的遊戲資料夾選項。](studio-plan/evidence/chat-game-zh.png)

可[同時開啟其他對話](studio-plan/providers.zh-Hant.md#同時處理多個對話)。每個對話需分別授權。按檔案列可重選範圍，按旁邊的 **×** 可撤銷。更換供應商、重新載入或中斷連線後須重新授權。中斷遊戲連線會影響此視窗的所有對話。若檔案已被另一個代理或人手改動，Studio 會停止寫入。已失效的建議可取消，再重用提示詞。

所有對話和手動修改共用最近一次的還原點。按「還原原始檔案」核對反向差異及本次會移除的新檔案，再確認還原。較早版本請使用版本控制保留。

### 從 Game Bible 檢閱修改

1. 在 Game Bible 的段落標題旁按程式圖示「在遊戲中實作」。首次使用請連接遊戲資料夾，在引擎面板選擇該段需求並開啟程式修改。也可以在對話選取該段、啟用專案編輯，再從訊息檢閱面板帶入尚未送出的文字。 首次連接遊戲時，只有選擇同一段需求才會帶入草稿。附件和舊對話不會送出。
2. 選擇最多六個檔案，可在現有目錄指定一個新檔案的相對路徑。按「檢閱檔案」，核對遊戲聖經摘錄及每個檔案的完整內容。
3. 例如輸入「只把 guardCost 從 10 改為 15，維持原有冷卻時間」。先核對[本機影響分析](studio-plan/evidence/project-code-impact.png)與[專案技能及規則](project-intelligence.md#專案技能與規則)，再選擇 Codex、Claude Code、AGY 或 DeepSeek、模型及推理程度。按草擬按鈕後，只會送出摘錄、已列出的指引、需求、引擎種類和所選檔案的名稱及內容。若要離線修改，選擇「在本機編輯」，完成後檢閱修改。
4. 逐項核對差異，必要時展開完整檔案。按「套用已檢閱的修改」後才寫入遊戲。此獨立編輯器一律先檢閱才套用。JavaScript 及 JSON 會檢查語法，其他語言請用原有工具驗證。
5. 可建立驗證任務，或對信任的 Godot 或網頁遊戲執行[試玩及比對](engine-bridge.zh-Hant.md)。要撤回上次修改，重新連接同一遊戲資料夾，按「還原原始檔案」，檢閱反向差異及將移除的新檔案後確認。外部已修改的檔案不會被靜默覆寫。

![小型螢幕上的繁體中文檔案檢閱](studio-plan/evidence/game-code-zh.png)

單檔上限為 64,000 位元組，合計 96,000 位元組，只接受 UTF-8。摘錄上限為 16,000 個字元。請自行檢查敏感資料。儲存於 `work/code-recovery/` 或連接端本機資料區的原始檔案備份亦須妥善保護。變更遊戲資料夾、解連或切換主機後，不應依賴原有還原權限。
