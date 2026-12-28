# Share a Studio project

[繁體中文](#分享-studio-企劃) · [Studio guide](guide.md)

## Invite someone

1. Save a project. Open **Settings → Collaboration** and choose **This computer only** for another browser on the same machine, or **Internet** for a temporary Cloudflare link. Internet sharing requires `cloudflared` on the host.
2. Choose the **Invitation role**. Check the project title and role before you select **Host session**. The initial setting is Editor for existing co-editing workflows. Choose Viewer or Reviewer for external feedback.
3. Send the link and access code separately. Anyone with both can join using the current invitation role. Keep Studio running while you share.
4. Open **Participants** to change one member’s role, limit their AI access, disconnect someone or end the session. Changing the invitation role sets a new code for future participants. Existing members keep their roles.

| Role | Available in the guest workspace |
| --- | --- |
| Viewer | Read visible Game Bible sections, Canvas boards and cards, current comparison images and feedback. Search shared entries. |
| Reviewer | All Viewer features, plus new comments on sections, boards and cards and pins on current comparison images. |
| Editor | Edit and export the full project, including **Human only** material. Upload files, use the shared chat and run supported previews. Invite only trusted co-designers. |
| Host | Manage invitations and permissions. The host keeps control of local files, private chat history, provider setup and connections to external game folders. |

Viewer and Reviewer receive a separate read view. They cannot fetch the raw project, previous versions, shared chat, provider settings or arbitrary image files. Human only entries, protected media and linked copies are excluded by the project visibility rules. Check public text, screenshots and comments for anything you copied there by hand. A role change cannot recall content somebody has already seen or downloaded.

## Review and edit

![A reviewer pins a lighting note to the current image](studio-plan/evidence/reviewer-pin.png)

- **Game Bible** and **Canvas** use a reading list. On a small screen choose an item from the dropdown. A Reviewer can post a comment with **Ctrl+Enter** or **⌘+Enter**. Editors can reply or resolve comments using the section’s comment bubble or the board or card discussion.
- In **Compare**, click a point on A or B, type a comment and post it. Keyboard activation places a pin in the centre. **Enlarge image** opens the full resolution in a scrollable area. Each pin keeps its image version. If the host changes a frame, check the new picture and mark it again. Older notes remain in the host’s version history.
- Comments and pins are saved in the project and its backups. A stale post is rejected if the design changes while it is being sent. Read the latest version and retry. A draft stays in the current view until you leave it.
- Editors share a cursor on the same board or Game Bible section. The Bible position is approximate when text wraps differently between windows. Turn off **Participants → Share my cursor** to stop sending yours. Positions expire when idle and never enter project history. A participant’s current tab remains visible. Concurrent edits still use revision checks and the existing conflict review.
- Ask an editor to save before changing their role. This cancels active requests, refreshes their workspace and replaces the access code. Disconnecting someone also replaces the code. The session ends after 12 hours or when the host closes it.

## Control AI access

The room has one shared conversation. While it runs, the host can [start other private chats](guide.md#run-chats-in-parallel). A shared conversation cannot request [game file access](game-code.md#write-game-files-in-chat), even when guest AI is enabled. Private file reviews, permissions and code turns stay out of the shared chat.

**Guest AI access** starts off. Eligible editors can use the offline planner while the switch is off. When the host enables it, only editors set to **Follow session** can send chat and image requests using the host’s allowance. An editor who joined directly follows the session setting. A participant promoted to Editor starts at **Local only**. Viewer and Reviewer never have provider access.

Switch an editor to **Local only** to revoke their provider access and rotate the invitation code. Turning off guest AI revokes all guest provider grants. Revocation cancels pending requests where possible. Requests already processed may count against the host’s allowance. Image generation still requires a separate explicit action for each image.

# 分享 Studio 企劃

[使用指南](studio-plan/guide.zh-Hant.md)

## 邀請團隊

1. 儲存企劃，在 **設定 → 協作** 選擇只限本機的連線，或透過 Cloudflare 建立臨時網上連結。網上分享需要主機已安裝 `cloudflared`。
2. 選擇邀請角色並確認企劃名稱。為沿用現有共同編輯流程，預設邀請角色為編輯者。只想收集意見時，請先選擇檢視者或審閱者。
3. 分開傳送連結與加入碼。取得兩者的人可用目前的邀請角色加入。分享期間請保持 Studio 開啟。
4. 在 **參與者** 管理個別成員的角色及 AI 使用權、移除成員或結束協作。更改邀請角色會更換加入碼，已加入的成員保留原有角色。

| 角色 | 權限 |
| --- | --- |
| 檢視者 | 搜尋及閱讀可分享的 Game Bible 段落、畫布與圖卡、目前的對照圖片和意見。 |
| 審閱者 | 享有檢視者的權限，並可在段落、畫布和圖卡留言，以及在對照圖片上標記位置。 |
| 編輯者 | 可編輯及匯出整個企劃，包括 **Human only** 內容，也能上傳檔案、使用共用聊天和執行支援的預覽。只應邀請信任的合作夥伴。 |
| 主機 | 管理邀請與權限，控制本機檔案、私人聊天記錄、供應商設定及外部遊戲資料夾的連線。 |

檢視者及審閱者使用獨立的閱讀介面，無法下載完整企劃、舊版本、共用聊天、供應商設定或任意圖片。系統按企劃的可見範圍隱藏 Human only 項目、受保護的媒體及相關副本。請另行檢查手動複製到公開文字、截圖和留言的內容。更改角色無法收回對方已看過或下載的資料。

## 審閱與編輯

![手機上的審閱介面與燈光標記](studio-plan/evidence/reviewer-phone-zh.png)

- 在 **Game Bible** 或 **畫布** 左側清單選擇項目。小螢幕使用下拉選單。審閱者可按 **Ctrl+Enter** 或 **⌘+Enter** 發佈留言。編輯者可用段落旁的留言圖示或畫布與圖卡的討論區回覆、標記已解決。
- 在 **比較** 點選 A 或 B 圖片上的位置，再輸入及提交意見。用鍵盤啟動圖片按鈕時會標記中心。選擇 **放大圖片** 可捲動查看原始解像度。每個標記屬於指定版本。主機更換畫面後，請重新檢查圖片及標記。主機仍可在版本記錄查看舊意見。
- 留言和標記會儲存在企劃及備份中。提交期間如企劃已有變動，請先檢查最新內容，再次提交。未送出的草稿只保留在目前的畫面。
- 編輯者可在同一畫布或 Game Bible 段落看到彼此的游標。不同視窗的換行會影響文字位置，游標只顯示大約位置。關閉 **參與者 → 分享我的游標** 即可停止分享個人位置。游標閒置後會消失，位置不寫入企劃記錄。參與者仍可見彼此所在的分頁。同時編輯仍會檢查版本及提示處理衝突。
- 更改角色前請先讓對方儲存。更改角色會取消進行中的請求、重新載入對方的工作區及更換加入碼。移除成員也會更換加入碼。協作最長維持 12 小時，主機可隨時結束。

## 控制 AI 使用權

協作房間共用一個對話。處理訊息期間，主持人仍可[另開私人對話](studio-plan/providers.zh-Hant.md#同時處理多個對話)。即使已開啟訪客 AI 使用權，共用對話也無法取得[遊戲檔案權限](game-code.md#在對話編輯遊戲檔案)。私人檔案檢閱、權限及程式修改回合不會在共用對話顯示。

訪客 AI 使用權預設關閉。編輯者仍可使用本機規劃器。主機開啟後，只有選擇 **跟隨協作設定** 的編輯者能用主機額度傳送聊天和圖片請求。直接以編輯者身份加入的成員會跟隨協作設定。從其他角色升為編輯者時預設為 **只限本機**。檢視者和審閱者均不能使用供應商。

將個別編輯者改為 **只限本機** 會撤銷其供應商使用權及更換加入碼。關閉訪客 AI 使用權會撤銷所有訪客的供應商使用權。系統會嘗試取消進行中的請求，供應商已處理的部分仍可能扣除額度。每張圖片仍須逐次明確操作才會生成。
