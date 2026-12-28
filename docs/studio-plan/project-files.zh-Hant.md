# 用檔案、標籤和助理整理企劃

[使用指南](guide.zh-Hant.md) · [英文版及操作格式](../project-files.md) · [模型供應商](providers.zh-Hant.md)

## 連結現有的 Studio 企劃

如果曾在自訂位置儲存企劃，可以從另一個本機版 Studio 或 [Windows 桌面版](../windows-desktop.md) 開啟。

1. 先等候原工作區顯示已儲存，關閉原編輯器並保留備份。只連結信任的本機資料夾。
2. 在 **我的專案 → 開啟 Studio 企劃資料夾** 貼上完整路徑，或在 Windows 按 **瀏覽**。選擇包含 `project.json` 的企劃根目錄，即 `.gamestudio` 的上一層。
3. 按 **核對資料夾** 查看路徑、名稱及內容數量，再按 **連結並開啟** 才會登記。Studio 不會在其他磁碟尋找企劃。
4. 編輯前，請在檔案核對視窗按 **立即同步**。首次同步前會保留原有 Markdown，之後自動匯入安全變更，有衝突則要求核對。
5. 要移除連結，請從企劃選單選擇 **解除資料夾連結**。即使磁碟已離線亦可解除。連結項目不會提供永久刪除資料夾的操作。原工作區仍可管理原有企劃。

**修改會直接儲存在原資料夾。** 設計、素材、對話及版本均會保留。檔案鎖和版本核對只能防止過期的寫入，不能整合兩個獨立服務的即時修改。若要同時編輯，請在同一個 Studio 開啟[協作](../shared-workspace.md)。

舊對話只供閱讀，先前的審批、原生對話識別碼、供應商憑據、擷取證明及引擎復原授權不會沿用。請在新的工作區重新選擇供應商及連接遊戲。重新啟動服務後，未完成的計劃需要重新提出。解除後再連結會重新建立權限。

含符號連結、接合點、硬連結、巢狀企劃、重複識別碼、缺失素材或不相符索引的資料夾會被拒絕。若儲存仍在進行，請稍後再試。在「匯入備份」選擇設計 JSON 或 [Studio ZIP](../project-archive.md#專案封存與還原)會建立獨立副本。快速備份只含設計及媒體。專案封存檔可加入版本紀錄及唯讀對話。兩者都不會轉移原有使用權。

## 在 Studio 以外閱讀遊戲設計

按 Game Bible 左欄「文件」旁的檔案圖示，或從 **Project overview → Markdown files** 開啟同步面板。按 **Open in File Explorer** 就會到達企劃根目錄。想交給另一個編程助理，可請它先讀 `AGENTS.md` 和 `.gamestudio/README.md`。

若只想交接部分設計，請只分享核對過的頁面和參考檔案。整個企劃資料夾還包含私人紀錄。要修改 Studio 軟件本身，請改看[版本庫根目錄的 AGENTS.md](../../AGENTS.md)。

| 位置 | 用途 |
| --- | --- |
| `AGENTS.md`、`CLAUDE.md` | 指向企劃索引，說明助理可以怎樣工作。原有的同名檔案會保留。 |
| `.gamestudio/README.md` | 企劃摘要、文件、段落、白板和標籤索引。 |
| `.gamestudio/game-bible/Overview & Core Loop.md` | 首頁。每份額外文件都有自己的 Markdown 檔案。可直接編輯。 |
| `.gamestudio/canvas/` | 每張白板的文字、位置、連線和相關設計，供閱讀及交接。請在 Studio 內編輯白板。 |
| `media/` | Game Bible 內文圖片及其他企劃圖片的本機副本。這裏亦可能有私人圖片及已移除的舊圖。 |
| `project.json`、`previous.json` | 目前及上一版的完整結構化企劃。Studio 會管理這些檔案及同步狀態 `.gamestudio/.state.json`。 |
| `work/` | 私人對話、附件、工作紀錄及復原資料。毋須交給編程助理。 |

建立企劃時會產生這些設計文件。舊企劃在開啟後開始同步。未啟動 Studio 也可以用任何文字編輯器閱讀設計。文件名稱會避開系統保留字及重複檔名。

手動移動文件時，Studio 會將上層文件識別碼儲存在 `project.json` 的 `parentId`。`null` 表示固定於頂層，沒有此欄位則按文件連結自動排列。請在 Studio 使用「移動文件」更改位置。Markdown 檔案仍存放在原有目錄。

## 內文圖片

在 Game Bible 內貼圖，Studio 會儲存本機 PNG，並在 Markdown 寫入相對路徑。內容相同的 PNG 共用一個檔案，每次插入都能獨立設定替代文字和版面。

```markdown
![渡輪入口](../../media/0dea592c650a59a45bbf90b1084dd790f3c916beffe8e23c6eb29167c0baedf8.png "width=480 align=center")
```

請保留 Studio 寫入的實際檔名。可在引號內選填 `width`、`height`（1 至 4,096 像素）及 `align=left`、`align=center` 或 `align=right`。其他 Markdown 閱讀器可能會按自己的方式顯示圖片，並把引號內的設定當成提示文字。

可以在其他頁面重用已公開的企劃圖片連結。新增圖片時請先在 Studio 貼上。若外部文件引用私人或不存在的圖片，Studio 會保留檔案供核對。移除連結後，本機副本仍可用於復原。專案備份會包含企劃仍有引用的圖片。只交接單頁時，請連同已核准的圖片一併複製並保留相對路徑。

## 讓另一個助理建立文件

在 `.gamestudio/game-bible/` 新增 UTF-8 格式的 `Battle.md`，便可按以下格式起草。

```markdown
# 戰鬥
<!-- studio:tags ["Core"] -->

## 玩家目標

保護提燈，直到渡輪靠岸。參考 [[Overview & Core Loop]]。

## 格擋時機

- 留意紅光。
- 在 160 毫秒內格擋。
```

新文件的第一行是文件名稱。標籤註解可省略。首次匯入時，二級標題會分成不同段落，Studio 會自動補上識別碼。編輯現有文件請保留 `studio:document`、`studio:section` 和 `studio:tags` 註解。現有段落內的二級標題仍屬於內文。想加一段新的設計，可在檔案末端加入以下內容。

```markdown
<!-- studio:section new -->
## 第一次試玩

玩家能否在沒有文字提示的情況下看見紅光？
```

從 `studio:reference` 開始的內容由結構化資料產生。請在 Studio 改動屬性、附圖和原有表格。舊版圖文段落需先在 Studio 編輯一次，轉為 Markdown 後才可由外部修改內文。

## 自動同步與衝突

儲存企劃時 Studio 會更新 Markdown。開啟舊企劃、切回分頁及使用期間約每五秒會檢查外部改動。也可按 **Sync now**。Studio 關閉期間的改動會在下次開啟時匯入。

兩邊改動同一份文件的不同段落時，Studio 可合併互不影響的改動。同一段落有兩個版本時，按[檢閱檔案](evidence/organize-conflict.png)比較差異，再決定保留 Studio 版本或使用 Markdown 版本。預覽只顯示部分文字，長篇改動請核對原檔。被取代的外部內容會備份到 `work/markdown-recovery/`。

直接在檔案總管刪檔不會刪除企劃內的文件。可還原 Studio 版本，或在 [Game Bible 內刪除文件](guide.zh-Hant.md#刪除遊戲設計文件)。移動段落也請使用 Studio，以保留原有識別碼及白板連結。

## 將總覽拆成多份文件

假設首頁有六段設計，想保留介紹和原型簡介，把第三至第六段移到獨立文件。在 **Chat → Local planner → Plan** 輸入以下要求。

> 將總覽第 3 至 6 段拆分為獨立文件，並在總覽加入連結。

核對[改動清單](evidence/organize-split.png)後再按 **Approve plan**。助理會搬移整個段落，保留全文及原有引用，並在首頁建立連結。若版本仍然符合，可按 **Undo this change** 一次復原。離線規劃器一次可處理同一份文件最多六個連續可見段落。

在 **Game Bible** 展開「總覽與核心玩法」，就能看見四份子文件。打開戰鬥文件，可從右側「反向連結」回到首頁。所有文件仍然保存在同一個 `game-bible/` 資料夾。[移動文件](guide.zh-Hant.md#整理-game-bible-文件)會調整文件樹的位置，並保留內文連結。

![拆分後的 Battle 與 Town Interaction、Character 和 Party 並列於首頁之下，右側可找到連回首頁的反向連結。](evidence/organize-result.png)

可另試 `建立文件「天氣」並連結總覽` 或 `移動段落「風向」至「天氣」`。使用其他模型時可選 **Project** 範圍，讓助理看到本次可用的文件、段落次序及節錄。詳見[助理操作格式](../project-files.md#split-a-long-overview)。

## 共用標籤

在 Game Bible 的文件標題下方或右側面板按「新增標籤」。如只想標記某個段落，按該段落旁的標籤圖示。在白板清除選取後可標記整張白板，也可選取一張或多張卡片一起標記。輸入名稱，選擇預設或自訂顏色，按「建立並套用」。按現有標籤可切換是否套用。鉛筆修改整份企劃共用的名稱及顏色，垃圾桶會在確認後移除所有相同標籤。

![繁中視窗內的必備與可選標籤](evidence/organize-tags-zh.png)

Game Bible 的「篩選」可組合多個標籤，並保留[文件樹的上層路徑](guide.zh-Hant.md#整理-game-bible-文件)。白板可用「按標籤篩選」。按 **Ctrl+K** 搜尋 `#Core` 或圖中的 `#Essential` 可[跨工作區尋找](evidence/workspace-filter.png)。在 Chat 試用 `標籤「Core」 #dc2626` 或 `列出 #Core`。文件標籤亦可用來尋找內含的段落。標籤篩選針對企劃索引，另行選取的內容及附圖仍可隨訊息送出，請在 **…** 核對。每個項目最多有 16 個標籤，每份企劃最多 100 個。

## 在 Claude Code 繼續對話

新的 Claude Code 對話預設會在本機保留原生會話。按 Chat 的終端機圖示，或在 Studio 輸入 `/resume`，可取得正確的指令。到顯示的企劃資料夾開啟 Claude Code，輸入 `/resume` 選擇 Studio 會話，也可在終端機執行畫面提供的 `claude --resume <session-id>`。請先完成另一邊進行中的工作。Claude Code 可能會要求確認資料夾是否可信任。

Claude 會另存原生對話，後續訊息可沿用該會話的內容。終端機的問答不會自動加進 Studio 的對話清單。可在 **Chat → …** 關閉「在 Claude Code 保留這段對話」。只選取目前範圍及獨立工作稿會分開處理。切換私隱範圍或標籤條件會建立新會話。舊版沒有儲存 Claude 原生會話，可用 **Quote this exchange** 將允許引用的問答帶到新訊息。

## 私隱及備份

「僅供人員參考」的內容會從同步文件及 Studio 的助理範圍排除。助理指引無法限制外部工具的檔案權限。若只想分享部分資料，請另交已核對的 Markdown 和必要素材。已複製或已送出的內容無法追溯收回。移除 Studio 企劃不會刪除 Claude 在其他位置儲存的原生對話。

匯出企劃備份前請先完成同步。要完整保留本機資料，請另備份原有企劃資料夾和 Studio 的位置登記。
