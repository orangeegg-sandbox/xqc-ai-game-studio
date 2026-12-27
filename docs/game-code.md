# Implement a Game Bible requirement

[繁體中文](#從遊戲聖經實作需求) · [Connect an existing game](engine-bridge.md) · [Design versions](design-versions.md)

A host can give Codex, Claude Code, AGY or DeepSeek one design requirement and a small set of game files, inspect the proposed edits and apply them to a connected game. You can also work locally without a provider. Start on a version-controlled test copy.

## Review a change

1. Open the saved project's **Game Bible** and find the section that defines the change. Hover over its heading and choose the code icon, **Implement in game**. If needed, choose **Connect game folder**, select the engine and connect the folder containing the game. In the engine panel choose the **Game Bible requirement** and **Implement in game**.
2. To start from a conversation, select the section in **Chat** and enable **Edit project**. Choose **Implement in game** in an empty conversation or under **Review message**. The unsent text follows that requirement through folder connection. Switching to a different requirement leaves the draft in Chat. Attachments and other messages stay out of the code request. Ordinary Chat, including Auto, cannot write arbitrary source files.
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
- **Cancel** stops waiting for a proposal. No game files change until you approve them. A request already sent to a provider can count towards usage.

---

## 從遊戲聖經實作需求

限主機使用。建議先在有版本控制的遊戲副本試用。

1. 在 Game Bible 的段落標題旁按程式圖示「在遊戲中實作」。首次使用請連接遊戲資料夾，在引擎面板選擇該段需求並開啟程式修改。也可以在對話選取該段、啟用專案編輯，再從訊息檢閱面板帶入尚未送出的文字。 首次連接遊戲時，只有選擇同一段需求才會帶入草稿。附件和舊對話不會送出。
2. 選擇最多六個檔案，可在現有目錄指定一個新檔案的相對路徑。按「檢閱檔案」，核對遊戲聖經摘錄及每個檔案的完整內容。
3. 例如輸入「只把 guardCost 從 10 改為 15，維持原有冷卻時間」。先核對[本機影響分析](studio-plan/evidence/project-code-impact.png)與[專案技能及規則](project-intelligence.md#專案技能與規則)，再選擇 Codex、Claude Code、AGY 或 DeepSeek、模型及推理程度。按草擬按鈕後，只會送出摘錄、已列出的指引、需求、引擎種類和所選檔案的名稱及內容。若要離線修改，選擇「在本機編輯」，完成後檢閱修改。
4. 逐項核對差異，必要時展開完整檔案。按「套用已檢閱的修改」後才寫入遊戲。一般對話的 Auto 模式仍不能直接寫入遊戲程式。JavaScript 及 JSON 會檢查語法，其他語言請用原有工具驗證。
5. 可建立驗證任務，或對信任的 Godot 或網頁遊戲執行[試玩及比對](engine-bridge.zh-Hant.md)。要撤回上次修改，重新連接同一遊戲資料夾，按「還原原始檔案」，檢閱反向差異及將移除的新檔案後確認。外部已修改的檔案不會被靜默覆寫。

![小型螢幕上的繁體中文檔案檢閱](studio-plan/evidence/game-code-zh.png)

單檔上限為 64,000 位元組，合計 96,000 位元組，只接受 UTF-8。摘錄上限為 16,000 個字元。請自行檢查敏感資料。儲存於 `work/code-recovery/` 或連接端本機資料區的原始檔案備份亦須妥善保護。變更遊戲資料夾、解連或切換主機後，不應依賴原有還原權限。
