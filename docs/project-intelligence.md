# Project Intelligence · Skills and rules

[繁體中文](#專案技能與規則) · [Studio guide](guide.md) · [Project files](project-files.md) · [Game code](game-code.md)

In a saved project, open **Settings → Skills & rules**, click the books beside **Project access** in Chat, or type `/skills`. The same manager is available in Project Intelligence. Each Studio project has its own collection.

| Save this | Where it belongs | How Studio uses it |
| --- | --- | --- |
| How to rig a pixel character for a 3D scene | Project skill | Loads the technique for related work or when you name it. |
| Character height is 64 px | Project rule | Adds a Game Bible section, records the decision and checks new requests against it. |
| One boss needs a 96 px silhouette | One-time exception | Applies to one request. The next request starts from the saved 64 px rule. |
| A discarded approach | Human only | Stays available to people in the full editor. Studio excludes it from new AI requests. |

## Add a project skill from Chat

1. Attach a single `SKILL.md`, Markdown reading or text file and type **Add this project skill**. You can also use **Save reply as project skill** under an assistant response. The local setup preview works without a model account.
2. For a public GitHub Markdown file, type `/skill` followed by its file URL. Choose **Load from GitHub** to request that single document. A GitHub folder link looks for `SKILL.md` in that folder. For a different website, keep its HTTPS link as the citation and paste the useful passage. Use a link without query parameters, fragments or account data.
3. Review the name, description, activation mode and actual text. Use a short name such as `pixel-rig`. Add trigger phrases such as `rig, rigging, 骨架` to narrow automatic matching. Without phrases Studio uses the skill name and description.
4. Choose **Save project skill**. In a fresh conversation, type `Use $pixel-rig to plan the traveller's walk cycle.` Inspect the matching text above the message box before sending. **Local planner** can show the reference without contacting a provider.

![The project skill editor shows the imported name, trigger phrases and Markdown instructions for rigging a character.](studio-plan/evidence/project-skill-editor.png)

You can also type a short skill directly in Chat.

```text
/skill pixel-rig: Split the torso and limbs. Place pivots on whole pixels. Check the silhouette at game size.
```

**By name only** waits for `$pixel-rig`. **Disabled** stops matching in Studio. **Human only** removes a skill from new Studio agent context. Use the pencil to revise a skill. The name stays fixed so native destinations remain unambiguous.

A project holds up to 40 skills. Use up to 24,000 characters per skill. Chat includes up to three matches, normally up to 4,000 characters each. A single explicit match can include the full reading. Review the message to see excerpts or omitted matches. **Selection only** and a standalone brief keep project guidance out. Text supplied to a provider may be retained under that provider's policy.

## Install a copy for a coding agent

Saving a Studio skill and installing a native copy are separate actions. Only the host can manage skills, confirm rules and install files.

1. Open **Project skills** and choose **Native destination**.
2. Click **Preview install** on the skill. Verify the project root, relative path and entire file. Only approve material you trust.
3. Choose **Install for this project**. Reopen the project in your coding tool if it needs to refresh skill discovery.

| Coding tool | File relative to the saved Studio project |
| --- | --- |
| Codex | `.agents/skills/pixel-rig/SKILL.md` |
| Claude Code | `.claude/skills/pixel-rig/SKILL.md` |

The destination is the folder shown by **My projects → ⋯ → Open in File Explorer**. Connecting an external game leaves that separate game folder unchanged. Global agent settings stay untouched. Studio writes one text file with the skill's name, description, body and optional citation. It skips other frontmatter, scripts, tools and supporting files. Adapt steps that depend on missing files.

**Native copies** shows files installed by this Studio profile. These are separate snapshots. Editing, disabling, hiding, restoring or deleting a Studio skill leaves installed copies in place. Use **Review update** or **Review removal** for each destination. Studio refuses to overwrite unrelated or externally changed files. A design backup includes the saved skill definitions. Restoring a backup cannot install a native copy or grant ownership of a file.

## Confirm and revise a rule

In Chat, type `I decided the character needs to be 64px.` or use the explicit form below.

```text
/rule Character height = 64 px
```

Check the proposed title, value, aliases, reason and destination. Choose an existing page or create **Art direction**. Select **Confirm project rule** and **Open in Game Bible**. Studio uses one dedicated section and one decision with revision history. The current visible value is also indexed in `.gamestudio/README.md` for external agents.

![The rule preview shows the 64 px value, its reason and the proposed Art direction page before confirmation.](studio-plan/evidence/project-rule-editor.png)

Try `Rig a 96px hero for a 3D scene.` Even in Auto, a detected conflict pauses before the request reaches the provider.

- **Follow rule and send** sends the corrected text shown in the preview.
- **Send as exception** keeps the requested size for that turn. The saved rule remains 64 px.
- **Cancel** leaves the draft in Chat.

![A conflicting 96 px request beside the 64 px Game Bible rule, with a preview of the corrected message.](studio-plan/evidence/project-rule-conflict.png)

If a model introduces a new conflicting value in a proposed design edit, Auto stops for review. Choose **Revise to follow rules**, **Approve one-time exception** or **Cancel plan**. Accepting an exceptional design can leave a finding in **Checks** for later review. An exception never grants permission to regenerate media or write game code.

Character artwork, [asset prompts](studio-plan/evidence/project-rule-asset.png) and individual batch generation use relevant rules. **Follow rule** edits the prompt. **Allow once** permits that draft only. Changing the prompt invalidates the choice. Generation still needs its own click. A prompt constraint cannot guarantee the dimensions of a generated image. Check the resulting sprite at game size.

Open **Project rules → Revise** or use the rule button on the Bible section. Editing the linked text directly in Studio or Markdown pauses the confirmed rule. Choose **Review project rule**, compare the source and use **Use the edited Bible text** when appropriate. Confirm to save a new revision. **Retire decision** stops enforcement while retaining the source as design material. Mark the source **Human only** to exclude that material too.

Matching uses visible names, aliases, explicit assignments and common measurements. It can miss an indirect description or flag a discussion of alternatives. Review the proposed wording, especially when multiple dimensions appear together. For reproducible checks, use a short rule name, an explicit unit and a concrete subject.

## Trace an impact and resume a plan

Chat prioritises the current selection and named items, then follows up to three links across visible records. The context preview shows **Linked through**. The project index has a size limit. Use a specific board, page, selection or tag if records were omitted. A wiki link or a parent page helps retrieve context. **Impact** follows actual uses and declared dependencies.

In [Implement in game](game-code.md), review the selected files. [Local impact](studio-plan/evidence/project-code-impact.png) lists linked design entries and possible identifier matches with filenames and line numbers. These hints are computed locally. Check comments, units and actual runtime behavior before applying a change.

Use **Create task** on a reply containing numbered steps or suggested checks. Choose **Use steps as a checklist**, review the notes and save. You can also write `- [ ] Position the pivots` directly in task notes. Check off completed work. **Resume in Chat** opens a draft for the next unchecked step, with the task and criteria in context. Review before sending. Progress is stored in the task's Markdown and follows design backups.

![A task with one step complete and two steps left. Resume in Chat continues from the next unchecked step.](studio-plan/evidence/project-steps.png)

---

## 專案技能與規則

在已儲存的企劃開啟「設定 → 技能與規則」，或按對話「企劃權限」旁的書本圖示。輸入 `/skills` 可管理技能，`/rules` 可查看已確認的規則。每個專案各自保存。

### 把參考文章或技能加到目前專案

1. 在對話附上一個 `SKILL.md`、Markdown 或文字檔，再輸入「新增專案技能」。亦可按助理回覆下方的「把回覆儲存為專案技能」。預覽在本機完成，毋須模型帳戶。
2. 輸入 `/skill` 加上公開的 GitHub Markdown 檔案網址，按「從 GitHub 載入」才會下載該檔案。資料夾網址會尋找該處的 `SKILL.md`。其他網站可保留 HTTPS 出處並貼上摘錄。請移除連結中的帳戶資料、查詢參數及錨點。
3. 例如把像素角色的立體骨架流程命名為 `pixel-rig`，在觸發詞填入 `rig, rigging, 骨架`。核對步驟後按「儲存專案技能」。也可直接在對話輸入以下指令。

```text
/skill pixel-rig: 把身體和四肢分層。關節支點對齊整數像素，再用遊戲實際尺寸檢查輪廓。
```

4. 在新對話輸入「用 $pixel-rig 規劃主角的步行動畫」。按輸入框上方的摘要即可檢閱本次引用內容。「僅限指定名稱」只會在明確指定時載入。「已停用」或「僅供人員參考」可停止 Studio 在新要求中使用該技能。只選取目前項目或使用獨立工作稿時，專案指引會保留在本機。

每個企劃可保存 40 項技能，每項最多 24,000 個字元。對話一般最多選取三項，每項 4,000 個字元。只指定一項且沒有其他配對時可載入全文。留意檢閱畫面的摘錄提示。

![窄視窗中的專案技能管理，顯示目前專案名稱、使用方式及安裝位置。](studio-plan/evidence/project-skills-zh.png)

### 安裝到本專案的程式助理

只有主持人可管理技能、確認專案規則和安裝原生副本。選擇「原生安裝位置 → 預覽安裝」，核對路徑及全文，再按「只為此專案安裝」。Codex 使用 `.agents/skills/pixel-rig/SKILL.md`，Claude Code 使用 `.claude/skills/pixel-rig/SKILL.md`。兩者均位於「我的專案 → 在檔案總管開啟」所指的 Studio 企劃資料夾。全域設定與另行連接的遊戲資料夾維持原樣。

安裝只會寫入預覽中的文字檔。原技能的腳本、工具權限、額外資料和其他檔案不會安裝。只有可信內容才應交給其他程式助理。「原生副本」與 Studio 內的技能分開管理。在 Studio 隱藏、修改或刪除後，已安裝檔案仍會保留。請逐一檢閱更新或移除。外部已有的同名檔案及經其他工具修改的檔案會維持原樣。還原設計備份時不會安裝技能。

### 確認角色高度及處理例外

在對話輸入「我決定角色高度是 64 像素」或 `/rule 角色高度 = 64 px`。核對名稱、數值、別名、原因和美術文件，再按「確認專案規則」。Game Bible 會保留一個段落，設計決策會保留歷次修訂，對外的 `.gamestudio/README.md` 亦會列出可見的現行規則。

試輸入「為 96px 的主角設定骨架」。偵測到衝突時，即使在 Auto 也會先詢問。選擇「按規則送出」會採用預覽中的 64 px。「以單次例外送出」只接受這次 96 px 的要求。「取消」會保留草稿。如果衝突由助理提案引入，Studio 也會暫停讓你修訂、批准例外或取消。

角色原稿及素材生成會顯示相關規則。修改提示後需重新確認例外，每次生成仍需獨立按鈕操作。規則配對依據名稱、別名、數值及常用單位。較間接的描述可能需要人工核對。請在遊戲實際尺寸檢查成品。

直接編輯來源段落或 Markdown 後，舊規則會暫停。到「核對專案規則」比較文字，按需要採用已修改內容，再確認新版本。停用決策會保留原文。如要阻止助理讀取原文，請同時把段落設為僅供人員參考。

### 追查影響和繼續實作

對話從目前選取或點名的項目沿可見關係追查最多三層。檢閱訊息時可查看「經由」的路徑。文件連結可協助查找資料，正式影響範圍則根據實際引用及已設定的依賴計算。[在遊戲中實作](game-code.md#從遊戲聖經實作需求)會在本機列出已選檔案內可能相符的名稱和行號。仍需在實機驗證行為。

在助理回覆按「建立任務」，將編號步驟轉為清單，或在任務筆記直接寫入 `- [ ] 對齊關節支點`。勾選已完成的步驟。重新開啟企劃後按「在對話繼續」，會把下一個未完成步驟帶到對話。確認送出後才會使用助理。清單會隨設計備份保存。
