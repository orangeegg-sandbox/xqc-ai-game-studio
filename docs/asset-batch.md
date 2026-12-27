# Make and check a batch of assets

[繁體中文](#批次製作與檢查素材) · [Set up providers](guide.md#choose-a-model-and-asset-providers) · [Engine files](guide.md#plan-a-scene-and-hand-it-to-another-agent)

Use **Assets → Asset batch** in a saved project. The host can prepare several images, sprites and 3D models in one list. Create at least one image, sprite or model brief in the library first. **Human only** items and protected images stay out of this workflow. Audio has a separate [event mixer](studio-plan/clips-and-cues.md).

## Turn one image into an icon and a prop

1. Import an image into the library. Use a transparent PNG for a clean silhouette. Create a Sprite brief and a 3D model brief.
2. Open **Asset batch**, check both briefs, and click each row to set it up. Choose **Local · pixel art** for the sprite and **Local · 3D relief** for the model. Under **Source image**, choose the imported version for each. You can also use a brief's reference or the project's art direction image.
3. Set **Longest edge** to 64 px for the icon and 96 px for the prop. **Depth** is a percentage of the longer edge. If the Game Bible art guide lists colours like `#08684C`, **Match guide palette** maps the image to those colours. Leave it off to keep more shading.
4. Click **Run local**. Studio processes local requests in order on a worker. **Pause after this item** lets the current conversion finish. Use **Run local** again to resume pending items. Resolve a row's error and use **Build candidate** to retry just that row.
5. Choose **View asset** and rotate the model. The GLB has a textured front, back and sides extruded from the opaque silhouette. This works well for relief signs, coins and cut-out props. An opaque rectangular image produces a rectangular slab. Use Blender or a modelling provider for a fully sculpted object.
6. Choose **Select for export** only when satisfied. Generation keeps the existing export choice. Identical content reuses its current candidate. **Engine files** uses the chosen version.

![Local sprite and model conversions queued beside two separate provider requests](studio-plan/evidence/asset-batch.png)

![The sample lantern rendered as textured geometry in the 3D viewer](studio-plan/evidence/pixel-relief.png)

## Generate one asset with a provider

Choose an individual row. Check **Generator**, **Source image**, **Generation prompt** and the art direction. Open **Full prompt** when a guide is included. Prompt changes are saved to the asset. Each **Generate once** click submits only the displayed item to the named provider. The local batch action cannot submit a provider request. Closing a dialog or interrupting a request may still leave a charge at the provider.

- **Codex Image** uses the installed ChatGPT-authenticated Codex CLI. **Gemini API** uses the host configuration. **Prompt & handoff** in the main library also supports interactive AGY and a ZIP for other tools.
- **Meshy CLI** is optional. Use an installed, signed-in official [0.8 series CLI](https://github.com/meshy-dev/meshy-cli) from 0.8.6. Studio looks in the usual Windows npm location. If needed, set the host variable `STUDIO_MESHY_CLI` to the absolute path of `meshy-cli/dist/index.js` and restart Studio. Check **Settings → Providers** and the project's tools. Studio runs the installed CLI without a shell. Keys and raw provider responses stay out of project prompts and exports.
- Meshy can generate an image with `gpt-image-2` or `nano-banana-2`. For a model, text produces an untextured preview. A reference uses image-to-3D with 2K colour and a texture prompt. Both request Smart Topology with the selected target of 100–30,000 triangles. Meshy accepts up to 800 characters here including art direction. [Provider prices](https://docs.meshy.ai/en/api/pricing) can change. Make sure your account covers the request.
- After submission the task ID appears. **Check result** waits for that existing job. If the connection drops, reopen the same batch from the same browser profile and use **Check result**. **Forget task** removes the local queue entry for that submission. It does not cancel a job in Meshy. If submission is uncertain, check the Meshy account before requesting another generation. Studio never automatically submits a second generation.
- Studio accepts a single bounded PNG or a self-contained static GLB for this connector. If a model is too large, animated or uses unsupported extensions, keep the original at the provider and import an optimized compatible version. The installation and request contracts have offline tests. No paid Meshy task was required for those tests.

## Check consistency

Select assets, open **Consistency** and click **Run checks**. These checks run locally on the latest candidate of each selected asset. Leave a target dimension empty to ignore that axis. A model's triangle budget is set on its Generate panel.

- Images show size, estimated opaque coverage and dominant colours. A sprite touching an edge or lacking transparency is flagged for review. Sheets and full-bleed illustrations can intentionally reach a boundary.
- Palette checks use up to 32 explicit six-digit hex colours in the active art guide. Studio samples visible pixels and flags a mismatch if over 20% are at least 52 RGB units from every guide colour. Use this as a visual review aid. It cannot judge composition, originality or character identity.
- Models show triangle count, embedded texture count and file size. Geometry above budget and files without embedded textures get a warning. Preview materials in the target engine before shipping.
- Batch settings, selected IDs and pending task references stay in this browser's local preferences for the project. No prompts or access keys are stored there. Design briefs and committed candidates live in the Studio project.

![A local consistency check flags the 1,084-triangle lantern against an intentionally low 200-triangle budget](studio-plan/evidence/asset-checks.png)

---

## 批次製作與檢查素材

主機可在已儲存的專案開啟「素材 → 素材批次處理」。先在素材庫建立圖片、精靈圖或模型的簡介。「僅供人員參考」的素材和受保護圖片會被排除。聲音則使用[事件混音器](studio-plan/clips-and-cues.md)。

1. 匯入一張透明 PNG，為圖示和 3D 道具各建立一項素材。開啟批次處理，勾選兩項素材，再按各列設定。
2. 圖示選「本機 · 像素圖」，模型選「本機 · 3D 浮雕」。兩者均選剛才的圖片版本。設定長邊、模型厚度和三角形預算。如美術方向有 `#08684C` 等六位數色碼，可勾選套用指引色盤。
3. 按「本機批次執行」依次製作。可選「完成這一項後暫停」，之後再繼續，亦可單獨重試。浮雕會沿不透明像素輪廓製作有厚度和貼圖的 GLB。若需要完整雕塑造型，請使用 Blender 或 3D 生成供應商。
4. 完成後按「檢視素材」旋轉模型或比較圖片。只有按「選擇匯出」才會更改遊戲採用的版本。
5. 若用 Codex、Gemini API 或 Meshy，先核對每項素材的提示詞、供應商、參考圖和美術方向，再按「生成一次」。本機批次不會啟動外部服務。外部請求可能消耗點數，停止等待不一定能取消已送出的工作。
6. 使用 Meshy 前需在主機安裝及登入官方 CLI 0.8.6 或以上的 0.8 系列版本。可設定 `STUDIO_MESHY_CLI` 指向 `meshy-cli/dist/index.js` 的絕對路徑。文字轉模型提供無貼圖預覽，圖片轉模型使用 2K 貼圖。請先核對[費用](https://docs.meshy.ai/en/api/pricing)。若中斷，回到相同瀏覽器按「檢查結果」取回原有工作。「移除工作紀錄」不會取消遠端工作。若提交狀態不明，請先檢查帳戶，避免重複生成。
7. 開啟「一致性檢查」查看每項素材的最新候選版本。可指定圖片尺寸，檢查透明度、貼邊、配色及模型三角形數量。色盤檢查使用美術方向的前 32 個不重複六位數色碼，當超過兩成可見樣本與所有指定色的 RGB 距離都達 52 時提示複查。請另行檢視構圖及風格。

![小型螢幕上的素材批次設定](studio-plan/evidence/asset-batch-zh.png)
