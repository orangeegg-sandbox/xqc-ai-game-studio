# 世界編輯器與企劃分析

[開啟本機 Studio](http://127.0.0.1:5173/?projects=1) · [操作指南](guide.zh-Hant.md) · [跨分頁對話及引擎交接](project-agent.zh-Hant.md) · [實測紀錄](progress.md)

在 **Canvas → Project tools** 內，**Flow** 顯示故事次序，**World Editor** 顯示房間、障礙和玩家位置，兩邊共用場景、道具及出口。在頂欄按 **Project Intelligence** 可以檢查這份設計能否走通，亦可在刪改一項機制之前，先追查哪些工作會受影響。按 **Ctrl+K** 也可直接搜尋這兩個工具、房間物件和設計決定。

![六個房間由左至右分成兩路，經過同一個鳥居，通往兩個不同結局。](evidence/cx-world-new.png)

新導覽及沒有故事的企劃見[共用設計物件和七種白板](canvas.zh-Hant.md)。部分示範圖保留先前的導覽，原本的網址會自動開啟對應工具。

## 五分鐘試走兩個結局

在專案選單開啟已儲存的 **Hotaru · Lantern paths**。也可以點選標示 **World Editor · Six rooms and two endings · New copy** 的範例，每次都建立一份只用圖示的獨立企劃。含概念圖和三個 Blender 模型的版本可從 `HotaruLanternPaths.zip` 解壓後，用 **Import backup** 匯入 `Hotaru-Lantern-Paths.studio.json`。

1. 選 **Canvas → World Editor → Play world**。按格子移動，或用 WASD、方向鍵。點右側的角色、目標或出口可自動沿可行走的地面靠近。到達後按 **E** 或下方的互動按鈕。橙點代表必須完成的互動。
2. 在 **Teahouse** 找 **Lantern keeper**。先嘗試直接離開，確認兩條路都需要與提燈人交談。再按 **Cross the bridge** 到朱橋。到達時取得 **Flame**，完成 **Light the lantern**，沿石階進入 **Shrine gate**。
3. 讀取 **Read both inscriptions**。先試 **Ring the bell**，確認缺少鈴鐺時不能通過。改選 **Offer the flame**，在 **Sanctuary** 閱讀信件，抵達第一個結局。
4. 按 **Backspace** 逐幕退回茶屋，背包會撤回朱橋取得的火焰。選 **Follow the bells**，在 **Bamboo path** 完成與守護者的遭遇。這次帶着 **Bell** 抵達鳥居，讀碑文、敲鈴，到 **Marsh lights** 呼喚螢火蟲。
5. **R** 從本次試走的起點重來。**Stop test** 或 **Esc** 返回目前房間。試走不會寫入玩家進度。**Test room** 只從該房間開始，沒有先前房間的道具。要檢查道具門檻，請從 **Play world** 開始。

![在茶屋試走時，右邊顯示必要互動、兩個出口、現有物品及已走路線。](evidence/lantern-walk.png)

## 從一句構思畫出全貌

在 **New project** 建立空白企劃。選 **World Editor → Sketch routes**，把核心構思寫進 **Game concept**。在 **One route per line** 每行輸入一條路線。用 `>` 或 `→` 分隔房間，用 `|` 寫玩家要做的事。

```text
茶屋 | 找提燈人接火 > 朱橋 | 點亮石燈 > 鳥居 | 讀兩塊碑文 > 神殿 | 拆信
茶屋 > 竹林 | 聽鈴聲找守護者 > 鳥居 > 濕地 | 呼喚螢火蟲
```

預覽應有六個房間和六條路線。「茶屋」和「鳥居」都只建立一次。確認後按 **Create world**，可在 Canvas 查看卡片和箭嘴，在 Game Bible 補充玩家感受、結果及驗收要求。一次大綱支援 2 至 36 個房間及最多 72 條連線。已有場景的企劃可用 **New room** 繼續。

也可以用 **Chat → Local planner → Plan** 傳送上述兩行，另起一行寫遊戲構思。先檢查改動清單，按 **Try proposed rooms** 可試走尚未批准的地圖。**Approve plan** 才會把整組變更儲存，**Undo this change** 會先核對後續修改。這個流程不用雲端額度。

### 編輯地圖

- **World map**　拖曳房間改變空間位置。故事圖的卡片位置保持獨立。拖動空白處平移，滾輪縮放。**Fit All** 顯示全圖，右下角的 **Focus room** 聚焦選中房間。
- **Connect rooms**　先選起點，再點目的地。可在 **Edit routes** 修改選項、所需道具和 **Allow return**。兩幕已有同一張白板上的分鏡卡片時，Studio 會同步新路線的箭嘴。改名或刪除路線只影響受管理的箭嘴，手動畫的連線會保留。
- **New room**　可插在目前房間前後、增加分支，或暫時選 **No link**。接在結局後會把結局移到新房間。多條出路的交匯處請選擇分支或自行指定連線。
- **Room**　按兩下房間進入方格編輯。左上角是 `0, 0`，向右是 X，向下是 Y。點工具再點地板放置物件。拖曳或按方向鍵移動，也可以輸入精確座標。**Room contents** 可選取被遮住的物件、出生點及出口。
- **舊企劃**　未設計房間的場景會先顯示建議佈局。檢視不會改動原企劃。編輯後佈局會隨企劃儲存。房間範圍為 6 至 64 格寬、5 至 48 格高，每間最多 128 個物件。縮小房間前，先將超出新邊界的物件移入範圍。

![選中 Vermilion gate 後，右側屬性顯示座標、來源素材、交接及影響範圍。](evidence/lantern-shrine.png)

| 物件 | 怎樣用 |
| --- | --- |
| Player spawn 和 Exit | 出生點是本房的進入位置。每個出口對應一條實際故事路線。可移動出口，給它名稱並設定門檻。 |
| Character、Encounter、Objective | 可寫互動內容，連到現有規則和素材。勾選 **Required before leaving** 後，需完成互動才能離開或結束。遭遇在試走中以一次互動表示。 |
| Prop | 放置場景參考，例如燈籠或供桌。可顯示選定圖片或 GLB 縮圖。 |
| Wall | 設定長寬，阻止角色穿過。紅色範圍表示從起點走不到的地面。 |
| Camera | 設定構圖範圍，按 [Preview frame](evidence/world-camera.png) 檢視框內的俯視佈局。實機鏡頭和景深留待引擎內確認。 |

## 用企劃分析檢查設計

### 找出有問題的路線

**Checks** 按阻礙、待核對事項和建議分類。每項可跳到來源或建立追蹤任務。**Export findings** 只整理目前篩選到的結果。右側列出到達結局的最短房間次序。這是按房間轉移次數計算，不代表玩家所花時間。

![六間房間都可到達，但回聲規則還未連到任何房間。](evidence/lantern-checks.png)

同一個鳥居，帶火焰來和帶鈴鐺來會分開檢查。這個範例有六間房、七個到訪狀態。**Granted on arrival** 在進房時加入物品。名稱去除頭尾空白後必須一致。道具不消耗。檢查會考慮返回路線、互動、牆及能否抵達任一結局。死路會列出重現路線，方便自己試走。最多檢查 12,000 個到訪狀態或 60,000 次轉移，超出時會標示未完成，避免把未檢查的房間誤報為無法到達。

### 判斷一條機制值不值得保留

範例刻意留下 **The player listens for echoes** 這個尚未安排的機制。開啟 **Mechanic has no scene → Open linked item**，查看 **Impact**。

1. **Depends on** 顯示這一項需要甚麼。**Affected items** 顯示修改它時應該檢查甚麼。勾選 **Include indirect links** 可追查中間經過的項目。
2. 如果回聲是竹林才用到的線索，按 **Add dependency → Is used by**，選 **Canvas · Flow · Bamboo path**，填入原因，再按 **Save link**。檢查中的未使用建議會消失。這條連結表示設計上有用途，實際行為仍要在遊戲內測試。
3. 如果無法解釋它會如何改變玩家的選擇，先按 **Export impact** 檢查相關工作，再決定是否刪減。相鄰房間和同板卡片不會全部被視為依賴。

![從鳥居規則追溯到互動、正式決定、任務、場景及分鏡。](evidence/lantern-impact.png)

### 保留設計決定與理由

在 Game Bible 的段落旁按 **Record decision**，或從房間屬性及 **Design decisions** 開始。選擇適用的房間和依據，記下原因。**Record only** 只存決定，**Exclude** 限制使用指定規則或關鍵字，**Require** 檢查至少有一處符合。全企劃的必要條件只須在其中一幕出現。

可以在 **Shrine gate** 放一件名為 `Scanner` 的擺設，然後打開 **Checks**。關鍵字符合會請你檢視上下文。若明確排除的規則已直接連到房間或物件，就會列為衝突。用 **Revise** 調整原因或適用範圍。**Retire decision** 停用檢查，**Restore as new revision** 可把舊決定另存為新版本。

檢查器也能從短句提出建議，例如「神殿內不可使用科技」和 `The player cannot use technology inside the temple.`。它需要明確的房間名稱或分鏡關聯。科技類別會提示檢查 hacking 或入侵，結果由你判斷。範圍不清時可自行指定。這些是本機文字規則，沒有全面的自然語言推理。每項決定會保存連結段落起首最多 1,200 個字元，所記錄的內容有變化時會提醒你重新核對。每項最多 100 個版本。

### 檢查時間預算

在 **Scope** 輸入可用工時及項目估時。範例已填 16 小時，預算為 18 小時。改為 12 小時會看到[超出四小時](evidence/paths-scope.png)。未估時的項目會另列。房間和任務各自相加，同一份工作只輸入一次。這些工時由設計者填寫，範例數字只用來試驗取捨。

## 在 Chat 操作

選 **Local planner**，可試以下指令。試改位置時建議先用 **Plan**，在[套用前試走](evidence/world-preflight.png)。位置從 0 開始，物件必須放在房間內。

| 指令 | 操作 |
| --- | --- |
| `Check project` 或「檢查企劃」 | 唯讀地列出可到達的房間、工時和最多十個檢查結果。 |
| `What depends on this?` 或「哪些項目依賴這個？」 | 從目前選取的規則、素材、房間或物件追查影響。查看 Impact 可展開完整清單。 |
| `Place an encounter “Forest guardian” at 8, 5` | 在已選房間建立一個遭遇。按 **Try proposed rooms** 核對動線。 |
| `Move this to 11, 6` | 在房間選取已放置的物件後移動它。 |
| `Add a room “Inner garden” before “Sanctuary”.` | 插入房間、更新路線及連回分鏡、設計段落和跟進工作。 |

**Auto** 直接套用通過驗證且可復原的企劃操作。移除受審批保護。檢查命令維持唯讀。使用 Codex 時需連線並按送出，會使用該帳戶的服務。這次新增流程的驗收使用本機規劃器和離線替身。

## 交給開發者

- **World brief** 先選取世界內的場景、分鏡、物件、使用的規則、有效決定及素材。輸出列出房間尺寸、座標、出口、需求和已選素材的引擎相對位置。可取消勾選、刪去個別節錄、修改驗收條件，然後複製或下載 Markdown。只想交出一個物件時，先選取它並用右側的 **Export brief**。
- **Assets → Engine files** 選取 **Story and routes** 和 **Room layouts and placements**，再核對遊戲素材。只有勾選佈局才會將空間資料加進 `studio-game-1` 清單。它包含物件類型、位置、範圍、必要互動、選定素材及出口位置。內部備註及決定歷史留在 Studio。
- **Export backup** 保留整份企劃和引用媒體，用於搬移和還原。交接包內的 `Godot-files.zip` 是素材及資料清單，沒有引擎程式。要試走方格中的碰撞及互動，請在 Studio 按 **Play world**。獨立 [Three.js、Godot 及 Unity 故事預覽](project-agent.zh-Hant.md)仍然按故事路線運作。
