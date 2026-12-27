# 用《螢火橋》試做動作、聲音與驗收任務

[操作指南](guide.zh-Hant.md) · [從概念圖改介面](game-ui.zh-Hant.md) · [角色與 Aseprite](characters.zh-Hant.md) · [驗收紀錄](progress.md)

從 **Studio ▾ → Hotaru Crossing** 開啟本機企劃。完整範例是獨立提供的 `HotaruCrossing-creative.zip`。解壓後，遊戲資料夾 `HotaruCrossing` 和 `xqc-ai-game-studio` 放在同一層。Studio 介面預設英文，可在右上角的齒輪切換繁體中文。

## 自己的遊戲如何開始

一般企劃可直接在 [Animations 和 Sounds 製作自訂動畫與事件](clips-and-cues.md#精靈動畫與事件混音器)。用精靈圖集設定時間，把指定幀連到聲音和遊戲介面的控制項，再匯出附有試播範例的 ZIP。

在[空白企劃](guide.zh-Hant.md#從空白企劃開始)，從 **Assets → Character sprites** 加入自己的角色後即可編輯動畫時間。**Tasks → New task** 可直接開單。**Sounds → New sound** 可建立音訊素材，先記用途，稍後用 **Import Audio** 匯入錄音，或按 **Sounds Lab → Preview → Save audio candidate** 儲存本機合成的 WAV。回到 **Assets** 可選擇要交付的版本。這些操作不需要已連接的遊戲。

## 先在《螢火橋》試三件事

| 想判斷甚麼 | 在 Studio 做甚麼 | 如何驗收 |
| --- | --- | --- |
| 茶屋的任務提示是否搶鏡 | Game UI 選 At the teahouse，對照參考圖和草稿 | 在 1024 × 576 讀完任務，再找出燈婆婆。分開標記字太小、位置不對或遮住人物。 |
| 提燈的腳步是否拖沓 | Animations 選旅人、South、Carry · Walk | Shift 選第 3 至 5 格，先試 225 ms，再按 Compare timing 跟原版比較。這是刻意誇大的差異。 |
| 點燈時能否聽見回饋 | Sounds 選 Lantern ignition，試聽兩個版本 | 在 Test mix 按 M、E，聽點燈聲會否被流水和配樂蓋過，再決定是否套用。 |

## 在遊戲場景檢查動畫

![旅人的八格提燈步行時間軸](evidence/creative-timing.png)

1. **Animations** 共用 **Assets** 的角色和版本。首次開啟如未建立角色，可按 **Load game sprites** 匯入遊戲隨附的旅人和燈婆婆。現有角色保留。這個操作會檢查原稿、PNG 和時間表是否屬於已核對的同一套素材。自製角色可在 **Assets** 建立。
2. 旅人有四個方向，每個方向各有待機、步行、提燈待機及提燈步行。燈婆婆有一段待機。每段八格。上方的 0.25×、0.5×、1×、2× 只影響預覽速度。**Onion skin** 會淡淡顯示前一格。
3. 點選一格暫停，或按 Shift 選一段。可用方向鍵移動。下方數字是該格停留的毫秒數，範圍為 40 至 2000。**Set all 8** 會把目前的數值套用到整段。**Reset clip** 只還原這段。**Compare timing** 用同一個時鐘並排播放原版及草稿。
4. **In scene** 使用遊戲中的圖集、鏡頭和角色位置。選提燈動作會顯示朱橋，按 **Close-up** 可近看。拖時間軸不會改變試玩進度。這裏以原地動作檢查姿勢和節奏。實際走路的位移及腳滑仍須用 **Play** 檢查。
5. 時序草稿會隨企劃儲存。**Save as new version** 建立新版本，保留舊版、分層原稿、圖集和腳底定位。**ZIP** 包含遊戲使用的 PNG、JSON 和新的 Aseprite 原稿。要重畫動作，可用 **Open in Assets → Edit in Aseprite**，儲存後按 **Sync changes**。
6. **Apply & compare** 用所選版本重拍，成功後才換掉目前裝備。要還原，選擇舊版本再套用，或在 Assets 恢復遊戲原來的角色。

![同一個提燈動作在朱橋上的近鏡](evidence/creative-scene.png)

## 試聽與匯出

![七個與遊戲事件連結的聲音](evidence/creative-sounds.png)

- **Audition** 可試聽單一事件。選 **Play over music** 可檢查配樂下的音效。波形由當前音訊算出，每張卡獨立顯示波形大小，不能直接拿波形高度比較不同卡的響度。
- **Master** 控制整份混音，喇叭圖示只暫停聽到的預覽。單一事件可調音源、音量、音高、節奏和延遲。音高使用半音，延遲以毫秒計。配樂和河水循環播放，腳步隨行走距離觸發，其他事件由對話、點燈、許願及繼續操作觸發。
- **Import** 可選瀏覽器能解碼的音訊，建議 WAV。每段最多 8 MB，長度介乎 20 毫秒至 20 秒。Studio 會在本機轉為 24 kHz 單聲道 16 位元 PCM。匯入音訊改變音高時，長度亦會隨之變化。原始錄音請另行保存。
- **Save take** 保存當前音源及設定。按版本名稱可載入比較，星號會將事件加入 **Shortlist**。**WAV** 匯出單一音效，包含延遲。**Sound options → Export mix** 匯出整份 `sounds.json`，包含實際使用到的匯入音訊。將此檔放在遊戲副本根目錄即可獨立試玩。
- **Test mix** 在隔離的遊戲預覽載入草稿。先在遊戲按 **M** 解除靜音，再按 **E** 走近或互動。關閉預覽不會更改現用混音。按 **Apply mix** 後重新打開 **Play** 才會使用新版本。需要回復可用 **Sound options → Load previous as draft** 再套用。
- 這些功能用本機合成器、瀏覽器音訊和你匯入的檔案。沒有自動錄音，也沒有付費語音或配樂生成。

## 由對照圖建立任務

![任務連回當時的兩張圖片及標記](evidence/creative-tasks.png)

1. 在 **Compare** 圈出差異，選擇標記後按工具列的 **Create task**。新任務會記下對照版本和該標記。也可在 **Tasks** 直接選未處理的標記，或在空白任務板從一組對照開始。
2. 寫一條可以實測的驗收條件。例如「在茶屋按 E 走到婆婆旁邊，兩人的頭部和任務文字都要可見」。可拖曳卡片，或從 **Task status** 選 **Queued → In progress → Ready for review → Done**。標為完成不會自動解決畫面上的標記。
3. **Open latest review** 查看最新畫面。任務的縮圖會保留開單時的版本。來自 Game UI、Animations 或 Sounds 的任務可用 **Open linked item** 回到對應圖層、動作範圍或聲音事件。
4. **Chat** 會顯示目前任務。歷史訊息可用 **Create task** 留下跟進項目。**Queue → Copy notes to Tasks** 會複製當前佇列的文字，原本的便條仍留在本次工作階段。附件不會隨文字轉移。要保存原圖，請先在 Compare 或 Canvas 建立參考。
5. **Ctrl+K** 可搜尋企劃任務、角色、聲音、畫面及目錄。**Export backup** 會保存任務、時序、混音和已引用素材，匯入時建立獨立副本。模型授權、連接和對話歷史不會轉移。

## 哪些是示範

原版的像素辦公室、動作捕捉、聲音示範和 3D Gallery 只在獨立示範工作台提供。已連接的《螢火橋》使用兩個精靈位置和七個既定聲音事件。已有混音的企劃會保留混音編輯器。其他引擎需要各自的接駁程式才能試玩。
