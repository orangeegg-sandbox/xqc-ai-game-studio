# Studio 使用指南

[我的專案](http://127.0.0.1:5173/?projects=1) · [English guide](../guide.md) · [鳴謝及授權](../../CREDITS.md) · [實測紀錄](progress.md) · [產品方向](README.md)

| 想做的事 | 從這裏開始 |
| --- | --- |
| 開始第一份企劃 | [開啟和關閉](#開啟和關閉) · [指定資料夾](#選擇和開啟專案資料夾) · [空白企劃](#從空白企劃開始) · [編輯 Markdown](#直接編輯排版後的文字) |
| 畫出遊戲全貌 | [柳岸村草圖](willowbank.zh-Hant.md) · [共用物件和七種白板](canvas.zh-Hant.md) · [世界編輯器和企劃分析](world.zh-Hant.md) |
| 討論及測試設計 | [模型及對話紀錄](providers.zh-Hant.md) · [剩餘用量及切換供應商](providers.zh-Hant.md#查看剩餘用量) · [美術方向和 AI 閱讀範圍](lantern-guard.zh-Hant.md) · [實測格擋時機](linked-workshop.zh-Hant.md) |
| 將設計帶入遊戲 | [素材及引擎](project-agent.zh-Hant.md) · [角色與 Aseprite](characters.zh-Hant.md) · [遊戲介面](game-ui.zh-Hant.md) · [動畫、聲音和任務](creative.zh-Hant.md) |
| 保留或整理資料 | [刪除文件](#刪除遊戲設計文件) · [備份和復原](#儲存搬移及復原資料) · [移除或重新命名專案](#移除或重新命名專案) · [離線資料庫](../offline-library.zh-Hant.md) |
| 在其他工具繼續工作 | [Markdown 檔案](project-files.zh-Hant.md) · [拆分總覽](project-files.zh-Hant.md#將總覽拆成多份文件) · [共用標籤](project-files.zh-Hant.md#共用標籤) · [Claude Code 會話](project-files.zh-Hant.md#在-claude-code-繼續對話) |

## 開啟和關閉

首次使用請安裝 Node.js 22.12 或以上版本及 npm，然後跟隨[安裝步驟](../../README.md#run-studio)。普通的 `git clone` 會自動選用預設分支 `main`。日後可在 Windows 雙擊根目錄的 [Studio.cmd](../../Studio.cmd)，或在 `studio-template` 執行 `npm run dev`。使用 [127.0.0.1:5173](http://127.0.0.1:5173/)，保留啟動視窗。工作完成並見到「已儲存」後，在該視窗按 Ctrl+C 關閉服務。

**更新已安裝的版本**　保留原有資料夾，讓 Studio 繼續讀取本機企劃。先儲存工作、處理 Markdown 衝突、另存未送出的草稿並[備份企劃](#儲存搬移及復原資料)，再關閉服務。請先保存本機程式碼改動。

在版本庫根目錄用 `git remote -v` 確認 `origin` 指向 `orangeegg-sandbox/xqc-ai-game-studio`，再執行 `git fetch origin` 及 `git status -sb`。

- 當前分支已追蹤 `origin` 的同名分支時，用 `git pull --ff-only` 更新即可。
- 若所需功能仍只在開發分支，可用 `git switch codex/studio-projects` 切換，再核對追蹤分支及更新。回到預設分支前，先確認 `main` 已包含企劃用到的功能。舊版本可能無法開啟新版格式。
- 若 Git 提示分支已分歧或缺少追蹤分支，先核對本機提交。更新成功後，到 `studio-template` 從 `npm ci` 那一行開始執行[安裝及啟動指令](../../README.md#run-studio)。重新整理已開啟的分頁，按需要重新輸入臨時金鑰。

白板、故事圖、手動比較、離線規劃器和資料庫都可以在本機使用。自動擷取及瀏覽器測試需要已安裝的 Google Chrome 和 WebGL。

Studio 預設以英文開啟。按右上角的[設定齒輪](evidence/settings.png)，在 **Interface language** 選 **繁體中文**，即可切換介面。同一面板也可選淺色或深色。偏好保存在目前瀏覽器，企劃、遊戲內文字、歷史對話和 Windows 設定保持原樣。下文保留常用的英文按鈕名稱，方便對照。

**鳴謝及授權**　在 **Settings → Credits and licences（設定 → 鳴謝及授權）** 開啟[本機鳴謝頁](http://127.0.0.1:5173/?credits=1)。介面按鈕跟隨語言設定，來源說明和授權原文保留英文。程式、字型、離線文章與示範圖片各有使用條款。發佈遊戲前，請核對每份素材的來源和授權。

## 選擇起點

**選擇助理和模型**　在已儲存的企劃按 **Chat**。在右下角選模型、版本和推理強度，直接輸入訊息即可。首次送出會自動檢查連接。按 **＋** 附圖或文字檔，盾牌選 Ask、Plan 或 Auto，**…** 查看引用範圍及匯出工作稿。見[模型、附件和工作進度](providers.zh-Hant.md)。

**讓助理整理企劃**　在 [Chat → 企劃權限](providers.zh-Hant.md#跨分頁閱讀和編輯企劃) 選「編輯企劃」，可從任何分頁把白板筆記整理成文件、更新遊戲設計或[修改素材](providers.zh-Hant.md#修改素材和確認生成)。Ask 與 Plan 會先讓你審批。即使使用 Auto，生成新圖也要另外確認。

**查看額度**　按輸入框下方的「尚餘」或「用量」，查看供應商提供的五小時及每週餘額、重設時間或 API 帳戶餘額。按[比較供應商](providers.zh-Hant.md#查看剩餘用量)可保留草稿並切換服務。查詢額度可能會連接供應商，過程不會送出企劃或草稿。

打開 Studio 後，會直接進入原版 **Canvas**。左上角的 Last Lantern、Space Hoops 是可以操作的示範，修改只保留在當前頁面。

- 想開始自己的遊戲，在左上角按 **Studio ▾ → New project（新增專案）**，或從[專案選單](http://127.0.0.1:5173/?projects=1)開啟上次的工作。毋須先選引擎、登入或使用 AI。
- 選 **建立範例並擷取** 可用內置渡輪範例比較設計和實機。要按 **Play · Hotaru Crossing（螢火橋）** 進入外部 RPG，須另備[完整遊戲資料夾](#先試一局螢火橋)。原始碼庫只附有[接駁檔案及設計範本](../../examples/hotaru-ui/README.md)。
- 進入私人企劃後，頂欄顯示專案名稱和儲存狀態。點名稱編輯 **Project overview**。**Ctrl+K** 可搜尋自己專案的卡片、文件、場景和審閱。
- 想把一個數值帶進遊戲，選 **Hotaru · Linked workshop**。選中 **Perfect guard**，試問 `What if I set Window to 200 ms?`，再到 **Plugins → Lantern Guard → Play guard test** 親手格擋。見[數值、專案記憶和遊戲實測](linked-workshop.zh-Hant.md)。
- 想用同一份設計測試玩法和美術，選 **Hotaru · Lantern Guard**。試走格擋分支、核對出招節奏，將舊方案設為 **Human only**，再看指定的 **Art direction** 如何進入提燈素材的提示。見[提燈守衛實測](lantern-guard.zh-Hant.md)。
- 想由草圖開始，選 **Willowbank Village**，沿着 **World → River valley → Willowbank** 打開村莊。選卡後可畫圖、附上參考、請助理延伸構思或直接留言。見[柳岸村操作示範](willowbank.zh-Hant.md)。
- 想由玩法開始，在專案選單選 **Harbour Sprint**，從船隻、操控和加速回饋設計一圈計時賽。見[共用物件及七種白板](canvas.zh-Hant.md)。
- 想先畫出整個世界，在 **Canvas → Project tools → World Editor** 選 **Sketch routes**，或從專案選單建立 **Hotaru · Lantern paths**。用 **Play world** 走到兩個結局，再看 **Project Intelligence** 的機制、道具、路線及工時檢查。[完整操作和範例](world.zh-Hant.md)
- 想先看一條完整流程，可匯入 **Hotaru · Temple study**，在 **Preview** 試走，再用 **Chat → Local planner → Plan** 加入場景。用 **Export brief** 選取一段設計，交給另一個 Agent。見[四幕範例與交接步驟](project-agent.zh-Hant.md)。

## 選擇和開啟專案資料夾

在 **Project overview → Markdown files** 可檢查同步及處理衝突。企劃根目錄的 `AGENTS.md` 和 `CLAUDE.md` 指向 `.gamestudio/README.md`。另一個編程助理可以直接閱讀 Game Bible 或新增 Markdown 文件。詳見[檔案格式及使用方法](project-files.zh-Hant.md)。

在[專案選單](http://127.0.0.1:5173/?projects=1)按 **New project**。如果只需要預設位置，填寫 **Project name** 即可。

1. 想自行指定位置，可在 **Save in** 貼上現有的本機上層資料夾路徑，或在 Windows 按 **Browse**。若選擇器沒有回應，可按 **Cancel picker** 再貼上路徑，已填寫的名稱和位置會保留。
2. **Folder name** 預設沿用遊戲名稱，亦可另填。例如上層選 `D:\Game Plans`，資料夾名填 `Night Express`，下方會顯示 [完整路徑](evidence/locations-preview.png)。按 **Create project** 會建立新資料夾。若已存在同名資料夾，請更改名稱。返回箭嘴會改用 Studio 預設位置。
3. 進入企劃後，點左上角專案名稱，在 **Project overview → Project folder** 複製路徑或按 **Open in File Explorer**。在 **My projects** 可搜尋名稱或路徑，也可以在該列右側按 **⋯ → Open in File Explorer**。
4. 這是 Studio 存放設計、素材、對話及附件的位置。請選私人資料夾，避免放進公開版本庫或遊戲發佈目錄。要交付給 Unity、Godot 或其他引擎，另用 **Engine files** 選擇遊戲目錄。

現有企劃不會自動搬移。改遊戲名稱也不會改動資料夾名稱。暫時拔除磁碟時，**My projects** 會保留原來路徑。接回原磁碟再開啟專案選單，Studio 會重新核對資料夾。

## 移除或重新命名專案

打開[我的專案](http://127.0.0.1:5173/?projects=1)，按已儲存專案右側的 **⋯**。如果只想整理清單，請選 **Remove from list**。

![專案操作選單](evidence/project-actions.png)

| 操作 | 作用 |
| --- | --- |
| Rename project | 更改專案顯示名稱。資料夾、原本的網址和對話紀錄保持不變。 |
| Open in File Explorer | 在 Windows 檔案總管開啟專案資料夾。 |
| Remove from list | 從清單隱藏專案。所有檔案仍在原位，已開啟的專案也可以繼續編輯。按 **Undo** 可立即復原，日後可在 **Removed projects** 按 **⋯ → Restore to list**。 |
| Delete project and files | 永久刪除確認畫面所列資料夾內的所有檔案，包括聊天紀錄、附件和自行加入的檔案。此操作無法復原。資料夾以外的遊戲和匯出檔案會保留。 |

永久刪除前，請核對完整路徑、檔案數量和大小，尤其是有多個同名專案時。輸入完整專案名稱，按 **Delete permanently**。若專案仍在處理工作或另一個分頁剛儲存了修改，請先核對最新內容。暫時無法存取的專案仍可從清單移除。詳見[儲存及備份範圍](guide.zh-Hant.md#儲存搬移及復原資料)。

## 從空白企劃開始

在[專案選單](http://127.0.0.1:5173/?projects=1)選 **New project**，輸入名稱。進入後先看左上角的專案名稱。七個分頁共用這份企劃，切換分頁不會載入其他遊戲的設計。右上角的 **Tour** 會介紹目前分頁可用的功能。已有的企劃可以直接繼續使用。

- **Chat** 點對話標題可[查找及分類對話](providers.zh-Hant.md#查找及分類對話)，旁邊的鉛筆方框可開始新對話。
- **Game Bible 和 Canvas** 先寫設計要求，或在白板上放草圖。按 **Canvas guide** 查看各種卡片的用途。脈搏圖示可開啟 **Project Intelligence**，旁邊的 **Inspector** 會跟隨選取位置。
- **Game UI** 按 [New screen](evidence/project-ui-empty.png)，填寫畫面名稱及用途。這個畫面會成為 Game Bible 的 **Interface** 物件。可上載參考圖、釘到白板、在 Chat 討論或[建立對照](game-ui.zh-Hant.md)。
- **Assets 和 Animations** 在 **Assets** 匯入素材，或用 **Character sprites → New character** 製作角色。儲存精靈動畫後即可在 **Animations** 調整每格的時間。**Engine files** 可匯出選定版本。
- **Sounds** 按 [New sound](evidence/project-audio-empty.png)，為音效命名。用 **Import Audio** 匯入錄音，或在 **Sounds Lab** 試聽後按 **Save audio candidate**。同一筆音訊素材可在 **Assets** 找到。
- **Tasks** 按 **New task** 記下驗收條件，或從 Compare 的標記建立任務。開啟空白的 Game UI 或 Sounds 時，Chat 和任務選單不會預選示範畫面或音效。

想試用實機圖層編輯器或七個聲音事件，請另外開啟[已連接的《螢火橋》](creative.zh-Hant.md)。舊企劃已儲存的介面和混音仍然保留。

[Canvas](evidence/workbench-canvas.png) · [螢火橋對照](evidence/hotaru-review.png) · [專注工作版面](evidence/tasks-focus.png)

## 直接編輯排版後的文字

打開已儲存專案的 **Game Bible**，在 **Edit** 模式點內文即可輸入。游標會留在標題、清單或儲存格內。貼上 Markdown 時，畫面會直接顯示排版結果。

![在編輯模式撰寫車站企劃](evidence/bible-rich-edit.png)

| 想做甚麼 | 操作 |
| --- | --- |
| 把「隊伍」一行改成標題 | 將游標放在該行，按 **Heading**。新標題會出現在左側大綱。也可在新行輸入 `##` 再按空格。 |
| 加入步驟 | 輸入 `1.` 再按空格或 Enter。每次 Enter 會繼續編號。在空項目再按一次 Enter 可結束清單。 |
| 調整清單層次 | 將游標放在一項，或選取多項後按 **Tab** 縮排。**Shift+Tab** 退回上一層。要把四個編號項目放在「系統」下面，選取四項後按一次 Tab 即可。[查看範例](evidence/outlines-chat.png) |
| 移動游標 | 在視覺表格內用 **Tab** 和 **Shift+Tab** 前後移動。在程式碼區塊內用這兩個鍵調整縮排。按 **Esc** 離開編輯器後，Tab 會移至下一個控制項。 |
| 強調文字和變數 | 選取文字後按 **Ctrl+B**、**Ctrl+I** 或工具列的程式碼圖示。行內程式碼和 Markdown 原文使用 JetBrains Mono。 |
| 加入網頁或文件連結 | 內文按 **Ctrl+K** 設定 HTTP 或 HTTPS 網址。用 **Link Doc** 或 `[[文件名]]` 連結同一專案的其他文件。 |
| 貼上圖片 | 在「編輯」或 Markdown 原文內按 **Ctrl+V** 或 **⌘V**。也可以按「插入媒體」選檔。圖片會放在游標位置，取代已選取的文字。 |
| 編輯表格 | 按 **Table** 插入表格。點儲存格編輯，工具列會提供增刪行和欄的操作。 |
| 閱讀或引用 | 按 [Preview](evidence/bible-md-preview.png) 隱藏格式工具列，選取段落內的文字即可引用。 |

**Markdown** 提供[原文及即時預覽](evidence/bible-md-source.png)。螢幕較窄時，預覽會移到原文下方。按 **Live preview** 可暫時收起預覽。原文旁的按鈕可在游標位置插入 UTF-8 的 `.md`、`.markdown` 或 `.txt` 檔、下載該段內文或複製 Markdown。選取文字時，插入檔案會取代選取範圍。切回 **Edit** 可繼續直接編輯。[繁中小視窗](evidence/bible-md-zh.png)

在「編輯」中點一下圖片，開啟[圖片設定](evidence/bible-image-zh.png)，便可填寫替代文字、設定寬高及選擇靠左、置中或靠右。只填寬度或高度可保留原比例，同時填寫兩項可指定比例。按「重設大小」可還原儲存時的尺寸。圖片會隨頁面縮窄。「移除圖片」只移除這一次引用，可按 **Ctrl+Z** 復原。

已儲存的企劃支援 PNG、JPEG 及 WebP，每張上限 16 MB。Studio 會在企劃的 [media 資料夾](project-files.zh-Hant.md#內文圖片)儲存 PNG 副本，長邊最多 1,920 像素。貼圖毋須呼叫 AI。外部圖片網址只顯示標籤。下載 Markdown 會保留該段內文及圖片相對路徑，想連同圖片一起搬移，請[匯出專案備份](guide.zh-Hant.md#儲存搬移及復原資料)。

來自舊版的圖文段落只在實際編輯內文後轉存 Markdown。視覺編輯器儲存時可能會調整空格、清單符號及跳脫字元。舊版獨立表格、結構化項目、附圖、白板關係及權限會繼續保存在企劃。

在 **Canvas** 直接點[構思卡或粉紅便條](evidence/canvas-typography.png)便能輸入。便條與一般文字使用相同的 Inter 和繁中後備字型。卡片會隨內容增高，連線也會移動。白板的[助理留言](evidence/canvas-agent-notes.png)、釘選內容和 Inspector 都會顯示 Markdown 排版。

在 **Chat** 也可直接輸入排版後的標題和清單。按 **Shift+Enter** 換行，按 **Enter** 送出。詳見[在對話中編輯 Markdown](providers.zh-Hant.md#在對話中編輯-markdown)。

## 刪除遊戲設計文件

在 **Game Bible** 以滑鼠右鍵按文件名稱，或按旁邊的 **⋯**，選擇[刪除文件](evidence/bible-document-menu.png)。用鍵盤選取文件後可按 **Shift+F10**。側欄及關係圖的文件也有相同選單。「總覽與核心玩法」是固定首頁，會一直保留。

在[確認視窗](evidence/bible-document-confirm.png)核對文件名稱和段落數目。刪除未被引用的文件時，預設會一併刪除段落。想保留內容，可勾選「將段落保留在『總覽與核心玩法』」。如果其他地方仍在使用段落，Studio 會提供[移動段落並刪除文件](evidence/bible-document-linked.png)，保留所有段落、原有連結和私隱設定。其他文件內指向原文件的雙中括號連結會保留為文字。

在已儲存的企劃內，按 **Ctrl+Z** 可復原整份文件及段落，按 **Ctrl+Shift+Z** 可重做。重新整理頁面會清除復原紀錄。

## 將白板連到設計段落

一個設計決定只需寫一次。以「旅人入場時，視線要從茶屋移到朱橋」為例，**Game Bible** 記錄要看見甚麼和怎樣驗收，**Canvas** 放構圖和不同方案，**Compare** 用固定鏡頭核對實機結果。

1. 打開本機企劃的 **Canvas**。在《螢火橋》的 **山驛 · Art direction** 旁，按 **Game Bible · 螢火橋 · 入場構圖**。右邊開啟對應段落，藍線標示閱讀位置。[小視窗範例](evidence/canvas-section-small.png)
2. 按頂欄最左邊的 **Game Bible** 直接進入[全頁編輯器](evidence/bible-rich-edit.png)。左側有文件和大綱。點標題或內文即可輸入。選 **Preview** 進入閱讀模式。要繼續編輯，按 **Edit**。
3. 點段落的白板縮圖即可返回對應的畫布。要在其他工作區查閱文件，按 **Game Bible** 旁的分割面板圖示。顯示空間不足時，標籤會改為打開全頁段落。
4. 新白板按 **Link to Game Bible**，或在章節按 **Link a board**。勾選一項或多項再按 **Save links**。如需從頭開始，選 **New linked section** 或 **New linked board**。已連結的標籤旁有[鏈結圖示](evidence/board-links.png)，可查看其餘關聯、加入連結或取消勾選。按列尾箭頭可以直接前往。
5. 離開文字編輯區後，按 **Ctrl+K** 可搜尋相連的白板和段落。重新命名會即時更新兩邊的標籤，移除連結會保留文字和圖卡。刪除有白板連結的段落需要確認，仍有審閱引用的段落須先調整審閱。匯出備份會保留這些關係。

![山驛白板和螢火橋入場構圖並排](evidence/canvas-section.png)

## 先試一局《螢火橋》

將另附的 `HotaruCrossing-creative.zip` 解壓至 Studio 的上一層。上一版 `HotaruCrossing-ui.zip` 仍可編輯原有介面。舊版 `HotaruCrossing.zip` 可試玩和擷取，`HotaruCrossing-sprites.zip` 可試穿角色。需要編輯介面時可用完整新版或[升級一份精靈版副本](../../examples/hotaru-ui/README.md)。解壓後，`HotaruCrossing` 和 `xqc-ai-game-studio` 應位於同一個上層目錄。遊戲可單獨執行，毋須先開遊戲伺服器。

1. 按 **Play · 螢火橋**，或從左上角的 Studio 選單打開螢火橋專案再按 **Play**。第一次開啟會讀入概念圖及拍攝固定入場畫面。以後會重開同一份企劃。瀏覽器若攔截新分頁，可以按試玩連結。
2. 按 **E** 或「踏上旅途」開始。也可以直接用 **WASD** 或方向鍵走動。按 **E** 可以前往當前目標、交談、繼續、點燈或許願。茶屋的婆婆會把螢火交給玩家。沿朱橋走到右岸，點亮石燈，再到鳥居前許願。**R** 重來，**H** 看操作，**M** 開關音效。
3. 隨時按 **C** 或右上角的「截圖比較」。遊戲會把這一刻的 WebGL 畫面暫存給原來的 Studio 分頁，排除介面、其他視窗及對話框。返回 Studio 便會加入新的 B 版本。一次試玩可交回一張圖，連接在三十分鐘後或重新試玩時失效。按「擷取實機」則會重拍固定進度，方便比較同一幕。
4. A 是預先生成的設計圖，B 是遊戲實際渲染。可以先看橋面弧度、角色比例、茶屋窗光和瀑布層次。A 的石燈已亮，B 初登場時石燈仍暗，完成點燈任務再按 C 即可比較。
5. 用圖釘在兩圖上連續點選。按 **討論 N 個標記** 或 **Chat**，可直接送出比較，也可以寫「#1 保留暖光，#2 瀑布太亮，#3 橋身太高」。每次只會附上這對圖中的未解決項目。

[新版提燈過橋](evidence/character-bridge.png) · [角色前後對照](evidence/character-upgrade.png) · [對話介面](evidence/hotaru-chat.png)

**設計遊戲介面**　在 **Game UI** 選 **Keeper dialogue**，點畫面上的對話框，修改台詞或拖曳。**Test here** 可以從這一幕試玩。**Compare draft** 會把目前和新介面同時放進審閱。核對後再按 **Apply & compare**。見[九個畫面、尺寸及還原方法](game-ui.zh-Hant.md)。

**製作角色**　在 **Compare** 按 **製作角色**，或從 **Assets** 開啟角色庫。選取旅人，試一次 **生成新版 → 改圍巾顏色 → 生成動畫 → 實機試穿**。滿意後按 **套用並重拍**，原本的 B 和批註會保留。這個操作只影響本企劃。另見[從概念圖到遊戲角色](characters.zh-Hant.md)，包括描輪廓、匯入三視圖、手繪和還原。

**獨立執行**　在遊戲資料夾雙擊 Play.cmd，或使用 `node serve.mjs` 並開啟 [本機遊戲](http://127.0.0.1:5188/)。獨立版沒有回傳功能。需要截圖回傳時請從 Studio 啟動。

**減少面板**　在 Tasks 打開 Game Bible 側欄、Chat 或 Queue 時，任務詳情會收起，選取的任務保留。窄畫面把四個狀態排成兩行，再按任務卡可切回工作詳情。素材、3D 檢視器、Game UI、Animations 和 Sounds 在較窄視窗會讓抽屜覆蓋右側，避免把原工作區壓扁。按 Esc 或點背景可返回。

## 先用自己的遊戲畫出全貌

| 工作區 | 第一件值得完成的事 | 用來判斷取捨的例子 |
| --- | --- | --- |
| **Project overview** | 點頂欄的專案名稱，寫目標玩家、核心玩法、平台、預算、首個試玩問題和今次不做的內容。 | 首次遊玩的玩家能否在十秒內看出登船方向？先只做一個閘口和兩條路。 |
| **Canvas** | 在名稱旁按 **+** 新增子白板。點空白處新增構思卡、便條、圖片或草圖。用 **Attach image** 把參考圖附到卡上，按狀態圖示追蹤進度和討論。 | 把同鏡頭的兩張構圖放在一起，列出要保留的前景框景、角色輪廓和暖色路標。 |
| **Game Bible** | 按 **Game Bible** 進入全頁編輯器。用 **Add Section** 寫下決定、原因和驗收條件。按 **Link a board** 打開關聯選單。 | 保持攝影機和角色起點不變，讓入場的玩家看見整盞引路燈。 |
| **Canvas → Project tools → Flow** | 按 **Add** 建立場景，**Edit scene** 可設起點、玩家行動、結果和連線。用 **Play story** 試走，或選中節點按 **Play from here**。 | 西路能拿到船票，東路可直達閘口。測試玩家沒票時是否有回頭路。 |
| **Tasks** | 由比較圖、圈選、聊天或佇列便條建立有驗收條件的任務。 | 任務完成時，還看得到最初標示的 A 和 B 嗎？ |
| **Animations** | 選片段、調整每格時序，對照舊版並在場景中檢查。 | 提燈走過朱橋時，腳步會不會打滑？ |
| **Sounds** | 匯入或合成遊戲音效，儲存多個版本及試玩新混音。 | 點燈聲在流水和配樂下仍聽得清楚嗎？ |
| **Game UI** | 在真實畫面選取任務、台詞或選單，試玩草稿並比較修改。 | 用最小尺寸閱讀婆婆的台詞，確認旅人和下一個目標仍然清晰。 |
| **Assets** | 以同一張原稿做一個新版本，逐格看動作，再放回實機檢查。 | 過橋時能否分辨紅圍巾和橋欄？轉身及提燈時雙腳有沒有離地？ |
| **Visual Review** | 對同一幕保留參考圖、實機圖和每一版留言。 | 比較入口、提示和行走路線，決定保留哪個版本。 |

試走時，「抵達時取得」和連線的「通過所需條件」使用同一個名稱，例如「船票」。按「上一步」會撤回剛才那一段取得的物件。切到 **Canvas → Project tools → Rules**，按 **Add** 可寫下 When 和 Then。先問這條規則會如何改變某一幕的選擇，例如敵人舉盾時，玩家是否有位置繞到側面。這裏保存規則筆記，尚未執行戰鬥模擬。

## 把設計和實機連在一起

1. 從文件段落或故事節點按 **Compare**。建立審閱時勾選同一幕的段落與節點。已有審閱可用 **編輯關聯** 補上另一個入口。兩邊會打開同一份圖片和留言。
2. 一個審閱對應一個鏡頭。要看回程，按 **新增審閱**，選 **回望** 並連回同一段落和節點。已經有實機擷取的審閱會鎖定鏡頭。
3. 在 A 上載自己的概念圖或展開「關聯」從白板選圖，用 **A 定稿** 記住選擇。B 放手動提供的遊戲截圖，或在已連接的範例按 **擷取實機**。手動圖片會保留來源標示。
4. 用並排、滑動或疊圖查看差異。長寬比不一致時保留並排。放大後用「移動」平移。要加批註，選「圈選」再拖曳，或按「圖釘」「文字」後點選位置。點紅色編號可跳回留言，也可以把 A、B 的記號配對。
5. 新圖會加入版本紀錄。舊記號跟隨原圖，開啟「所有版本」可看回舊留言。更換參考定稿、解決留言和批准 AI 改動是三個獨立操作。

## 試玩渡輪閘口

左上角 **Studio** 選單每次按 **建立範例並擷取** 都會建立一個新副本，內有白板、設計段落、分支和入場審閱。A 是同一場景預先渲染的目標圖，B 是剛從 Three.js 拍攝的畫面。右邊木箱擋住引路燈，初始擷取預期有 0/15 個燈光採樣點可見。

按 **Play** 或 **試玩**。用 WASD 或方向鍵繞過中間護欄，從東、西兩邊走到 03 號閘口。C 轉換鏡頭，R 重新開始。試玩網址只提供開啟當時的版本，重新試玩或三十分鐘後失效。改動後要重新開啟試玩。

展開 **擷取紀錄** 可看版本、鏡頭、時間、種子和兩條路線的輸入。燈光數字表示幾何遮擋和像素檢查。想知道玩家是否真的看懂，讓一位沒看過設計的人先指出登船方向。

## 在 Studio chat 交給 Codex

**企劃改動**　選 **Project** 可讓 Codex 提出相連的場景、規則、白板、設計段落、素材要求和任務，或調整動畫和音效草稿。想先離線練習，可改選 **Local planner**。要只傳一小段文字，可用 **Export brief → To chat**。詳細操作見[企劃對話](project-agent.zh-Hant.md#在-chat-加一幕)。下文介紹圖像審閱和渡輪的實機修改。

私人專案可在 **Chat** 使用 Codex。**Game UI → Generate with Codex** 會送出所選畫面的現用遊戲截圖及設計要求。**Assets** 另有獨立的實驗功能「用 Codex 生成原稿」，只在按該按鈕時才會送出角色要求及選定的參考圖。原版 **Draft**、**Your direction**、**AI Direction** 及 **Queue** 是本機手動交接工具。加入佇列不會向模型送出任何內容，需要保留的文字可在離開前按 **Copy notes to Tasks**。

1. 按 **Chat** 或 **討論 N 個標記**。輸入框只顯示一個對照摘要。預設附上兩張完整標註圖、編號、相對位置和留言。換版本會按當前畫面重新整理。舊圖、已解決的留言及其他企劃不會夾帶。缺少其中一張圖時只附已有的一張。只支援文字的連接會自動使用編號和位置說明。
2. 在 Chat 右下角選取 Codex 的模型。首次送出時會自動核實 Windows 桌面版的 ChatGPT 登入。寫下要求，或留空讓它逐點比較。按下 **Send** 才會將這次的訊息和所選參考資料交給 Codex。關閉對照摘要可單純對話。
3. 點 **A + B 對照** 或 **…** 可檢視圖片和編號。需要額外背景才選 **Include design summary**。在[選項旁的問號](evidence/chat-help.png)上停留、點按或用 Tab 聚焦即可查看說明。焦點在勾選框時也可按 **?**，按 **Esc** 先收起提示。查看說明不會勾選或送出。上次的問答只在選擇「引用這次問答」後才會加入。未送出的聊天草稿只留在目前分頁。
4. **Chat 可修改螢火橋的介面草稿。** 查看[茶屋的圖層和審批方式](game-ui.zh-Hant.md)。角色、動畫和音效則在各自的工具套用。要試可復原的改動，請在渡輪範例的實機 B 圖圈選木箱，按「加入對話」，選模式，再按 **…** 明確允許這次調整木箱。下面是已測過的要求。

   > 把圈選的裝飾木箱向右移到 X = 6.37 米，讓整盞引路燈露出。保留鏡頭、角色起點和兩條通道的碰撞設定。

| 模式 | 按下送出之後 |
| --- | --- |
| **Ask** | 預設只討論。啟用「編輯企劃」後可提出企劃修改，待批准後才套用。不能直接修改遊戲。 |
| **Plan** | 先顯示方案、座標差異和位置示意。白框是原位，綠框是建議位置。按「批准此計劃」後才建立並測試修改，也可「修改方案」或「取消計劃」。切換模式或重開頁面都不會批准舊方案。 |
| **Auto** | 在這次授權範圍內直接建立候選副本。檢查通過才套用，原檔或審閱有衝突就停止。若只授權討論，所有模式都會保留原檔。 |

以下是真實驗收時的舊版畫面。新版保留同一套審批及還原流程。

[查看真實 Plan 畫面](evidence/real-plan.png) · [查看實機前後對照](evidence/real-comparison.png) · [檢視實際改動](evidence/crate-change.diff)

螢火橋的介面建議由 Studio 驗證後寫進草稿。渡輪範例的場景修改只容許向右移動已核實的裝飾木箱，改動 `dock.scene.json` 中的 `prop.crate_02.x`。無法直接編輯任意遊戲程式。工作中可按 **停止處理**。已送往模型的資料無法收回。連線中斷時先按 **核對紀錄**，避免重複送出。

## 驗收及還原

看到 **已套用 · 待驗收** 後，按 **比較兩次實機**，或按待驗收留言旁的 **查看原標記與目前畫面**。確認燈光由 0/15 變成 15/15，東西通道仍可通過，再親自試玩。只把滿意的留言標為 **已解決**，有需要可 **重新開啟**。其他留言和概念圖定稿會保留。

想撤回場景改動，在那次對話按 **還原此次改動 → 確認還原**。Studio 會核對現有檔案、驗證原版並重拍。其後若有人另改遊戲檔，還原會停止。審閱頁和 Project overview 的復原和重做用於企劃編輯，不能代替場景還原。

## 儲存、搬移及復原資料

- 預設位置是 Studio 根目錄下的 `.studio/projects/<專案 ID>/`。自行指定位置的企劃會在 `.studio/projects/<專案 ID>.location.json` 留下本機登記檔，實際資料在指定的資料夾。Studio 不會自動替自訂位置設定 Git 忽略規則。資料沒有加密或多使用者隔離，請只在可信任的電腦使用。
- 頂欄 **匯出備份** 下載 `.studio.json`，包含企劃、房間佈局、放置物件、決定歷史、工時估算、依賴和分鏡連結、素材候選版本、引擎相對路徑、引用圖片、審閱、留言、介面草稿、現用和上一版介面、任務、時間軸草稿、混音、匯入音訊，以及已同步的角色版本與分層原稿。未同步的 Blender、AGY 或 Aseprite 工作副本須另存。**Studio ▾ → 匯入備份** 永遠建立新副本。原本的實機圖會標為手動圖片。對話、場景檔、工作紀錄、連接和授權不隨備份轉移。
- 要帶走木箱設定，在 **Play** 旁按下拉箭嘴，選 **匯出目前場景設定**。在沒有既有場景的新專案透過 **Connect** 選取相容的 `dock.scene.json`。Studio 建立私人副本，保留原始檔。重新擷取後才可授權修正。要完整保留本機工作紀錄，請先停止服務，再另存整個 `.studio/projects/` 及所有自訂資料夾。請保留原來路徑和資料夾。若資料夾已被取代，Studio 會停止寫入。
- 原始圖片格式可用 PNG、JPEG 或 WebP，每張上載檔案最多 16 MB。匯入時以最長邊 1920 像素為上限，轉為 PNG 後每張最多 8 MB。每個企劃最多引用 350 張不同圖片，連同已儲存的 GLB、Aseprite 原稿和音訊合計最多 60 MB。請另外保存美術原稿。
- 若顯示 **未儲存**，先用 **匯出草稿** 保留當前修改。本機服務恢復後可 **重試儲存**。若另一個分頁已儲存新版，請重開新版，將草稿匯入為另一份副本比對。專案選單出現「需要修復」時，如有可讀的上一版，可把它恢復為副本，原本的檔案會保留。
- 若程式在套用時意外關閉，請先核對「工作紀錄」、場景版本和最新實機圖。Studio 不會自動重送。狀態不明時，先停止服務並保存整個專案資料夾。工作目錄 `work/<工作 ID>/` 內的 `before.json`、`apply.json` 或 `restore.json` 可供核對，日誌本身不能證明套用成功。

要把設計變成獨立的 Three.js、Godot 或 Unity 試走專案，或匯出 Unreal 和自訂引擎素材，請看[選定版本與遊戲資料夾](project-agent.zh-Hant.md#把選定版本交給遊戲)。
