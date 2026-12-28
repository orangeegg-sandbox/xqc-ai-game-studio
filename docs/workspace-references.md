# Link Game Bible, Canvas and Assets

[繁體中文](#跨工作區連結參考) · [Studio guide](guide.md) · [Project Intelligence](project-intelligence.md)

In a saved project, look for the **chain icon** beside a Game Bible heading, above a Canvas card or next to the asset type in Assets. The number counts linked items. Click it or focus it and press **Enter** to open **Link reference**.

You can also select a section, document, single card or asset, press **Ctrl+K** and choose **Link current selection**.

## Try it with a location

1. Write a Game Bible section called **Lighting cue**. Add an Idea Card called **Night market** to a board.
2. Drag the card’s chain icon to the **Game Bible** tab. Studio [highlights available destinations](studio-plan/evidence/reference-drag.png) while you drag. Search for *Lighting cue* and choose **Link here**. The card keeps its own text and now depends on the section. [Open the card’s links](studio-plan/evidence/reference-card.png) to return to the requirement.
3. On Canvas, choose **Open Game Bible alongside**. Drag the chain beside *Lighting cue* onto empty board space. Studio pins the section at that spot. Edit the original to see the pin update. The board note stays local.
4. In Assets, drag an asset row onto Game Bible to link it to a section. Drag it onto Canvas to [choose a board](studio-plan/evidence/reference-destination.png). **Open linked item** takes you there.

![The Night market card links to the Lighting cue section. A separate pin shows the live text beside its Game Bible source.](studio-plan/evidence/reference-alongside.png)

## Choose a destination

| Drop here | What happens |
| --- | --- |
| **Canvas** tab or a board name | A Game Bible section or asset becomes a pin. Choosing a board that already has this pin opens the existing one. Dropping directly on empty board space can place a second instance. |
| Existing card in the alongside view | The card depends on the dropped section. Its notes, image, position and original source stay intact. You can also drag the card’s chain onto the section. |
| **Game Bible** or **Assets** tab | Select a section or asset. An asset linked to a section appears under **Linked to** in Assets. A card’s dependencies appear in **Project Intelligence → Impact**. |

You can drag a document from the tree to Canvas or Assets. Choose the section when the document contains several. **Shift+F10 → Link reference** opens the same picker on a focused document. Dragging a page within the tree still moves it. Drag the body of a card to move it on its board.

## Follow or remove a link

Use **Linked → Open linked item** to follow a reference. **Unlink → Confirm unlink** removes a simple dependency or asset link. For a pin, open its board and use **Remove from board**. Manage annotated dependencies in **Impact**, primary artwork on its object and storyboard bindings in their own editors. **Undo** reverses the last change.

Links use the current project’s record IDs. A pin inherits its source’s **Human only** setting. Studio filters hidden relationships out of new agent requests. Linking does not send a message, start generation or copy files. Drag within a single Studio window. External files follow their usual upload workflow.

---

## 跨工作區連結參考

在已儲存的企劃，Game Bible 段落標題旁、畫布卡片上方及素材類型旁都有鏈結圖示。數字代表連結項目數量。按圖示或以鍵盤聚焦後按 **Enter**，即可開啟「連結參考」。

亦可選取段落、文件、單張卡片或素材，按 **Ctrl+K** 並選擇「連結目前選取項目」。

1. 先在 Game Bible 建立「燈光提示」段落，再於畫布建立「夜市」構思卡。
2. 把卡片的鏈結圖示拖到 **Game Bible** 分頁，搜尋「燈光提示」並按「連結至此」。原本的構思會保留，卡片會引用該段落。可從「已連結」回到來源，亦可在「企劃分析 → 影響範圍」查看依賴。
3. 在畫布旁並排開啟 Game Bible。把段落的鏈結圖示拖到白板空位可釘選同步更新的內容，拖到已有卡片則會為卡片加入參考。拖動卡片本身只會移動位置。
4. 把素材列拖到 **Game Bible** 可連結段落，拖到「畫布」可選擇釘選位置。從文件樹拖出整份文件時，可選擇其中一段。以鍵盤選取文件後按 **Shift+F10 → 連結參考** 也可以操作。

![窄視窗的深色模式。卡片可透過連結參考選擇 Game Bible 段落。](studio-plan/evidence/reference-zh.png)

透過「已連結 → 開啟連結項目」查看來源。一般連結可以按「取消連結」並確認。要移除白板上的釘選，請在該張卡片選擇「從白板移除」。附有說明的依賴請到「影響範圍」管理。剛完成的變更可用「復原」撤回。

拖放只適用於同一個 Studio 視窗內的目前企劃。釘選會沿用來源的「僅供人員參考」設定。新增連結不會發送對話、生成素材或複製檔案。
