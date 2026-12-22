# Hotaru · Temple study

這是與原版《螢火橋》分開的企劃和試走範例。四個場景由茶屋、朱橋、鳥居延伸至神殿。場景中使用原本的概念圖，以及 Studio 透過 Blender 建立的石燈、鳥居及供桌。這套試走工具用於驗證故事順序、道具條件和選定的素材。原版遊戲的走路、對話系統和鏡頭仍然獨立。

| 入口 | 用法 |
| --- | --- |
| Hotaru-Temple.studio.json | 在 Studio 由 My projects → Import backup 開啟，會建立一份新企劃。到 Canvas → Flow 查看路線，或按 Preview → Play story preview。 |
| Implementation.md | 選取神殿場景、設計節錄、分鏡和素材後整理的英文實作要求，可交給另一個代理。 |
| three | Windows 可雙擊 Play.cmd，或用 Node.js 22.12 以上執行 `node serve.mjs` 並開啟顯示的本機網址。按 1 或按鈕前進，Backspace 返回，R 重開。 |
| godot | 在 Godot 4.7 開啟 project.godot，按 F5。用 1、Backspace 和 R 試走。 |
| unity | 用 Unity 6 開啟這個獨立資料夾。選取 Assets/Story 的 JSON 清單，點 Studio → Preview selected story，再按 Play。 |
| unreal | FBX、PNG 和故事資料可自行匯入。以一般 Python 執行 import_studio.py 只會檢查來源。可選用 Unreal Editor 的 Python Editor Script Plugin 和 Editor Scripting Utilities 執行此腳本，核對路徑並確認建立原生素材。此流程只驗證了離線檢查，未在 Unreal Editor 實測。 |
| custom | 自訂引擎的 GLB、PNG 和 JSON 資料範例。 |

## 換素材時

在 Assets → Asset library 選擇素材。改動設計說明或匯入新候選檔不會更換遊戲版本。按 Select for export 選定版本，再由 Engine files 選擇目標引擎和資料夾。要測試整份新企劃，請用 Standalone story preview 另存新副本。

匯入 Studio 備份會取得新的企劃識別碼。請先試用新資料夾，避免將不同企劃的版本混在一起。這些遊戲專案屬自足快照，不會監看 Studio 內的改動。

## Sources

The original environment concept belongs to the Hotaru Crossing sample. The three procedural models were built locally with the Studio Blender bridge. Three.js and its loaders are included with the MIT licence under `three/vendor/LICENSE`. The projects require no cloud account to run the story logic. Unity Editor requires its usual local installation and licence.
