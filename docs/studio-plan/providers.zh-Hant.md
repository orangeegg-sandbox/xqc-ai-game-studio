# 對話、模型版本和素材工具

[開啟 Studio](http://127.0.0.1:5173/?projects=1) · [使用指南](guide.zh-Hant.md) · [工作坊](linked-workshop.zh-Hant.md)

## 在 Game Bible 討論第一個構思

1. 選取 **Game Bible** 的一個段落，打開 **Chat**。對話標題下方會顯示目前選取的來源和段落名稱。點段落名稱可檢查內容，按旁邊的 × 可暫時移除選取。
2. 在輸入框**右下角**按模型名稱。搜尋型號，或按 **All models**，再選供應商和版本。返回模型選單可在 **Thinking** 改推理強度。**Recent** 可在近期用過的模型之間切換，並保留各自的強度。
3. 按輸入框左下角的 **＋** 加入概念圖或文字檔。也可以拖放檔案、貼上截圖。點縮圖或檔名可預覽，按角落的 × 可移除。按 **…** 查看本次主題、記憶、附件和範圍，亦可匯出工作稿。
4. 按盾牌選 **Ask**，輸入「請根據概念圖和戰鬥規格，指出第一場戰鬥中玩家最容易看漏的細節」。按 Enter 或右邊的箭嘴送出，Shift + Enter 換行。輸入法仍在選字時不會送出。
5. 若想把討論結果寫進企劃，選 **Plan**，再按回覆下方的引用按鈕，輸入「請把上面的決定整理進目前的 Game Bible 段落」。核對建議後再批准。若有需要，可手動切換到 **Project** 範圍。

![對話欄保留所選段落，並在送出前顯示圖片和筆記。](evidence/chat-live-composer.png)

**供應商設定好後直接選模型和送出即可。** 首次送出會自動核對所選服務。同一工作階段可在不同供應商之間來回切換。選模型不會送出草稿，登入失敗時保留訊息和附件。工作台頂欄的 Connect 用於連接遊戲。

## 查看剩餘用量

在已儲存企劃的 **Chat**，輸入框下方的「尚餘」會顯示帳戶剩餘額度。例如「5 小時 12% · 每週 58%」代表目前較接近用完的是五小時額度。剩下 15% 或更少時會顯示橙色，用完則顯示紅色。

按「尚餘」或「用量」可查看各項額度、距離重設的時間、本地重設時間及上次查詢時間。按「比較供應商」後可點選其他供應商，或用 ↑、↓ 選擇再按 Enter。切換時會保留草稿，系統不會自動送出或重試訊息。

![窄視窗中的用量、重設時間和供應商比較。圖中數字為模擬資料。](evidence/chat-usage-zh.png)

- **Codex** 按本機工具回傳的時段及點數餘額顯示。部分帳戶只提供每週額度。
- **Claude Code** 可能另有個別模型的每週上限。摘要會顯示共用和所選模型額度中較低的一項，展開後可分開查看。
- **Antigravity** 的 Gemini 及 Claude／GPT 分開計算。使用預設模型時可能同時看到兩組。這些數字只屬於 AGY 帳戶。
- **DeepSeek** 顯示 API 帳戶的貨幣餘額。儲存金鑰時不會查詢。首次查詢須開啟該供應商的用量面板或按「比較供應商」。**離線規劃** 不用帳戶額度。

打開 Chat、完成對話回合，以及對話面板可見時約每五分鐘，Studio 會查詢所選本機工具的額度。按「更新用量」也可即時查詢。比較時會一併查詢企劃中已設定並啟用的其他供應商。查詢可能連接供應商的帳戶服務，並不會夾帶企劃、附件或提示詞。讀數只暫存在工作階段的記憶體，不寫入對話紀錄或備份。

工具版本不支援、未登入或查詢失敗時，可能顯示「無法使用」。重設後顯示「—」代表正等候新的讀數。Studio 不會根據上下文長度估算剩餘訊息數，也不會自行切換供應商。

## 在對話中編輯 Markdown

在已儲存企劃的 **Chat**，輸入 `##` 再按空格可建立標題。輸入 `-` 或 `1.` 再按空格可開始清單。按 **Shift+Enter** 建立下一項，按 **Tab** 縮排到上一項之下，按 **Shift+Tab** 退回上一層。**Enter** 會送出訊息。見[輸入中的草稿](evidence/outlines-chat.png)。

選取文字後按 **Ctrl+B** 加粗、**Ctrl+I** 斜體、**Ctrl+K** 加入連結。按輸入框右上角的 **`</>`** 查看或編輯原文。從工作稿交接到 Chat 的內容預設以原文開啟。送出前可在 **…** 核對文字、附件及引用範圍。

[重新開啟對話](evidence/outlines-history.png)時，問題和回覆會保留排版。按訊息旁的資訊圖示可查看已送出的原文。圖中的回覆來自本機測試。

## 查找及分類對話

使用 Claude Code 時，按對話頂部的終端機圖示，或輸入 `/resume` 查看原生會話指令。詳見[在 Claude Code 繼續對話](project-files.zh-Hant.md#在-claude-code-繼續對話)。

![同一個測試專案中的戰鬥和美術對話](evidence/chat-catalogue.png)

1. 在已儲存的企劃開啟 **Chat**。按頂部的時鐘圖示或對話標題，開啟 **Chat history**。這裏只列出目前企劃的對話。舊版所有問答會沿用同一段對話，原檔和附件保持不變。
2. 按 **New chat** 開始新主題。送出第一則訊息後，Studio 會用它作預設標題。在同一個瀏覽器分頁切換對話會分開保存各選區的輸入及附件草稿，重新整理頁面會清除未送出的內容。
3. 按對話右邊的鉛筆，在 **Chat title** 改名，在 **Category** 輸入分類或選用已有的名稱。按 **Save changes**，左邊便會列出該分類。清空分類欄可移回 **Uncategorised**。圖釘可將常用對話置頂。
4. 輸入關鍵字搜尋標題、分類、問題、回覆或附件名稱。**All workspaces** 可按問答所在的工作區篩選。跨分頁的對話可以出現在多個工作區。點搜尋結果可跳到符合的問答。長對話可按 **Load earlier messages** 載入較舊部分，或按 **Return to latest messages** 返回最新部分。
5. 重新開啟對話不會重送訊息。舊訊息旁保留原來選區。送出前請查看對話頂部目前的選區。若要模型沿用某次問答，請在同一段對話按 **Quote this exchange**。這只會帶入該次問答文字，圖片須另選。

對話紀錄與分類保存在[專案資料夾](guide.zh-Hant.md#選擇和開啟專案資料夾)的 `work/`。整理分類不會改動 Game Bible、白板或待審批的計劃。匯出的 `.studio.json` 不含對話、附件及分類。另見[繁中窄視窗](evidence/chat-catalogue-zh.png)。

## 看清楚你選了哪個版本

![近期模型、推理強度和所有模型入口。](evidence/chat-live-recent.png)

- 想固定版本，在 **All models** 選有版本號的項目。以本機 Claude Code 清單為例，**Opus 5.6** 會指定 `claude-opus-5-6`。Default 會跟隨供應商，即使今天顯示相同的型號，將來亦可能改變。
- 清單根據本機工具更新。若只能取得別名，選單會註明 **Latest**。搜尋可使用供應商、名稱或完整模型識別碼。可用方向鍵移動，Enter 選擇，Esc 收起。
- 點已送出訊息旁邊的資訊圖示，可查閱請求的模型。供應商有回報實際型號時也會顯示。舊版只保存了別名的訊息不會套用今天的版本號。
- 看圖示可分辨是否支援圖片。切換到純文字模型後，手動附上的圖片會保留在草稿。要送出須先移除圖片，或改選支援圖片的模型。Compare 的成對畫面另有文字模式，只帶標記編號、位置及留言。

[Claude Code 版本和完整識別碼](evidence/chat-live-versions.png) · [AGY 型號](evidence/chat-live-agy.png) · [繁中窄畫面](evidence/chat-live-chinese-menu.png)

## 按工作性質選模式

| 盾牌選單 | 用途 |
| --- | --- |
| Ask | 只討論。服務端不會因為模型回覆含有企劃操作而套用改動 |
| Plan | 先查看建議和影響範圍，按批准才套用 |
| Auto | 通過既有權限和版本檢查後執行可支援的改動。刪除項目仍會等待批准 |

[查看模式選單](evidence/chat-live-mode.png)。本機規劃器可用 Plan 和 Auto。模型的推理強度和改動權限分開設定。三種模式均不會授予模型任意執行命令或發佈遊戲的權限。

## 附件和工作紀錄

- 每則訊息最多八個直接附件。可用 PNG、JPG、WebP、UTF-8 純文字或程式檔，例如 Markdown、CSV、JSON、YAML、GDScript、C#、TypeScript 和着色器。PDF、Office 二進制檔、壓縮檔及可執行檔未支援。
- 直接加入的圖片會在瀏覽器重新編碼為 PNG，長邊最多 1,920 像素。連同 Canvas 或 Compare 的圖片，每次最多四張，總計不超過 24 MiB。文字附件合計最多 96 KiB。程式檔只作文字閱讀。
- 已送出的直接附件保存在本機對話紀錄，可於重開後再看。它們不會自動加入素材庫、專案備份或下一則訊息。若要繼續討論上一張圖，請再附上該圖。引用問答只會帶入選定的文字。
- **Human only** 仍會限制專案來源和已知的受限圖片。請自行核對從其他地方貼入的文字及檔案，避免加入密碼、金鑰或私人資料。

工作期間可展開[活動時間線](evidence/chat-v2-progress.png)查看階段、時間和進度。完成後回覆支援標題、粗體、清單、表格和程式碼。按程式碼旁的複製按鈕只複製該段程式。下圖是離線測試回覆的排版示例。

![已格式化的回覆，附有提問時的圖片、文字檔、工作時間及版本。](evidence/chat-v2-reply.png)

## 設定服務供應商

按右上角 **Settings → Providers**，或在 Chat 頂部按調節圖示。可先選 **Chat provider**、**Chat model** 和 **Reasoning effort**。**Check setup** 可手動驗證帳戶，平時可以略過。**Installed** 表示已找到工具。**Verified** 表示目前的連接檢查已通過。伺服器會按本次企劃及所選模型核對權限。

| 供應商 | 準備方式 | 支援內容 |
| --- | --- | --- |
| Codex | 使用 Windows 桌面版既有的 ChatGPT 登入。讀取本機可見的模型及支援強度 | 文字或圖片，依型號而定。初始推理強度為 Low |
| Claude Code | 在 CLI 以 Claude 帳戶登入。支援的版本可回傳帳戶可見的具體型號 | 文字和圖片。具體版本與 Default 分開顯示 |
| Antigravity（AGY） | 先在 AGY 登入。選單透過 `agy models` 取得清單，同系列按推理強度分組 | 文字對話，圖片生成另用 Antigravity Image 交接 |
| DeepSeek API | 在 DeepSeek 旁按金鑰圖示，輸入金鑰並按 **Use key** | Flash 可用文字和圖片。V4 Pro 僅用文字 |
| Local planner | 毋須登入。在所有模型中選本機規劃器 | 離線用指定句式檢查或修改企劃，不接收直接附件 |

![設定每個供應商的使用權，以及不同種類的素材預設。](evidence/chat-live-settings.png)

## 哪些設定會保留

- **瀏覽器** 記住近期選擇、模型、推理強度和素材工具偏好。若指定版本不再可用，請重新選擇。Studio 不會自動換另一個供應商重送。
- **企劃** 保存每個工具的開關。可以分別停用 Codex 對話和 Codex Image，也可分開設定 AGY 對話和圖片交接。若要阻止某個工具在企劃內使用，請關閉該項開關。Disconnect 只清除本次驗證，之後明確送出新訊息時會再次檢查。
- **工作階段** 同時保留已核實的供應商。重開分頁會建立新工作階段，首次送出時自動重新驗證。新 Claude Code 對話預設保留原生紀錄，後續訊息可沿用同一會話及先前的附件內容。可在訊息選單關閉。其他供應商沿用單次送出和手動引用的方式。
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
| 音訊 | 在 **Sounds → New sound** 或 **Assets** 建立音訊素材。可手動匯入，或在 **Sounds Lab** 選本機音色，試聽後按 **Save audio candidate** 保存獨立的 WAV 版本。已有混音的企劃可從草稿選取音效 |
| 影片 | 目前沒有可用的影片生成接駁 |

供應商設定不會自行生成素材。當指定工具缺少登入、金鑰或權限時，可改選其他工具或手動匯入。其他操作見[素材版本及遊戲交付](project-agent.zh-Hant.md)和[角色精靈與 Aseprite](characters.zh-Hant.md)。

[測試範圍與限制](progress.md) · [DeepSeek 模型與圖片能力](https://api-docs.deepseek.com/quick_start/pricing) · [推理強度](https://api-docs.deepseek.com/guides/thinking_mode) · [AGY 非互動模式](https://antigravity.google/docs/cli/headless/)
