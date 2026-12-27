# Editing large projects

[User guide](../guide.md) · [繁體中文](#大型企劃的編輯操作) · [Browser check](../../studio-template/scripts/check-large-workspace.mjs)

### Keep the current document and Chat together

On a narrow window the Game Bible gives the page more room. Use **Expand table of contents** on the left of the breadcrumb to open the tree. Choosing a document closes the tree. **Esc** dismisses it. Section commands such as **Compare** and **Record decision** are under **⋯** beside the section title. Widening the window restores the previous sidebar preference.

![The editor and the current Chat selection at 820 pixels wide.](evidence/large-bible-820.png)

At [1024 pixels](evidence/large-bible-1024.png), opening Chat left 561 pixels for the document text in the test project, up from 300. The test checks that the top bar, Chat title and close button remain usable at 740–1366 pixels. At 690 pixels and below Chat opens over the workspace and blocks interaction behind it.

For a longer reply, use the diagonal arrows beside **×** to [maximize Chat](../guide.md#focus-and-maximize-chat). Below 830 pixels, the conversation list folds away. Click the conversation title to search history. **Esc** or **Dock** returns to the previous view.

### Work on a large Canvas

Use **Search boards and cards** to reach a distant card. The search index, minimap, links and underlying design still include offscreen cards. On boards with 48 or more cards, the editor renders the area around the viewport, keeps the active text card mounted and fetches direct image references as they approach. Opening Chat keeps the board zoom.

![A large board stays at 100% with Chat open.](evidence/large-canvas-dock.png)

A drag updates the preview while you move. Release to save it as one edit and use **Ctrl+Z** to undo the whole gesture. If another editor moved or deleted a dragged card during the gesture, Studio keeps the shared version and asks you to drag again. A text edit by another author survives a move.

### Local verification

Run these commands inside `studio-template` with Chrome available.

```sh
npm run build
npm run check:large-workspace
```

The [fixture](../../studio-template/scripts/check-large-workspace.mjs) creates a disposable project with 96 documents plus Overview, 160 sections, 10 boards and 900 cards. The active board has 180 cards and 179 connections. The check types into real editors, changes pages and tabs, drags a card, pauses before release, checks undo, pans, searches for a distant card, verifies its image loads when reached and edits its text. It checks saved data after a reload. No model is called.

The following is one local Chrome comparison on 27 December 2026. The baseline was `62577f3`. The integrated build was `b60b93d`. A distant image was added to the final fixture to check loading. Each time is measured from the browser event timestamp to a timer queued by the next animation frame. The figures approximate visible response, with no claim about physical display latency. Machine load, content and later bundle changes affect them.

| Interaction | Events | Before | After |
| --- | ---: | ---: | ---: |
| Game Bible typing, median | 21 | 23 ms | 10 ms |
| Game Bible typing with Chat, median | 17 | 22 ms | 12 ms |
| Switch document, median | 5 | 37 ms | 29 ms |
| Switch to Canvas | 1 | 387 ms | 103 ms |
| Drag a card, median | 18 | 34 ms | 15 ms |
| Pan, median | 18 | 31 ms | 15 ms |
| Return to Game Bible | 1 | 125 ms | 73 ms |

At the same 1440 × 900 opening viewport the number of mounted cards fell from 180 to 16, and total DOM elements from 10,898 to 1,832. The final run measured 9 ms median when typing on a distant Canvas card. Long tasks remained on tab entry (82 ms on Canvas and 61 ms on Game Bible). No task of 50 ms or more was observed while typing, dragging, panning or changing documents in that run.

The report is written to `.studio/checks/large-workspace.json` in the repository root. The check enforces persistence, interaction and layout behaviour. Timings are diagnostic. To investigate a slow run, add `-- --profile` to record local Chrome CPU profiles. Use `-- --baseline` only to measure an older build with this script. This skips checks that require the new UI.

## 大型企劃的編輯操作

在較窄的視窗同時打開 Game Bible 和對話時，文件樹會收起，讓頁面保留足夠寬度。按路徑左方的「展開目錄」可再次查看文件樹。選取文件或按 **Esc** 即可收起。段落標題旁的 **⋯** 可開啟比較與決策等操作。加闊視窗後會恢復原來的目錄偏好。視窗闊度在 690 像素或以下時，對話會覆蓋工作區，防止誤觸後方內容。

要閱讀較長的回覆，可按 **×** 旁的斜箭嘴[放大對話](providers.zh-Hant.md#放大及聚焦對話)。視窗闊度不足 830 像素時，左方的對話清單會自動收起。按對話標題仍可搜尋紀錄。按 **Esc** 或「還原側欄」返回原本的版面。

白板有 48 張或以上卡片時，只在可見範圍和鄰近區域繪製卡片，直接引用的圖片會在接近時載入。搜尋及縮圖仍包含整塊白板。開啟對話會保留縮放比例。拖曳時先預覽，放開後才儲存一次。按 **Ctrl+Z** 可一次復原。如果協作者在拖曳期間已移動或刪除同一卡片，Studio 會保留對方的改動並提示重試。

上表是本機 Chrome 的一次測量，使用 96 份文件加上總覽、160 個段落及 900 張卡片的臨時企劃。開啟對話時輸入文字的反應中位數為 12 毫秒，拖曳卡片及平移為 15 毫秒。切換到白板用了 103 毫秒，返回 Game Bible 用了 73 毫秒。裝置、素材和背景負載都會影響結果。
