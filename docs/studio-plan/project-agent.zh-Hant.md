# 由一句要求到可試走的場景

[操作指南](guide.zh-Hant.md) · [世界編輯器和企劃分析](world.zh-Hant.md) · [開啟本機專案選單](http://127.0.0.1:5173/?projects=1) · [驗收紀錄](progress.md)

在 **Hotaru · Temple study**，從茶屋接火，經朱橋點燈，在鳥居許願，再走進神殿。先試走一次，看看故事是否連貫。再改一個決定，觀察它對分鏡、設計文件、素材和任務的影響。這個獨立企劃可離線使用。原版《螢火橋》的移動、對話、鏡頭和程式碼保持原樣。

![從茶屋走到供桌的四幕。第二至第四幕顯示選定模型的本機縮圖。](evidence/cx-flow-new.png)

若要保留助理建議的理由，在已回答的訊息按 **Save as decision**，核對來源後勾選 **Use in project memory**。以後在 **Review message** 可檢查或暫停本次引用。參閱[試算改動、記住決定及核對遊戲](linked-workshop.zh-Hant.md)。

## 先選一個起點

- **已有神殿範例**　在專案選單打開 **Hotaru · Temple study**。也可以解壓 `HotaruTempleStudy.zip`，從 **Import backup** 選 `Hotaru-Temple.studio.json`，建立可修改的新副本。右上角 **Preview → Play story preview** 在獨立視窗試走。按 **1** 選第一個出口，**Backspace** 回退，**R** 重來。直接開啟 `three/Play.cmd` 也能獨立執行，需已安裝 Node.js。
- **想由三幕開始**　在原版《螢火橋》的企劃先匯出備份，再匯入為新副本。這樣可以重做下方例子，原本的三幕和實機連接仍然保留在舊企劃。
- **想先發展一個構思**　在 [Willowbank Village](willowbank.zh-Hant.md) 選取有草圖的卡片，按 **Ask agent**。用 **Local planner** 試 `展開這個構思`，或改用支援圖片的 Codex 查看勾選的草圖。留言和狀態可以連同企劃修改一起預覽、批准及還原。
- **想用自己的遊戲**　選 **New project**，在 Game Bible 寫下玩家目標和一條可驗收的要求。到 Canvas → Project tools → Flow 建立第一幕，設定起點。未選定引擎也可以繼續規劃。

## 先決定助理可以看甚麼

**Human only** 的來源會在整理企劃、已選內容、摘要、圖片和工作稿前排除。選到私人項目時，可清除選取，或透過[企劃權限](providers.zh-Hant.md#跨分頁閱讀和編輯企劃)只使用共用資料。**Smart** 可在視覺問題中加入指定的美術指引。**Selection only** 不另加專案美術指引。開啟 **Review message** 可以核對實際內容。見[提燈守衛的前後比較](lantern-guard.zh-Hant.md)。

## 在 Chat 加一幕

Chat 的調節圖示可開啟[服務供應商](providers.zh-Hant.md)。先選模型及推理強度，再核對目前的段落或白板。以下例子也可全程使用離線規劃器。

1. 在 Canvas 開啟要使用的白板，或在 Canvas → Project tools → Flow 點選相鄰場景。開啟 **Chat**，先選 **Local planner → Plan**。本機規劃器用固定規則辨認常見指令，毋須登入或使用額度。
2. 按現有企劃選一句。只有三幕時可輸入「在玩家走進神殿後加入一個新場景。」已有神殿時可輸入 `Add a scene “Temple garden” before “Inside the temple”.`，或 `在「Inside the temple」前新增「內庭」場景`。用引號分清新名稱和已有場景。
3. 在 **Project changes** 展開各分頁。留意原本哪一幕是結局，路線需要甚麼道具。插在結局前會保留結局。接在結局後會把原結局改為故事節點，把新一幕設成結局。遇到多條出口，先選定分支或單一路線。
4. 在可試走的計劃按 **Rehearse before approval**。開啟的是臨時故事預覽，關閉後仍可 **Revise plan** 或 **Cancel plan**。按 **Approve plan** 才一次過儲存。展開已完成的項目，按 **Open linked item** 跳到對應分頁。
5. 想撤回整組改動，回到這則對話按 **Undo this change → Confirm restore**。如果受影響的一組資料已有新修改，Studio 會保留較新的工作並停止還原。先匯出備份可保留兩個方案。

![在本機規劃器中按分頁審閱改動，批准前可先試走。](evidence/project-planner.png)

| 分頁 | 三幕範例加上神殿後的變化 |
| --- | --- |
| Canvas · Flow | 在「鳥居許願」後接上新節點，移動結局，保留早前的路線和條件。 |
| Game Bible | 新增記錄前後關係、玩家行動、感受和結果的段落。 |
| Canvas | 補上需要的卡片和箭嘴，把白板連到新段落。[查看白板](evidence/temple-studio-canvas.png) |
| Assets | 建立連到該幕和段落的環境圖需求。此時還沒有生成圖片或選定遊戲檔。 |
| Tasks | 建立連回新一幕的試玩任務，寫明由起點到達該幕並檢查出口或結局。 |

**Game Bible 保存決定，Canvas 展示關係。** [共用物件](canvas.zh-Hant.md)的名稱、屬性和素材由同一份設計段落提供。舊分鏡中已連結且相同的名稱或簡單行動會跟隨更新。各張白板的批註和原本獨立編寫的設計說明則各自保留。

### 如何讓 Agent 知道你指哪一處

Game Bible 的企劃範圍會附上可見的文件、段落所屬文件及次序。助理可以建立文件、搬移原有段落、加入文件連結和標籤。見[將總覽拆成多份文件](project-files.zh-Hant.md#將總覽拆成多份文件)和[外部編程助理的 Markdown 格式](project-files.zh-Hant.md#讓另一個助理建立文件)。

- Chat 頂部顯示目前選取的場景、卡片、段落、圖層或素材。切換工作區會保留各選取項目的未送出草稿。按 **Project context** 或 **…** 可檢視摘要，展開 **Exact context** 可核對實際的企劃節錄。
- **Smart** 會按要求和選取位置判斷是否加入企劃內容。要跨分頁，可在 **Project access** 選 **Read project** 或 **Edit project**。只想討論眼前選取項目，可選 **Selection only**。已附的比較圖、批註和明確引用的問答另行顯示。想只傳一段文字可用下方的 **Export brief**。
- 企劃內容按選取位置、名稱及相連項目排序。Smart 最多提供 48 個項目，明確開放企劃權限後最多 112 個。實際數量也受訊息大小限制，長文會節錄。可在訊息寫明白板、文件或素材的名稱。**Local planner** 能按指定句式[整理白板筆記](providers.zh-Hant.md#跨分頁閱讀和編輯企劃)和操作素材。更自由的討論、修改或組合操作可交給已連接的模型。
- 當回答指出找不到神殿入口，按 **Choose scene connection**，選 **Connect to**、新名稱及連接方式，再按 **Preview locally**。這一步由本機建立新的 Plan，不會再要求模型推斷。真實 Codex 測試中，原版只有「鳥居許願」，模型先要求確認入口，沒有改動企劃。
- **Auto** 直接執行通過檢查的企劃操作。移除項目仍需批准，已有連結或媒體的項目會受保護。素材生成、寫入遊戲資料夾和套用遊戲內草稿各有自己的操作。Chat 不會因為提到 Unity、Blender 或生成圖便自動啟動它們。

## 只交出戰鬥系統的一部分

在 Game Bible 選取「格擋消耗 15 點體力」，按頂欄 **Export brief**。下圖中原文還有一句私人備註，右方輸出只保留了選取的一句。

![只選取格擋消耗，加入 Godot 的實作及驗收要求。](evidence/implementation-brief.png)

1. **Purpose** 選 **Implementation**。只需原文時選 **Selected text**。另有 **Image generation**、**3D model** 和 **Design review**。
2. **Instructions** 可寫「在 Godot 實作格擋。保留既有移動和受傷邏輯」。**Acceptance criteria** 可寫「14 點時不能格擋，15 點時能格擋一次並扣到 0。兩種情況都要有測試」。
3. 在 **Sources** 搜尋並勾選相關規則，點文件圖示可只改輸出節錄。**Include linked sources** 會加入相連項目，加入後請核對 **Output**。兩端場景都已選取，實作稿才會列出相連路線和道具門檻。選取有匯出版本的素材並包含引擎時，會列出相對遊戲路徑。
4. 直接修改 **Output**，再選 **Copy prompt** 或 **.md**。在另一個有遊戲程式存取權的 Agent 貼上，按該專案的規則實作和測試。範例包的 `Implementation.md` 展示供桌的 Godot 交接稿。
5. **To chat** 會把最多 5,000 字元放進 Studio 的輸入框，等待你按送出。保留 **Brief only** 時只帶這份文字，不會連同當前分頁、圖片或歷史問答一起送出。它可用來討論交接稿。要套用跨分頁改動，先結束 **Brief only**，回到企劃模式。

## 從素材要求到候選版本

在 **Assets → Asset library → New asset** 建立圖片、精靈、3D 模型或音訊。填寫 **Design brief**，展開 **Linked to** 選取場景和 Game Bible 段落。可先按 **Add reference** 加一張參考圖，稍後再決定使用哪個工具。

![供桌的本機 GLB 預覽、來源、選定版本及 Godot 的相對檔名。](evidence/temple-library.png)

| 想使用的工具 | 操作和返回方式 |
| --- | --- |
| 線上對話或其他生成服務 | **Prompt & handoff → Copy or use web chat**。修改描述，按 **Copy prompt** 或 **Handoff ZIP**。ZIP 有 `BRIEF.md`、`asset.json` 和勾選的 `reference.png`。自行選擇交給哪個網站或工具，取回檔案後按 **Import result**。 |
| AGY 和 Gemini / Nano Banana | 圖片或精靈選 **AGY → Open in AGY**。Windows 版會在獨立工作資料夾以 Plan 模式開啟已安裝的 AGY。由你在該工具選擇可用模型並確認生成，把結果存成 `candidate.png`，回到同一個 Studio 分頁按 **Collect PNG**。 |
| Gemini API | Studio 主機啟動前提供 `STUDIO_GEMINI_API_KEY`，可用 `STUDIO_GEMINI_IMAGE_MODEL` 選擇支援的圖片模型，預設為 `gemini-2.5-flash-image`。**Generate with Gemini** 會送出提示和最多一張已勾選的參考圖。金鑰只留在主機環境。 |
| Codex | 選 **Codex → Generate with Codex**，使用已安裝和登入的本機 CLI。圖像服務和帳戶狀態會影響能否取回圖片，失敗時可改用手動交接。 |
| Blender | 選 **3D model → Build in Blender**，挑選石燈、鳥居、寶箱或供桌，設定配色和高度，按 **Create GLB locally**。也可以直接 **Import GLB**。編修時按 **Edit in Blender**，在 3D 視窗按 N，打開 **Studio → Export candidate to Studio**，回來按 **Collect GLB**。找不到 Blender 時可在主機設定 `STUDIO_BLENDER` 為執行檔的絕對路徑。 |
| Aseprite | 在 **Assets → Character sprites** 選用素材庫圖片或角色原稿，再按 **Edit in Aseprite**，儲存後用 **Sync changes** 取回新版本。見[分層動畫步驟](characters.zh-Hant.md)。 |

匯入或收取候選後，可以切換版本、核對 **Saved prompt**，在 **Source and licence** 記下來源和授權。**Select for export** 指定可交付的版本。再試另一張圖或另一個模型時，已選定的版本不會自動改變。**Use in storyboard** 可把選中的圖片固定在相連的場景和分鏡。未固定圖片時，故事圖可顯示已選定的素材縮圖。

每項素材最多保留 48 個版本。模型需為獨立的靜態 GLB 2.0，使用三角網格，貼圖以 PNG 或 JPEG 內嵌，每個檔案最多 16 MB、35 萬個三角形。音效在 Studio 內使用最長 20 秒的單聲道 WAV。每個企劃引用的媒體合計上限為 256 MiB。原始工作檔請另存。雲端生成會使用所選供應商的帳戶和額度，沒有自動重試。

## 把選定版本交給遊戲

若希望同時提供房間資料，先在 [World Editor](world.zh-Hant.md) 設定位置，再於 **Engine files** 同時選 **Story and routes** 和 **Room layouts and placements**。只選故事時，清單沿用原來格式。獨立故事預覽使用路線和道具，方格碰撞和必要互動由 Studio 的 **Play world** 驗證。

**Assets → Engine files** 會把素材的設計記錄和實際檔案分開。Studio 保存文字、參考圖、候選、來源及相連場景。遊戲資料夾只取得本次勾選的內容和 `studio-game-1` 清單。普通檔案匯出不含專案的對話、提示歷史、原稿、編輯器腳本或未選定版本。

| 目標 | 模型預設位置 | 可用操作 |
| --- | --- | --- |
| Three.js | `public/assets/Models/*.glb` | 下載資料，或取得可獨立開啟的網頁試走專案。 |
| Godot | `assets/Models/*.glb` | 獨立專案用 Godot 4.7 開啟 `project.godot`，按 F5。 |
| Unity | `Assets/Models/*.fbx` | 由 Blender 轉檔。獨立 Unity 6 專案選取 `Assets/Story` 內的清單，執行 **Studio → Preview selected story**，再按 Play。 |
| Unreal Engine | `Content/SourceAssets/Models/*.fbx` | 由 Blender 轉檔。**Unreal import kit** 包含可選的 `import_studio.py`。通過普通 Python 離線檢查後，可在 Unreal Editor 核對匯入目的地。原生匯入尚未實測。 |
| Custom | `assets/Models/*.glb` | 依清單讀取路徑、版本、來源、檔案雜湊、相連場景和出口條件。自行接入遊戲的載入器。 |

### 已有遊戲專案

若目的是[檢查現有遊戲](../engine-bridge.zh-Hant.md)、拍攝實機、對比數值或[從 Game Bible 修改程式](../game-code.md#從遊戲聖經實作需求)，請在專案連接選單開啟現有遊戲。下面的 **Engine files** 用於交付素材和資料。

1. 在 [Engine files](evidence/temple-zh-engine.png) 選引擎。可修改每類檔案的相對目錄，例如 `Assets/Art/Props`。選取故事、素材和需要的角色版本。可另選 Game UI 草稿和混音。按 **Prepare files** 查看每個檔名及大小。
2. **Download ZIP** 適合先在副本檢查。支援資料夾選取的瀏覽器也可按 **Choose game folder**，選含有 `ProjectSettings`、`project.godot` 或 `.uproject` 等標記的遊戲根目錄。[查看 Unity 的寫入預覽](evidence/engine-preview.png)
3. **New** 是新增，**Update** 是更新由同一企劃交付並且未被另改的檔案，**Up to date** 會略過。出現 **Conflict** 時先保留遊戲內的修改，再按 **Check files**。核對清單後按 **Install files → Confirm install**。
4. 若要復原，在同一次工作期間按 **Undo last install → Confirm restore**。這會還原上一次寫入前的內容，移除由這次建立而且未再改動的檔案。刷新頁面或離開企劃前要先完成復原。已由 Unity 等工具建立的中繼資料仍由引擎管理。移除勾選也不會刪除上次交付的遊戲檔。

### 只有企劃，想先驗證玩法順序

**Play story preview** 一律用本機 Three.js 試走。**Standalone story preview** 按引擎另外產生一份可讀取資料的範例專案，使用該範例的標準資料夾。請解壓到獨立目錄。這些快照用來檢查故事順序、分支、道具門檻和素材外觀。戰鬥行為、角色控制、鏡頭調度及現有遊戲場景仍需透過各自的程式實作。更新 Studio 後要重新匯出快照。

![按路線走進第四幕後，試走器載入已選定的供桌模型，左下保留早前取得的兩件物品。](evidence/project-player-3.png)

## 重建範例

在已安裝相依套件的 `studio-template`，使用已核對的相鄰 `HotaruCrossing` 和本機 Blender 執行以下命令。輸出位置需為新名稱。命令會建立一個資料夾和同名 ZIP，不會連接現存企劃或調用雲端服務。

```sh
npm run pack:temple -- ../../MyTempleStudy
```

[範例檔案清單與來源](../../studio-template/engines/temple-study.md) · [引擎及插件設計](integrations.zh-Hant.md) · [測試範圍及已知限制](progress.md)
