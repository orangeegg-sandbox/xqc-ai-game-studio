# Bring a game screenshot back to Studio

Extract this ZIP into a fresh folder outside your game. Keep `request.json` beside the helper. Read the helper before using it. Studio never installs or executes it. Return **capture.png** and **report.json** together via **Capture kit → Choose PNG and report**.

When the request has fields, their keys must match the game's own properties. **design-values.json** contains reference values only. Collect actual values from the running game or the Unreal editor. Do not copy the design numbers into a report. With no fields selected, the screenshot alone is enough for the helper to prepare a report.

## Unity 6

1. In a trusted project, place the supplied `StudioCapture.cs` in an unused `Assets/Editor` location. Keep the other files outside the project. Remove the script again when you finish if you prefer.
2. Open the requested saved scene and enter Play mode. For a request with values, select one GameObject in that scene. Its MonoBehaviour scripts must expose one matching serialized field per key. For example, a `price` key can read a public `int price` or a private field marked `[SerializeField]`. Values come from the current instance. Supported fields are integers, floating-point numbers, strings and colors.
3. Pick the view in the **Studio** menu. **Capture for Studio…** uses Unity's full Game view. Keep that view active. Choose this command to include overlay UI or other cameras.
4. **Capture Main Camera for Studio…** renders only the active scene's single enabled camera tagged `MainCamera`. It requires the Built-in Render Pipeline. This option omits Screen Space – Overlay canvases and other cameras. Leave the GameObject with the requested fields selected.
5. Both commands ask for the extracted `request.json`. Wait for the Console message and open the new `Return-…` folder beside that file. Return the original `capture.png` and `report.json` together. The report identifies the chosen view.

## Unreal Engine 5

Enable the Python Editor Script Plugin in a trusted project. Stop Play, open the requested map under Content and frame the active level viewport. For a request with values, select one actor exposing the requested keys via `get_editor_property`. Use the Python property name, such as `price`, with numeric, string, Color or LinearColor values.

Use **Execute Python Script** to run `studio_capture.py` from the extracted kit. Keep the viewport and selection steady until the Output Log lists the new `Return-…` folder. This helper requests a 1280 × 720 level viewport screenshot and reports editor properties. It does not sample a running game.

## Custom engine

Export **capture.png** from your game. Write an adjacent `observed.json` in the extracted folder. Use the loaded scene’s project-relative path with forward slashes and every key specified in `request.json`. For example, a game with a single numeric property might emit the following snapshot.

```json
{"scene":"levels/dock.level.json","source":"runtime","values":{"price":47}}
```

Use `"values":{}` if the request has no keys. Use `"source":"editor"` when reading editor data. Run `node collect.mjs` with Node 22.12 or newer. It writes **report.json** and does not overwrite an earlier report. A browser or JavaScript integration can instead call `await createReport(request, loadedScene, pngBytes, observedValues, source)` from `capture.mjs`. Save the result as UTF-8 JSON and keep the exact PNG bytes used for that call.

## Check the pair

Use a still PNG up to 8 MiB and 4096 pixels per side. Values use raw numbers without units, milliseconds as whole numbers, colors as `#RRGGBB` and text up to 500 characters. Studio checks the image digest, project, requirement, scene and optional plugin. Changing the file or design can invalidate the request. An imported screenshot is external evidence. It cannot authenticate gameplay.

---

## 繁體中文

將 ZIP 解壓到遊戲專案以外的新資料夾。請先閱讀附帶的程式，保留 `request.json` 和輔助程式在同一位置。Studio 不會代為安裝或執行。請收集實際數值，`design-values.json` 只供參考。

- **Unity 6**　將 `StudioCapture.cs` 放進可信任專案的 `Assets/Editor`，不要覆寫現有檔案。開啟指定場景並進入 Play 模式。如需數值，選擇含有對應序列化欄位的 GameObject。例子中的 `price` 可對應公開的 `int price` 或使用 `[SerializeField]` 的私有欄位。
  - **Studio → Capture for Studio…** 擷取完整 Game 視窗。如需疊加介面或其他攝影機，請保持 Game 視窗開啟並使用此指令。
  - **Studio → Capture Main Camera for Studio…** 只擷取主攝影機。限用 Built-in Render Pipeline，場景須有且只有一部已啟用並標記為 `MainCamera` 的攝影機。不包括 Screen Space – Overlay 介面和其他攝影機。請保留數值所屬的 GameObject 為選取狀態。
  - 選取解壓後的 `request.json`，等候 Console 顯示同一資料夾內的新 `Return-…` 目錄。報告會標明所選視角。
- **Unreal Engine 5**　在可信任的專案啟用 Python Editor Script Plugin。停止試玩並開啟指定的 Content 地圖，調整視角。如需數值，選取可透過 `get_editor_property` 讀取對應欄位的 Actor。在 **Execute Python Script** 執行 `studio_capture.py`，等候 Output Log 顯示輸出位置。此流程記錄編輯器的數值和 1280 × 720 視窗畫面。
- **自訂引擎**　從遊戲匯出 `capture.png` 和 `observed.json` 至解壓後的資料夾。使用上述 JSON 格式，填入實際載入的相對場景路徑和數值。如沒有欄位則填入空的 `values` 物件。以 Node 22.12 或更新版本執行 `node collect.mjs` 產生報告。

回到 Studio 的「截圖工具包」，一起選取原始的 **capture.png** 和 **report.json**。靜態 PNG 上限為 8 MiB，每邊最多 4096 像素。請先核對畫面和數值，再確認匯入。
