# Game Bible 和 Canvas 的共用設計物件

[開啟專案選單](http://127.0.0.1:5173/?projects=1) · [柳岸村的子白板、草圖與留言](willowbank.zh-Hant.md) · [使用指南](guide.zh-Hant.md) · [世界編輯器](world.zh-Hant.md) · [企劃對話及交接](project-agent.zh-Hant.md)

在 **Game Bible** 記錄已決定的設計，在 **Canvas** 嘗試組合和取捨。設計物件是一個有類型、屬性和主要素材的 Game Bible 段落。同一艘船可以出現在玩法、美術和時間軸三張白板，各有自己的批註和位置，仍然共用船名、抓地力和現行圖片。自由便條和未定案的草圖可以一直保留在白板。

想讓同一個設計值控制其他物件、時間軸和規則，可在 **Inspect → Edit properties** 按計算機，從 **Link or calculate** 選擇來源。箭嘴用來解釋關係，計算和連動只會按已設定的欄位執行。見[格擋時間、製作成本和美術預算](linked-workshop.zh-Hant.md)。

想先畫出地點的輪廓，可從 **My projects → Willowbank Village** 試起。在 **World → River valley → Willowbank** 點選村莊構思卡，按 **Edit sketch** 修改路徑，或按 **Ask agent** 由目前選取項目開始。詳見[從一張草圖開始設計柳岸村](willowbank.zh-Hant.md)。

![Harbour Sprint 的操控白板。三個上方物件分別是船、出彎條件和加速機制。下方有賽道和一張未定案的試玩便條。](evidence/sprint-live-main.png)

## 用沒有故事的遊戲試一次

在 **Canvas** 按頂欄的 **Open Game Bible alongside**，可[並排查看白板與文件](evidence/harbour-workspace.png)。點船隻卡片上的船名會開啟完整文件。左側文件樹用來切換文件，右側大綱用來跳到同一頁的段落。詳見[文件樹與關係圖](guide.zh-Hant.md#整理-game-bible-文件)。

1. 在 **Studio ▾ → My projects** 的專案選單，點選 **Harbour Sprint** 下方標示 **Time trial · Shared objects and seven boards · New copy** 的入口。每次點選都會建立一份可編輯的本機副本。以後可從本機專案清單重開該副本。若收到 `HarbourSprint.zip`，也可解壓並用 **Import backup** 選 `Harbour-Sprint.studio.json`。
2. 在 **Boat & handling** 按 **Kite 07** 卡片的空白處，再按右上角的 **Inspector**。由 **Edit properties** 把 **Grip** 從 72 改為 78。開啟 **Visual references**，再點卡片上的船名，會回到 Game Bible 的同一個物件。兩張白板和設計文件都會顯示 78。
3. 在 **Assets** 選 **Kite · Hull study**，選第二版，按 **Select for export**。回到白板和 Game Bible，船身會由橙色變成藍色。只預覽另一個候選版本時，仍然顯示先前選定的版本。
4. 在 **Visual references** 的船卡最下方填寫只屬於美術白板的備註。切回 **Boat & handling**，原本的操控備註仍會保留。
5. 點頂欄的脈搏圖示 **Project Intelligence**。這個企劃沒有場景，檢查頁會列出設計物件和白板。用 **Back to workspace** 返回。

![選取船隻時，Inspector 顯示共用數值、所在白板的批註、所用素材和使用位置。](evidence/sprint-live-inspector.png)

## 給人參考的構思和交給助理的規格

在狀態面板按 **Hide from AI**，舊方案會繼續留在白板。使用中的設計仍可由助理協助延伸。要指定美術方向，從白板工具列按調色盤，選用 Game Bible 段落或把構思卡升級。詳見[提燈守衛的玩法與美術測試](lantern-guard.zh-Hant.md)。

## 何時建立物件

| 我正在做甚麼 | 操作 | 儲存位置 |
| --- | --- | --- |
| 試一個未定案的點子 | 用 **+ Note**、**+ Idea** 或拖入圖片 | 只留在目前白板 |
| 決定採納一張卡片 | 選取它，按 **Promote**。確認類型、文字、屬性及素材 | 在 Game Bible 建立一個物件。原卡片保留識別碼、位置、連線和圖像來源 |
| 先寫好設計 | 在 Game Bible 按 **New object**，或在既有段落按 **Make object** | 沿用目前文件和段落的編輯器。屬性在 **Edit properties** 修改 |
| 在另一張白板使用既有物件 | 在該白板按 **Pin existing**，或從來源按 **Add to Canvas** | 建立一張參考卡，連回現有段落、素材、場景或規則 |
| 移除一張參考卡 | 按卡片右上角的 ×，或選中卡片後按 Delete | 移除該卡和相連箭嘴。其他白板和物件仍然存在。Ctrl+Z 一次復原 |
| 讓角色出現在房間 | 在 **World Editor** 放置角色、遭遇、目標或擺設，再於 **Design object** 指定來源 | 房間保留座標、互動內容和離開條件。共用名稱和主要素材由設計物件提供 |

每個物件可有最多 40 個不同名稱的自訂屬性。數值以文字保存，可包含單位，例如 `84 km/h`、`240 ms` 或 `≤ 12°`。這些是設計規格，仍需在遊戲程式實作。刪除來源前，先處理白板和房間的使用位置。

![Game Bible 內的船隻資料、主要素材版本、屬性以及返回白板的連結。](evidence/sprint-live-bible.png)

## 七種白板

按 **New Board** 選擇起始類型。任何白板都可以混用手繪、便條、圖片、箭嘴、設計物件和素材。點白板工具列左端的類型名稱進入 **Board settings**。改變類型時會保留內容。只有勾選排列選項才會重新排位。已有手繪記號時，請逐張移動，避免圖卡和記號錯位。

![七種白板類型和名稱欄。](evidence/sprint-live-templates.png)

| 類型 | 適合的工作 | Harbour Sprint 例子 |
| --- | --- | --- |
| **Freeform** | 自由草擬、比較、批註，稍後才決定哪些內容成為規格 | **Next playtest** 有一張可試用 Promote 的 Ghost boat 卡 |
| **Moodboard** | 加入圖片、挑選素材及排列參考圖 | **Visual references** 共用船身、賽道及加速圖示 |
| **Flowchart** | 用箭嘴表達分支及循環，按 **Follow flow** 逐步選擇。可回退、重來及改變起點 | **Lap loop** 可分別嘗試出彎成功和過遲兩條路徑。[查看試走](evidence/sprint-live-follow.png) |
| **Spatial** | 整理地點、關卡及平面參考圖。**Room layout** 打開同一企劃的世界編輯器 | **Course notes** 標示彎位要求，毋須建立故事 |
| **System** | 按 **New rule** 新增 When / Then 規則，連起相關物件 | **Boat & handling** 連接船身、出彎及加速 |
| **Timeline** | 按 **Edit timeline** 設定事件起點、時長及軌道，播放或拖動播放位置 | **Boost sequence** 同時預覽畫面、輸入及音效提示 |
| **Custom** | 命名最多 16 欄，選卡片按 **Move to lane** 移到指定欄位 | **Experiments** 按假設、證據、決定分組。[查看自訂欄位](evidence/sprint-custom.png) |

![加速時間軸顯示各軌道、毫秒範圍和目前提示卡。](evidence/sprint-live-timeline.png)

**Follow flow** 沿選定白板的箭嘴走，不需要正式起點或結局。**Edit timeline** 預覽圖卡與提示的時間。這兩個工具適合設計賽車循環、介面流程和動作節奏。素材的實際幀長、聲音和遊戲測試仍在 Animations、Sounds 和相關引擎工具處理。

## 舊企劃和可選工具

- 原先的 Story & Rules 已收進 **Canvas → Project tools**。**Flow** 編輯故事、道具、分支和結局。**World Editor** 與它共用場景，可實際在格子上試走。**Rules** 編輯既有玩法規則。沒有相關資料時可展開 Project tools 或按 Ctrl+K 尋找。每張白板有自己的卡片，所有白板共用一套遊戲路線和房間。
- 頂欄的 **Project Intelligence** 提供整份企劃的檢查、影響範圍、設計決定及工時。**Inspector** 顯示目前項目的來源、使用位置和相關問題。要記錄真正的依賴，選 **Inspect impact → Add dependency**。單純繪製箭嘴可以表示順序或想法，不會自動令整張白板成為修改範圍。
- 點企劃名稱，在 **Progression checks** 選自動、有明確結局、開放式路線或停用。在 **Room checks** 另選是否檢查碰撞及空間。自動模式在沒有場景時跳過流程檢查。有場景而沒有結局時，檢查可達性，不要求每條路都有終點。
- 舊白板預設以 Freeform 開啟。原有場景、房間、卡片及段落保留識別碼。已連結且內容相同的標題或簡單行動文字會跟隨修改。原本不同的備註、富文字及手繪保留。開啟舊網址不會自行重寫專案。需要試改時可先匯出一份備份。

## 在 Studio 內請 Agent 協助

在本機企劃開 **Chat → Local planner → Plan**。可使用下列例子。文字要指向唯一的物件，並選定正確白板。要先看影響範圍，選物件後輸入 `What depends on this?`。按 **Approve plan** 才會儲存提案。**Auto** 會直接套用支援的可復原操作。

| 指令 | 預期結果 |
| --- | --- |
| `Create a system board “Handling tests”` | 建立系統白板 |
| `Create a vehicle object “Kestrel”` | 新增設計段落和目前白板上的參考卡 |
| `Set Grip to 80` | 選中船卡或設計段落後修改共用屬性。Plan 會顯示受影響的白板和房間 |
| `Pin “Kestrel” to this board` | 在另一張白板重用同一物件 |
| `Promote this card to an enemy` | 把選中的普通卡片變成敵人設計物件 |
| `Connect “Kestrel” to “Wake boost” with label “trigger”` | 在同一張白板的兩個既有卡片之間建立有名稱的箭嘴 |
| `Schedule this card at 160 ms for 980 ms on lane 2` | 調整選中的時間軸卡片 |

**Board brief** 會整理目前整張白板。選取卡片後按 **Selection brief**，只交接這些卡片和引用的來源。只有兩端都被選中，輸出才會加入連線文字。按 **Copy prompt** 或 **.md** 前先核對內容。若只想傳某一句，仍可在 Game Bible 選取文字後按頂欄 **Export brief**。

[完整企劃交接流程](project-agent.zh-Hant.md) · [兩條實際遊戲路線](world.zh-Hant.md) · [實測範圍及限制](progress.md)
