# 從一張草圖開始設計柳岸村

[開啟本機專案選單](http://127.0.0.1:5173/?projects=1) · [Game Bible 和七種白板](canvas.zh-Hant.md) · [企劃交接](project-agent.zh-Hant.md) · [驗收紀錄](progress.md)

玩家第一次走過木橋，在沒有任務標記的情況下，會先看見神社，還是先被市集吸引？把這個問題放在構思卡，畫出玩家走的路，再用不同卡片討論視線、地標和回程。等方向定下來，才把設計寫進 Game Bible。

## 三分鐘試一次

1. 在 **Studio ▾ → My projects** 選 **Willowbank Village** 下方標示 **Nested boards, sketches and comments · New copy** 的項目。每次建立獨立副本。已有副本可以從上方清單重開。收到備份檔時，按 **Import backup** 選 `Willowbank.studio.json`。
2. 沿左邊的 **World → River valley → Willowbank** 看村莊的位置。再展開 **Willowbank**，下層有 **Market** 和 **Hill shrine**。按村莊構思卡的標題或外框，工具列會跟着選擇改變。
3. 按 **Edit sketch**。用箭嘴畫一條從廣場去市集的路，或用橢圓圈出會遮擋鳥居的屋頂。按 **Save sketch** 和 **Done**。選取同一張卡後按 **Ask agent**。
4. 在 Chat 選 **Local planner** 和 **Plan**，保留預填的 `Develop this idea`，按 **Send**。核對建議後按 **Approve plan**。回到白板按 **Fit All**，看看入口地標、民居廣場和回程小徑如何連回原卡。點擊原卡的狀態圖示，可以看見規劃器留下的問題。
5. 要回到提出建議前的版本，在 Chat 按 **Undo this change** 再確認。若同一批資料已有後續修改，Studio 會保留較新的內容。

![柳岸村起始白板。左側是四層地點，主白板把 Game Bible 的鳥居、粉紅試玩便條和入村草圖連在一起。](evidence/willowbank.png)

## 自己建立一張大地圖

用 **New Board** 建立 `World`。按左邊名稱旁的 **+** 建立子白板，再從子白板繼續細分。父子關係只負責整理內容，建立白板不會自動建立場景或遊戲關卡。沒有故事的遊戲也可以用 `Combat → Weapons → Bow` 或 `UI → Inventory → Item details`。

- 按三角形展開或收合。搜尋會顯示符合的卡片、圖片名稱和上層白板。點選結果可直接跳轉。鍵盤焦點在白板名稱時，上下移動，向右展開或移入第一個子項，向左收合或移到上層。
- 拖曳白板到另一張白板，整個分支一起移動。拖到 **Top level** 可移回頂層。也可以在工具列左端按白板類型，透過 **Board settings → Parent board** 改上層。**Move up** 和 **Move down** 調整同層次序。
- 刪除父白板會移除該板的卡片、留言和繪圖，子白板向上移一層。仍可用 **Ctrl+Z** 復原。畫面不會容許把白板移到自己的下層。

## 選擇第一張卡

在空白處點一下或按 **Add**。卡片旁邊的 **+** 可以插入一張有連線的新卡。

| 工具 | 適合的內容 | 柳岸村例子 |
| --- | --- | --- |
| **Idea Card** | 有名稱、描述和參考圖的設計構思 | 「村莊入口」放玩家目標、木橋構圖和兩張參考圖 |
| **Pink Note** | 隨手記錄、提醒、尚未定案的問題 | 「試一次關掉所有任務標記」 |
| **Reference image** | 將圖片獨立放在白板上，方便並排比較 | 分開試兩個鏡頭角度，保留喜歡的一張 |
| **Sketch** | 在新卡上畫平面圖、介面線框或路線 | 空白繪圖區按 **Village layout**，再修改範例 |
| **Pin existing** | 放入現有的 Game Bible 段落、素材、場景或規則 | **The red gate** 在世界、村莊及神社三張白板共用同一筆設計 |

點[構思卡或粉紅便條](evidence/canvas-typography.png)可以直接編輯已排版的文字。用 `-` 或 `1.` 加空格開始清單。**Status and comments** 也會顯示[助理回覆中的標題和編號](evidence/canvas-agent-notes.png)。見[文字編輯和 Markdown](guide.zh-Hant.md#直接編輯排版後的文字)。

已有構思卡時，選取卡片再按 **Attach image**，可貼上、拖放、選取多張 PNG、JPEG 或 WebP，或選用素材庫的 PNG。這些圖會跟卡一起移動。每張卡最多附加 12 項。獨立圖片卡的主圖和共用來源仍由原本的位置管理。

## 在卡片上畫圖

選中只有一張圖的卡片，按 **Draw on image**。有多張圖時，點擊卡片上方的狀態圖示，再按指定圖片旁邊的鉛筆。按 **Sketch** 可附加另一張空白草圖。左側直工具列的畫筆則用來在整張白板上做記號，移動卡片時這些記號留在原位。

- 可用鉛筆、直線、矩形、橢圓、箭嘴和文字。先輸入標籤，再點選位置。橡皮擦會刪除整條筆劃或一個形狀。用復原及重做調整。
- **View original** 暫時隱藏標記。**Save sketch** 保留原圖、可編輯筆劃和一張合成預覽。要取回未加標記的圖片，重新編輯並按 **Clear sketch → Restore original**。點開大圖可下載 PNG，重新開啟 **Edit sketch** 可繼續修改。要把可編輯版本交給另一套 Studio，請匯出整份專案備份。

![柳岸村草圖和鉛筆、直線、形狀、箭嘴、標籤及橡皮擦工具。](evidence/willowbank-edit.png)

## 讓助理看懂這次要討論的內容

**Ask agent** 只準備草稿。Chat 頂部顯示目前的白板路徑和卡片名稱。切換選取項目會切換草稿。回到原卡可取回尚未傳送的文字和選圖。**Review message** 可預覽這一輪的內容。

| 方式 | 會使用的資料 | 可嘗試的操作 |
| --- | --- | --- |
| **Local planner** | 只讀文字，按內置規則和範例產生建議 | 選一張卡，輸入 `Develop this idea` 或 `展開這個構思`。選一張白板，輸入 `Create child board “Dock”` |
| **Codex** | 連接支援圖片的版本後，可附上已勾選的圖、卡片文字和未解決留言摘要 | 「參考草圖上的箭嘴，提出兩條由木橋前往市集的路線，各建一張連回原卡的構思卡。把最需要試玩的疑問留在原卡。」 |
| **Selection brief** | 把已選內容整理成可檢查的文字 | 複製給外部助理，或用 **To chat** 只帶入工作稿。需要原圖時另行下載 PNG |

選一張或多張卡再按 **Ask agent**，最多可選 12 張卡，預選最多四張不同的圖。按縮圖可取消或改選。單次圖片合計上限 24 MiB。畫過的參考圖使用有標記的版本。只選白板時不會附上整板圖片。一般 Chat 可以手動勾選縮圖。**Smart** 會按指令決定是否需要企劃脈絡。**Selection only** 用於只討論目前選項。進行跨卡改動時選 **Project**。

![離線規劃器在原卡右方建立三張有連線的構思卡。](evidence/willowbank-connected.png)

## 將討論和實作進度留在現場

選取卡片後按工具列的狀態，或直接點卡片右上角的圖示。先取消選取即可編輯整張白板的狀態。每張卡與白板各有獨立進度，同一個 Game Bible 物件放在不同白板上也可有不同留言。

| 狀態 | 建議使用時機 |
| --- | --- |
| **Not started** | 已記下，還沒開始做 |
| **Needs discussion** | 有決定待釐清，可附上要回答的問題 |
| **In progress** | 正在處理 |
| **Partly implemented** | 部分已可用，在留言列明還欠甚麼 |
| **Implemented** | 已核對實作，可附上測試結果或版本 |

按 **Post comment** 或 **Ctrl+Enter** 發佈留言。按勾號標記已解決，從 **Show resolved** 重開。卡片顯示待處理留言數和附件數。每個位置最多保留 100 則留言。專案使用者可以在確認後刪除自己的留言或助理留言。助理只會取得目前選取項目最近四則待處理留言的節錄。粉紅便條的 **Queue note** 另外加入本機待辦佇列。

在 Chat 可試 `Comment: Check whether the shrine is visible from the bridge.` 或 `Mark this card as partly implemented`。**Plan** 等待確認，**Auto** 直接執行支援的操作。若收到一般文字回覆，可按 **Save reply as comment** 留在原本的白板或單張卡上。這些狀態是團隊的進度記錄，Studio 沒有替你檢查遊戲程式是否已實作。

![同一張卡片上的設計問題、離線規劃器留言及五種進度。](evidence/willowbank-follow.png)

[查看選取項目與 Inspector](evidence/willowbank-inspector.png) · [在 1024 × 640 使用繁中深色繪圖工具](evidence/willowbank-compact-sketch.png)
