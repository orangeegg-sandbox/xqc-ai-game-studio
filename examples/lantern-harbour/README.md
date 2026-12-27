# Lantern Harbour

A ten-minute Studio exercise for a small game team. The question is whether the player can tell that boarding has started with the sound off.

## Use the kit

Extract the entire ZIP into a new folder outside Studio, its data folder and your own games. The sample contains an editable design and a separate game folder. No sign-in is needed.

1. Open **My projects** and import **Lantern Harbour.studio.json** as a backup. Under **Overview → Version history**, save a milestone called **First pass**.
2. Open **Canvas → Boarding loop**. The cue card points to the same requirement as **Game Bible → Boarding → Boarding bell**. The child board holds the lantern studies. Search for `#Core` to find the two decisions to test.
3. In **Game UI → Departure gate → Preview**, click **Board ferry**. Try the portrait and ultrawide sizes. In **Assets**, rotate **Brass lantern relief**. The image and the 3D candidate are stored separately.
4. In **Animations**, inspect **Lantern rises**. Open **Sounds → Event mixer → Boarding bell**. The bell and the UI pulse start at frame 3, 200 ms into the animation. Play with the sound muted and watch the button.
5. In **Project connections → Open existing game**, choose **Godot** and select the extracted **Game** folder. Choose **godot/Example.tscn** and the **Pier 3 caption** requirement. Under **Inspect**, choose **Mode** and change the label from **Local preview** to **Pier 3**. Review and apply, then use **Run & compare** to capture two sizes. The original Godot frame appears on the left. Look for the caption at the top right. Return through **Run & compare → Inspect** and try **Restore previous value**.
6. For a browser-only exercise, disconnect Godot and select the same folder as a **Three.js** web project. Open **index.html** in the game inspector. With **Pier 3 caption** selected, choose **Implement with Codex**, select **index.html** and click **Review files**. Choose **Edit locally**, change the visible Play button text to **Ring bell**, review and apply. Alternatively, use **Draft with Codex** if you want an account-backed suggestion. Use **Play scene** to check the button and **Restore original files** to undo the change.

The two small players in **Game** demonstrate the exported cue. They have a diagnostic layout so you can see timing and feedback. The responsive ferry menu is a separate design in Studio. After changing the event, export a new cue ZIP to a fresh folder to test that revision. The game folder includes its own README and helpers for connecting a real control.

## 螢燈渡口

把整個 ZIP 解壓縮到 Studio、資料區和個人遊戲以外的新資料夾。從「我的專案」匯入 **Lantern Harbour.studio.json**，在總覽儲存第一個設計版本。

1. 查看 **Boarding loop** 白板及其子板，用 `#Core` 找出核心決定。從 Game UI 預覽 **Departure gate**，按 **Board ferry**，試用直向和超寬尺寸。
2. 在素材庫旋轉 **Brass lantern relief**。在動畫和聲音事件混音器查看 **Lantern rises** 和 **Boarding bell**。第三格開始時，即 200 毫秒，按鈕和鈴聲應同時觸發。關閉聲音後再檢查一次。
3. 連接 **Game** 資料夾，選 Godot 的 **godot/Example.tscn** 及 **Pier 3 caption** 需求。把 **Mode** 標籤從 **Local preview** 改成 **Pier 3**。檢閱和套用後擷取兩種尺寸。左邊顯示原本的 Godot 畫面，請比對右上角的標籤，再回到場景檢查器還原。
4. 沒有 Godot 也可以選 Three.js，開啟同一資料夾的 **index.html**。在需求旁選程式修改，檢閱檔案後選「在本機編輯」，把 Play 按鈕改為 **Ring bell**，再試玩及還原。用 Codex 草擬則需要帳戶額度。

遊戲資料夾內的兩個播放器用於驗證動畫、混音及介面回饋。Studio 的渡輪選單另有可編輯版面。修改事件後請另行匯出至新資料夾。

## Credits

The harbour comes from Studio's original Ferry Gate scene. The brass lantern was generated with OpenAI Codex for this example and converted locally into a small PNG and a textured GLB. Studio's procedural sample provides the animated signal and the two synthesized sounds. The example players are part of xQc AI Game Studio and retain the repository's MIT licence.
