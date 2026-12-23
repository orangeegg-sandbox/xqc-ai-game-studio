# 提燈守衛：用 Canvas 和 Game Bible 測試玩法與美術方向

[本機專案選單](http://127.0.0.1:5173/?projects=1) · [七種白板](canvas.zh-Hant.md) · [卡片草圖與討論](willowbank.zh-Hant.md) · [驗收紀錄](progress.md)

在 **My projects → Hotaru · Lantern Guard** 建立獨立副本，或用 **Import backup** 匯入 `LanternGuard.studio.json`。這個設計練習沿用《螢火橋》的茶屋與角色參考圖，新增一場守橋對決。原遊戲的關卡和程式保持原狀。下列步驟只需本機 Studio，可以一直用 **Copy or use web chat** 檢查提示，毋須連接雲端。

**版本差異**　這頁保留初版發現的問題和當時的畫面。現在從選單新建的 Lantern Guard 已將時間軸及規則連到 Window。早期備份和既有企劃保留手動輸入的值。要試玩或逐步替自己的企劃加入連結，請看[從格擋時機到遊戲實測](linked-workshop.zh-Hant.md)。

**設計問題**　初次遊玩的玩家看見守衛提燈，能否在沒有按鍵提示的情況下掌握格擋時機？如果手袖蓋住燈，或者背景每盞燈都一樣亮，就很難分辨甚麼時候要按鍵。因此同一個問題需要同時看玩法規則和美術要求。

![守衛、格擋、反擊與提燈之間的關係。下方兩張有閉眼標記的舊構思仍可供人查閱。](evidence/guard-system-live.png)

## 這次實測發現甚麼

| 實測 | 看到的結果 | 建議 |
| --- | --- | --- |
| 檢查兩種玩家反應 | 沿箭嘴可分別試走成功反擊及過早防守。三張白板共用同一份格擋設計 | 用 System、Flowchart 及 Timeline 看同一件事的規則、選擇與節奏 |
| 將格擋窗口從 160 改為 200 ms | 初版三張卡片的 Window 都更新，但時間軸和規則仍為 160 ms | 新版將開始時間設為 Wind-up 減 Window，並以 Window 連結長度和規則。獨立筆記可保留試玩時的原值 |
| 在舊版劃掉棄用方案，再按 Check project | 送到測試助理的資料和整板工作稿仍有舊招式。加上 Human only 後，閉眼卡仍在畫面，訊息和工作稿均沒有其內容 | 將「能否交給 AI」和「是否已實作」分開。暫停實驗時保留原稿及留言 |
| 把燈籠素材連到美術段落，再開啟生成提示 | 舊版只帶入燈籠需求。選定 Art direction 後，燈光、輪廓和色碼進入提示，同一張板上的棄用配色沒有加入 | 每個專案維持一份使用中的美術規格。候選圖保留在各自的參考卡上 |

本次檢查的是操作、資料流向及可復原性。尚未由玩家實際測試輸入手感，也沒有要求雲端模型評分或生成圖片。

## 玩法試走

1. 打開 **Guard & counter**。先看最上方三張共用卡。守衛提燈 600 ms，最後 160 ms 可作出完美格擋，成功後有 420 ms 的反擊機會。下方的 **Guard lantern · prop** 是需要製作的素材。
2. 展開左邊的子白板 **Try both responses**，按 **Follow flow → Read cue → Too soon**。返回上一步，再選 **Last beat**。比較兩次的結果和玩家能獲得的資訊。[查看兩個選擇](evidence/guard-rehearse-live.png)
3. 在 **Attack timing → Edit timeline** 選 **Perfect guard**，把播放位置移到 440 ms。這是守衛仍在蓄力、玩家已可格擋的第一刻。按 **Play** 檢查各軌道在甚麼時候重疊。[查看時間軸](evidence/guard-timing-live.png)
4. 在另一個副本試改數值。選 **Perfect guard → Inspect → Edit properties**，將 Window 改為 `200 ms`。新建範例的輸入軌會從 400 ms 開始，長度變為 200 ms，Rules 的觸發條件亦會同步。舊備份可以手動建立相同連結。
5. 在遊戲裡實際驗證玩家能否看清預警，以及按鍵、碰撞、音效和停頓是否一致。現有時間軸播放的是設計提示卡，流程試走由人選分支。

[新版連結後的時間軸](evidence/values-guard-time.png)可與下方初版畫面比較。

![初版不同步的例子。共用設計已是 200 ms，獨立輸入軌仍為 160 ms。](evidence/guard-timing-gap.png)

## 保留想法並排除 AI

按卡片右上角的狀態圖示，再按 **Hide from AI**。顯示琥珀色 **Human only** 和閉眼圖示後，仍可閱讀、改動及備份。再次按同一按鈕可恢復。原本的進度和討論都會保留。單純劃掉、收合、改名或標記「待討論」仍容許助理參考這些項目。

| 要保留的內容 | 影響範圍 |
| --- | --- |
| 普通構思卡、便條、圖片卡 | 該卡的文字、留言、附圖、草圖及相連箭嘴會從助理資料中排除 |
| Game Bible 段落或引用它的卡片 | 共用來源及其在各張白板的引用會一起排除。亦可在段落旁按閉眼圖示 |
| 白板 | 在 **Board settings** 或取消選卡後的狀態面板操作。涵蓋該板及所有子白板。獨立的共用來源仍可在其他位置使用。若要一併排除，請直接設定來源 |
| 自訂文件 | 文件標題附近的按鈕管轄其所有段落。繼承限制時，從上層文件或白板恢復 |
| 素材或任務 | 右邊的詳細資料也有閉眼按鈕。由受限制項目直接帶出的任務可能會跟隨來源隱藏 |

![在卡片上管理 Human only，保留原來的進度和討論。](evidence/guard-private-live.png)

- 以 **Static snare** 和 **Crystal overload** 為例。按 **Board brief** 查看工作稿，它們應該消失。再選 **Perfect guard**，在 Chat 輸入 `Check project`，打開 **Review message → Project context → Exact context**，可以在送出前查閱資料。
- 如果直接選取受限制項目，或多選包含這種項目，Studio 會停用這次傳送。選取可使用的內容後可繼續。標記前的對話仍可閱讀，但不會自動引用。限制有變時，先前的工作稿和引用需要重新選擇。
- 此設定只控制 Studio 為新訊息和提示整理的資料。已送出的要求、手動另存的文字、已下載的檔案、已在遊戲中顯示的畫面和自行貼回 Chat 的內容不會被追溯刪除。**專案備份包含所有人員可見的原稿**，對外交接請使用已核對的工作稿。

## 共用美術方向

![美術白板。中間帶紫色調色盤的 Lantern dusk 是目前指定的來源。](evidence/guard-art-live.png)

1. 在 **Art direction** 白板按上方的調色盤。選取現有 Game Bible 段落、把選中的構思卡轉成段落，或選 **Create an art direction section** 填寫名稱、配色和限制。可附上參考圖。按 **Use and pin** 把共用來源放在白板上。亦可在 Game Bible 段落旁按調色盤。
2. 點卡片標題 **Lantern dusk** 回到 **Visual language**。先寫必須看見的元素，再寫可判斷的標準。這次用 `#283554` 的靛青陰影襯托 `#FFC56B` 的提燈，要求 64 px 下仍可辨認握柄與火焰。六位色碼旁會顯示色樣。[查看共用段落](evidence/guard-bible-live.png)
3. 在 **Assets → Asset library → Guard lantern · prop → Prompt & handoff** 打開 **Included guidance** 和 **Prompt preview**。勾選的美術方向會加入共用文字和屬性。單次取消勾選，便可以試做其他方向。**Clear art direction** 解除全專案的設定，原段落和卡片仍在。
4. 若要把美術方向的圖片也交給外部工具，在 **Reference image** 選 **Art direction image**。可選擇另一張素材專用參考，或只傳文字。**Copy prompt** 複製文字，**Handoff ZIP** 會打包工作稿和選取的參考圖。這兩個操作均不會啟動模型。
5. 將目前的美術段落設為 **Human only**，其美術指引就會暫停。沒有指定有效美術方向時，Studio 會沿用各素材自己的提示。已保存候選的提示會保留歷史內容。

![生成提示會附有指定的色碼和構圖要求。此例只使用文字，沒有附圖。](evidence/guard-prompt-live.png)

**套用範圍**　圖片、精靈、模型工作稿、角色原稿與 Game UI 的生成要求會使用勾選的美術方向。屬性優先，最多取 1,400 個字元作指引。音效和 Blender 的本機參數建模不使用這段描述。Chat 的 **Smart** 可以為視覺問題只加上目前選項與美術指引。需要跨項目規劃時，企劃摘要會標出美術來源。**Selection only** 保留選取項目本身。只在白板旁邊放一張圖，不會自動採納它的風格。

[調色盤設定](evidence/guard-direction-live.png) · [繁中小視窗](evidence/guard-directions-small.png) · [實際的文字工作稿](evidence/guard-lantern.md)
