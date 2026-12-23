# 從格擋時機到遊戲實測

[開啟本機專案選單](http://127.0.0.1:5173/?projects=1) · **Hotaru · Linked workshop** · 可離線操作

假設第一次試玩時，玩家看見燈亮，但總是來不及格擋。你想多給玩家 40 毫秒，同時維持揮擊的力道和節奏。需要提早亮燈、延遲命中，還是兩者都改？

這個練習保留了「命中固定在 600 ms」的設計決定。Game Bible 記錄數值和理由，Canvas 展示影響範圍，遊戲讓你試按。先做一次改動，再比較兩版手感。

![格擋白板上可見守衛、完美格擋、反擊和提燈素材。](evidence/workshop-system.png)

## 五分鐘試一次

1. 在 **My projects** 選 **Hotaru · Linked workshop**。六張白板會放在一個新企劃。打開 **Guard & counter**，選 **Perfect guard**。按 **Plugins → Lantern Guard**，引擎選 **Three.js**，按 **Play guard test** 試原版。每次啟動都使用當刻已儲存的設計。
2. 按 **Space** 開始。看見菱形提示時再按一次 **Space**，成功格擋後立刻按 **J** 反擊。按 **R** 重設。可先試慢速，再回到正常速度。用 **Save report** 保存原版數值，用 **Capture** 記下畫面。
3. 回到 Studio，關閉插件視窗，選 **Perfect guard → Studio chat → Local planner → Plan**。輸入 `What if I set Window to 200 ms?`。這是試算，企劃不會變。再輸入 `Set Window to 200 ms`，按 **Review message** 查看引用的設計決定，按 **Send plan** 檢查改動。
4. **Approve plan** 後，到 **Attack timing → Edit timeline** 選 **Perfect guard**。開始點由 440 移到 400 ms，長度由 160 增至 200 ms，命中仍在 600 ms。按鍵落在第 400 毫秒有效，正好第 600 毫秒已太遲。連結的規則也一起改了。按 **Undo** 可一次還原整組改動。
5. 保留新數值，再開 **Play guard test**。舊遊戲分頁仍保持舊設定，可以交替試按。在新版設計用 **Check game file** 選舊報告，應看到 `window_ms` 和 `opens_ms` 兩項不同。換成新版遊戲儲存的報告，應有七項相符。

![在批准前先看格擋屬性、規則和時間軸會怎樣變。](evidence/values-guard-plan.png)

[核對時間軸](evidence/values-guard-time.png) · [舊報告與現行設計的差異](evidence/plugins-drift.png) · [繁體中文小視窗](evidence/values-small.png)

**要自己判斷的部分**　第一次進場時，玩家是看見燈才按，還是只盯著下方時間條？同一人試兩種速度，記下太早、成功和太晚各有幾次。若玩家看不見提燈，先改輪廓或背景對比，再試是否仍需要加長窗口。數值相符只能證明遊戲讀到了設定。

## 用同一套工具檢查三個問題

| 白板與輸入 | 原設定 | 改動後要檢查的結果 |
| --- | --- | --- |
| Guard & counter → Perfect guard → Window | 160 ms，從 440 ms 開始 | 改成 200 ms，從 400 ms 開始。反擊時間維持 420 ms |
| Lantern market → Cedar blank → Unit price | 木料每份 12 coins，單件成本 41，賣 55，一件賺 14，一批賺 56 | 木料加到 20，成本變成 65，一件蝕 10，一批蝕 40。檢查會指出兩項低於零 |
| Art direction → Palette & budget → Lantern mesh → Instances | 每盞燈 3,200 個三角形，五盞共 16,000，餘額 2,000 | 六盞共 19,200，超出 18,000 的預算 1,200。這是設計估算，實機仍要量度幀率 |
| Palette & budget → Lantern dusk → Key light | 主光為 `#FFC56B` | 改主光後，Bridge finish 的 Warm rim 會跟隨。重新啟動測試才會看到新色 |

市場範例每盞燈用三份木料和一份價值 5 coins 的樹脂。庫存 14 份木料只夠做四盞，餘下兩份不計收入。試改 **Sale price**，看看怎樣才能保本。市場和三角形預算是設計練習，兩個遊戲只實作守橋對決。

[木料漲價的連鎖影響](evidence/values-market-effects.png) · [配色和三角形預算](evidence/workshop-palette.png)

## 自己做一個連結

選取共用卡，按 **Inspect → Edit properties**，或從 Game Bible 編輯同一個物件。按 **Add property**，填寫名稱，再按旁邊的計算機 **Link or calculate**。依次選擇 A、B 等來源，輸入公式，先看 **Also updates**，核對後才按 **Save changes**。

| 目的 | 來源 | 公式 |
| --- | --- | --- |
| 提早開始格擋 | A 為 Wind-up，B 為 Window | `A - B` |
| 計算實際傷害 | A 為 Strike 的 80 HP，B 為 Armour 的 25% | `A * (1 - B)` 得到 60 HP |
| 只計完整成品 | A 為 In stock，B 為 Per lantern | `floor(A / B)` |
| 沿用另一個色碼或文字 | A 為 Key light 或其他來源 | `A` |

![Opens at 的兩個來源和公式。](evidence/workshop-formula.png)

- 每個公式最多八個來源 A 至 H。可用括號、`+ - * /`、`min`、`max`、`floor`、`ceil`、`round`。加減請用相同單位。百分比在運算時按比例計算。來源改名仍可追蹤。循環引用、除以零、缺少來源或無效時間會阻止儲存。
- 設計上希望達到的範圍可填在 **Expected range**。超出範圍會提示，方便保留一次失敗的經濟試算。**Keep value and unlink** 可保留結果並解除公式。
- 要控制時間軸，選事件後按 **Link event to properties**，將 **Start from** 指向 Opens at，**Duration from** 指向 Window。來源須以 ms 或 s 表示並可換算成整數毫秒。選 **Manual timing** 可保留最後數值。
- 在 **Rules → Link rule values** 選擇觸發條件或回應。把 A 指向 Window，在句子內寫 `在命中前最後 {A} 按下格擋`。之後只需修改 Window。已連結的規則用 **Edit linked rule** 管理。
- 研究筆記往往要保留當時的數字。開啟專案檢查，查看 [First playtest note 裏的 160 ms](evidence/values-review.png)。若那是歷史紀錄，選 **Keep wording**。系統只對有關聯且含原值的文字提出提醒，沒有逐段理解全部文件。

## 讓助理記住原因

選定一張卡後，在 **Chat** 輸入 `What do you remember?`。在這個範例，可以看到保持命中時刻、控制材料成本和保留燈光訊號的決定。再試 `Explain Opens at` 查看來源，或在 **Perfect guard** 上用 `Calculate Double = [Window] * 2` 提議增加一個計算欄位。Local planner 支援這類固定句式。複雜的自由描述仍需選擇合適的模型。

1. 在一則已回答的對話按 **Save as decision**，自行修改標題、理由和關聯，勾選 **Use in project memory** 再儲存。也可在決定紀錄管理版本。
2. **Review message** 可以檢查本次帶入的內容，取消 **Use project memory** 就只對這一則停用。會按選取、依賴和提及的設計，最多取六項相關決定。只交出選取文字或獨立工作稿時不會自動加入這些記憶。
3. 關聯段落、規則或場景的設計內容變更時，檢查 **Review source**，重新核對和儲存決定後才再使用。已停用、缺少來源或已隱藏的決定會排除。**Human only** 亦會保護依賴私人來源的計算結果。已送出的訊息、手動抄到另一處的文字和完整備份仍需自行管理。

[專案記憶與來源](evidence/values-memory.png) · [專案可使用的工具](evidence/plugins-tools.png)

## 把設計交給遊戲

**Plugins → Lantern Guard** 已配對七個欄位，分別是蓄力時間、格擋長度、開始點、反擊時間、傷害、主光和陰影。選定引擎後，**Download values** 可取得純資料，**Engine files → Game values** 可預覽寫入指定遊戲資料夾的檔案。也可直接下載獨立測試專案。

| 工具 | 啟動方式 | 把結果帶回 Studio |
| --- | --- | --- |
| Three.js test | 解壓後開啟 `Play.cmd` 或在目錄執行 `node serve.mjs --open`，需要 Node.js 22 或更新版 | **Save report** 儲存報告，**Capture** 儲存圖片。可切換練習速度和音效 |
| Godot test | 用 Godot 4.7 開啟 `project.godot`，執行主場景。按 S 調速，M 減少鏡頭移動 | 按 P 輸出報告，C 儲存畫面。在 Project 選單開啟使用者資料夾 |

![Three.js 獨立練習的成功反擊。](evidence/guard-three-win.png)

[Godot 原生畫面](evidence/guard-godot-500.png) · [參考圖與遊戲截圖的對照](evidence/plugins-compare.png)

- 回到同一企劃選對引擎，按 **Check game file → Save check** 保存最近一次核對。遊戲讀取後的報告、匯出的資料檔、原始碼中的簡單常數會分開標示。選擇原始碼時，瀏覽器只保留檔名和匹配欄位。沒有找到的常數仍是未核對。遊戲改動後須重新匯入報告。
- **Compare capture** 第一次可用現行美術參考圖作 A，選取的截圖作 B。在比較頁圈選問題、寫下編號意見，再讓助理檢查。再次匯入會保留舊版。手動圖片的來源不等同自動擷取。
- **匯入備份會建立新的專案識別碼。** 舊遊戲的報告只適用於原企劃。請在新副本重新下載測試專案，執行後再帶回它的報告。這可以避免兩個外觀相似的副本互相覆蓋驗收結果。

## 把方法用在自己的企劃

在 **Plugins → Install from JSON** 選取 `merchant.studio-plugin.json`，檢查欄位後安裝。新插件預設關閉。把 **Sale price** 配對到 Lantern stall 的 Sale price，**Material cost** 配對到 Craft lantern 的 Unit cost，**Batch size** 配對到同名屬性。然後勾選 **Enabled**。匯出的起始數值應為 55、41、4。這樣可以先實作遊戲讀取資料，再從遊戲輸出實際使用的值核對。

Godot 的編輯器插件可在 **Project → Tools → Studio · Import game values…** 預覽並套用到選中節點上名稱、型別相符的匯出屬性。可用編輯器 Undo 還原。範例預設啟動時讀取 JSON，若要試 Inspector 數值，先在根節點取消 **Read Json At Start**。

Unity、Unreal 和自訂引擎可交換數值及檢查報告，遊戲端需自行讀取。Studio 的 JSON 插件只定義欄位，不執行第三方程式或指定遊戲路徑。**Built-in tools** 可為本企劃分別停用 Codex、Gemini、AGY、Blender 或 Aseprite。開啟權限不會啟動工作或登入帳戶。
