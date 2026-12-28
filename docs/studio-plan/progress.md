# Studio 實作及驗收紀錄

[安裝及啟動](../../README.md#run-studio) · [工作單](persistent.zh-Hant.md) · [使用指南](guide.zh-Hant.md)

使用預設分支 `main`，已有安裝請參閱[更新指引](guide.zh-Hant.md#開啟和關閉)。下方紀錄按驗收日期排列，舊版本的畫面及按鈕位置可能不同。最新操作請見[使用指南](guide.zh-Hant.md)。

**2026 年 12 月 21 日 · A 至 E 已在 Windows 本機完成。** 使用原版工作台左上角的「Studio → 建立範例並擷取」可建立新的渡輪企劃。

## 2026 年 12 月 28 日 · 同時處理多個對話及編輯遊戲檔案

每個對話可獨立執行一個回合。從[處理中的對話](evidence/chat-parallel.png)切換工作或單獨停止其中一個回合。分開核對並行修改，避免用舊內容覆寫另一個對話或使用者的新修改。對話切換期間若先收到完成通知，再收到較舊的紀錄，畫面會保留最新結果。

主持人可在私人對話選擇[外部遊戲資料夾及檔案](../game-code.md#在對話編輯遊戲檔案)。Ask 和 Plan 提供[差異檢閱](evidence/chat-game-review.png)，Auto 須先[明確批准檔案範圍](evidence/chat-game-scope.png)。程式碼修改由本機服務核對及寫入。供應商不能指定其他路徑、執行終端指令或生成付費素材。

在 `studio-template` 執行 `npm run build` 及開啟大型封存測試的 `npm test`，329 項通過。[並行對話瀏覽器檢查](../../studio-template/scripts/check-parallel-chat.mjs)在開發及正式版本通過。以模擬 Codex 和 Claude Code 同時執行三個對話，取消研究、建立素材需求，並在臨時外部目錄寫入可玩的網頁範例。另核對試玩計分、獨立視窗、繁中、重載、撤銷權限、還原及協作限制。沒有使用真實模型額度或改動私人遊戲。

## 2026 年 12 月 28 日 · Game Bible 重新命名及拖放分頁

從文件樹、關係圖或分頁的選單[重新命名文件](evidence/bible-rename.png)，也可按 **F2**。檔案同步會核對識別碼及內容，再更新檔名、索引和白板連結。測試涵蓋中文、大小寫、同名檔、外部修改、復原及私隱。程式碼範例和連結的自訂文字會保留。

[分頁及窗格](guide.zh-Hant.md#分割編輯器)可在編輯器中央、四邊和分頁列拖放。分頁列的 **+** 可建立新文件或開啟已有文件。版面偏好只記錄識別碼、次序、模式及分割位置。資料夾內不會增加版面檔案。

在 `studio-template` 執行 `npm run build`、`npm test`、[`npm run check:bible-tabs`](../../studio-template/scripts/check-bible-tabs.mjs)、[`npm run check:bible-panes`](../../studio-template/scripts/check-bible-panes.mjs) 和 `npm run check:documents`。320 項 Node 測試通過。以獨立企劃實測拖放、取消、複製分頁、刪除及重新載入、跨窗格共用編輯、Chat 選取範圍、深淺色及繁中窄視窗。另核對原有文件樹移動和跨工作區連結。

## 2026 年 12 月 28 日 · Windows 資料夾選擇視窗

瀏覽器版的本機服務及安裝程式原本使用舊版樹狀清單，現共用 [Windows 原生視窗](../../desktop/ExplorerFolderPicker.cs)。桌面版沿用新版 WinForms 選擇器。用含空格、中文及 `&` 的臨時資料夾，核對新企劃、既有企劃和[連接遊戲](../engine-bridge.zh-Hant.md)的網址列、搜尋、選取和取消。選取遊戲目錄後仍須按「連接遊戲」。

建置、317 項 Node 測試及六組瀏覽器流程通過。[遊戲連接測試](../../studio-template/scripts/check-engine-bridge.mjs)模擬選取後再取消，[素材測試](../../studio-template/scripts/check-assets.mjs)核對圖片和 GLB 的檔案篩選。另以本機 1.0.5 套件驗證安裝程式的「瀏覽」和取消，沒有安裝或建立捷徑。兩次隔離啟動及套件雜湊核對均通過。

## 2026 年 12 月 28 日 · 自由調整側欄

[調整側欄寬度](../studio-ux.md#調整側欄寬度)會保留中央編輯區，並按企劃記住偏好。先前分隔線、CSS 和還原設定各有不同上限，導致對話最寬只有 520 像素，文件樹最寬只有 380 像素。縮小視窗後，分隔線仍然從未縮小的舊寬度開始計算。

[實際拖曳測試](../../studio-template/scripts/check-panel-widths.mjs)在 1920 × 1080 同時展開文件樹至 580 像素及對話至 982 像素，中央保留 344 像素。將視窗縮至 1010 像素後，從實際欄邊拖動 10 像素，對話由 659 像素變為 649 像素。另測試鍵盤、重設、獨立視窗、兩種語言、畫布、任務及《螢火橋》的介面、動畫與聲音面板。Windows 1.0.4 本機測試套件重開後可還原對話寬度、草稿及附件。

## 2026 年 12 月 28 日 · Studio 操作及復原

- 從「我的專案」重開企劃可返回上次選取的頁面、白板和視角。新企劃提供可關閉的快速入門。按 **Ctrl+Shift+P** 開啟[指令選單](../studio-ux.md#指令快捷鍵及閱讀字級)，按 **Ctrl+,** 調整快捷鍵及閱讀字級。文件、白板、素材、任務和專案均可使用右鍵或 **Shift+F10**。縮窄視窗至 340 像素時，頂欄仍可看到目前的分頁。
- [私人對話](../studio-ux.md#本機草稿及獨立對話視窗)可在本機復原未送出的文字、圖片和 Markdown 附件。「設定 → 本機草稿」可檢視或清除。共用對話、受限制的選區及獨立工作稿不會持久保存。獨立視窗與側欄共用同一輸入框。原本未記錄工作進度的對話也可開啟，不完整的計劃無法審批。
- [跨工作區參考](../workspace-references.md#跨工作區連結參考)支援拖放和鍵盤操作，保留來源、可見範圍和復原紀錄。[大型企劃測試](large-workspace.md#大型企劃的編輯操作)使用 900 張卡片，分開量度首次載入和重複切換。螢幕外的圖片和模型預覽按需載入。
- [專案封存檔](../project-archive.md#專案封存與還原)可加入已儲存版本及唯讀對話。匯入會建立獨立副本。以超過 66 MiB 的圖片、兩個歷史版本測試匯出及匯入，逐一核對檔案內容。即使包含已送出的對話及附件，未送出的草稿及檔案亦沒有傳到主機或進入 ZIP。
- [驗收方法](../../AGENTS.md#verify-and-hand-off)包括完整建置、啟用大型封存測試的 317 項 Node 測試、Chrome 實際重開、兩個視窗同時編輯、儲存空間不可用、模組載入失敗及復原。Windows 套件以暫存設定檔連續啟動兩次，檢查本機草稿及附件、獨立視窗與受邀編輯者的資料隔離。使用模擬供應商及獨立示範，沒有向模型送出要求。套件未簽署，沒有發佈。

## 專案智能 2.0 · 技能與規則

[像素角色示範](../project-intelligence.md#專案技能與規則)從對話匯入 SKILL.md，檢閱專案內的原生副本，並把角色高度確認為 64 px。在外部把 Markdown 改為 72 px 後，舊規則暫停。確認再修訂後，Game Bible 仍是一個段落，決策保留三次修訂。

- [瀏覽器驗收](../../studio-template/scripts/check-project-skills.mjs)使用獨立企劃及模擬供應商，核對自動配對、跨專案隔離、原生安裝與移除、Auto 衝突、單次例外、素材提示及重開任務後繼續。另以技能驗證工具核對產出的 SKILL.md 格式。
- 以暫存設定檔檢查 Codex CLI 0.180.0 和 Claude Code 2.1.358 的技能清單。兩者都能在安裝的企劃找到測試技能，開啟另一企劃或移除技能後均找不到。這項檢查沒有送出模型要求。
- [本機測試](../../studio-template/tests/project-skills.test.mjs)確認選取檔案及四種程式助理的交接範圍、第三方檔案保護、過期確認、連結資料夾、私人來源、文件引用、備份及離線模擬生成。主機的帳戶沒有用來執行這些要求。
- [本機影響分析](../game-code.md#從遊戲聖經實作需求)顯示已選程式碼中的可能配對。配對不是實機行為驗證。原生安裝只處理文字，不匯入腳本。外部助理實際載入技能的方式取決於工具和版本。

## 2026 年 12 月 27 日 · 對話面板

在已儲存的企劃按住 **Shift** 點擊「對話」即可開啟[完整面板](providers.zh-Hant.md#放大及聚焦對話)。側欄和最大化檢視共用同一個對話、輸入框和工作連線。**Ctrl+Alt+I** 聚焦輸入框，**Ctrl+Shift+Enter** 在對話內切換檢視，**Esc** 返回側欄。訪客只可使用共用對話。

- [瀏覽器檢查](../../studio-template/scripts/check-chat-panel.mjs)使用離線回覆，測試搜尋、分類、釘選、切換草稿、附件、長文閱讀位置、Markdown 選取及處理中的請求。涵蓋 390 至 1,450 像素的視窗、深淺色及中英介面。
- 以 `npm run check:chat-panel -- --dev` 核對 React 開發模式首次載入和快速重開時的焦點。另行核對實機比對的兩幅圖及三個標註，並在[面板內試走及審批新場景](evidence/chat-panel-plan.png)。
- Windows x64 本機版本 1.0.1 的 [WebView2 檢查](../../desktop/App/SmokeChecks.js)覆蓋主機和受邀編輯者，放大及還原後保留原本的編輯器及未送出的文字。測試毋須使用 AI 帳戶。

## 2026 年 12 月 27 日 · 由設計到實機與桌面版

使用獨立的測試企劃和遊戲副本驗收。[《螢燈渡口》](../../examples/lantern-harbour/README.md#螢燈渡口)附可匯入的設計、可操作的渡輪選單、精靈動畫、音效、模型和兩個獨立播放器。瀏覽器與 Godot 播放器用於測試同一套事件，Studio 的選單原型另行編輯。

| 流程 | 驗收結果 |
| --- | --- |
| [設計版本](../design-versions.md#比較與還原設計版本) | 比較兩個里程碑、選取個別規則還原、完整還原、復原與重開，保留目前的工具權限、媒體依賴及私人內容限制。 |
| [對話與程式修改](../game-code.md#從遊戲聖經實作需求) | 未連接遊戲時，對話草稿跟隨原本的段落進入檔案檢閱。一次實際 Codex 測試把格擋消耗從 10 改為 15。試玩顯示冷卻仍為 20 格。重連、反向差異、還原及外部修改衝突另以離線測試核對。 |
| [遊戲連接](../engine-bridge.zh-Hant.md) | Godot 指定鏡頭、兩種尺寸、修改及還原，Three.js 試玩及擷取均通過。練習包的網頁按鈕改成 Ring bell 後仍可觸發提示，Godot [告示前後對照](evidence/harbour-verified.png)可看見 Pier 3，兩者皆已逐位元組核對還原。 |
| 擷取套件 | Unity 6000.3.28f1 在 Play 模式用內置渲染管線取得 [640 × 480 主攝影機畫面](evidence/unity-camera-ticket.png)。圖片和物件各自讀出 47，原設計維持 55。完整 Game 視窗在批次模式逾時，未驗證疊加介面。Unreal 使用模擬的編輯器介面。另有自訂遊戲的實際瀏覽器測試。 |
| [協作](../shared-workspace.md#分享-studio-企劃)及[現有資料夾](project-files.zh-Hant.md#連結現有的-studio-企劃) | 在本機分別驗證檢視、審閱、編輯、圖釘、游標、衝突及撤權。訪客預設只可用離線規劃器。連接現有自訂資料夾時先核對，首次同步要明確確認。解連保留原檔。 |
| [介面](responsive.md#不同尺寸的遊戲介面)與[事件](clips-and-cues.md#精靈動畫與事件混音器) | 直向、超闊螢幕、安全區、錨點、文字適配與元件樣式同步。動畫第 3 格在 200 毫秒觸發混音和按鈕回饋。Godot 原始專案與獨立 PCK 均驗證時序，使用模擬音訊裝置，未量度喇叭延遲。 |
| [素材批次](../asset-batch.md#批次製作與檢查素材) | Codex 生成的原創提燈經本機轉成像素圖和 1,084 個三角形的貼圖浮雕。測試暫停、繼續、色盤、透明度、面數及工作復原。外部生成保留逐項確認。Meshy 使用模擬回應，未消耗 Meshy 點數。 |
| [Windows 桌面版](../windows-desktop.md#windows-桌面版) | 本機未簽署的 x64 安裝程式及 ZIP。隔離設定檔中啟動兩次，驗證儲存、重開、離線工具、本機訪客及結束服務。檔案選擇與更新來源使用模擬資料。未安裝至使用者帳戶或發佈到 GitHub。 |

本機整合版通過 291 項 Node 測試。完整流程測試及針對修正的重測合共涵蓋 61 項不同檢查。最後修改連接和對話後，重新建置並重跑其中 12 項，全部通過。Windows 套件的 227 個網頁檔案和 151 個程式及引擎檔案與本機版本相符。用 Godot 4.8 Mono 另行核對了最終練習包的兩種尺寸和場景還原。

[大型工作區測量](large-workspace.md)記錄 900 張卡片、10 個白板、160 個段落的操作。切換工作區仍會出現較長的主執行緒工作。完整步驟及驗收限制見[工作區檢閱](../workspace-review.md)。

## 2026 年 12 月 27 日 · 一般企劃的遊戲介面及協作權限

從空白企劃開始，在[一般企劃的 Game UI](game-ui.zh-Hant.md#自己的遊戲)製作兩個畫面，設定圖層及按鈕連結，試走預覽並[標記佈局差異](evidence/screen-compare.png)。文字及圖層與同一份 Game Bible 介面物件一起保存。對話顯示所選畫面及圖層。任務可跳回同一個控制項。

主持人在開始協作前或協作期間可設定[訪客的 AI 使用權](guide.zh-Hant.md#與隊友共同編輯企劃)，每次預設關閉。驗收時先開啟，再關閉權限。訪客仍可用離線規劃器加入按鈕，主持人改字後雙方看到同一項修改。活動記錄分開標示離線規劃、供應商請求與權限切換。

- [介面驗收](../../studio-template/scripts/check-screen-layout.mjs)涵蓋拖曳、方向鍵及復原、橫直切換、圖層鎖定及排序、預覽連結、PNG、標記跟隨原版本、對話審批和自動模式、跨分頁任務，以及匯出備份後另行匯入。
- [服務測試](../../studio-template/tests/collaboration.test.mjs)驗證主持人撤銷權限時，進行中的訪客對話及圖片生成會停止。已被供應商處理的用量不能收回。[圖層測試](../../studio-template/tests/screen-layout.test.mjs)另驗證多人同時加入首個圖層、外部 Markdown 修改及私隱。
- 以 1024×640 和 1366×768 檢視七個工作區。修正窄視窗中對話遮蓋素材庫、聲音及遊戲介面的情況，調整畫布工具列、長企劃名稱及摘要匯出視窗。另以獨立測試企劃驗證《螢火橋》的實機介面、音效、動畫、Aseprite 及 Blender。沒有公開連線或使用真實 AI 額度。

**建議次序**　下一輪優先用自己的 Godot 測試場景，驗證指定鏡頭、單一控制項修改、重新擷取及還原。接着補上協作的唯讀審閱角色、不同尺寸的介面錨點和文字溢出提示，以及自行定義的動畫和聲音事件。一般企劃目前能在 Studio 內試走選單，實機仍需遊戲接駁。[差距及驗收建議](../workspace-review.md)

## 2026 年 12 月 27 日 · 共同編輯企劃

[協作指南](guide.zh-Hant.md#與隊友共同編輯企劃) · [English guide](../guide.md#work-with-a-teammate) · [主持人畫面](evidence/collaboration-host-zh.png)

[`npm run check:collaboration`](../../studio-template/scripts/check-collaboration.mjs) 在獨立測試企劃開啟兩個 Chrome 頁面，檢查加入碼、重新整理、同時編輯段落、合併衝突、復原、段落次序、畫布、素材上傳、模擬生成、共用對話和提案審批。成員在自己的瀏覽器試玩 Three.js 故事預覽。測試亦涵蓋中斷連線、更換加入碼、離開和重開企劃，以及中英文介面、深淺色和窄視窗。

[服務測試](../../studio-template/tests/collaboration.test.mjs)檢查企劃與對話隔離、權限、錯誤次數限制、HTTPS 轉送和取消進行中的請求。[合併測試](../../studio-template/tests/shared-plan.test.mjs)涵蓋同一記錄的文字和次序衝突，以及刪除上層文件時新增子文件的情況。開發及預覽版本均另外以本機 HTTPS 轉送和兩個獨立瀏覽器設定檔測試加入、重新載入和斷線恢復。沒有公開測試網址、使用真實 AI 帳戶或測試跨網絡延遲。

## 2026 年 12 月 24 日 · Game Bible 分割編輯器

[三窗格示例](evidence/bible-splits-zh.png) · [操作指南](guide.zh-Hant.md#分割編輯器) · [English guide](../guide.md#split-the-editor)

[`npm run check:bible-panes`](../../studio-template/scripts/check-bible-panes.mjs) 使用獨立測試企劃，左邊編輯角色，右上查閱角色系統的 Markdown，右下預覽總覽。測試涵蓋滑鼠和鍵盤調整大小、切換文件、同頁雙開、圖片貼上、復原、Chat 選取、外部 Markdown 匯入、新增子文件、刪除上層文件、跨企劃隔離，以及繁中窄視窗內重開八個窗格。

測試期間發現兩格接連修改同一段時，按一次復原會把另一格剛寫的內容一併移除。現在從共用資料同步到編輯器的內容會略過該格的本機復原紀錄。測試核對復原和重做後兩格文字一致。排版本身沒有改動企劃版本。

## 2026 年 12 月 24 日 · 文件樹、關係圖、深色介面與對話復原

[`f4a50dc`](https://github.com/orangeegg-sandbox/xqc-ai-game-studio/commit/f4a50dc5b8fd4e010762d6e3eed35524708f4361) 將[文件樹與關係圖](evidence/document-map-hant.png)接到同一份層級資料。首頁直連的四份文件保持同一層，額外引用以虛線表示。手動移動會保留 Markdown 位置及連結。[編輯畫面](evidence/document-inspector-zh.png)右側可查看大綱。白板、文件及其他工作區共用炭灰色深色介面。

- [資料測試](../../studio-template/tests/document-graph.test.mjs)核對循環引用、獨立頁面、手動指定上層、復原、備份和私隱。此版本共通過 206 項 Node 測試及正式建置。
- [瀏覽器測試](../../studio-template/scripts/check-document-graph.mjs)檢查搜尋與多標籤篩選、拖放、兩種排列方向、近鄰圖卡連按兩下、繁中窄視窗，以及 61 份文件、同層 12 份子文件的連線。以 SVG 路徑取樣檢查連線沒有穿過文件卡片。
- [`9b702e1`](https://github.com/orangeegg-sandbox/xqc-ai-game-studio/commit/9b702e100118307d5fc66da69205cc85830853d2) 修正企劃在助理工作期間變更後重新開啟 Chat 會白屏的問題。[離線驗收](../../studio-template/scripts/check-chat-recovery.mjs)涵蓋舊對話、草稿保留及重新批准提案。[操作方法](providers.zh-Hant.md#跨分頁閱讀和編輯企劃)

## 2026 年 12 月 24 日 · Game Bible 內文圖片

在已儲存的企劃可直接貼上圖片，或按「插入媒體」。[圖片設定](evidence/bible-image-settings.png)可調整替代文字、寬高和對齊。另見[繁中窄視窗](evidence/bible-image-zh.png)和[檔案格式](project-files.zh-Hant.md#內文圖片)。

- [瀏覽器驗收](../../studio-template/scripts/check-bible-images.mjs)在獨立企劃用模擬剪貼簿事件測試圖片、HTML 和文字並存時的貼上行為，並核對復原、重開、備份還原、同圖多次使用、延遲寫入及損壞檔案。沒有讀取或覆蓋系統剪貼簿。
- [檔案測試](../../studio-template/tests/markdown-images.test.mjs)涵蓋相對路徑、Markdown 同步、舊附件、私人圖片、助理提案和備份。圖片儲存在本機，沒有使用模型或付費服務。

## 2026 年 12 月 24 日 · 對話企劃權限和素材編輯

[操作指南](providers.zh-Hant.md#跨分頁閱讀和編輯企劃) · [英文指南](../guide.md#give-chat-project-access) · [企劃權限](evidence/access-menu.png) · [Ask 審批](evidence/access-ask.png) · [生成確認](evidence/access-generation.png)

對話可在沒有選取圖卡時，按白板名稱讀取可見筆記、建立或更新 Game Bible 文件，並連回原來的白板。閱讀權限在所有模式都禁止寫入。Ask 開放編輯後和 Plan 一樣需要批准。Auto 直接套用通過驗證的操作，移除項目仍須批准。額外的圖片生成要求必須另行點擊。

- [權限及資料測試](../../studio-template/tests/chat-access.test.mjs)涵蓋未授權寫入、過期提案、附件被替換、私人資料、範圍切換、具備 170 個段落的企劃及完整復原。
- [素材測試](../../studio-template/tests/asset-delivery.test.mjs)核對本機 PNG 像素與透明度、WAV 音量與剪輯、GLB 場景比例與原有網格。修改會新增候選版本，不會自行更換遊戲匯出版本。
- [瀏覽器流程](../../studio-template/scripts/check-chat-access.mjs)在獨立企劃中驗證跨分頁授權、取消、批准、離線規劃及繁中窄視窗。生成確認頁關閉時沒有發出要求，按生成一次只發出一個模擬要求。本輪沒有使用真實模型或付費生成。

正式建置、嚴格型別檢查、192 項自動測試及 21 組瀏覽器流程通過。私人圖卡測試改為先在共用選區輸入草稿，然後切換至受保護圖卡，重跑後確認草稿和受保護內容都沒有被傳送。

## 2026 年 12 月 24 日 · 對話額度及供應商比較

[繁中操作指南](providers.zh-Hant.md#查看剩餘用量) · [英文指南](../guide.md#check-remaining-usage) · [比較畫面（模擬數據）](evidence/chat-usage-compare.png)

在獨立臨時企劃經 Studio 服務查詢本機帳戶用量，沒有開立對話工作或送出模型訊息。實測 Codex CLI 0.180.0 回傳每週額度及點數，Claude Code 2.1.357 回傳五小時及每週額度，AGY 1.6.3 則分別回傳 Gemini 和 Claude／GPT 的兩個時段。供應商沒有提供的重設時間會留空。DeepSeek 僅使用模擬餘額，沒有呼叫真實帳戶。

- [服務測試](../../studio-template/tests/usage.test.mjs)涵蓋額度換算、讀數缺失、剔除帳戶識別碼、快取到期、停用供應商、金鑰更換和工作階段隔離。
- [瀏覽器測試](../../studio-template/scripts/check-usage.mjs)涵蓋接近上限、重設後等候新讀數、個別模型與共用配額、鍵盤切換、保留草稿、回覆後更新、深色模式及繁中窄視窗。
- 正式建置、嚴格型別檢查、175 項自動測試及 10 組瀏覽器流程通過。畫面和自動測試使用模擬帳戶。

參考介面包括 [Codex app-server](https://developers.openai.com/codex/app-server/)、[Claude Agent SDK](https://www.npmjs.com/package/@anthropic-ai/claude-agent-sdk)、[AGY usage](https://antigravity.google/docs/cli/commands/usage) 和 [DeepSeek 餘額查詢](https://api-docs.deepseek.com/api/get-user-balance)。Claude 的 `get_usage` 是實驗介面，版本不支援時會顯示無法使用。

## 2026 年 12 月 24 日 · Markdown 企劃資料夾、跨文件操作、原生對話和標籤

[繁中指南](project-files.zh-Hant.md) · [英文指南及操作格式](../project-files.md) · [拆分文件](evidence/organize-split.png) · [同步衝突](evidence/organize-conflict.png) · [標籤搜尋](evidence/organize-search.png)

工作台把可供助理參考的文件及白板匯出到企劃的 `.gamestudio/`。完整企劃和私人工作紀錄保持原有格式。外部 Markdown 可新增文件、編輯內文及套用標籤。白板檔案供閱讀，圖卡與連線仍由 Studio 編輯。

| 驗收 | 結果 |
| --- | --- |
| [檔案及復原](../../studio-template/tests/markdown-files.test.mjs) | 核對新舊企劃、原有指引、同名文件、外部改名、遺失檔案、不同段落同時修改、同一段落衝突、復原副本、路徑及私隱限制。 |
| [助理與標籤](../../studio-template/tests/studio-organization.test.mjs) | 用六個段落建立四份相連的文件。保留完整內文及識別碼。核對隱藏來源、空文件、標籤改名、未知標籤和會話分隔。 |
| [瀏覽器](../../studio-template/scripts/check-design-workspace.mjs) | 在開發及正式預覽伺服器測試批准、復原、檔案匯入與衝突、白板、跨工作區搜尋、繁中窄視窗、Claude 原生會話指令和停用選項。使用獨立企劃及模擬供應商。 |
| Claude Code 2.1.357 | 在獨立的臨時資料夾做一次純文字測試。回傳的會話識別碼相符，原生紀錄有自訂名稱、問題及回答。以該識別碼啟動恢復流程，沒有再發出模型訊息。互動模式要求信任資料夾，沒有接受或修改信任設定，亦沒有實測第二輪對話。 |

正式建置、嚴格型別檢查及 169 項自動測試通過。完整回歸涵蓋 25 組瀏覽器流程，最後另重跑受標籤篩選影響的流程。畫面例子使用獨立測試資料。

## 2026 年 12 月 23 日 · 刪除 Game Bible 文件

[右鍵選單](evidence/bible-document-menu.png) · [確認視窗](evidence/bible-document-confirm.png) · [保留連結和權限](evidence/bible-document-linked.png) · [操作指南](guide.zh-Hant.md#刪除遊戲設計文件)

原本只能刪除個別段落。現在可以從文件清單、側欄或關係圖移除文件。若段落仍被其他功能引用，會保留段落識別碼並移至首頁。僅供人員查閱的文件移除後，原本由文件繼承的限制會直接保存在段落上。

[`check:documents`](../../studio-template/scripts/check-documents.mjs) 在獨立測試企劃核對滑鼠與鍵盤、取消、刪除、復原、重做、重開企劃、繁中窄視窗和原版示範。[資料測試](../../studio-template/tests/bible-documents.test.mjs)涵蓋同名文件、空文件、確認後資料變動、助理可見範圍及已連結的玩法數值。

實作 `f9daaf1` 通過正式建置、嚴格型別檢查、154 項自動測試及 14 組瀏覽器流程。另在開發伺服器完成文件操作測試，並核對收起文件清單後的操作選單與 Esc 焦點。沒有改動使用者的企劃。

## 2026 年 12 月 23 日 · 清單縮排與對話排版

[編輯示範](evidence/outlines-chat.png) · [重新開啟對話](evidence/outlines-history.png) · [操作指南](providers.zh-Hant.md#在對話中編輯-markdown)

原本圓點清單之後的編號清單是獨立區塊。第一項沒有同層的上一項，按 Tab 會跳到下一個按鈕。現在可選取一項或多項，將編號清單放在上一個圓點之下。Shift+Tab 保留原有清單種類。白板卡片、便條和對話共用視覺編輯器，原文模式可直接調整多行縮排。

在 `studio-template` 建置後執行 [`npm run check:outlines`](../../studio-template/scripts/check-outlines.mjs)，可重現混合清單、復原、存檔、表格、程式碼、輸入法、對話原文與歷史紀錄測試。[`check:writing`](../../studio-template/scripts/check-writing.mjs) 另測構思卡和粉紅便條。對話測試使用獨立企劃和本機模擬回覆。

已驗證 `2176279` 的正式建置、嚴格型別檢查、151 項自動測試和 16 組瀏覽器流程。清單及對話測試另在開發伺服器執行一次，核對繁中 1024 × 640 視窗、輸入法選字、附件、歷史紀錄和送出後的復原範圍。兩張截圖來自測試企劃，沒有使用真實模型額度。

## 2026 年 12 月 23 日 · 使用文件和第三方授權

[快速開始](../../README.md) · [英文操作指南](../guide.md) · [繁體中文指南](guide.zh-Hant.md) · [鳴謝及授權](../../CREDITS.md) · [原版圖集](../upstream-gallery.md)

首頁改用[海港競速的實際工作台](evidence/harbour-workspace.png)，列出六個內置範例和另需遊戲資料夾的《螢火橋》。原版九張示範圖保留在圖集，原有 39 個研究參考連結保留在鳴謝頁。Studio 設定內的「鳴謝及授權」直接讀取同一份文件。程式的 MIT 條款維持原文，離線文章、字型、程式庫和示範圖各自列出來源和使用條件。

| 驗收 | 結果 |
| --- | --- |
| [授權和資料庫核對](../../studio-template/tests/credits.test.mjs) | 核對三組資料庫的固定版本、來源和篇數。兩份聲明涵蓋 57 個套件版本及另附的 MeshoptDecoder 和 Feather。套件授權原文與本機安裝版本一致。 |
| [本機開發及正式預覽](../../studio-template/scripts/check-local.mjs) | 由設定開啟獨立分頁，核對 MIT 原文、兩份授權檔案、外部連結屬性、英文及繁中控制項、360 像素深色畫面。開啟及閱讀沒有發出外部請求。 |
| 乾淨目錄 | 取出 Git 索引中的檔案，以 npm 本機快取重新安裝。嚴格型別檢查、正式建置、授權測試和兩種伺服器的瀏覽器測試均通過。 |

本輪 `npm test` 的 151 項測試全部通過。十項瀏覽器檢查中，`check:writing` 在首次完成輸入及儲存檢查後，回報一次 React #185 更新深度錯誤。原指令重跑通過，另在乾淨副本追蹤六次及降低瀏覽器執行速度後輸入長句一次，均未重現。原因未明，這次沒有修改編輯器。

## 2026 年 12 月 23 日 · 直接編輯文件和白板文字

[操作指南](guide.zh-Hant.md#直接編輯排版後的文字) · [編輯](evidence/bible-rich-edit.png) · [原文和預覽](evidence/bible-md-source.png) · [白板](evidence/canvas-typography.png)

**Edit** 使用 Tiptap 和 ProseMirror。在標題、段落、清單及表格內輸入時，排版保持可見。**Markdown** 顯示原文，**Preview** 供閱讀和引用。舊版 HTML 只會在實際修改該段內文時轉為 Markdown。圖卡、故事連接、原有結構化項目、檔案和權限繼續使用原本的企劃資料。引用卡片、側欄和[助理留言](evidence/canvas-agent-notes.png)用相同的 Markdown 閱讀元件。字型和[授權文件](../../studio-template/public/editor-licenses.txt)由本機提供。

| 驗收 | 結果 |
| --- | --- |
| [直接編輯及白板](../../studio-template/scripts/check-writing.mjs) | 實際按鍵建立標題、粗體、程式碼、網頁連結及編號清單。核對編號與第一行的高度、加行後的連線位置、切換卡片的焦點、粉紅便條字體、儲存及重開。測試白板留言將單獨一行的編號放回下一行文字旁。 |
| [Markdown 編輯和檢閱](../../studio-template/scripts/check-markdown.mjs) | 貼上多段文字，核對巢狀清單、工作清單、引文、表格、程式碼區塊、內部文件連結、插入檔案、下載、復原及繁中小視窗。測試時沒有執行 HTML 或載入外部圖片。只供人員查閱的原文未進入交接稿。 |
| 長文件 | 以 140 個段落測試。首屏附近載入 3 個編輯器，仍可從大綱跳至第 140 段。企劃分析測試也改為明確選取引用的章節，核對修改後的提示。 |
| 既有企劃 | 以獨立瀏覽器限制本機 GET，將游標放在現有清單，核對編輯及預覽的標題和清單數目一致。切換原文、開關對話及縮小畫面後，該次檢查前後的企劃版本和內容雜湊相同。上方截圖取自獨立測試企劃。 |

建置、嚴格 TypeScript、149 個單元及整合測試和 21 組瀏覽器流程通過。沒有要求外部模型生成內容。可在 `studio-template` 執行 `npm run build`、`npm test`、`npm run check:writing`、`npm run check:markdown`、`npm run check:bible` 和 `npm run check:intelligence` 重現主要檢查。

## 2026 年 12 月 23 日 · 專案清單操作和刪除確認

[操作指南](guide.zh-Hant.md#移除或重新命名專案) · [選單畫面](evidence/project-actions.png)

**Remove from list** 只在本機專案清單留下 `<專案 ID>.removed` 標記。還原會移除此標記。**Delete project and files** 會列出完整路徑、檔案數和大小。只有建立確認畫面的工作階段，才可在五分鐘內使用一次確認憑證，並須輸入完整專案名稱。伺服器會核對已登記的路徑、資料夾身分、專案版本、檔案清單及時間等資料。刪除請求不能提供自訂路徑。

- [儲存和權限測試](../../studio-template/tests/project-removal.test.mjs)涵蓋同名專案、預設和自訂位置、磁碟中斷、連結、巢狀專案、檔案替換、跨工作階段、聊天進行中、失效及重複使用確認憑證，以及保留外部遊戲資料夾。
- [瀏覽器測試](../../studio-template/scripts/check-project-menu.mjs)用鍵盤及滑鼠操作選單，檢查重新命名、復原、重新開啟後還原、取消、確認名稱、其他分頁儲存、檔案變更、刪除後返回清單及繁中深色小視窗。
- 建置、嚴格 TypeScript、149 個單元及整合測試和 13 組瀏覽器流程通過。所有刪除驗收均在臨時測試專案內完成。現有企劃只用獨立瀏覽器檢查選單，限本機 GET。原企劃及對話檔案雜湊均未改變。

在 `studio-template` 執行 `npm run build`、`npm test` 和 `npm run check:project-menu` 可重現主要檢查。

## 2026 年 12 月 23 日 · 對話紀錄和專案位置

[對話分類](providers.zh-Hant.md#查找及分類對話) · [專案資料夾](guide.zh-Hant.md#選擇和開啟專案資料夾) · [繁中版面](evidence/chat-catalogue-zh.png)

之前的對話欄只顯示專案最近 80 次問答，較早的紀錄仍在磁碟。新目錄讀取完整工作紀錄，按對話分頁取回訊息，保留舊版問答為同一段對話。對話標題、分類及釘選資料另存於 `work/<對話 ID>.chat.json`。每次送出仍會核對選區、附件和引用權限。

| 驗收 | 結果 |
| --- | --- |
| [歷史和引用](../../studio-template/tests/chat.test.mjs) | 用 166 次問答及另一段對話檢查早期回覆搜尋、分頁、去重和不同企劃的隔離。改名、釘選和分類沒有更改原始紀錄與企劃。兩處同時修改分類時會拒絕較舊的版本。 |
| [專案位置](../../studio-template/tests/locations.test.mjs) | 測試自訂位置、素材儲存、重新啟動、備份、同名資料夾、連結、斷線及原位換入另一個資料夾。開啟檔案總管只接受已登記的企劃識別碼。 |
| [瀏覽器](../../studio-template/scripts/check-history.mjs) | 在獨立資料夾測試輸入位置、模擬選擇和取消、重新啟動、草稿和附件隔離、分類、釘選、跨分頁篩選及舊訊息定位。檢查 1024 × 640 的中英文版面。 |
| Windows 實機 | 在獨立測試企劃按 **Open in File Explorer**，核對視窗標題、資料夾和企劃檔。路徑包含空格、中文及 `&`。另在 Studio 取消真實選擇器請求。完成選取的回傳值由測試替身驗證，沒有手動操作 Windows 選擇器。 |
| 既有專案 | 以只允許本機 GET 的瀏覽器核對專案位置、打開原有對話、切換至新對話及返回。企劃檔與原有問答檔的雜湊均保持不變。 |

建置、TypeScript、145 個單元及整合測試、32 組瀏覽器流程通過。窄畫面上的 Chat 會暫時蓋住工作區，測試已調整為先關閉對話再編輯畫面。修正後重測歷史流程及相關專案功能。所有模型回覆使用離線替身。主要驗收可在 `studio-template` 執行 `npm run build`、`npm test` 和 `npm run check:history`。

## 2026 年 12 月 23 日 · 空白企劃與示範內容分開

[從空白企劃開始](guide.zh-Hant.md#從空白企劃開始) · [Game UI](evidence/project-ui-empty.png) · [Sounds](evidence/project-audio-empty.png)

未連接遊戲時，Game UI 會顯示 Last Lantern 的介面，Sounds 會列出《螢火橋》的七個事件。這些資料來自分頁和企劃脈絡各自的預設值。現在只有獨立示範工作台會打開原版示範工具。一般企劃的 Game UI 讀取 Game Bible 的介面物件，Sounds 讀取素材庫的音訊。已有的介面及混音均保留，毋須轉換或重建企劃。

| 驗收 | 結果 |
| --- | --- |
| [七個分頁及導覽](../../studio-template/scripts/check-blank-project.mjs) | 在獨立測試企劃逐頁檢查內容、提示、Tour、搜尋、任務連結及模擬對話，再核對原始企劃沒有改動。另測舊的 3D 網址、兩個企劃之間的隔離和 1024 × 640 繁中導覽。 |
| [介面設計](game-ui.zh-Hant.md) | 建立畫面、加入圖片、重新載入，在 Game Bible 改名並核對 Game UI。新審閱的 A 圖沿用所選參考圖。 |
| [音訊及助理](../../studio-template/tests/project-agent.test.mjs) | 儲存和重開 WAV，核對波形、實際播放長度、素材版本及 Chat 引用。沒有混音的企劃不會提供範例事件給助理修改。 |
| [遊戲連接](../../studio-template/tests/compare.test.mjs) | 沒有場景檔時不會自動複製渡輪遊戲。另測建立範例、中斷後重新連接、已連接的遊戲畫面和聲音。 |
| 現有企劃 | 使用獨立瀏覽器，只允許本機 GET 讀取，檢查五個製作分頁、重新載入及中英文介面。檢查前後的企劃版本及內容雜湊相同。上方截圖只取自臨時測試企劃。 |

在 `studio-template` 執行 `npm run build`、`npm test` 和 `npm run check:blank-project` 可重現主要檢查。建置、TypeScript、140 個單元及整合測試和 31 組瀏覽器流程通過。更新分頁導覽後重跑 14 組相關流程。模型只使用離線替身。

## 2026 年 12 月 23 日 · Chat 排版、附件及模型切換

[在 Game Bible 使用 Chat](providers.zh-Hant.md) · [版本清單](evidence/chat-live-versions.png) · [近期選擇與強度](evidence/chat-live-recent.png) · [窄畫面](evidence/chat-live-chinese-menu.png)

首輪實際使用時，助理的 Markdown 直接顯示控制符號，Claude Code 選項只有系列名稱。伺服器也只保存一個已核實供應商，換工具後需要再次連接。這次將選擇模型、驗證登入和送出訊息分開。右下角可選型號，首次送出才自動核對連接，同一企劃可保留多個已核實供應商。舊版只記下別名的對話不會補上推測的版本。

| 驗收 | 結果 |
| --- | --- |
| [訊息和檔案](../../studio-template/tests/chat.test.mjs) | 驗證模型識別碼和 CLI 參數一致。核對預覽摘要、檔案類型、圖片和文字限制、私密圖片、跨企劃隔離、重啟後讀取、備份排除、只讀模式及批准前阻止已變更的附件。 |
| [對話實測](../../studio-template/scripts/check-chat.mjs) | 在獨立企劃的 Game Bible 段落附上 PNG 和 Markdown，檢查拖放、貼上、移除、預覽、換行、送出、停止時的介面及重新載入。以模擬回覆核對[工作階段顯示](evidence/chat-v2-progress.png)和[格式化結果](evidence/chat-v2-reply.png)，包括巢狀清單、表格、程式碼和不載入遠端圖片。 |
| 供應商切換 | Claude Code → Codex → AGY → Claude Code，模擬供應商各驗證一次。重開選單後立即鍵盤搜尋的測試也核對實際送出的模型識別碼。模擬登入失敗保留草稿。若連接臨時只接受文字，先請作者確認，沒有默默省略附件或自行重送。 |
| 實際工作台 | 以既有工作坊只讀檢查。Claude Code 的初始化控制訊息回傳 Opus 5.6、Sonnet 5.6、Fable 5.2 及 Haiku 5.5，AGY 顯示預設及八組型號。切到 GPT-6.3-Astra 再回到 Opus 5.6，保留上次強度和未送出的草稿。1024 × 640 英文及繁中版面的 Game Bible 標題各有 295 像素可用寬度，操作列會移到標題下方。 |

建置、TypeScript 檢查、138 個單元及整合測試和 30 組瀏覽器流程通過。修正最窄的段落排版後再建置，重跑 Chat、Game Bible、Providers、工作階段、Studio 和 Compare。只向已安裝的工具查詢型號資料，未要求供應商生成回覆或圖片。測試畫面使用範例企劃及本機模擬資料。

從 `studio-template` 執行 `npm run build`、`npm test`、`npm run check:chat`、`npm run check:providers`、`npm run check:session`。排版使用鎖定的 Marked 18.0.11 解析 Markdown，畫面只渲染支援的 React 元素。任意 HTML 會以文字顯示。

## 2026 年 12 月 23 日 · 模型、推理強度和素材供應商

[繁中操作指南](providers.zh-Hant.md) · [模型選單](evidence/studio-model-picker.png) · [供應商設定](evidence/studio-provider-settings.png) · [圖片權限](evidence/studio-provider-images.png)

原版的 Codex 對話固定使用 Low，沒有傳入使用者選擇的模型。這次將供應商、模型、推理強度和 Plan / Auto 分開。設定可在 Chat 或 Settings 使用，企劃權限仍由伺服器核對。新舊企劃使用相同的專案儲存格式。

| 驗收 | 實測結果 |
| --- | --- |
| 實際安裝 | 核對本機 Codex CLI 0.172.0、Claude Code 2.1.317 的登入狀態，以及 AGY 的模型清單和支援參數。Codex 當時列出十個可見型號及 Default。AGY 將同族型號的強度選項合併顯示。當時沒有設定 DeepSeek 主機金鑰。 |
| [服務測試](../../studio-template/tests/providers.test.mjs) | 驗證模型白名單、錯誤強度、純文字限制、CLI 參數和輸出解析、DeepSeek 固定端點及金鑰隔離、舊權限兼容、禁止重播，以及四種供應商的留言署名、審批和復原。 |
| [空白企劃](../../studio-template/scripts/check-providers.mjs) | 在臨時企劃 Riverlight 以離線替身操作四種供應商，核對鍵盤篩選、切換後保留草稿、連接狀態、送出內容、重新載入、清除金鑰、獨立圖片開關及 1024 × 640 繁中版面。圖片、3D 及音訊預設均在素材庫驗證。 |
| 跨工具 | 另用《螢火橋》測試副本以 AGY 替身交接現行 Game UI 畫面，收取單一候選後，改以 Gemini 替身生成一次角色原稿。測試確認沒有默默改用其他供應商。 |
| 執行中的工作台 | 只讀檢查既有工作坊。打開 Game Bible 對話、用實際模型清單選擇 GPT-6.3-Astra 及 High，在 Settings 核對同一組選擇。沒有送出問題或儲存計劃改動。 |

**測試邊界**　依使用者選擇，本輪實際帳戶只用於本機 CLI 登入和模型清單檢查。生成、對話、DeepSeek API 的網絡回覆全部使用本機替身，沒有使用模型額度。各服務的真實回答品質、付費帳戶權限和個別 CLI 是否接受每組結構化輸出，仍需由實際使用確認。沒有加入影片生成。

**驗收結果**　建置、TypeScript 嚴格檢查、134 項自動測試及 29 組瀏覽器流程通過。Vite 仍有大型檔案及 Zod 註解警告。

**重跑**　在 `studio-template` 執行 `npm run build`、`npm test` 和 `npm run check:providers`。瀏覽器測試使用已安裝的 Chrome、獨立資料夾和模擬供應商。

## 2026 年 12 月 23 日 · 共用數值、專案記憶及遊戲核對

[工作坊圖解](linked-workshop.zh-Hant.md) · [修改計劃](evidence/values-guard-plan.png) · [三維練習](evidence/guard-three-win.png) · [Godot 畫面](evidence/guard-godot-500.png) · [欄位規格與自訂範例](../../studio-template/engines/guard/plugins.md)

用 **Hotaru · Linked workshop** 重做上一輪找到的時間軸問題。先在獨立範例修改數值，然後在兩種引擎檢查玩家可按鍵的時間。既有專案沿用原設定。另核對六份原有企劃的修訂識別碼和設計內容摘要，沒有變更。

| 項目 | 驗收結果 |
| --- | --- |
| [設計關係](../../studio-template/tests/values.test.mjs) | 格擋 160 → 200 ms，開始點 440 → 400 ms，命中維持 600 ms。連結的觸發規則和時間軸同步，獨立筆記仍有 160 ms 時只提醒。Plan 可預覽，批准後可整組復原。舊備份、循環、單位、除零、過期結果及來源移除都有檢查。 |
| [跨白板計算](../../studio-template/scripts/check-values.mjs) | 木料從 12 加到 20 coins，每批利潤從 56 變為 −40。六盞燈比三角形預算多 1,200。顏色沿用同一個美術來源，傷害由 80 HP 和 25% 護甲算出 60 HP。 |
| 記憶及範圍 | 保留作者明確選定的決定與修訂。來源末段改動、停用、隱藏和間接引用已測。直接查詢記憶也使用本次勾選的範圍。取消一次後重新查詢可恢復。實際工作台只讀檢查也核對了送出前的預覽。 |
| [資料插件](../../studio-template/tests/connectors.test.mjs) | 映射、支持的欄位、檔案差異、停用工具、原始碼常數和五種引擎匯出格式通過。以 Merchant 清單驗證三個欄位、格式範例、讀取及回報。匯入備份保留映射，清除其他專案的核對狀態，拒絕來自不同專案、引擎或版本的報告。 |
| [瀏覽器及報告](../../studio-template/scripts/check-plugins.mjs) | 從插件啟動 Three.js。以鍵盤進行防守和反擊，帶回報告、畫面及手動對照。套用舊報告後再改窗口，變成 5/7 相符。已驗證新的遊戲資料在指定資料夾的交付和衝突保護。 |
| [原生 Godot](../../studio-template/scripts/check-guard-godot.mjs) | Godot 4.7.2 測試 160 和 200 ms，兩組各檢查過早、第一個有效毫秒、最後一個有效毫秒和命中一刻，結果依序為普通防守、反擊成功、反擊成功和失誤。原生顯示卡擷取四張 1280 × 720 畫面。另在獨立的編輯器測試副本驗證選取、預覽、套用、Undo 和拒絕過期改動。 |

**最後一次驗收**　正式建置、TypeScript 未使用宣告檢查、126 項自動測試及 28 組瀏覽器流程全部通過。另從 Git 匯出程式碼到空目錄，離線安裝鎖定依賴，再次通過建置、126 項測試、兩組新瀏覽器流程及原生 Godot 測試。建置仍有 Vite 大檔案及 Zod 註解警告。另從最終程式重新產生兩個遊戲，26 個檔案均與交付版逐一吻合。

**重跑方式**　在 `studio-template` 執行 `npm run build`、`npm test`、`npm run check:values`、`npm run check:plugins`。原生測試另設 `STUDIO_TEST_GODOT` 為本機 Godot 主程式的絕對路徑，設 `STUDIO_TEST_RENDER=1` 後執行 `npm run check:guard-godot`。瀏覽器測試使用已安裝的 Chrome 及隔離的臨時企劃。本輪沒有向雲端模型發出要求。

**本機交付**　`HotaruLinkedWorkshop.zip` 共 51 個檔案、9,832,494 bytes，SHA-256 為 `ff05f058d6900ba28c301d59c49cd7e539e1f4e8b5a8a9e941b8a2febd7e3483`。壓縮檔、錄影及本機專案沒有加入 Git。每個檔案已和來源比對。已在獨立目錄還原六張白板的備份。隨附兩個遊戲的執行期報告與原企劃七項數值全部吻合，另錄下瀏覽器正常速度和四分之一速度的鍵盤測試。

**範圍**　這些測試可以核對數值及按鍵結果。玩家能否單靠提燈讀懂動作仍需真人試玩。執行期報告由遊戲提供，手動截圖由作者選取。Unity、Unreal 及自訂引擎在這個練習僅驗證資料交換，沒有在其編輯器執行守橋遊戲。

## 2026 年 12 月 23 日 · 提燈守衛的兩個設計練習

[操作和觀察結果](lantern-guard.zh-Hant.md) · [玩法](evidence/guard-system-live.png) · [美術來源](evidence/guard-art-live.png) · [提示預覽](evidence/guard-prompt-live.png) · [實際工作稿](evidence/guard-lantern.md)

在獨立專案先測試原有功能。舊版整板工作稿及測試助理收到的企劃摘要都含已擱置的招式，燈籠素材提示卻缺少已連結的美術段落和色碼。加入 Human only 及 Art direction 後，重新執行同一組檢查。區分作者能夠查閱的內容、可供助理使用的資料和本次選取的圖片。沒有新增戰鬥或美術主分頁。

| 測試 | 結果 |
| --- | --- |
| [資料及服務](../../studio-template/tests/design-context.test.mjs) | 核對舊企劃、保留原稿的備份、阻止私密或過期的選取、共享來源及分鏡副本、跨板引用、搬移及移除父項、隱藏的相同圖片、先前訊息、獨立素材和指引長度。 |
| [瀏覽器](../../studio-template/scripts/check-design-context.mjs) | 實際試走兩個分支，核對 440 至 600 ms 的格擋時間。測試關閉與恢復來源、文件和白板權限、訊息、素材工作稿、ZIP、調色盤、跨板更新、復原、新增草稿及繁中深色小視窗。 |
| 數值一致性 | 用獨立副本把 Window 從 160 ms 改為 200 ms。三張白板都顯示 200 ms。時間軸的 Duration 和規則文字仍為 160 ms。[查看刻意產生的不一致](evidence/guard-timing-gap.png)。交付的專案保持原來的 160 ms。 |
| 交接檢查 | 實際擷取《螢火橋》茶屋畫面，核對美術指引可供角色、HUD 原稿及 UI 分析使用。測試模型接收的資料、工作稿和明確選取的圖片均有核對。本輪使用離線替身，沒有向任何真實模型送出要求。 |
| 回歸 | 嚴格 TypeScript、Vite 建置及 111 項單元測試通過。26 組瀏覽器測試均已通過，其中兩組在修正測試時序後重跑。競速測試先等候專案網址完成切換。音效測試在排程當下記錄音訊時鐘，維持原來的 90 ms 目標和誤差界限。既有 Zod 註解及大型檔案建置提示仍在。 |

**可攜副本**　`HotaruLanternGuard.zip` 有 15 個檔案、3,647,673 位元組，SHA-256 為 `e05ab71afd9604d0f377120a67b5daaea5adffe744f1e8e5c812bce5f559eff6`。已逐檔核對、匯入新儲存目錄及重新匯出。備份保留四張白板、七個段落、兩張圖片和受限項目。交給助理的文字範例另放在 `Handoff`。在本機開啟五個入口，確認當時既有五個範例的內容及版本保持不變。

## 2026 年 12 月 23 日 · 多層白板、草圖與討論

[柳岸村操作指南](willowbank.zh-Hant.md) · [起始白板](evidence/willowbank.png) · [修改草圖](evidence/willowbank-edit.png) · [延伸構思](evidence/willowbank-connected.png) · [跟進討論](evidence/willowbank-follow.png)

開啟 **My projects → Willowbank Village** 就能建立獨立本機副本。範例有五張白板、兩個共用地點、一則起始問題及一幅可逐筆修改的平面圖。四層地點由 World、River valley、Willowbank 到 Market 或 Hill shrine。建立、匯出和還原均不需要引擎專案或外部帳戶。

| 測試 | 核對結果 |
| --- | --- |
| [白板資料](../../studio-template/tests/board-activity.test.mjs) | 接受舊平面白板，拒絕循環、缺少父項、重複識別碼及無效筆劃。核對備份保存原圖和合成圖、訊息只使用指定圖片、拒絕其他專案或已變更的圖片，以及重播和復原留言。 |
| [npm run check:canvas-activity](../../studio-template/scripts/check-canvas-activity.mjs) | 從空白企劃建立多層白板，測試搜尋、鍵盤、拖曳、移動分支、刪除父項和復原。驗證留言、關閉及重開討論、離線延伸三張卡、Plan 批准、Auto 進度修改及 1024 × 640 繁中深色版面。 |
| [npm run check:sketch](../../studio-template/scripts/check-sketch.mjs) | 驗證畫筆、形狀、文字、橡皮擦、復原及重做、圖層、原圖還原、下載、從素材庫加入、貼上和拖放。測試切換白板和獨立文字工作稿。用離線替身比對實際收到的兩張 PNG 與選取內容，排除未勾選的圖片和底圖。核對 12 項附件及每次 4 張圖片的限制。 |
| 本機專案與備份 | 在本機開啟範例，切換神社和村莊、檢查共用鳥居、進入繪圖工具、查看對話草稿並重新載入。比對原有四個企劃的版本與內容，未見變動。解壓後在全新的儲存目錄匯入、再匯出，設計與媒體相符。 |

**整合驗收**　嚴格 TypeScript 檢查、Vite 建置、101 項單元測試和 25 組瀏覽器測試全部通過。第一次整合執行時，既有音效測試的一次 90 毫秒排程量度超出容差。未改動音效程式或測試標準，獨立重跑及第二次完整執行都通過。建置仍提示部分既有輸出較大。

**驗收範圍**　使用實際離線規劃器及替代的圖片助理，不會連接真實 Codex 或 Google 服務。進度標記記錄使用者和助理報告的狀態。離線規劃器按文字和固定範本工作，沒有對草圖進行視覺推理。

**範例檔案**　`WillowbankVillage.zip` 含 10 個檔案、1,197,043 位元組。SHA-256 為 `0e59af241b79fceaac7a667f9767e7c20256f86a240adf197ea054faee00911a`。匯入時選取內含的 `Willowbank.studio.json`。下方舊版紀錄保留當時的截圖和測試數字。

## 2026 年 12 月 22 日 · Game Bible 和 Canvas 的共用設計

[使用步驟](canvas.zh-Hant.md) · [競速遊戲白板](evidence/sprint-live-main.png) · [共用物件](evidence/sprint-live-bible.png) · [屬性與關聯](evidence/sprint-live-inspector.png) · [房間內的物件](evidence/cx-model-room.png) · [小視窗繁中版](evidence/sprint-live-small.png)

主導覽現為七個工作區。舊 Story & Rules 入口收進 Canvas 下方的 Project tools。測試先開啟沒有故事、場景和結局的 **Harbour Sprint**，再用原有的《螢火橋》驗證兼容性。原始企劃、Temple study 和 Lantern paths 的儲存版本都沒有改動。舊網址仍可直接開啟[原分鏡](evidence/cx-flow-new.png)和[六個房間](evidence/cx-world-new.png)。

| 測試 | 核對結果 |
| --- | --- |
| [npm run check:boards](../../studio-template/scripts/check-boards.mjs) | 以 Chrome 驗證同一記錄跨白板、Game Bible、素材版本及對話審批。核對單卡交接和整板交接的範圍、箭嘴分支、時間、欄位、轉換模板、升級草稿、刪除及一次復原、重新開啟和英文／繁中版面。 |
| [npm run check:design-objects](../../studio-template/scripts/check-design-objects.mjs) | 在獨立企劃開啟原有三種網址，核對沒有寫入。自訂文件內建立物件，連到實際 Blender 模型、白板和房間。沿段落返回放置位置，確認共用屬性、來源與專案檢查設定。 |
| [物件及相容性測試](../../studio-template/tests/objects.test.mjs) | 測試空白企劃、無終點遊戲、獨立空間檢查、備份、無效參考、名稱同步、保留獨立批註、重用房間物件、英中文指令、跨白板連線限制和時間軸。 |
| 整合測試 | TypeScript、Vite 建置、94 項單元測試和 23 組瀏覽器測試通過。新功能使用本機規劃器或離線測試替身，沒有追加真實 Codex 或 Google 請求。建置保留原有的大型檔案與 Zod 註解提示。 |

**範例檔案**　`HarbourSprint.zip` 有 8 個檔案、129,298 位元組，SHA-256 為 `83916f4341bdfe0bee9f300a10542dabdd9dd7ff37bc095e7e1a6473f26dcdb5`。核對匯出備份在另一個儲存目錄重開後，企劃資料相同。交接包另含三份 Markdown 工作稿、三張已選圖及使用說明。船身備選版本保留在備份內。[範例定義](../../studio-template/projects/harbour.mjs)及[四張原創圖示](../../studio-template/projects/harbour)可離線使用。

**適用範圍**　這份計時賽範例用於測試設計和交接。時間軸按毫秒顯示提示卡。實際賽艇物理、聲音播放和引擎內的動作仍需在遊戲中驗證。下方舊版紀錄和截圖保留當時的導覽及測試數字。

## 2026 年 12 月 22 日 · 世界編輯器與企劃分析

[繁中操作指南](world.zh-Hant.md) · [世界地圖](evidence/lantern-world.png) · [物件屬性](evidence/lantern-shrine.png) · [提案試走](evidence/world-preflight.png) · [依賴追蹤](evidence/lantern-impact.png) · [小視窗繁中檢查](evidence/paths-zh-checks.png)

**可重複的測試**　在 `studio-template` 執行 `npm run build`、`npm test` 及以下三組新增瀏覽器檢查。全輪 TypeScript、Vite、86 項單元測試和 21 組瀏覽器測試通過，包括上一輪全部 18 組。建置仍有大型檔案和 Zod 註解提示。新增驗收沒有向真實模型發出請求，沒有改動原本《螢火橋》及 Temple study 的儲存版本。

| 指令 | 已驗證的行為 |
| --- | --- |
| [npm run check:world](../../studio-template/scripts/check-world.mjs) | 從空白企劃畫出四房分支，檢查白板和文件、連接房間、放置及拖動物件、鏡頭框、整份交接稿、碰撞、互動、復原和離線問答。在另一份 500 個房間、3,000 個物件的測試企劃選取第 419 間，確認聚焦後房間可閱讀。 |
| [npm run check:intelligence](../../studio-template/scripts/check-intelligence.mjs) | 先在對話試走位置改動，核對批准前企劃不變、批准後更新、還原後一致。另測依賴方向、間接影響範圍、匯出、工時、衝突、決定修訂、還原舊版、連回任務、原文變更提示和 1024 × 640 深色繁中模式。 |
| [npm run check:paths](../../studio-template/scripts/check-paths.mjs) | 使用 Chrome 沿朱橋和竹林走到兩個結局。未完成互動不能離開，火焰不能開啟需要鈴鐺的路線。回退後重試另一分支，不會帶走已撤回的道具。兩次結局完成後逐項核對儲存資料和開始前相同。 |

[世界與分析測試](../../studio-template/tests/world.test.mjs)另驗證互斥背包、返回路線、搜尋上限、走不到的目標、阻塞出生點、失效參考、循環依賴、分支合併、兩種語言的文字警告、備份及資料交付。[企劃操作測試](../../studio-template/tests/project-agent.test.mjs)檢查唯讀分析即使收到寫入建議也不可修改企劃，以及提案和審批使用相同的識別碼與時間。

**範例交付**　`HotaruLanternPaths.zip` 有 4 個檔案，壓縮後 7,679,247 位元組，SHA-256 為 `ac5633098941d00b2f60fd0ba1f51f2e7a2c4199abc460c135ca8d0c42f140a6`。含企劃備份、英文規格、Godot 素材包及說明。已逐檔比較封存和解壓結果，核對實際匯入後的企劃、四個素材版本和相對檔名。用獨立 Godot 4.7.2 無畫面檢查程式核對六間房、六個出口、兩個結局、37 個放置物件、PNG 和三個 GLB 實例。

**限制**　遊戲資料包需由各引擎的程式解讀。試走檢查的是俯視方格、固定互動及道具流程。鏡頭只預覽方格範圍，遭遇不模擬戰鬥傷害。自然語言檢查是有限的中英文提示，工時由設計者提供。回聲機制刻意留作一項未連結的建議，方便試用。

## 2026 年 12 月 22 日 · 跨分頁企劃、素材及引擎交接

[繁中操作指南](project-agent.zh-Hant.md) · [企劃提案](evidence/project-planner.png) · [劇情圖](evidence/temple-graph.png) · [白板](evidence/temple-studio-canvas.png) · [戰鬥規格節錄](evidence/implementation-brief.png) · [供桌模型](evidence/temple-library.png) · [實際試走](evidence/project-player-3.png)

**實際 Codex 請求**　在隔離的三幕《螢火橋》範例只送出一次文字要求及企劃節錄，沒有圖片或其他對話。模型指出最後一幕是「鳥居許願」，資料沒有獨立的神殿入口，要求確認連接位置和是否移動結局。它沒有改動企劃。新增的 **Choose scene connection** 讓使用者自己選定位置，用本機規劃器繼續，不會自動重送。這次測試驗證了真實連線及歧義處理。下列跨頁寫入、還原和 Auto 由本機規劃器或離線替身驗證。

| 檢查 | 結果和適用範圍 |
| --- | --- |
| `npm run check:project-agent` | 從 Canvas 提出神殿續章，批准前試走到第四幕並核對儲存版本未變。批准後有路線、分鏡、設計段落、素材和任務。用一次還原回到原企劃。另測澄清後本機預覽及標示格擋規格，下載文字和送往 Chat 的內容都沒有相鄰的私人備註。 |
| `npm run check:assets` | 手動交接、參考圖選取、候選隔離、GLB 預覽、素材與企劃備份、音訊及圖片重用。實際使用 Blender 5.1.2 建立模型。AGY、Gemini 和新素材的 Codex 生成入口用測試替身，未使用相關雲端額度。 |
| `npm run check:delivery` | 已驗證 [Unity 檔案預覽](evidence/engine-preview.png)、FBX 轉檔、遊戲資料 ZIP、獨立 Godot 和 Unity 專案、Unreal 套件及 Three.js 試走。以 Chrome 私有儲存空間的目錄代替原生選擇器，實際讀寫、核對、還原並阻擋外部修改衝突。沒有寫入使用者現有遊戲。 |
| `npm test` | 75 項通過。新增[企劃操作與選取測試](../../studio-template/tests/project-agent.test.mjs)和[媒體與交付測試](../../studio-template/tests/asset-delivery.test.mjs)。包括中英文場景名稱、同名的畫面和音效、只交付已選路線、刪除審批、保留參考圖、過期提案、匯入驗證和中斷還原。 |
| 建置與回歸 | TypeScript 嚴格檢查、`npm run build` 和 18 組 Chrome 檢查通過。除上述三組，亦有 local、workspace、studio、bible、review、ferry、characters、hotaru、tasks、sounds、animations、ui-design、game-ui、agent 和 session。另核對首次冷啟動和 [1024 × 640 繁中深色介面](evidence/temple-zh-engine.png)。建置仍有 Vite 大型檔案及 Zod 註解提醒。 |

**獨立交付物**　`HotaruTempleStudy.zip` 內有 47 個檔案，壓縮後 24,229,185 位元組，SHA-256 為 `fb32fc16ad65a7d003be9e5032cf1ca604268464bc46a1b50bbf8b15174b5723`。已核對所有檔案與解壓目錄一致、五組清單的檔案雜湊和選定版本一致、交接稿指向實際的 Godot 供桌。原本《螢火橋》的企劃版本和遊戲版本均保持不變。

- **Blender**　實際匯出石燈、鳥居、寶箱和供桌。供桌共 22,168 個三角形、一個網格、六組材質。在獨立背景程序載入工作副本及執行匯出操作。未以滑鼠操作 Blender 介面。
- **Three.js**　在 Chrome 走過四幕，核對兩項道具、模型顯示、回退及重新開始。
- **Godot 4.7.2**　在解壓副本以無畫面模式載入四幕及四個檔案，三個場景有模型。未核對最終渲染效果或輸出網頁版。
- **Unity 6000.3.28f1**　以批次模式匯入四個素材，建立四幕和三個模型實例。未對 Play Mode 的視覺效果進行真人評審。
- **Unreal**　用 Python 3.13 離線核對四個來源。此電腦未安裝 Unreal Editor，原生匯入、材質和 Blueprint 尚未驗證。**Custom** 已核對來源和清單，實際載入依賴自訂引擎。
- **用途**　獨立專案展示資料驅動的故事試走及素材交接。原有遊戲的戰鬥邏輯、場景物件和鏡頭仍由遊戲程式負責。詳見[各引擎用法](../../studio-template/engines/temple-study.md)。

## 2026 年 12 月 22 日 · 茶屋介面、動畫、聲音及任務

[畫面對照](evidence/teahouse-comparison.png) · [選取圖層與對話](evidence/teahouse-chat.png) · [動畫](evidence/creative-scene.png) · [聲音](evidence/creative-sounds.png) · [任務](evidence/creative-tasks.png)

- **模型測試**　一次圖像服務請求受限流，沒有取得 PNG，亦未重送。改用獨立樣式繪製[本機設計稿](../../examples/hotaru-ui/design/teahouse-study.md)。一次真實 Codex 設計分析在隔離的範例中，以 Plan 模式讀取這一張圖和茶屋介面欄位，傳回通過驗證的[建議](../../studio-template/projects/teahouse-study.mjs)。沒有附加其他企劃或舊對話。其餘控制項、Plan 審批、Auto、還原和防重送檢查用離線替身。
- **編輯和驗收**　和紙版保留於遊戲，深綠版為草稿。兩個版本都在 1600 × 900 重新擷取，A 保留設計稿，B 可選草稿或現用畫面。調整聲音觸發後，草稿重拍得到相同 PNG，現用版重拍有 8 個像素的色值不同，最大色階差為 10。量度涵蓋 1,440,000 個像素。每次套用介面會另測九個畫面及四個尺寸。
- **動畫**　實際選取旅人提燈朝南步行的第 3 至 5 格，改為每格 225 毫秒。重新用 Aseprite 讀取新版本，比對所有幀長、原來六層、PNG、ZIP 和 Play 的時間表。遊戲預覽另驗證指定姿勢。原稿及燈婆婆版本保持不變。
- **聲音**　檢查七個事件的 PCM、音量界限、WAV、匯入、備份及重載。Chrome 實測靜音啟動、開聲只啟用配樂和流水、走路、對話、點燈、許願和關閉對話。驗證方法是觀察播放緩衝區和事件順序，尚未進行真人聆聽評審。
- **任務**　驗證畫面版本、圖層、佇列文字和聲音連結，並測試工作狀態、拖曳、搜尋、復原、重開、對話中的驗收條件及側欄切換。
- **獨立遊戲**　`HotaruCrossing-creative.zip` 有 35 個檔案、5,838,987 位元組，SHA-256 為 `91785119e1107f7e20f6d910e1144bde63cee6151c3866310e436b5ddb39aba6`。解壓後八項測試和由標題到結局的瀏覽器流程通過。以新接駁檔案升級精靈版副本得到相同的遊戲版本 `ddba73b3`。原版、精靈版和介面版封存均通過識別。
- **最後一輪檢查**　`npm test` 的 60 項測試、TypeScript、Vite 建置和 15 組 Chrome 測試通過。包括 ui-design、animations、sounds、tasks、game-ui、hotaru、characters、bible、studio、workspace、review、ferry、session、agent 和 local。另以 1024 × 640 確認繁中深色模式下各工作區的按鈕文字。Vite 仍提示主程式及解碼器的檔案較大，並在建置時略過 Zod 兩個註解。
- **限制**　遊戲畫面和事件仍按《螢火橋》的固定狀態運作。圖層目錄不會生成新關卡。匯出備份不會授權執行遊戲。攝影機動作捕捉、3D 角色重定向、辦公室及配音仍為示範。[使用指南](creative.zh-Hant.md)

## 2026 年 12 月 22 日 · Game UI

[操作指南](game-ui.zh-Hant.md) · [編輯器](evidence/game-ui-editor.png) · [前後對照](evidence/game-ui-compare.png) · [標題畫面](evidence/game-ui-title.png) · [小視窗檢查](evidence/game-ui-small.png)

1. 在原版工作台的 Game UI 選取《螢火橋》實機的元件，試過 Indigo、Cedar 和 Rice paper。選用和紙、琥珀色和 105% 字體。在燈婆婆對話加入「山驛茶屋」印章、設定該畫面的對話框大小為 110%，並在兩句之間換行。透過編輯器匯出的 [ui.json](../../examples/hotaru-ui/ui.json) 已放進獨立遊戲。Studio 的舊企劃仍保有原來的場景審閱，另存介面審閱及歷史版本。
2. 測試刻意將左上任務移到右上控制區，再切到另一個畫面要求套用。系統找出未顯示的重疊，保留現用版。復原後重新擷取，最後一次 1280 × 720 前後圖的像素差為零。早期檢查曾觀察到瀏覽器合成邊緣有少量像素差異，驗收同時比對精確版面、遊戲版本和實際畫面。
3. 切換預覽解像度曾令 WebGL 背景被清空。現時渲染緩衝區調整後再繪製遊戲。回歸測試會讀取畫面中央的像素分佈，避免只檢查介面元件。自動步行和編輯器亦共用對話位置，旅人停在婆婆旁邊。
4. 實測遊戲的標題、移動、操作說明、交談、過橋、點燈、許願、結局、繼續探索及重開。解壓 29 個檔案的 `HotaruCrossing-ui.zip` 與在精靈版副本安裝[接駁檔案](../../examples/hotaru-ui/README.md)所得的遊戲版本一致。舊版及精靈版仍可辨識。測試用本機 Chrome、WebGL 2、現有 Aseprite 和離線的模型替身，沒有額外模型請求。
5. 同輪測試發現 Game Bible 新增段落後，延遲的自動聚焦會把快速輸入的內文寫到標題。改為在新標題掛載時同步聚焦，重測標題、內文、切換全頁和重新開啟。

## 2026 年 12 月 22 日 · Game Bible、畫布連結和語言

[全頁編輯器](evidence/bible-editor.png) · [並排工作](evidence/canvas-section.png) · [管理連結](evidence/board-links.png) · [對話提示](evidence/chat-help.png) · [設定面板](evidence/settings.png)

- **文件和畫布**　頂欄的 Game Bible 開啟全頁文件，本機企劃預設可直接編輯。分割面板按鈕另行開啟側欄。白板以段落 ID 保存多對多關係，段落根據同一份資料顯示白板縮圖和名稱。修改標題不會中斷連結，解除關聯會保留雙方內容。
- **實際企劃**　將《螢火橋》既有的「山驛 · Art direction」連到「螢火橋 · 入場構圖」，儲存前核對只新增該關係。新建《螢火橋》會附有相同的關係。其他舊企劃保持原狀。以分頁網址重開並排畫面，小視窗會優先開啟段落。[1024 × 640 並排測試](evidence/canvas-section-small.png)
- **介面**　預設英文，右上角齒輪可切換繁體中文及深淺色。偏好存於瀏覽器。檢查過重新整理、切換模式和對話草稿，原文與專案版本不變。示範資料、遊戲內容及第三方文章保留原語言。
- **幫助**　勾選框旁的問號支援滑鼠、點擊、Tab 和鍵盤問號。Esc 先關閉說明。設計摘要按欄位顯示，留言與木箱操作仍須明確送出。這次使用隔離專案和測試替身驗證，沒有新增真實模型請求。
- **驗證**　建置、44 項 Node 測試與十組瀏覽器檢查通過。新增的 [專案驗證](../../studio-template/tests/board-links.test.mjs) 和 [編輯器測試](../../studio-template/scripts/check-bible.mjs) 涵蓋跨企劃識別碼、重複連結、舊檔、匯入、編輯、多文件跳轉、重新整理、解除關係、刪除和復原。

## 2026 年 12 月 22 日 · 角色精靈與 Aseprite

[操作指南](characters.zh-Hant.md) · [角色庫](evidence/character-library.png) · [概念和實機](evidence/character-match.png) · [更換前後](evidence/character-upgrade.png) · [提燈過橋](evidence/character-bridge.png)

《螢火橋》舊版和新版都用入場鏡頭、同一個場景設定和 1.25 秒的固定時間。原來的 A 和 B 仍然保留，新版實機另加一張 B。角色外形改用透明立繪、64 × 64 像素分層動畫和遊戲內的光影。旅人有 16 組 128 格，婆婆有 1 組 8 格。兩者各有六個初始圖層。

| 實測項目 | 結果 |
| --- | --- |
| 本機動畫 | Windows Aseprite 1.3.18.7 從同一張立繪製作兩個角色。Studio 的匯出、外部遊戲檔案和由分層原稿重匯的 PNG 完全相同，幀長一致。 |
| 手繪和回傳 | 加入金色髮飾圖層，將第一格改成 282 毫秒。在同一工作副本再次儲存，把第二格改成 309 毫秒。各自成為新版本。移除或改名必要標籤時拒絕同步。 |
| 擴充套件 | 在隔離的 Aseprite 設定目錄載入套件內容，批次執行兩個生成指令及交回指令，重開文件核實 293 毫秒。未安裝到日常使用的 Aseprite，沒有手動點擊圖形選單。 |
| 試穿與還原 | 預覽不寫入企劃。套用後 B 圖的角色圖集識別碼改變，還原後回到原值。外部遊戲內容保持不變。備份匯入新專案後仍能取出相同的手繪分層檔。 |
| 程式和畫面 | TypeScript 嚴格未使用項目檢查、當時的 43 項 Node 測試、建置和九組瀏覽器檢查通過。檢查過小視窗 1024 × 640 下的完整人物和深色介面。 |
| 外部遊戲 | 完整解壓 `HotaruCrossing-sprites.zip` 的 26 個檔案，驗證舊版相容、四向動作和提燈標籤，重走交談、過橋、點燈、許願和重設。五項獨立遊戲測試通過。 |

**圖像生成的兩條路徑**　隨附的[四格立繪](../../studio-template/public/hotaru-poses.png)由內置 image_gen 參考《螢火橋》概念圖製作。獨立遊戲包保留 `design/characters-prompt.md`。另從 Studio 以獲准的一張概念圖和一項角色要求測試 Codex CLI。會話結束時沒有可核實的 PNG，未再次送出，原因未確定。測試替身能走通交回圖片、下載、生成和保存，不代表實際的 CLI 生成已通過。失敗不會改寫角色。

## 第一次外部遊戲試走 · 螢火橋

[生成與實機](evidence/hotaru-review.png) · [遊戲畫面](evidence/hotaru-play.png) · [多個編號共用一次對話](evidence/hotaru-chat.png) · [Tasks 與文件並排](evidence/tasks-focus.png)

- 在 Studio 外建立 `HotaruCrossing`，隨附 Three.js 0.176.0 和 MIT 授權。內置 image_gen 根據原創文字生成 `design/concept.png`，提示存於遊戲的 `design/concept-prompt.md`。模型沒有收到使用者提供的兩張介面圖片。遊戲使用獨立的 3D 場景、像素角色和程序材質。
- 從示範 Canvas 一次按 Play 開始。在實際遊戲分頁用鍵盤完成茶屋交談、過橋點燈、鳥居許願，按 C 交回現場畫面。固定重拍為 1600 × 900、種子 1927、時間 1.25 秒。進度「許願」的實際截圖和入場圖不同，兩者都保留在 B 的紀錄。A 沒有被覆蓋。
- 顯示中的兩張圖一次送出全部未解決編號。試驗在 A 放 #1，替換舊 B 後再放 #3、#4、#5，解決 #4。測試接駁收到兩幅完整標註圖及 #1、#3、#5。舊 B 的 #2 和已解決的 #4 沒有出現。原圖的雜湊保持不變。打開對話、查閱附件及連接都不會呼叫模型。
- 在 1217 × 880 深色介面重現 Tasks 和 Game Bible 擠在一起的情況。現在先收起任務詳情和辦公室，重新選任務時回到詳情。窄視窗的素材與其他預覽頁會讓目前抽屜取得焦點，背景快捷鍵暫停。另測 1024 和 1440 像素寬度。
- 當時由 Studio 管理的範例有已核對的螢火橋與渡輪。螢火橋不允許模型改寫外部程式。這輪重跑八組瀏覽器檢查和 36 項 Studio 測試，遊戲目錄內另有三項獨立測試。未新增真實 Codex 模型請求。

## 介面修訂 · 沿用 xQc Studio

創作者希望示範功能和正式工作維持同一種操作方式。原先的獨立首頁、五頁導覽和另一套圖表元件已移除。現在從 [Canvas 入口](evidence/workbench-canvas.png)直接進入原版介面。[畫面審閱](evidence/workbench-review.png)使用同一條頂欄，批註與版本在右邊，窄視窗會移到圖片下方。

- Canvas、Game Bible 和 Story & Rules 使用同一批原版元件。私人資料由本機企劃提供。舊企劃可直接開啟，新增欄位為選填。白板標記、選取狀態、文件分組、圖片、場景、分支條件和規則可以匯出再匯入。
- 左上角 Studio 選單可在兩個示範與私人企劃之間切換。當時未完成的 Tasks、Assets、Game UI、Animations、Sounds 保留互動。Assets 後來接入角色庫，原有內容移至 Demo Gallery。示範縮圖只使用 repo 隨附圖例的固定區域，部分解像度較低。缺少模型時清楚標明 2D 預覽。示範內容不會用作權威實機證據。
- 重新驗收時使用隔離專案。七組 Chrome 檢查和 34 項 Node 測試通過。使用測試替身重跑 Chat、Plan 及 Auto，Chrome 實際擷取 Three.js 及重播路線。沒有新增真實模型請求。下方三次真實驗收及其截圖來自介面修訂前。

## 起點

- 2026-12-21　開始 A 至 E。原版 20 項本機測試通過。示範分頁只有暫存狀態，現有離線資料庫保留。
- 產品驗收只用新製作的渡輪範例。真實 Codex 測試限該例的圖文和現有額度。沒有批准任何私人資料外送、全域設定變更或額外服務。

## A　企劃與儲存

- 本機服務分開儲存每個 UUID 的 JSON 及圖片，保留上次版本。專案可從首頁建立、開啟、匯出和匯入副本。編輯器共用狀態，支援多張白板、圖片卡、Game Bible、故事連線、戰鬥規則筆記、分支背包與試走。
- 驗證通過　`node --test tests/projects.test.mjs` 四項，包括壞檔與舊版本復原、版本衝突、來源及工作階段檢查。`npm run build` 和 `npm run check:studio` 用隔離的 Chrome 及臨時資料夾重開服務，保留同名專案、卡片、圖片、三條路線和文件。阻擋了舊分頁覆寫，匯出後匯入獨立副本成功。
- 限制　備份是可編輯企劃和媒體的副本，沒有權限、連接資料或對話。上限為 350 張圖片。加入角色功能後，圖片與已保存的分層原稿合計上限為 60 MB。

## B　畫面審閱（初版紀錄，現用交接方式見上方）

- Game Bible 和 Story & Rules 以相同 ID 開啟審閱。可選段落、節點、視角，加入參考與手動圖片，指定定稿、保留舊版及其標記。可並排、滑動及疊圖，按原圖相對座標圈選、釘選、寫字、配對、撤銷及重新開啟。聊天草稿只合成所選記號，供逐張核對。
- `npm run check:review` 通過。在 1600 × 900 圖上放置記號，改變視窗、縮放及開合聊天欄後，位置仍在 1% 誤差內。不同長寬比會關閉滑動及疊圖。兩入口、兩視角、換版本、重載、復原、重新匯入和單一記號附件均已驗證。
- 本段尚未發出模型請求。下一段接上獨立 Three.js 場景。

## C　獨立遊戲與擷取

- 原創 Three.js 渡輪閘口。遊戲使用獨立的 127.0.0.1 來源，只提供已知引擎、場景資料和遊戲檔。可以綁定內置測試關卡或選取相容的 dock.scene.json，預設使用專案私人副本。現階段不會運行其他資料夾的程式。已加入擷取按鈕、手動試玩、相機及版本證據。
- `npm run check:ferry` 測得入場相機連續兩次相同的鏡頭、時間、種子、玩家起點和路徑。木箱 X 由 3.67 移至 6.37，燈的可見及亮色採樣由 0/15 變成 15/15。東、西兩條鍵盤路徑都通過，另驗證回望鏡頭。損壞場景擷取失敗時保留舊圖。實測不代表玩家一定看懂。
- 素材均在本專案製作。建築、人物、標誌、雨景和紋理由 [Three.js 原始場景](../../studio-template/projects/ferry/world.mjs) 及 [繪製工具](../../studio-template/projects/ferry/paint.mjs) 產生。[目標圖](../../studio-template/public/harbour-target.png) 是固定入場鏡頭、木箱 X = 6.37 的範例渲染，沒有使用付費生成。引擎和字體沿用鎖定版本的 Three.js 及本機 Fontsource（Inter 和 Noto Sans TC）。
- `npm run check:local` 已驗證原九頁、離線資料庫和本機限制。下一段 D 將在已授權範圍內驗證獨立 Codex 會話。

## D　Studio 對話

- 本機 Codex CLI 0.172.0 的 app-server 不支援 `--ignore-user-config`。本版改用官方 `codex exec` 的 JSON 事件、臨時會話、唯讀環境和結構化回覆，從 Studio 顯示工作進度及最後回覆。每次由 Studio 開新一輪，只有選取「引用這次問答」才傳入之前的問答。不控制既有桌面聊天，不更改帳戶、權限或使用者組態。暫不提供逐字串流及其他供應商。
- 已用現有 ChatGPT 登入驗證三次。第一次只提供新範例的遊戲圖和辨識問題，Codex 正確描述橙色雨衣、左方渡輪售票亭和右方棕色木箱。其餘兩次為 E 的 Plan 和 Auto。沒有使用私人遊戲或帳戶金鑰。

## E　修改、驗證、套用和復原

- `npm run check:agent` 預設只使用測試替身，圖像及遊戲檢查仍由 Chrome 和 Three.js 執行。另在明確授權下做過一次端到端的真實 Codex 測試。Plan 和 Auto 均從 Studio 介面送出，指定把圈選的木箱移到 X = 6.37 m。
- 在切換模式、換頁及重開前後，Plan 一直等候批准。批准後重拍比對，復原後檔案逐位元組相同。Auto 驗證後直接套用。四次可見／亮色採樣依次為 0、15、0、15（各共 15 點）。每次東西通道均能登船。另一則批註保持開啟，只有驗收者指定的一項改為已解決。
- 只支援往右調整範例資料檔內的裝飾木箱 X 值。模型讀圖及提案，Studio 將經驗證的座標寫入隔離候選，再做跑圖和一致性檢查。它不具備在任意程式碼庫中執行命令的權限。本次已在要求內指定座標，沒有測試由模型獨立推算最佳位置。

## 可核對的實測結果

[讀圖回覆](evidence/real-visual.json) · [批准前的提案示意](evidence/real-plan.png) · [前後實機圖](evidence/real-comparison.png) · [場景檔差異](evidence/crate-change.diff) · [四次擷取的雜湊、光線和鍵盤路徑](evidence/real-acceptance.json)

| 時點 | 場景 SHA-256 前八位 | 木箱 X | 可見／亮色採樣 | 東、西通道 |
| --- | --- | --- | --- | --- |
| 初次擷取及 Plan 等候批准 | `8f13e0e1` | 3.67 m | 0/15、0/15 | 通過 |
| 批准後 | `cfff36f9` | 6.37 m | 15/15、15/15 | 通過 |
| 還原後 | `8f13e0e1` | 3.67 m | 0/15、0/15 | 通過 |
| Auto 套用後 | `cfff36f9` | 6.37 m | 15/15、15/15 | 通過 |

四次均使用入場鏡頭、1600 × 900、種子 2417、時間 1.25 秒。兩次修改的結果一致。位置框只屬批准前的示意，驗收採用實際渲染和鍵盤事件。燈的光線、像素和通道測試不能證明第一次遊玩的玩家知道要去哪裏。

## 早期版本的離線回歸及故障測試

以下指令在 `studio-template` 執行。先建置，再跑瀏覽器測試。預設測試不會向真實模型送出要求。測試中用來模擬 Agent 與故障的程式只在測試入口注入。

| 指令 | 本輪結果 |
| --- | --- |
| `npm test` | 48 項通過。新增[介面結構及儲存權限測試](../../studio-template/tests/game-ui.test.mjs)。白板段落連結、備份及識別碼驗證通過。[角色測試](../../studio-template/tests/characters.test.mjs)覆蓋來源檔、重放防護、跨企劃隔離及同步衝突。包括新舊企劃、文件內圖片、原始資料庫、備份及衝突、拒絕舊計劃、取消、復原、唯讀範圍、損壞的圖檔、未經核對的設計文字。 |
| `npm run build` | TypeScript 與 Vite 通過。重型示範分頁按需載入。主程式和 Three.js 相關檔案仍有 Vite 的 500 kB 提醒。 |
| `npm run check:local` | 開發和預覽服務的原九頁、資料庫、教學、手動佇列、純文字貼上及來源限制通過。 |
| `npm run check:workspace` | 兩個示範專案、八個主分頁、文件抽屜、Doc / Map、深色主題、專案搜尋、窄視窗故事圖及示範頁不改私人企劃通過。 |
| `npm run check:bible` | 雙向連結、多文件編輯、來源名稱、直接開啟指定段落、刪除和復原、語言及對話問號通過。 |
| `npm run check:studio` | 同名企劃、白板與圖片、段落、分支條件、試走、備份、重啟和分頁衝突通過。 |
| `npm run check:review` | 兩個入口、版本、兩種比例、座標和縮放、配對及 A、B 全部未解決記號通過。 |
| `npm run check:game-ui` | 需要相鄰的介面版 HotaruCrossing。驗證九個畫面、四種尺寸、按鍵和拖曳、個別畫面位置、匯入與匯出、草稿比較、阻擋錯誤版面、真正試玩及復原。 |
| `npm run check:hotaru` | 需要相鄰的 HotaruCrossing。真實遊戲操作、截圖回傳、測試替身收到兩圖及正確編號、專注工作版面通過。 |
| `npm run check:characters` | 需要本機 Aseprite 和新版 HotaruCrossing。真實轉換、腳本編輯、重複同步、試穿、套用、還原、概念取樣、模擬雲端交回及分層備份通過。GUI 啟動以批次編輯代替。 |
| `node --test test.mjs` | 在介面版 HotaruCrossing 執行。七項通過，包括碰撞、兩組角色圖集、完整任務、對話位置、台詞資料和偏離路線後的導引。 |
| `npm run check:ferry` | 同鏡頭重拍、兩條鍵盤路線、回望、啟動獨立遊戲、擷取失敗保留舊版、斷開及場景匯出再連接通過。 |
| `npm run check:session` | 以測試替身驗證未登入、純文字、停止、斷線、引用一組問答、核對摘要、專案隔離和不重送。 |
| `npm run check:agent` | 以測試替身配合真正的 Three.js 和 Chrome，驗證 Plan、Auto、重拍、還原、個別驗收及 1024 × 640、1366 × 768、1440 × 900 對話佈局。 |

[故障測試原始碼](../../studio-template/tests/studio-agent.test.mjs)會刻意使通道不通、鏡頭有變、燈光不足、儲存失敗，或在重拍中另改企劃和遊戲。這些情況均會停止套用，保留原檔或其後的手動版本。檔案寫入中途失敗時會還原原有位元組。若整個程序意外終止，仍須根據本機工作紀錄核對，詳見[復原步驟](guide.zh-Hant.md#儲存搬移及復原資料)。

渡輪範例的真實模型驗收限上述三次。其後對送出前核對、版面和錯誤處理的修改使用離線回歸驗證。未用真實帳戶刻意製造登出、額度不足或斷線。Godot 的原生重拍與審閱仍需另行驗證，獨立故事預覽的測試見本頁上方。
