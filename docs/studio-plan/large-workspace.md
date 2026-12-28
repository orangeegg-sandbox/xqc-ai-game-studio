# Editing large projects

[User guide](../guide.md) · [繁體中文](#大型企劃的編輯操作) · [Browser check](../../studio-template/scripts/check-large-workspace.mjs)

### Keep the current document and Chat together

In a wide window, use the **Game Bible** and **Canvas** tabs to switch back and forth while keeping Chat beside the editor. The selection above the message box shows which page or card will accompany the next message. On a long document list, hover over a title or focus it with the keyboard to reveal **+** and **⋯**. Press **Shift+F10** to open the document menu.

Open two [editor panes](../guide.md#split-the-editor) to compare pages. The document tree and search cover the full design. Images and 3D previews load for the open pages. **Map** loads a cover for each nearby page and brings in other covers as you pan or switch scope.

On a narrow window the Game Bible gives the page more room. Use **Expand table of contents** on the left of the breadcrumb to open the tree. Choosing a document closes the tree. **Esc** dismisses it. Section commands such as **Compare** and **Record decision** are under **⋯** beside the section title. Widening the window restores the previous sidebar preference.

![The editor and the current Chat selection at 820 pixels wide.](evidence/large-bible-820.png)

At [1024 pixels](evidence/large-bible-1024.png), opening Chat left 561 pixels for the document text in the test project, up from 300. The test checks that the top bar, Chat title and close button remain usable at 740–1366 pixels. At 690 pixels and below Chat opens over the workspace and blocks interaction behind it.

For a longer reply, use the diagonal arrows beside **×** to [maximize Chat](../guide.md#focus-and-maximize-chat). Below 830 pixels, the conversation list folds away. Click the conversation title to search history. **Esc** or **Dock** returns to the previous view.

### Work on a large Canvas

Use **Search boards and cards** to reach a distant card. The search index, minimap, links and underlying design include offscreen cards. On boards with 48 or more cards, the editor renders the area around the viewport and keeps the active text card mounted. Referenced images and model previews load when their cards come into range. Select the caption under an image to edit it with the same Markdown controls as an Idea Card.

In a saved project, the host's browser remembers the position and zoom of each board. Switch tabs or refresh to resume where you were working. **Fit All** brings the whole board into view. Opening Chat keeps the zoom on a large board. If the panel would cover a fully visible selected card, the board pans just enough to keep it readable. Cards deliberately panned out of view stay there.

![Landing 1 · 179 stays visible at 94% zoom beside a reference image and the Chat dock.](evidence/large-canvas-dock.png)

A drag updates the preview while you move. Release to save it as one edit and use **Ctrl+Z** to undo the whole gesture. If another editor moved or deleted a dragged card during the gesture, Studio keeps the shared version and asks you to drag again. A text edit by another author survives a move.

### Local verification

Run these commands inside `studio-template` with Chrome available.

```sh
npm run build
npm run check:large-workspace -- --switches
npm run check:large-workspace -- --dev
npm run check:workspace-media
```

The [large project check](../../studio-template/scripts/check-large-workspace.mjs) creates a disposable project with 96 documents plus Overview, 160 sections, 10 boards and 900 cards. The active board has 180 cards and 179 connections. It tests editing, navigation, undo, keyboard access and the position of the selected card across a refresh and a narrower window. The development run also exercises React Strict Mode.

The [media check](../../studio-template/scripts/check-workspace-media.mjs) delays a local image while a second pane opens. It verifies that the transfer continues once, a late image cannot replace the new page, and the map loads a cover without fetching other pictures from that document. It also checks a distant image and a local GLB preview on a different board. These checks use generated fixtures and no provider accounts.

#### Switching workspaces on 28 December 2026

The comparison used three fresh Chrome runs on the production build of `5020089` and three on the Studio UX build. Each run opened at 1440 × 900 and repeated seven round trips with Chat closed and seven with Chat docked. On the older build the test reopened Chat before each round trip because returning to Game Bible closed it. Both builds initially mounted 16 of the 180 cards on the active board.

The first two rows report the median of three single switches. Other rows report the median of the three runs' medians. The timer starts at the click and stops just after the first animation frame that contains a card or the document editor. A loading message alone cannot complete the measurement. This is a local estimate of how quickly the editor appears. The screen, machine load and project content all affect the result.

| Action | Previous build | Studio UX build |
| --- | ---: | ---: |
| First switch to Canvas | 105 ms | 102 ms |
| First return to Game Bible | 69 ms | 61 ms |
| Return to Canvas | 53 ms | 51 ms |
| Return to Game Bible | 66 ms | 54 ms |
| Return to Canvas with Chat | 56 ms | 51 ms |
| Return to Game Bible with Chat | 68 ms | 56 ms |

Across 84 repeated switches per build, Chrome reported 41 main-thread tasks of 50 ms or more in the earlier runs and five in the updated runs. These counts include reopening Chat when required. First entry to Canvas took 101, 138 and 102 ms in the three final runs. Median input response was 11 ms in Game Bible with Chat closed or open. Dragging and panning both measured 15 ms.

The report is written to `.studio/checks/large-workspace.json` in the repository root. The check enforces persistence, interaction and layout behaviour. Timings are diagnostic. To investigate a slow run, add `-- --profile` to record local Chrome CPU profiles. Use `-- --switches --baseline` only when measuring an older build. It skips checks for newer features.

<details>
<summary>Previous measurements from 27 December 2026</summary>

The baseline was `62577f3`. The integrated build was `b60b93d`. A distant image was added to the final fixture to check loading. This earlier check measured the time from the browser event to a timer queued by the next animation frame.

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

</details>

## 大型企劃的編輯操作

在較寬的視窗用上方分頁切換 Game Bible 和白板，對話會留在旁邊。傳送前可在輸入框上方核對這次選取的頁面或卡片。文件很多時，用滑鼠指向標題或用鍵盤移到標題，即可看到 **+** 和 **⋯**。按 **Shift+F10** 可開啟該頁的選單。

文件樹及搜尋保留整份企劃。圖片及立體模型預覽只會為已開啟的文件載入。分割視窗比較兩頁時，仍在讀取的圖片會繼續載入。關係圖只取鄰近文件的封面，移動時再載入其他封面。

在較窄的視窗同時打開 Game Bible 和對話時，文件樹會收起，讓頁面保留足夠寬度。按路徑左方的「展開目錄」可再次查看文件樹。選取文件或按 **Esc** 即可收起。段落標題旁的 **⋯** 可開啟比較與決策等操作。加闊視窗後會恢復原來的目錄偏好。視窗闊度在 690 像素或以下時，對話會覆蓋工作區，防止誤觸後方內容。

要閱讀較長的回覆，可按 **×** 旁的斜箭嘴[放大對話](providers.zh-Hant.md#放大及聚焦對話)。視窗闊度不足 830 像素時，左方的對話清單會自動收起。按對話標題仍可搜尋紀錄。按 **Esc** 或「還原側欄」返回原本的版面。

白板有 48 張或以上卡片時，只在可見範圍和鄰近區域繪製卡片，靠近時才載入引用的圖片和模型預覽。搜尋及縮圖仍包含整塊白板。點擊圖片下方的說明即可編輯 Markdown。主機的瀏覽器會記住各塊白板的位置及縮放比例，切換分頁或重新載入後可接續工作。開啟對話時會保留縮放比例，必要時輕移白板，讓原本完整顯示的選取卡片保持可見。

拖曳卡片時先預覽，放開後才儲存一次。按 **Ctrl+Z** 可一次復原。如果協作者在拖曳期間已移動或刪除同一卡片，Studio 會保留對方的改動並提示重試。

**2026 年 12 月 28 日實測**　以 96 份文件加上總覽、160 個段落及 900 張卡片的臨時企劃，在同一部電腦上分別啟動新舊版本各三次。每次在關閉和開啟對話的情況下各來回切換七次。由點擊到畫面出現卡片或文件編輯器才計時完畢。舊版返回 Game Bible 時會收起對話，測試會在下一輪重新開啟。

取每輪中位數再計算三輪的中位數。開啟對話時，切換到白板由 56 毫秒減至 51 毫秒，返回 Game Bible 由 68 毫秒減至 56 毫秒。關閉對話時，兩者分別由 53 減至 51 毫秒及由 66 減至 54 毫秒。每個版本共重複切換 84 次，主執行緒耗時至少 50 毫秒的工作由 41 次減至 5 次。新版首次切換到白板分別需 101、138 和 102 毫秒。裝置、素材和背景負載都會影響結果。
