# 在 Studio 選擇對話模型和素材工具

[開啟 Studio](http://127.0.0.1:5173/?projects=1) · [使用指南](guide.zh-Hant.md) · [工作坊](linked-workshop.zh-Hant.md)

## 先用一個問題試試

1. 在已儲存的企劃，打開 **Game Bible** 或選取一張 **Canvas** 卡片，再開 **Chat**。頂部會顯示對話所指的段落或卡片。
2. 在左上角選擇助理。按輸入框下方的模型名稱，可搜尋模型或按圖示篩選供應商。用方向鍵移動，Enter 選取，Esc 關閉。右邊的 **Reasoning effort** 選擇推理強度。窄面板會把這兩個選項放在獨立一行。
3. 按 **Connect**。若在此之前已經輸入文字，切換模型或供應商會保留草稿。更換供應商後請核對連接狀態。新供應商不會自動取得整段對話。
4. 例如選取「守橋對決」，輸入「怎樣讓玩家在第一眼就看得出何時需要格擋？」。按 **… → Review message** 查看本次的選取、記憶和附件。按 **Send** 才送出問題。回答上方會保留當時選擇的供應商、模型及推理強度。

![在 Game Bible 旁邊選擇模型。選單下方顯示目前選擇和推理強度。](evidence/studio-model-picker.png)

**Plan / Auto** 控制 Studio 是否先等你審批改動。**Reasoning effort** 決定模型如何處理這一則訊息。可以一邊用 Plan 先審稿，一邊使用較低的推理強度。更改強度不會改變專案或工具權限。

[收起選單後的對話介面](evidence/studio-model-active.png)

## 如何連接

按右上角 **Settings → Providers**，或在 Chat 頂部按調節圖示。先選 **Chat provider**，再選 **Chat model** 和 **Reasoning effort**。在已有企劃可以直接按供應商旁的 **Connect**。**Installed** 代表本機有工具，**Connected** 代表本次連接檢查已通過。供應商仍會按你的帳戶決定哪些模型可用。

| 供應商 | 準備工作與模型 | 在 Studio 交接的內容 |
| --- | --- | --- |
| Codex | 使用 Windows 桌面版既有的 ChatGPT 登入。讀取本機可見的模型清單，空白快取會嘗試 CLI 隨附清單 | 依模型能力提供文字和圖片。初始推理強度沿用舊版的 Low。選 Default 會交由 CLI 決定 |
| Claude Code | 先在 Claude Code 以 Claude 帳戶登入。用支援安全模式和受限模式的版本。可選預設、Opus、Sonnet、Haiku 或 Fable | 文字和圖片。名稱為 CLI 模型別名，實際版本由 Claude 帳戶及 CLI 決定 |
| Antigravity（AGY） | 在 AGY 登入後按 Connect。Studio 會用 `agy models` 取得可選模型，把同系列的 Low、Medium、High 等版本合併 | 目前對話只交接文字。圖片生成另用 Antigravity Image 的互動式交接 |
| DeepSeek API | 在供應商列表按 DeepSeek 的金鑰圖示，輸入金鑰後按 **Use key**，再按 **Connect** | Flash 接受文字和圖片。V4 Pro 只接受文字。可選 Default、Off、Low、High 或 Max |
| Local planner | 全程離線，毋須登入和選擇模型 | 用指定句式檢查企劃、試算數值或提出修改 |

模型名稱旁的圖片圖示表示支援圖片。使用純文字模型討論兩張圖時，Studio 可交出標記編號、相對位置和留言，圖片會留在本機。需要看圖時請選支援圖片的模型。清單或帳戶有變時可按 **Refresh**，AGY 的實際型號則在連接時重新查詢。已保存的選擇若失效，請重新選擇，Studio 不會自行換供應商重送。

![對話、素材預設和各企劃獨立的工具權限。](evidence/studio-provider-settings.png)

## 哪些設定會保留

- **瀏覽器** 記住常用助理、每個供應商上次選的模型和強度，以及圖片、3D 和音訊預設。這些偏好不會更改 Game Bible 或專案內容。對話紀錄中的 Default 表示當時委託供應商選擇，沒有核實其背後解析出的型號。
- **企劃** 保存每個工具的開關。可分別停用 Codex 的對話或生成圖片，也可分別停用 AGY 的對話或圖片交接。舊企劃若已停用整個工具，兩個用途會保持關閉。**Plugins → Built-in tools** 可一次切換整個工具。
- **連接** 限於目前工作階段及企劃。每次只連接一個外部對話供應商。選擇另一個模型不會自動送出草稿或批准之前的計劃。切換企劃或重新整理頁面後須重新連接。
- **DeepSeek 金鑰** 只在本次 Studio 分頁的本機伺服器工作階段使用。重新載入會建立新的工作階段。可按 **Forget key** 清除目前設定。想在重開 Studio 後繼續使用，可在啟動 Studio 的主機環境設定 `STUDIO_DEEPSEEK_API_KEY`。請勿把金鑰放入聊天、專案、版本庫或 Vite 前端設定。金鑰不寫入瀏覽器偏好、企劃備份或對話紀錄。
- **資料交接** 沿用 Human only、手動引用、可選記憶和已選附件。提供服務的 CLI 及雲端帳戶各有自己的記錄政策。AGY 可能保留獨立的工作階段。使用信任的本機工具。連接可能會查詢登入或模型清單，雲端對話和生成會使用所選帳戶的額度。

## 選擇素材工具

![圖片類別可分別開關 Codex Image、Antigravity Image、Gemini API 及 Aseprite。](evidence/studio-provider-images.png)

| 項目 | 如何使用 |
| --- | --- |
| 圖片 | 在 **Asset library → Prompt & handoff**、**Character sprites → AI artwork** 或支援的 **Game UI → Generate** 可選擇單次供應商。Automatic 依序找可用的 Codex Image、Antigravity Image 和 Gemini API，再回到手動匯入。實際按鈕會顯示供應商名稱，須由你啟動 |
| Antigravity Image | 按 **Open in AGY**。在獨立資料夾核對提示和參考圖，在 AGY 選合適的圖像模型。將成品存為 `candidate.png`，回到原來的視窗按 **Collect PNG**。收取只讀取本機成品 |
| Gemini API | 在啟動 Studio 前設定主機環境變數 `STUDIO_GEMINI_API_KEY`。可再設定 `STUDIO_GEMINI_IMAGE_MODEL`。這條途徑直接使用 Google API，與 AGY 登入分開 |
| 3D 模型 | 選 Blender 或手動匯入，素材庫會突出對應的操作。可用 **Build in Blender** 製作本機模型，或匯入 GLB |
| 音訊 | 選 Sounds Lab 或手動匯入。建立 Audio 素材後，按 **Sounds Lab** 選現有草稿音效，試聽後按 **Save audio candidate**。這會保存獨立的 WAV 版本 |
| 影片 | 目前沒有可用的影片生成接駁 |

供應商設定不會自行生成素材。當指定工具缺少登入、金鑰或權限時，可改選其他工具或手動匯入。其他操作見[素材版本及遊戲交付](project-agent.zh-Hant.md)和[角色精靈與 Aseprite](characters.zh-Hant.md)。

[測試範圍與限制](progress.md) · [DeepSeek 模型與圖片能力](https://api-docs.deepseek.com/quick_start/pricing) · [推理強度](https://api-docs.deepseek.com/guides/thinking_mode) · [AGY 非互動模式](https://antigravity.google/docs/cli/headless/)
