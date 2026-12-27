# Sprite clips and event mixer

[English guide](../guide.md) · [繁體中文](#精靈動畫與事件混音器) · [Engine example](../../studio-template/engines/cues/README.md)

In a saved game, you can build a frame animation, layer sounds and test visual feedback together. You can start with any one of them. Opening a tab creates no sample clips or sounds. The [Hotaru character timeline and seven-event mix](creative.zh-Hant.md) remain available to that example.

## Time an animation

1. Open **Animations → New clip**. If you already have a character timeline, switch to **Sprite clips**. Select an existing PNG version or **Import sheet** to add a new sprite asset. Imports preserve the pixel grid up to 4096 pixels per side. Source images must be PNG, JPG or WebP up to 16 MB. The saved PNG must fit in 8 MB.
2. Enter the number of columns and rows, up to 64 each. The sheet is read from left to right, then top to bottom. A horizontal or vertical strip of square cells gets suggested dimensions. Check them against the thumbnail.
3. Set **First cell** and **Last cell**. Each clip holds up to 256 consecutive cells. Frame 1 is the first frame of the clip, even if it starts midway through the sheet.
4. Click a frame or use the arrow keys. Hold **Shift** to select a range. Type a duration of 16–5000 ms and press **Enter**. A dash means the selected frames have different timings. Use **Onion skin** to see the previous pose. The speed menu affects the preview. The loop button changes the clip.
5. Select the frame that should produce feedback and click **Bind event**. In this example the first two frames last 100 ms each, so the bell starts at 200 ms.

![Eight-frame lantern clip with an editable frame range, playback controls and a shortcut to create an event.](evidence/creative-clip.png)

## Mix an event

Open **Sounds → Event mixer → New event** to start without a clip. **Sound library** returns to audio assets. A project can hold 128 clips and 128 events.

- **Import audio** adds a local asset and a track in one edit. **Add track** uses an existing audio version. The library also offers **Sounds Lab** presets. Imported audio can be 20 ms to 20 seconds long, up to 8 MB. Studio converts it to mono 24 kHz, 16-bit PCM.
- Mix up to eight tracks. Mute individual tracks, adjust their gain, use pitch between −12 and +12 semitones or add a delay up to 5000 ms. Pitch changes duration. Each waveform shows the shape of its own recording. Lower the master if overlapping sounds distort.
- **Animation trigger** selects a clip and the frame at which the event fires. An unbound event fires immediately. **UI cue** lets you choose a saved [Game UI layout](responsive.md), a layer or the whole screen, and a pulse, flash or shake effect. **Play event** runs the clip once and triggers the cue and audio together. Editing or deleting a binding never replaces the original media.
- **Create task** links back to the clip or event. **Human only** removes an entry from agent context and engine packs. A private source also protects dependent clips and events. An invited editor can still see the shared project. The setting controls what Studio can send to AI.

![The selected Game UI button, trigger frame and two local sound tracks in the mixer.](evidence/creative-event.png)

## Ask Chat to make a change

Select the clip or event and open Chat. Its name appears with the message. With **Edit project** enabled you can use these commands in the local planner. **Plan** shows the change before approval. **Auto** applies these edits directly. **Undo this change** restores the previous saved state while the revision is current.

- `Set frames 2-4 to 120 ms`
- `Set track 2 volume to 45%`
- `Set master volume to 70%`

A connected planner can also adjust a reviewed track’s pitch, delay or mute flag. These operations change Studio drafts. They cannot generate media, download a pack or write into a game.

## Use a clip or event in a game

Click **Export** and review the exact asset versions. **Select for export** changes their export selection in Assets and can be undone. A pack uses one version per asset and skips muted tracks. **Download ZIP** packages the current clip or event. **Mix WAV** downloads the audio alone, starting from the event trigger with any track delays included.

Extract the ZIP into a **new empty folder**. It contains `cue.json`, the required media and two offline examples. Serve it locally to use the [browser player](../../studio-template/engines/cues/player.mjs), or import the extracted `project.godot` in Godot 4, press **F5** and choose **Play event**. Both players use a stand-in UI target. The [Godot integration guide](../../studio-template/engines/cues/README.md#godot-4) shows how to bind the exported screen and layer IDs to your own Control. Studio leaves the game folder untouched.

![The original lantern sprite in Godot. The event started at 200 ms and the linked button is at the peak of its pulse at 400 ms.](evidence/godot-cue-player.png)

The [native check](../../studio-template/scripts/check-godot-cues.mjs) runs with `npm run check:godot-cues` from `studio-template` and a local Godot editor. It checks a standalone PCK and verifies sprite pixels, trigger time, mixed PCM and UI feedback in a disposable project. The dummy audio driver tests playback without measuring speaker latency.

## 精靈動畫與事件混音器

[繁體中文指南](guide.zh-Hant.md) · [螢火橋專用工具](creative.zh-Hant.md) · [引擎範例](../../studio-template/engines/cues/README.md)

一般企劃可單獨製作動畫、聲音或介面效果，也可把三者綁定在同一事件。首次打開分頁不會加入示範資料。每個企劃可建立 128 段動畫及 128 個事件。

1. 在「動畫 → 新增片段」選擇素材庫版本，或按「匯入圖集」加入新素材。若已開啟角色時間軸，先切換至「精靈動畫」。圖集會保留原有像素格，尺寸每邊最多 4096 像素，轉換後的 PNG 上限為 8 MB。
2. 設定欄數和列數，每邊最多 64 格。圖集從左至右、再從上至下讀取。指定起始格與結束格，每段最多連續 256 幀，片段第一幀從 1 開始。
3. 點選一幀或用方向鍵移動。按住 **Shift** 選取範圍，輸入每幀 16–5000 毫秒，再按 **Enter**。橫線表示所選幀的時間不同。「洋蔥皮」可用來對照上一格。播放速度只影響預覽。
4. 在要觸發效果的幀按「綁定事件」。亦可在「聲音 → 事件混音器 → 新增事件」建立獨立音效。沒有綁定動畫時會立即觸發。

![較窄工作區中的八格精靈片段和時間軸。](evidence/creative-clip-zh.png)

「匯入音訊」一次加入素材和音軌。「新增音軌」可選用現有音訊。每個事件最多八條音軌，可個別靜音、調整音量、音高（±12 半音）和延遲（0–5000 毫秒）。改變音高亦會改變長度。每段匯入音訊長 20 毫秒至 20 秒，最多 8 MB，會轉成 24 kHz 單聲道 16 位元 PCM。

在「動畫觸發」設定片段和觸發幀。「介面效果」可連結[遊戲介面](responsive.md)的畫面或指定圖層。按「播放事件」同時檢查動作、聲音及介面回饋。建立任務可連回這個事件。設為「僅供人員參考」的來源和衍生項目不會進入代理上下文或引擎套件，參與協作的人員仍可閱讀。

![繁體中文混音器。右方設定總音量、動畫觸發幀及介面效果。](evidence/creative-event-zh.png)

選取片段或事件後，可在對話允許編輯企劃。離線規劃器支援 `設定第2至4幀為120毫秒`、`設定音軌 2 音量為 45%` 及 `設定總音量為70%`。Plan 先顯示改動等待審批，Auto 直接修改企劃草稿。可在同一修訂版復原。

按「匯出」核對版本。確認選擇會更新素材庫內的遊戲版本，可復原。ZIP 包括 `cue.json`、已選素材、瀏覽器和 Godot 4 範例，不含靜音音軌。「混音 WAV」只下載觸發後的音訊，已包括各音軌延遲。

請把 ZIP 解壓到**全新的空白資料夾**。可用本機靜態伺服器試播，或在 Godot 4 匯入解壓後的 `project.godot`，按 **F5**，再按 **Play event**。範例以播放按鈕示範介面效果。整合時按[說明](../../studio-template/engines/cues/README.md#繁體中文)將畫面及圖層 ID 連結至自己的控制項。Studio 不會自行寫入遊戲資料夾。

在 `studio-template` 執行 `npm run check:godot-cues`，可用本機 Godot 在暫存專案和獨立 PCK 中檢查圖集、混音、觸發時間及介面效果。測試使用虛擬音訊驅動程式，不會量度喇叭延遲。
