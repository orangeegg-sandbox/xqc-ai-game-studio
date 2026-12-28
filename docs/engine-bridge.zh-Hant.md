# 連接現有遊戲

[English](engine-bridge.md) · [Studio 使用指南](guide.md) · [匯出遊戲檔案](guide.md#plan-a-scene-and-hand-it-to-another-agent)

在 Studio 開啟企劃，按頂部工具列的「試玩」、「預覽」或「連接」旁邊的箭嘴，選擇「開啟現有遊戲」。選擇引擎並貼上遊戲資料夾的完整路徑。遊戲和 Studio 企劃須放在不同的資料夾。

在 Windows 按「瀏覽」會開啟檔案總管的資料夾選擇視窗。使用網址列或搜尋找到遊戲根目錄，按「選取資料夾」會填入路徑，按「取消」則保留原有路徑。確認路徑後再按「連接遊戲」。

「連接遊戲」只會列出場景，不會啟動編輯器、安裝外掛或執行遊戲腳本。連線只限本機主持人目前的工作階段。重新載入網頁後須重新連接。「中斷連接」會停止預覽並保留遊戲檔案。協作者和匯入的備份都無法授予本機遊戲資料夾的存取權。

| 引擎 | 選擇的資料夾 | 可以檢視的內容 |
| --- | --- | --- |
| Godot 4 | 包含 `project.godot` 的資料夾 | `.tscn` 場景的節點、攝影機和支援的屬性 |
| Three.js | 包含 `package.json` 的專案，或含 `index.html` 的靜態版本 | 有識別碼的網頁元素、glTF 和 Three.js 場景大綱 |
| Unity | 包含 `Assets` 和 `ProjectSettings` 的專案 | 文字格式的 `.unity` 場景和 Prefab 內的 GameObject 名稱 |
| Unreal Engine | 包含 `.uproject` 的資料夾 | 模組、已啟用的外掛，以及二進制地圖的檔名和大小 |
| 自訂引擎 | 本機遊戲專案 | 可辨認的場景、關卡和素材檔案，包括有名稱的 JSON 節點 |

在外部修改檔案後按「重新整理」。Studio 略過連結、隱藏資料夾和引擎自動產生的目錄，最多列出 1,000 個場景，掃描 25,000 個項目和 14 層目錄。檢視器可讀取不超過 2 MiB 的 UTF-8 文字檔。部分大型檔案和二進制素材只會顯示檔案資訊。

## 對照遊戲企劃修改 Godot 場景

1. 在 Game Bible 寫下需求。如有參考圖，可以直接貼上。下圖的例子要讓玩家從指示牌得知登船的碼頭。
2. 連接遊戲，選擇「遊戲場景」和「遊戲企劃需求」。展開「查看需求」即可閱讀連結的段落。清單略過標記為 Human only 的內容。
3. 在「檢視」用名稱、路徑或類別搜尋節點。選擇「屬性」，輸入新值，按「核對修改」。檢查場景、節點、行號和新舊值。只有「套用至場景」才會寫入遊戲檔案。
4. 選擇「執行與比較」。可沿用實機視角，或指定 Camera2D 或 Camera3D。選擇解析度、第二張截圖的尺寸、擷取時機和比較位置。
5. 只在信任遊戲時才允許執行腳本。「執行場景」會開啟遊戲。「擷取與比較」會按每種尺寸重新執行一次，再開啟比較頁面。截圖只取自遊戲視窗，並不錄製桌面。
6. 新審閱會以已連結的參考圖作 A，實機截圖各自成為 B 的版本。擷取詳情包括場景、視角、尺寸、幀數和版本識別碼。再次按「執行與比較」可在同一審閱加入新版本。

![修改指示牌前的參考圖和修改後的 Godot 實機畫面，右側列出兩種截圖尺寸](studio-plan/evidence/engine-bridge-compare.png)

按「還原先前的值」可以先檢查要還原的內容，再確認修改。Studio 會在本機企劃替每個遊戲保存最近一次屬性修改。重新連接後，如果檔案內容仍然相符，就能還原原檔。若已在 Godot 或其他編輯器修改此檔案，Studio 會阻止過時的修改和還原。如需保留較長的歷史，請使用版本控制。

檢視器每次只會修改一個已明確儲存的屬性，支援單行標籤、文字輸入框提示、二維位置、控制項偏移和範圍控制項數值。其他文字和換行格式會保留。腳本和繼承的預設值不在此工具的編輯範圍。套用前請先在遊戲編輯器儲存未完成的修改，套用後重新載入場景。

## 執行本機遊戲

- **Godot** 需要相容的 Godot 4 執行檔、已匯入的素材和所需的 C# 編譯結果。如未能自動找到執行檔，請先將 `STUDIO_GODOT` 設為完整執行檔路徑，再啟動 Studio。擷取時以固定 60 Hz 執行，最多等待 240 幀。擷取期間如轉換場景或攝影機，驗證可能失敗。場景識別碼只涵蓋所選文字場景。測試期間請保持相關的腳本和素材不變。
- **Three.js 和自訂網頁遊戲** 需要已建置的 `index.html` 和使用相對路徑的本機資源，擷取時需要 Chrome。Studio 不會執行套件腳本或開發伺服器，亦不支援遠端程式庫和 Worker。使用 Vite 時可用 `vite build --base ./` 建置，再選取建置後的入口。Studio 會在獨立的本機網址提供固定版本，最多 48 MiB 和 1,000 個支援的檔案。完成後可停止預覽。連結會在 30 分鐘後失效。
- **執行權限**　Godot 會以目前帳戶的權限執行遊戲程式。雖然 Studio 會使用暫存設定和經過篩選的環境變數，但這並非安全沙箱。請只執行可信任的遊戲。如取消擷取前截圖剛好已經儲存，請先檢查比較頁面再重試。

## 從 Unity、Unreal 或自訂引擎帶回截圖

選擇 Unity `Assets` 內已儲存的場景、Unreal `Content` 內的地圖，或可辨認的自訂場景，例如 `Harbor.level.json`。選擇企劃需求並開啟「截圖工具包」。Unity 和 Unreal 會在各自的編輯器執行。Studio 不會修改遊戲資料夾。

1. 保留「只傳回截圖」，或在「遊戲數值」選擇已啟用的[數值外掛](../studio-template/engines/guard/plugins.md)。每個欄位都須對應至可見的企劃屬性。選擇新審閱或已連結的審閱。
2. 按「下載工具包」，解壓到遊戲以外的資料夾。先閱讀[內附說明](../studio-template/engines/capture/README.md)和程式。請求會連結已儲存的場景和需求。如有選擇外掛，`design-values.json` 會包含供對照的設計數值。
3. 使用對應的工具擷取畫面和實際數值。請保留原始截圖，回到 Studio 一起選取或拖放 `capture.png` 和 `report.json`。核對畫面及各欄差異後，按「匯入比較頁面」。

| 引擎 | 如何提供數值欄位 `price` |
| --- | --- |
| Unity 6 | 在可信任的專案將 `StudioCapture.cs` 複製至 `Assets/Editor` 的空置位置。開啟已儲存的場景，進入 Play 模式，選取含有 `price` 序列化欄位的 GameObject。在 **Studio** 選單選擇擷取指令，再選取解壓後的 `request.json`。 |
| Unreal Engine 5 | 停止試玩，在地圖調整視角並選取具有 `price` 編輯器屬性的 Actor。啟用 Python Editor Script Plugin 後，在編輯器執行工具包的 `studio_capture.py`。報告記錄編輯器屬性和關卡視窗畫面。 |
| 自訂引擎 | 將 `capture.png` 和 `observed.json` 儲存在 `request.json` 旁邊。下圖的遊戲輸出 `{"scene":"Harbor.level.json","values":{"price":47,"route":"Pier 3"}}`。在該資料夾執行 `node collect.mjs` 產生 `report.json`。請按實際工具包填入正確的場景路徑和欄位。 |

![票價實測為 47，設計值為 55。登船位置相符。](studio-plan/evidence/engine-capture-return.png)

Unity 提供兩個擷取指令。兩者均會讀取目前選取的 GameObject，請保留數值所屬物件的選取狀態。

- **Studio → Capture for Studio…** 擷取完整 Game 視窗。如需 Screen Space – Overlay 介面和其他攝影機，請保持 Game 視窗開啟並使用此指令。
- **Studio → Capture Main Camera for Studio…** 以離屏方式擷取主攝影機。限用 Built-in Render Pipeline，目前場景須有且只有一部已啟用並標記為 `MainCamera` 的攝影機。截圖不包括 Screen Space – Overlay 介面和其他攝影機。Studio 會標記此類截圖為主攝影機畫面。

兩個指令都會在 `request.json` 旁建立新的 `Return-…` 目錄。請一起匯入同一目錄內的 PNG 和報告。

匯入的圖片會標記為手動匯入。外掛會保存這個引擎的最新檢查，遊戲企劃會保留原本的設計值。Unreal 編輯器的觀測值會以資料檔檢查記錄。差異可能成為待核對的設計問題。匯入 Studio 備份時會保留圖片和欄位對應，並清除舊專案的檢查記錄。

Studio 會核對報告、PNG、場景檔案、設計和外掛是否相符。這可以避免用錯檔案或過時的報告，但無法驗證外部遊戲實際如何執行。重新連接後請選擇相同的場景、需求和外掛。如來源已有變更，請下載新的工具包。場景檔案上限為 256 MiB。靜態 PNG 上限為 8 MiB，每邊最多 4096 像素。

## 重現測試

在 `studio-template` 執行 `npm run build`，再執行 `npm run check:engine-bridge -- --require-godot`。測試會使用暫存的 Studio、Godot 和 Three.js 專案，檢查需求連結及兩種截圖尺寸，核對還原後的檔案內容，並測試英文和繁體中文介面。省略 `--require-godot` 時，如找不到 Godot，就會略過原生引擎的擷取步驟。整個流程不需要 AI 帳戶或個人遊戲檔案。

`npm run check:capture-kit` 會測試瀏覽器中的實際遊戲畫面和下載後的自訂引擎工具，並核對 Unity 的兩種視角標記和 Unity、Unreal 工具包。`npm run check:capture-helpers` 以模擬編輯器 API 測試 Unreal Python 程式。如有需要，請將 `STUDIO_TEST_PYTHON` 設為 Python 3 執行檔路徑。將 `STUDIO_TEST_UNITY_DATA` 設為 Unity 6 的 `Editor/Data` 資料夾後，可透過 `dotnet` 使用該版本的組件編譯 C# 程式。這些測試不會啟動上述兩個編輯器。Unreal 的實際視窗仍待驗證。

### 選用的 Unity Play 模式測試

請使用 Windows 上已啟用的 Unity 6 及可用的圖形裝置，在 `studio-template` 以 PowerShell 執行下列指令。按需要調整版本和安裝路徑。

```powershell
$env:STUDIO_TEST_UNITY_DATA = Join-Path $env:ProgramFiles 'Unity\Hub\Editor\6000.3.28f1\Editor\Data'
npm run check:unity-capture
```

[測試程式](../studio-template/scripts/check-unity-capture.mjs) 會以 `-batchmode -noUpm` 在背景開啟編輯器，只使用內建模組，完成後會移除暫存專案。指令不接受遊戲路徑，只會在 `.studio/checks/` 保留範例截圖。

Unity 6000.3.28f1 在 Direct3D 11 產生了[這張 640 × 480 主攝影機截圖](studio-plan/evidence/unity-camera-ticket.png)。測試從圖片和所選物件的序列化欄位分別讀出 **47**，登船位置是 **Pier 3**。Studio 成功匯入手動版本，企劃票價保持 **55**。一般 Game 視窗的擷取指令在批次模式下等候 20 秒後仍未產生 PNG。互動式檔案選擇器、完整 Game 視窗和疊加介面仍待驗證。
