# 從概念圖到遊戲角色

[Studio 操作指南](guide.zh-Hant.md) · [Aseprite 擴充套件](../../studio-template/aseprite/Studio-Characters.aseprite-extension) · [驗收紀錄](progress.md)

此頁示範使用繁體中文介面。預設英文版可從右上角 **Settings → Interface language** 切換。英文操作依次為 **Assets → New version → Generate animation → Try in game → Apply and capture**。

先看旅人跑過朱橋時能否認出她。這次保留了高馬尾、往後揚的紅圍巾、金扣斜揹袋和長靴。燈婆婆的辨識點是銀色髮髻、紅髮簪、交疊的手和梅花裙襬。下圖左邊是概念圖，右邊是遊戲重新渲染的入場畫面。實機有場景燈光，顏色和陰影會隨環境改變。

![Compare 在相同倍率顯示概念圖和新實機角色](evidence/character-match.png)

## 先試一條不用模型的流程

1. 開啟 [Studio](http://127.0.0.1:5173/)，選 **Studio ▾ → 螢火橋 → Assets**。若左上角仍是 Last Lantern 或 Space Hoops，請先進入本機專案。原本的素材示範只在獨立示範工作台提供。
2. 選 **燈旅人 · Akari**。若清單為空，按 **建立旅人 → 螢火橋原稿 → 生成動畫**。等右上角的 Aseprite 指示燈變綠。已儲存的角色毋須重建。
3. 左邊按 **看原稿** 檢查三個方向。右邊選 **行走**、切換方向、按 **提燈**。點時間軸的其中一格即可暫停。留意腳落地的位置有沒有跳動，圍巾有沒有蓋住臉。
4. 按 **生成新版**，只改圍巾一個顏色，再按 **生成動畫**。版本選單會保留前一版。這一步重新使用立繪，原先在 Aseprite 手繪的細節仍留在舊版本。
5. 按 **實機試穿**。預覽不會改變遊戲或新增 B 圖。滿意後按 **套用並重拍**，Studio 會加入新的實機圖。到 Compare 按 **比較兩次實機**，使用相同倍率檢查差異。重開 **Play**，接過燈再過橋。
6. 要退回遊戲隨附的外觀，返回 **Assets**，按試穿旁的迴轉箭頭，再按 **還原並重拍**。要用其他版本，先選版本，再試穿和套用。原有批註及歷史截圖仍在。

![旅人原圖、分層動畫、方向、提燈和時間軸](evidence/character-library.png)

**適用範圍**　所有私人企劃均可製作及匯出角色。實機試穿只在已連接並含有 `sprites/` 的《螢火橋》開放。同一企劃可有多個候選，試玩時旅人和村民各用一個版本。套用只影響這個企劃新開的試玩及擷取，獨立版和其他企劃不受影響。先前已開的遊戲仍沿用舊版本。

## 換上自己的設計

從 **Compare → 製作角色** 帶入當前 A 圖，或在 **Assets → Character sprites → New character** 選擇來源。一般企劃的角色名稱和原稿預設留空。選 **Four-way walk** 製作四向行走，只有一個視角時可選 **Idle animation**。

| 手上的素材 | 使用方式 | 需要留意 |
| --- | --- | --- |
| 《螢火橋》原稿（範例或沿用該原稿的角色） | 直接用[隨附立繪](../../studio-template/public/hotaru-poses.png)。旅人取前三個視角，婆婆取第四格。 | 此立繪預先生成，本機再次製作動畫不會呼叫 AI。 |
| 一張完整的場景概念圖 | **概念取樣**，從參考圖、白板或上載檔案中選圖。拖曳框住全身，放大後逐點沿輪廓點選，亦可按住拖畫。按 **使用立繪**。 | 留下髮尾、鞋底和手持物。可用 **上一步** 和 **重新框選**。若只有一個視角，可先做待機動畫。 |
| 已去背的角色 | **匯入立繪**，用透明或純色背景，人物之間留空。 | 四向行走需要一行三個等寬格，依次向右、正面、背面。待機只需一個全身像。 |
| 描述或參考圖 | **AI 生成原稿** 可試驗本機 Codex 接駁。成功取得 PNG 後先下載或查看，再決定是否生成動畫。 | 會使用現有帳戶額度。支援情況和這次實測的限制見下方。 |

旅人也可在「概念取樣」逐個確認右側、正面及背面，三張可來自不同圖片。取樣只會整理選中的像素，缺少的視角需要另備原稿。匯入角色採用範例的人形比例、行走腿部和提燈動作，左向由右向鏡射。非人形、長裙、單側配件或不同身高可能需要在 Aseprite 逐格修整。換色依據像素色域，請檢查其他紅色和深藍色區域有沒有一同改變。

![在原圖放大婆婆，用輪廓排除牆壁和地面](evidence/character-trace.png)

## 在 Aseprite 手修

Studio 需要本機已有 Aseprite 1.3 或以上才能生成、開啟及同步角色。已保存的動畫、匯出和實機試穿可獨立使用。測試版本為 Windows 1.3.18.7。

- **檢查連接**　按右上角的 Aseprite。若未找到程式，可在 PowerShell 指定已安裝程式的絕對路徑，關閉舊 Studio 服務，再從同一個 PowerShell 啟動。這個設定只在當前終端機生效。以下路徑是例子。
- **開啟副本**　選定版本，按 **在 Aseprite 編輯**。每個版本的工作副本放在[企劃資料夾](guide.zh-Hant.md#選擇和開啟專案資料夾)下的 `aseprite/<版本 ID>/edit.aseprite`。再次開啟相同版本會保留未同步的修改。
- **送回修改**　按 **Ctrl+S** 儲存同一個檔案，返回 Studio 按 **同步修改**。Studio 會另存一版並保留原稿。繼續編輯同一視窗時，留意提示所示的工作副本版本。修改多個版本時，優先同步目前選取的副本。
- **檢查失敗**　維持 64 × 64 RGBA、透明背景、原標籤、原次序和正向播放。每組 8 格，每格 40 至 2000 毫秒，不可留白。同步期間若再儲存，先等修改完成，再按同步。

```powershell
$env:STUDIO_ASEPRITE = 'C:\Program Files\Aseprite\Aseprite.exe'
.\Studio.cmd
```

### 選裝原生選單

**從 Studio 開啟和同步已可使用，毋須額外安裝。** 若想在 Aseprite 內直接由一張立繪建立新文件，按 **Aseprite → 下載 Aseprite 擴充套件**，或取用[已打包的擴充套件](../../studio-template/aseprite/Studio-Characters.aseprite-extension)。在 Aseprite 的 **Edit → Preferences → Extensions → Add Extension** 選取它。可在同一頁停用或移除。

| Aseprite 指令 | 輸入和結果 |
| --- | --- |
| Sprite → `Studio: Animate Traveler (3 views)` | 目前影格是向右、正面、背面的三視圖。產生新文件及 16 組動畫，原立繪保留。 |
| Sprite → `Studio: Animate Keeper (1 view)` | 目前影格是一張全身像。產生新的 8 格待機文件。 |
| File → Export → `Studio: Save Character for Review` | 核對由 Studio 開啟的 `edit.aseprite`，儲存並留下交回標記。返回 Studio 按 **同步修改** 才會建立版本。 |

前兩個指令開出獨立文件，可另存自己的作品。第三個指令只處理有 Studio 連結的工作副本。Aseprite 若詢問檔案存取權，核對路徑和目前操作。一般儲存和同步可直接用 Ctrl+S。

## 帶走原稿和動畫

- **匯出 → 下載完整角色包** 包含所選版本的 `design/poses.png`、`design/<角色>.aseprite`、`sprites/<角色>.png` 和 `sprites/<角色>.json`。亦可逐個下載分層原稿、PNG 或 JSON。
- **匯出備份** 包含企劃、已儲存的角色版本、分層原稿、使用中的圖集和引用圖片。先同步手繪修改。備份不包含工作副本、Aseprite 程式、外部遊戲或連接權限。匯入會建立獨立企劃。
- **獨立遊戲** 使用 `HotaruCrossing-ui.zip`，亦可用原有的 `HotaruCrossing-sprites.zip`。新版另有[Game UI 編輯器](game-ui.zh-Hant.md)。將解壓後的 `HotaruCrossing` 放在 Studio 旁邊，避免重複套一層同名目錄。要在獨立版試用其他版本，先另存遊戲副本，在副本中一起更換同名 PNG 和 JSON，再載入遊戲。保留舊檔可隨時還原。

| 檔名 | 每格 | PNG | 標籤 |
| --- | --- | --- | --- |
| `traveler` | 64 × 64 | 512 × 1024 | `idle`、`walk`、`carry-idle`、`carry-walk` 各依 east、south、west、north 排列 |
| `keeper` | 64 × 64 | 512 × 64 | `idle` |

腳底原點是 (32, 62)。每行 8 格，幀長由 JSON 的 `duration` 決定。遊戲用最近鄰取樣，提燈只在交談後到點亮石燈前出現。[實機提燈過橋](evidence/character-bridge.png) · [舊版和新版實機對照](evidence/character-upgrade.png)

## AI 圖像接駁的限制

在 **AI artwork → Provider** 可沿用[圖片預設](providers.zh-Hant.md)或選擇本次的供應商。Codex Image、Gemini API 和 AGY 會使用相同的角色版面要求。AGY 需在工作資料夾存好 `candidate.png` 再按 **Collect PNG**。成品會先顯示供你檢查，之後才交給 Aseprite。

範例立繪由內置 image_gen 參考《螢火橋》概念圖製作，完整提示在遊戲內的 `design/characters-prompt.md`。之後以本機 Aseprite 產生動作。這些檔案已經隨附。

Studio 的「用 Codex 生成原稿」是另一條實驗中的流程。按下該按鈕才會以現有 Windows Codex 登入啟動獨立會話。輸入包含所填的角色描述、動畫類型的排版要求及最多一張選定圖片。它不會夾帶 Chat 歷史或其他企劃。失敗的會話也可能使用額度。這次獲准的單次實測沒有取得可核實的 PNG，沒有再次送出。可以直接改用概念取樣或匯入立繪。
