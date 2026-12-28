# Studio for Windows

[繁體中文](#windows-桌面版) · [Studio guide](guide.md) · [Credits](../CREDITS.md)

## Install or run side by side

Use Windows 10 or 11 on x64 with the [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). Most current Windows computers already have it. The application includes Node.js, .NET and its web interface. Development tools, npm, a browser server and a GitHub login are unnecessary for normal use.

1. [Build the packages locally](#build-and-check-a-local-package) or download an installer or portable ZIP with its matching `SHA256SUMS.txt` from a trusted [release](https://github.com/orangeegg-sandbox/xqc-ai-game-studio/releases) when available. The source checkout excludes the packaged app. Compare the package digest with the matching line in `SHA256SUMS.txt` before opening it. For the local build below, run `Get-FileHash -Algorithm SHA256 .\GameStudio-Setup-v1.0.6-windows-x64.exe` in the output folder. Local builds are unsigned.
2. Run **GameStudio-Setup-vX.Y.Z-windows-x64.exe**, use **Browse** if you want a different parent folder and check the versioned destination before choosing **Install**. Setup defaults to a per-user, versioned folder under `%LOCALAPPDATA%\Programs\Orangeegg\GameStudio`. The optional Start menu shortcut points at the selected version. There is no administrator prompt or registry registration in this installer. Windows can still show a publisher warning for an unsigned build.
3. Alternatively, extract the entire **GameStudio-vX.Y.Z-windows-x64.zip** into an empty folder and run **GameStudio.exe**. Keep the companion files beside it. The ZIP is a portable application folder. Data stays in the Windows account so different versions see the same projects.
4. Close any earlier desktop version before opening the new one. Closing the main window asks Studio to save pending design changes, stops the private local service and ends hosted collaboration and game previews. Wait for an active generation or export to finish before closing. If Studio cannot verify a save, return to the editor to resolve it or explicitly discard unsaved changes.

In a saved project, drag [the Chat divider](studio-ux.md#resize-the-side-panels) to adjust the width or double-click to reset it. **Shift-click Chat** to maximize it. Use **Open Chat in a separate window** beside **Dock** to move the conversation to another screen. Closing that window returns it to the editor. **Ctrl+Shift+P** opens Studio commands. [Chat controls and shortcuts](guide.md#focus-and-maximize-chat)

In full-page **Game Bible**, use **F2** to rename a document. Drag a page onto an editor edge for a split or into the middle for a tab. Use the **+** beside the tabs to open a document or start a blank one. [Tabs and split editors](guide.md#split-the-editor)

## Your files

- The desktop profile is `%LOCALAPPDATA%\Orangeegg\xQc AI Game Studio`. Default projects, their chat history, the external-folder registry and reference updates live under its `.studio` folder. Preferences and [private Chat drafts](studio-ux.md#recover-a-private-draft) use the separate `WebView` folder. The private service reuses its last port when available. If that port is already occupied, Studio chooses a free one and the previous window preferences and drafts may be unavailable at that address. Project records stay on disk.
- In **My projects → New project**, use **Browse** to choose the parent folder. Studio and Setup use the Windows File Explorer dialog. Search or paste a path in the address bar, then choose **Select Folder**. **Cancel** keeps the previous location. Use **Open in File Explorer** to find an existing project’s files.
- Asset imports use WebView2’s native file picker. Pick a supported file and choose **Open**. Windows controls the dialog’s appearance and button language.
- If you created a project at a custom location in another Studio profile, choose **My projects → Open Studio folder**. Select the folder containing `project.json`, choose **Review folder**, verify its path and choose **Link and open**. This keeps the same files, chat transcripts and saved versions. Use **Review files → Sync now** for the first Markdown sync. [Folder access and safeguards](project-files.md#open-an-existing-studio-folder) explains how to disconnect.
- To move a project from another profile’s private storage, use **Import backup** with its exported JSON or Studio ZIP. [Project archive](project-archive.md) can include saved versions and read-only Chat with direct attachments. Quick design backups exclude those records. Keep separate copies of working files and game folders. Unsent Chat drafts stay in the original profile.
- To uninstall, close Studio, remove the installed version folder and its Start menu shortcut. Retain the data folder and custom project folders. Back up project data before returning to an older app version, which may lack support for recently added fields.

## Offline use and optional tools

Writing and reviewing Game Bible pages, Canvas, local projects, shared review on this computer, bundled reference searches, the local planner, built-in design examples and the Studio interface run offline. The desktop server listens only on loopback, uses a fresh window credential every launch and shuts down when its parent pipe closes. Ordinary browser tabs cannot open its private address. External games use separate, short-lived preview addresses.

- **Online or account features** depend on the chosen provider. Agent CLIs, API keys, image and model providers, companion tools, game editors, internet sharing through `cloudflared`, and installed browser capture are optional and supplied separately. Chrome with WebGL 2 is needed for automated Three.js captures. WebView2 displays Studio itself.
- **Hotaru Crossing** remains an external reviewed game. The desktop application looks first for a complete, compatible `HotaruCrossing` directory in the profile’s `.studio` folder, then uses the standard external location next to the app folder. The installer never fetches, rewrites or moves the example. Built-in design projects work independently.
- **Check for updates** in Settings requests public release metadata from GitHub only when selected. No project data or account token is included. **Download update** requests a second explicit click. Studio restricts the repository, stable tag, filename, redirect hosts, size and SHA-256 digest reported by GitHub. Missing or invalid metadata stops the download. A separate **Open setup** action asks for confirmation and rechecks the file. Downloads stay under `Updates` in the desktop profile. There is no background installation. GitHub’s digest verifies the downloaded bytes against the release. It cannot establish a publisher identity independent of GitHub.

![Desktop settings after a simulated verified download](studio-plan/evidence/windows-desktop.png)

## Build and check a local package

On a Windows x64 build machine, use the [repository prerequisites](../AGENTS.md), Git, Windows PowerShell 5.1, .NET Framework 4.8 and the .NET 10 SDK. Run the following in `studio-template/`. Use a clean checkout for a release. The packaging script copies tracked service and engine files, including workers and helper scripts. Commit new runtime files before packaging. It deliberately excludes the developer’s profile and any external game.

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run pack:windows -- -Version 1.0.6
npm run check:windows -- -Version 1.0.6
```

The first package build restores the locked Microsoft WebView2 SDK, self-contained .NET 10.0.14 runtimes and the official [Node 26.15.0 ZIP](https://nodejs.org/dist/v26.15.0/SHASUMS256.txt) with a pinned digest. This example creates the installer, ZIP and `SHA256SUMS.txt` in `.studio/windows/v1.0.6/` at the repository root. The files stay local until you publish a release. The rebuild command `npm run pack:windows -- -Version 1.0.6 -Offline` reuses the local npm installation and the build cache under `.studio/desktop-cache/`. Use `-SkipWebBuild` only if the latest production web build already passed.

The Windows check validates both digests, extracts the real installer in a disposable directory and rejects a second extraction over it. With development tools removed from the test process PATH, it launches the installed WebView twice and verifies the final save, reopen and private service shutdown. It exercises workspace tabs, linked folders, version comparison, local asset workers, the offline library, guest roles and the desktop update UI. Both host and guest checks type an unsent draft, maximize Chat, dock it and verify that the same editor and text survived. The host also detaches and returns Chat. On the second launch, the check verifies recovery of the dock width, private draft text and its file. The guest cannot see them.

`check:windows` simulates folder selection and release metadata. A damaged download, unexpected repository or invalid redirect must fail. The check uses no provider accounts, public tunnel, personal installation or shortcut.

Test native dialogs separately with a disposable folder. Try **Browse** when creating a project, opening a Studio folder, connecting a game and choosing a Setup destination. Check the address bar, search and **Select Folder**. Reopen the picker and cancel to confirm the path stays unchanged. Exit Setup with **Cancel**. Verify a live GitHub update separately during release testing.

## Publish a release with authorization

1. Set the new **X.Y.Z** version explicitly. Build from the tested commit and run the checks above. Confirm the planned public assets, third-party notices and distribution permissions. Sign the binaries with the publisher's certificate if one is available. Any signing must happen before calculating the final published digests.
2. Create a draft release on [orangeegg-sandbox/xqc-ai-game-studio](https://github.com/orangeegg-sandbox/xqc-ai-game-studio/releases/new) with tag **vX.Y.Z** pointing at that commit. Attach the two generated artifacts and `SHA256SUMS.txt`. Do not attach the build cache, disposable profiles or source workspaces.
3. Compare the uploaded installer digest and byte count with the local file. Add release notes, supported Windows versions, prerequisites and any migration limitations. Publish only after owner approval. The updater reads GitHub’s **latest** stable release and ignores drafts and prereleases.
4. On a clean Windows account, confirm an older build offers the update, requires the separate download and setup actions, keeps the old installation available and reopens a disposable project. A release is never created by the build or check command.

# Windows 桌面版

使用 Windows 10 或 11 x64，並安裝 [Microsoft Edge WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。大部分新電腦已備有此元件。應用程式已附上 Node.js、.NET 和工作區介面，一般使用毋須開發工具或 GitHub 帳戶。

1. 原始碼倉庫不包含安裝檔。可[在本機建立套件](#build-and-check-a-local-package)，或在有可信的[公開版本](https://github.com/orangeegg-sandbox/xqc-ai-game-studio/releases)時，下載同一版本的安裝程式或 ZIP 及 `SHA256SUMS.txt`。按上方步驟建立的套件存放在倉庫根目錄的 `.studio/windows/v1.0.6/`。本機套件未經簽署，開啟前請核對來源，並用 PowerShell 的 `Get-FileHash -Algorithm SHA256` 比對檔案雜湊值。
2. 執行 **GameStudio-Setup-vX.Y.Z-windows-x64.exe**，如需更改上層資料夾，按 **瀏覽**。核對版本資料夾後按 **安裝**。預設安裝在目前帳戶的 `%LOCALAPPDATA%\Programs\Orangeegg\GameStudio`，每個版本各有資料夾。可選擇加入開始功能表捷徑。另一方法是將整份 ZIP 解壓到空白資料夾，再執行 **GameStudio.exe**。
3. 同一帳戶的不同版本共用 `%LOCALAPPDATA%\Orangeegg\xQc AI Game Studio\.studio` 下的預設企劃、聊天記錄和外部企劃登記。介面偏好及私人對話草稿另存於 `WebView`。原有連接埠被佔用時，新的網址可能無法讀取先前的偏好及草稿。曾用自訂位置建立的外部企劃可從 **我的專案 → 開啟 Studio 企劃資料夾** [直接連結](studio-plan/project-files.zh-Hant.md#連結現有的-studio-企劃)，保留對話及版本。原本儲存在其他設定檔私人目錄的企劃可匯出及匯入快速備份或[專案封存檔](project-archive.md#專案封存與還原)。封存檔可包括版本紀錄、唯讀對話及附件。未送出的草稿或實機連線不會轉移。
4. 關閉主視窗時會嘗試儲存設計，再結束私人本機服務、協作和預覽。若無法確認儲存成功，可返回編輯器處理問題。先等候生成及匯出完成。移除桌面版時只需移除應用程式版本資料夾及捷徑，並保留資料夾內的企劃備份和自訂企劃位置。

建立專案、開啟現有企劃、連接遊戲及安裝時，按 **瀏覽** 會開啟 Windows 檔案總管的資料夾選擇視窗。可用網址列或搜尋找到位置，再按 **選取資料夾**。按 **取消** 會保留原有路徑。匯入素材時則選取檔案並按 **開啟**。視窗外觀及按鈕語言由 Windows 控制。

在全頁 **Game Bible** 選取文件後按 **F2** 可重新命名。將文件拖到編輯器邊緣可分割窗格，拖到中央可增加分頁。按分頁旁的 **+** 可開啟已有文件或建立新文件。[分頁及窗格](studio-plan/guide.zh-Hant.md#分割編輯器)

在已儲存的企劃可[拖曳分隔線調整寬度](studio-ux.md#調整側欄寬度)，按兩下還原。按住 **Shift** 點擊「對話」可放大至整個視窗。選「用獨立視窗開啟對話」可將對話移到另一個螢幕。關閉獨立視窗或按「還原側欄」即可返回編輯器。按 **Ctrl+Shift+P** 開啟指令選單。[對話面板及快捷鍵](studio-plan/providers.zh-Hant.md#放大及聚焦對話)

**離線使用** 支援 Game Bible、畫布、企劃、內置參考資料、本機規劃器及同一電腦上的協作。AI 供應商、外部編輯器、網上協作的 `cloudflared` 和擷取實機畫面的 Chrome 及 WebGL 2 需要另外準備。外部遊戲《螢火橋》不隨安裝程式發佈。如已有相容版本，可把完整 `HotaruCrossing` 資料夾放在桌面版的 `.studio` 目錄下，或置於應用程式資料夾旁。

**設定 → 檢查更新** 只在選取時向 GitHub 查詢穩定版本，毋須傳送企劃資料。按 **下載更新** 後會核對來源、大小及 GitHub 發佈的 SHA-256 雜湊值，再按 **開啟安裝程式** 並確認才會執行。安裝檔保存在桌面版帳戶資料夾的 `Updates`。核對雜湊值只能確認下載內容與 GitHub 一致，無法獨立驗證發佈者身份。新舊版本可並存，啟動新版本前請先關閉原有視窗。

[建立及驗證 Windows 套件](#build-and-check-a-local-package) · [獲授權後發佈版本](#publish-a-release-with-authorization)
