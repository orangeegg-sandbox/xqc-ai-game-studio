# Game UI across screen sizes

[English guide](../guide.md#prototype-a-menu-in-game-ui) · [繁體中文](#不同尺寸的遊戲介面)

In a saved project, open **Game UI → Layout**. **Preview** lets you test the design on several devices without changing the saved frame. Editing **Screen settings → Frame size** changes the design itself. Undo restores the previous frame. The connected Hotaru HUD uses its separate game editor.

## Build a panel that stays by the corner

1. Put a panel, label and button near the bottom right. Make sure the two controls fit entirely inside the panel. Select the panel and open **Constraints → Group inside**. The indented layers follow their panel when you move, resize, hide or lock it.
2. Pin the panel to **Right** and **Bottom**. With **Keep inside safe area** enabled, its margins are measured from the safe rectangle. Return to **Screen** to select a safe area preset or set individual edge insets from 0 to 25%.
3. On a child, **Scale** follows the available size. **Stretch** preserves both margins. **Center** preserves the offset from the centre. Pinning to an edge preserves that distance and the layer's size. The two axes can differ.
4. Enable **Fit text** to shrink long labels to fit. The saved font size stays as the upper bound and 8 px is the minimum. Use a line break, adjust the wording or enlarge the box if it still clips.
5. In **Preview**, switch from [Ultrawide](evidence/screen-ultrawide.png) to [Phone](evidence/screen-portrait.png). Try different safe areas and follow a button to another screen. The preview keeps your chosen device. **Design size** and **Design safe area** return to the authored settings. Each dimension supports 240–1920 logical pixels.

![A panel anchored to the lower-right safe area, with its two children listed underneath.](evidence/screen-constraints.png)

## Check, compare and reuse

- Open **Checks** at the bottom. Select a warning to return to that layer at design size. Studio flags clipped labels, unsafe controls, constrained positions and linked buttons that are fully transparent, smaller than 32 px on either axis or entirely covered by other linked buttons. Review contrast, background cropping and touch comfort yourself.
- **PNG** and **Compare draft** use the current preview pixels. Guides and editing handles stay out of both. A comparison records the tested device size on the draft.
- Mark a layer or panel as a **Reusable component**. On another screen choose **Components → Insert copy**. Children keep their hierarchy and get new IDs. Links back to the destination screen are cleared. Later design edits are independent. Only visible shared components are listed. Marking the source screen **Human only** also protects screens containing its copies from agent context.
- **Container** moves one layer into a panel or back to the screen. **Release children** detaches the visible unlocked children. Deleting a panel keeps its children in place. Each screen holds up to 64 layers.

## Share a style across screens

For example, use the same departure panel at the ferry gate and the return ticket counter. Each needs different text and a different button destination.

1. Mark **Departure panel** as a **Reusable component**. Open the return ticket screen, choose **Components**, check **Link styles for manual updates**, then choose **Insert linked copy**. The checkbox starts off each time. Ordinary copies, duplicates and older screens stay independent.
2. Rename the copy to **Return panel**, move it, edit the label and link the button to the gate. On the original, change the panel fill and the button font size. The return screen stays unchanged.
3. Select **Return panel** by its chain icon. **Review styles** shows the source, the affected layers and a before-and-after preview using the copy’s own text and artwork. **Apply styles** updates this copy in one undoable edit. **Cancel** or **Esc** leaves it alone.

![A linked departure panel keeps the return ticket wording and skips a locked label.](evidence/screen-linked-styles.png)

The preview includes all differences in fill, colour, opacity, corner radius, font size, bold, alignment, text fitting and image fitting. Applying replaces any local overrides listed in the preview. Wording, images, meter values, destinations, layer IDs, layout and constraints stay local. New children are never added. Locked, hidden, removed or released layers in the copy are skipped.

**Detach styles** keeps the current appearance and removes the update option. If the original is hidden, unmarked or deleted, the copy remains editable. Removing the entire source screen also removes the style link. Detaching styles keeps the link used to protect **Human only** content.

## 不同尺寸的遊戲介面

[繁體中文指南](game-ui.zh-Hant.md#自己的遊戲)

在已保存的企劃開啟「遊戲介面 → 佈局」。「預覽」可試看不同裝置，原設計不會被更改。「畫面設定 → 畫面尺寸」會更改設計本身，可用復原還原。連接《螢火橋》時，實機 HUD 仍使用原有的專用編輯器。

1. 在右下角放置面板、文字與按鈕。確認兩個控制項都完全在面板內，選取面板後按「約束 → 將內部圖層歸組」。子圖層會隨面板移動、縮放、隱藏或鎖定。
2. 將面板設為「靠右」及「靠下」，勾選「限制在安全區內」。按「畫面」選擇安全區，亦可將四邊各自設為 0–25%。
3. 子圖層可分別設定水平和垂直方向。「比例」跟隨容器尺寸，「拉伸」保留兩邊距離，置中會保持與中心的偏移，靠邊則保留距離和尺寸。透過「容器」可單獨移動圖層。「解除子圖層分組」會移出可見且未鎖定的子圖層。刪除面板會將子圖層保留在原位。
4. 長標題可勾選「自動縮小文字」，實際字體介乎 8 像素與原設定之間。若仍有裁切，可手動換行、修改文案或加大文字框。

![較窄的工作區中，右方顯示子圖層的容器和約束。](evidence/screen-constraints-zh.png)

在「預覽」切換[超闊屏](evidence/screen-ultrawide.png)及[手機](evidence/screen-portrait.png)，並按已連結的按鈕切換畫面。裝置及安全區設定會沿用，每邊可設為 240–1920 邏輯像素。「檢查」可找出文字裁切、控制項超出安全區、尺寸空間不足，或已連結的按鈕完全透明、任一邊小於 32 像素或被其他按鈕完全遮擋。按問題可返回原設計編輯對應圖層。PNG 及「比較草稿」使用當前預覽尺寸，不含輔助線和編輯手柄。

將圖層或面板標為「可重用元件」，在另一畫面選「元件庫 → 插入副本」。兩份設計可獨立修改，子圖層關係保留，指向目的畫面本身的連結會移除。元件庫只列出可見及可共用的元件。若日後將來源畫面設為「僅供人員參考」，使用其副本的畫面也不會進入代理上下文。每個畫面最多 64 個圖層。

### 多個畫面共用樣式

例如碼頭閘口和回程售票處都需要同一款面板，但文字和按鈕目的地各有不同。

1. 在閘口畫面將面板標為「可重用元件」。到回程畫面開啟「元件庫」，勾選「連結樣式，稍後手動更新」，再按「插入連結副本」。每次開啟時預設不勾選。一般副本、複製的圖層及舊有副本都維持獨立。
2. 移動並重新命名副本，改寫文字和按鈕連結。此後修改來源元件的填色和字體大小，回程畫面都會保留原貌。
3. 選取帶鏈結圖示的副本主圖層，按「核對樣式」。可查看來源、受影響圖層及沿用本地文字與圖片的前後預覽。「套用樣式」只更新這個副本，可一次復原。按「取消」或 **Esc** 可保留現況。

![解鎖文字圖層後，只套用標題顏色。](evidence/screen-linked-styles-zh.png)

預覽會列出填色、顏色、透明度、圓角、字體大小、粗體、對齊、文字自動縮小及圖片縮放的差異。套用會覆蓋列出的本地樣式，保留文字內容、圖片、量表數值、按鈕連結、圖層識別碼、佈局與約束。系統不會加入新圖層，亦會略過副本中鎖定、隱藏、移除或移出元件的圖層。

「解除樣式連結」保留現有外觀及「僅供人員參考」的保護。來源元件被隱藏、取消共用或移除後，副本仍可編輯。移除整個來源畫面也會解除樣式連結。
