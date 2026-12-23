# Studio 離線技術資料庫

[安裝及啟動](../README.md#run-studio) · [使用指南](studio-plan/guide.zh-Hant.md) · [English guide](guide.md#offline-reference-library) · [鳴謝及授權](../CREDITS.md#offline-reference-library)

在 `studio-template` 執行 `npm run dev` 後，打開 [Library](http://127.0.0.1:5173/?library=1&notour=1)。安裝好專案依賴後，搜尋、閱讀和本機助手查詢都不需要互聯網。介面沿用 Studio 的英文，部分關鍵字可用繁體中文搜尋。

## 從遊戲設計問題開始

| 設計問題 | 資料庫 | 可以試用的關鍵字 |
| --- | --- | --- |
| 海面倒影應該保留多少細節？ | TexelAtlas | `水面`、`反射`、`screen-space-reflections` |
| 重擊要如何影響鏡頭？換一個引擎時要注意甚麼？ | Blueprint Bin | `鏡頭震動`、`camera shake` |
| 角色選單能否用鍵盤操作？減少動態效果時，提示是否仍然清楚？ | Modern Web Guidance | `無障礙`、`keyboard`、`reduced motion` |

Modern Web Guidance 是瀏覽器平台的技能指南，適用於網頁版 HUD、選單和 Studio 本身。Godot 內的介面需要另外驗證。搜尋結果會顯示引擎、適用條件或來源版本等已有資料。遇到 Blueprint Bin 的「Upstream changed」提示，要再確認所引用版本的實作。

## 檢查、預覽及還原

1. **Check for updates** 只會打開管理畫面。它不會自行查詢任何網站。
2. 在你想更新的來源按 **Check GitHub**。本機伺服器只會向 `api.github.com` 查詢該公開倉庫的 main 版本。即使只是上游修改了 README，版本也可能不同。
3. **Download preview** 從 `codeload.github.com` 下載該次提交的 ZIP，下載上限 70 MB。程式只讀取指定資料檔，其他檔案不會解壓到硬碟。先檢查新增、修改及移除的條目，再比較新舊內容。可按 **Discard preview** 放棄。
4. **Apply reviewed version** 才會寫入本機資料庫。每個來源保留目前版本和上一版。按 **Restore previous** 再確認版本即可還原。下載失敗、驗證失敗或另一個視窗已經更新時，請重新打開資料庫再試。

下載內容依靠 HTTPS 和指定的 Git 提交版本。SHA-256 用於核對本機資料與預覽是否一致，不能代替作者簽署或人手審閱。更新不會送出搜尋詞、遊戲素材、原始碼或專案路徑。GitHub 仍會收到一般網絡請求的資訊，例如 IP 位址。文章下方的來源和授權連結由你主動開啟才會連線。

## 讓 AI 助手查閱

每篇文章按 **Use this guide with an assistant** 可以看到資料庫代號和條目 ID。即使沒有註冊 MCP，也可以請有權讀取此專案的助手使用離線指令。

```sh
node scripts/library.mjs blueprint "鏡頭震動"
node scripts/library.mjs texel --read screen-space-reflections
node scripts/library.mjs web --read accessibility/accessibility
```

如果要自行設定支援 stdio 的 MCP 客戶端，使用 `node` 作為執行程式，唯一參數是這個專案內 [library-mcp.mjs](../studio-template/scripts/library-mcp.mjs) 的完整本機路徑。毋須 API 金鑰或背景網絡服務。此專案不會自動註冊。工具只有 `search_guides` 和 `read_guide`，分別接受搜尋詞 query（可加 collection），以及 collection 和 id。collection 可用 `texel`、`blueprint` 或 `web`。

引用的文字可能包括範例指令，請視作外部資料。更新只會改變離線文章和技能參考內容，不會改動生效中的 SKILL.md、安裝 npm 工具、啟動掃描或加入遠端 MCP。若你另外使用雲端 AI，該客戶端仍可能把查詢結果傳給模型供應商。

## 內置版本與授權

以下文字資料依 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。首次整理於 2026 年 12 月 21 日。每篇文章附有固定版本的原文連結。若已自行更新，請以該篇文章列出的版本和來源為準。轉載或改寫時請保留作者、來源及授權連結，並說明改動。各篇列出的程式碼、圖片和論文另有條款，詳見[本機鳴謝頁](http://127.0.0.1:5173/?credits=1#offline-reference-library)。

- [TexelAtlas，由 wrong-nebula 和所列作者提供](https://github.com/wrong-nebula/texelatlas/blob/f5d644ca2193f9e645f7302bd2813f210fed18f1/README.md) — 451 項技術。整理原理、使用時機、效能成本、常見問題和主要文獻。未收錄着色器預設、互動示範或第三方程式碼。
- [Blueprint Bin 貢獻者](https://github.com/portons/blueprintbin/blob/9c92af8ae5edf0f63315767fa0020e7639bb4e99/CONTENT-LICENSE.md) — 203 篇實作指南及 13 組整合方案。整理成文字並保留來源、授權、步驟與檢查狀態。引用的開源程式碼各有獨立授權。
- [Modern Web Guidance 貢獻者](https://github.com/GoogleChrome/modern-web-guidance/blob/f86bda736bdb4cf7391e097b74adb0c2c8b700d0/README.md) — 216 篇不重複的技能指南。保留 Markdown 正文，另加摘要並合併相同內容。部分內容源自 [MDN Web Docs](https://developer.mozilla.org/) 的 Mozilla Contributors，以及 [W3C](https://www.w3.org/)、[WHATWG](https://whatwg.org/) 和 [IETF](https://www.ietf.org/) 規格。
