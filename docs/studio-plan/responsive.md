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
