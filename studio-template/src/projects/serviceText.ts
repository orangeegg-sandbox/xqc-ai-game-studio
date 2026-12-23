// The service and earlier activity logs contain both languages. Translate only
// known system messages at the UI boundary, never project copy or model replies.
const english = new Map<string, string>(
  Object.entries({
    '找不到本機 Aseprite。請設定 STUDIO_ASEPRITE 後重開 Studio。':
      'Aseprite was not found. Set STUDIO_ASEPRITE and restart Studio.',
    '請保留 64 × 64 RGBA、全部標籤及每組 8 格，並檢查有沒有空白格。':
      'Keep the 64 × 64 RGBA canvas, all forward tags and eight visible frames per tag.',
    '無法辨認完整站姿。請使用透明或純色背景。旅人需橫排右側、正面、背面，村民需一張全身像。':
      'Use a clear full-length pose on a transparent or solid background. For travelers, put right, front and back views in one row. Keepers need one pose.',
    'Aseprite 未完成轉換。請檢查版本或原稿後再試。':
      'Aseprite could not convert this artwork. Check the source and application version.',
    'Aseprite 未完成匯出。': 'Aseprite could not finish exporting.',
    '未能開啟 Aseprite。': 'Could not open Aseprite.',
    '鏡頭、角色或路線與基準不符。未套用修改。':
      'The camera, player or routes no longer match the baseline. Nothing was applied.',
    '必須能從兩條路線到達閘口。': 'Both routes must reach the gate.',
    '無法核實完整的引路燈。': 'The full guide light could not be verified.',
    '畫面或設計內容有變更，請重新核對。': 'The frame or design changed. Review it again.',
    '基準已過期，請核對最新版本。': 'The baseline is out of date. Check the latest version.',
    '遊戲檔案已變更，保留手動修改。': 'Game files changed. Manual edits were kept.',
    '找不到原本的審閱及記號。': 'The original review or annotation could not be found.',
    '原始擷取不再符合此次要求。': 'The original capture no longer matches this request.',
    '請在當前實機圖上重新選擇記號。': 'Select a mark on the current game frame.',
    '需要向右移動木箱。': 'Move the crate to the right.',
    '工作副本與要求不符。': 'The working copy does not match the request.',
    '場景版本核對失敗。': 'Scene verification failed.',
    '還原畫面與原版不符。': 'The restored frame does not match the original.',
    '引路燈未完全顯示。工作副本不會套用。':
      'The guide light is still obscured. The candidate was not applied.',
    '工作期間專案被修改，未套用變更。': 'The project changed during processing. No changes were applied.',
    '操作期間遊戲已變更。保留新版本。': 'The game changed during processing. The newer version was kept.',
    '遊戲有其他變更，請重新核對。': 'Other game files changed. Review the current version.',
    '儲存衝突，已保留現有檔案及工作備份。請核對版本。':
      'Save conflict. Both the current file and working backup have been kept. Check the versions.',
    '企劃已更新。請重開最新版本，原有素材保持不變。':
      'The project has changed. Reopen the latest version. Existing assets have been kept.',
    '這份企劃找不到指定的角色版本。': 'This character version is not in the project.',
    '角色素材正在處理，請稍候。': 'Another character operation is in progress.',
    '原稿太小，請使用清晰的全身像。': 'The source is too small. Use a clear full-length pose.',
    '請選擇相同類型的角色。': 'Choose a character of the same type.',
    '角色數量已達上限。': 'The character limit has been reached.',
    '請先從 Studio 開啟 Aseprite 工作副本。': 'Open a working copy from Studio first.',
    '尚未有新修改，請先在 Aseprite 儲存。': 'No new edits found. Save the document in Aseprite first.',
    '轉換期間工作副本已更新，請重新同步。': 'The working copy changed during conversion. Sync again.',
    '這個角色已有 48 版，請新增角色。': 'This character already has 48 versions. Create a new character.',
    '未找到 Windows 版 Codex。可以繼續使用本機企劃及手動審閱。':
      'Codex for Windows was not found. Local planning and visual reviews remain available.',
    '未能核實 Codex 登入。請在 Codex 內完成登入後重試。':
      'Studio could not verify the Codex sign-in. Sign in through Codex and try again.',
    '只支援本機的 ChatGPT 登入。未使用 API 金鑰。':
      'Studio requires a local ChatGPT sign-in. No API key was used.',
    '這個 Codex 版本未提供所需的隔離選項。': 'This Codex version lacks the required isolation options.',
    '已建立獨立 Codex 會話': 'Created a separate Codex session',
    'Codex 正在分析選定內容': 'Codex is reviewing the selected material',
    '此會話不允許模型呼叫外部工具。': 'External tools are disabled for this session.',
    'Codex 未能完成要求。請檢查登入、網絡及額度。':
      'Codex could not complete the request. Check your sign-in and connection.',
    '無法核實圖像會話。': 'Image session could not be verified.',
    'Codex 沒有輸出可核實的原稿。可使用本機原稿或匯入 PNG。':
      'Codex did not return a verified PNG. Trace a concept or import artwork.',
    '未能確定唯一一張新原稿。請從本機匯入。': 'No unique new image was found. Import the artwork manually.',
    '原稿並非由本次會話產生。': 'This image is not from the current session.',
    '意外的額外圖像會話。': 'Unexpected extra image session.',
    '只容許一次生成。': 'Only one generation is allowed.',
    'Codex 回應逾時。沒有套用任何修改。': 'Codex timed out. No changes were applied.',
    'Codex 未能完成圖片。請檢查登入、網絡及額度。':
      'Codex could not complete the image. Check your sign-in and connection.',
    '這次會話沒有提供圖像工具。請使用概念取樣或匯入立繪。':
      'Image tools were unavailable in this session. Trace a concept or import artwork.',
    'Codex 沒有傳回可用結果。請檢查版本和登入。':
      'Codex did not return a usable reply. Check the version and sign-in.',
    '角色版本與位置不符。': 'This version is for a different character slot.',
    'Three.js · 螢火橋': 'Three.js · Hotaru Crossing',
    '不能將渡輪設定寫入外部遊戲。': 'Ferry settings cannot be written to the external game.',
    '找不到對應的螢火橋審閱。': 'The linked Hotaru review is unavailable.',
    '試玩連線已結束或已被取代。': 'This playtest ended or was replaced.',
    '企劃已更新，請重開核對。': 'The project changed. Reopen it to check.',
    '場景檔案已改動，請重新試玩。未取代原圖。':
      'The scene changed. Start a new playtest. The original frame was kept.',
    '請先建立角色及連接螢火橋。': 'Create a character and connect Hotaru Crossing first.',
    '角色類別不符。': 'The character type does not match.',
    '請使用實際遊戲資料夾。': 'Choose a local game folder without links.',
    '螢火橋的程式版本與已核對的版本不符。保留原有圖片，請核對外部遊戲資料夾。':
      'This Hotaru build has not been verified. Check the external game files. Previous images are safe.',
    '這一版螢火橋未支援角色圖集。請使用附有 sprites 的新版本。':
      'Use the Hotaru edition with a sprites folder to try characters in game.',
    '無法讀取螢火橋。請確認 HotaruCrossing 在 Studio 旁邊，並核對 scene.json。':
      'Cannot open Hotaru Crossing. Check that it is beside Studio and verify scene.json.',
    '找不到有效的 HotaruCrossing/design/concept.png。':
      'A valid HotaruCrossing/design/concept.png is required.',
    '遊戲畫面尺寸或版本不符。': 'Frame size or game version mismatch.',
    '請選擇有效視角。': 'Choose a valid camera.',
    '外部遊戲未在指定進度就緒。': 'The external game did not reach the expected stage.',
    '螢火橋未能擷取。請核對 Chrome、WebGL 2 和外部場景。舊圖會保留。':
      'Capture failed. Check Chrome, WebGL 2 and the external scene. The previous frame was kept.',
    '另一個服務曾開始此操作。請核對進度，系統不會自動重送。':
      'Another service started this request. Check the history. Studio did not retry.',
    '已停止，未套用新改動。': 'Stopped. No new changes were applied.',
    '操作未完成。請核對本機檔案及連線，沒有自動重試。':
      'Check local files and the connection. Studio did not retry.',
    檢查復原基準及原畫面: 'Checking the original frame and restore point',
    '驗證工作副本、鏡頭與兩條通道': 'Checking the working copy, camera and both routes',
    已還原並重拍: 'Restored and recaptured',
    '已套用並重拍，等待人手驗收': 'Applied and recaptured. Ready for review.',
    '此企劃已有進行中的工作。': 'This project already has a job in progress.',
    '已收到選定內容，啟動唯讀會話': 'Starting a read-only session for the selected material',
    需要釐清: 'Clarification needed',
    '回覆完成 · 沒有改檔': 'Reply ready. No files changed.',
    '唯讀會話不能套用修改。請先選中實機批註，並明確允許修改。':
      'To allow an edit, select an annotation on the current game frame and authorize the change.',
    '木箱必須向右移動才符合本次操作。': 'This operation only moves the crate to the right.',
    '專案或關卡已變更，請重新核對。': 'Project or level changed. Review the current version.',
    '等待你批准此版本，遊戲檔案未變更': 'Awaiting approval. Game files are unchanged.',
    '請先等候進行中的操作完成。': 'Wait for the current action to finish.',
    '未有可用的 Codex 圖像會話。': 'No Codex image session is available.',
    '這次生成已送出，沒有再次使用額度。': 'This request was already submitted. It was not repeated.',
    '工作已結束或由另一個服務執行。': 'The job ended or is running in another service.',
    '只能還原已套用且版本一致的修改。': 'Only changes matching the applied version can be restored.',
    '企劃已更新。請重新開啟。': 'The project changed. Reopen it.',
    '請重新檢查正確版本的計劃。': 'Review the latest plan first.',
    '已取消計劃，遊戲檔案未變更': 'Plan canceled. Game files are unchanged.',
    '計劃對應的圖片、企劃或遊戲版本已變更。請重新制定計劃。':
      'Images, project or game version changed. Request a new plan.',
    '企劃已更新。請重新核對畫面和要求。': 'The project changed. Review the frame and request again.',
    '所選標記與畫面不符。請重新開啟對照。': 'The selected mark is not on this frame. Reopen the comparison.',
    '對照圖尚未完整載入，請重新開啟畫面。': 'The comparison is still loading. Reopen the review.',
    '批註文字太長。請縮短留言再送出。': 'Shorten the comment before sending.',
    '留言、設計摘要或引用問答有變更，未送出。請重新核對。':
      'The comment, design or quoted exchange changed. Check it before sending.',
    '請先選擇目前實機圖 B 上仍未解決的批註。': 'Choose an unresolved mark on the current game frame B.',
    '需要經核實的渡輪實機畫面。請重新擷取。': 'A verified ferry frame is required. Capture it again.',
    '場景已變更。請重新擷取，原圖仍然保留。':
      'The scene changed. Capture it again. The previous frame was kept.',
    '所選位置未能確定是木箱。請在 B 圖的木箱上重新標記，或改用唯讀討論。':
      'Mark the crate on frame B or continue in discussion mode.',
    '請先在這個專案連接本機 Codex。': 'Connect Codex for this project first.',
    '角色版本已更改，請重新開啟企劃。': 'Character versions changed. Reopen the project.',
    'Aseprite 來源必須保留 64 × 64、RGBA 和指定格數。':
      'Keep the 64 × 64 RGBA source and the required frame count.',
    '原稿缺少動畫格。': 'Animation frames are missing.',
    '原稿的動畫格不完整。': 'The source contains incomplete frames.',
    '原稿含有未能識別的資料。': 'Unrecognized data in the source file.',
    '可編輯原稿已損壞。': 'The editable source is damaged.',
    '找不到分層原稿，請從包含角色原稿的備份還原。':
      'Layered source missing. Restore a backup with the character files.',
    '分層原稿與紀錄不符。': 'The layered source does not match its record.',
    '圖集的尺寸或透明色彩格式不符。': 'Incorrect sprite sheet dimensions or alpha format.',
    '缺少動畫格或圖層。': 'Missing frames or layers.',
    '請保留原來的動畫標籤，幀長須介乎 40 至 2000 毫秒。':
      'Keep the original animation tags and frame durations of 40–2000 ms.',
    '圖格佈局、角色或腳底定位點有變。': 'Frame layout, character type or foot pivot changed.',
    '原稿的角色類型不符。': 'The source belongs to a different character type.',
  }),
);
const chinese = new Map<string, string>(
  Object.entries({
    'Choose a property.': '請選擇屬性。',
    'Result is outside the supported range.': '計算結果超出可用範圍。',
    'Arithmetic needs a number with an optional unit.': '請輸入數字，可附單位。',
    'Multiply a quantity by a unitless number.': '請用不帶單位的數字乘以數量。',
    'Cannot divide by zero.': '除數不能為零。',
    'Division needs matching units or a unitless divisor.': '請使用相同單位，或使用不帶單位的除數。',
    'Use matching units for addition, subtraction and comparisons.': '加減及比較時請使用相同單位。',
    'Enter a formula.': '請填寫公式。',
    'Choose one to eight inputs.': '請選取一至八個輸入值。',
    'Simplify this formula.': '請簡化公式。',
    'Close the parenthesis.': '請補上右括號。',
    'Choose every formula input.': '請選取每個公式的輸入值。',
    'Open the function with a parenthesis.': '函數名稱之後需要左括號。',
    'This function takes two inputs.': '這項函數需要兩個輸入值。',
    'Use A to H, numbers, arithmetic or a supported function.': '請使用 A 至 H、數字、四則運算或支援的函數。',
    'Unexpected text in the formula.': '公式含有不支援的文字。',
    'Use each input or remove it.': '請使用所有輸入值或移除多餘項目。',
    'Result is too small to display.': '結果太小，無法顯示。',
    'Choose every text input.': '請選擇各文字欄位的來源。',
    'Insert each input in braces or remove it.': '在大括號中輸入對應字母，或移除多餘項目。',
    'The resulting rule is too long or empty.': '規則內容過長或為空白。',
    'Timeline links need a value in ms or s.': '請使用以 ms 或 s 表示的時間。',
    'Choose whole milliseconds within the timeline range.': '請使用時間軸範圍內的整數毫秒。',
    'A property is still in use. Unlink it before removing it.': '此屬性仍在使用。請先解除連結再移除。',
    'Circular property link. Choose another input.': '屬性形成循環連結，請選擇其他輸入。',
    'The chain of calculations is too deep.': '相連的計算層數過多。',
    'A linked value is stale. Recalculate before saving.': '連結值過期，請先重新計算再儲存。',
    'Unlink this value in Plugins before removing it.': '請先在插件中解除此屬性的連結再移除。',
    'Human only': '僅供人員參考',
    'The seven declared values must match the exported fields.': '七個數值必須與匯出欄位相符。',
    'Enable a compatible plugin first.': '請先啟用相容的插件。',
    'Turn on this tool in project plugins before using it.': '請先在專案插件中啟用這個工具。',
    'Codex is disabled in this project.': '此專案已停用 Codex。',
    'Check the guard window, impact, recovery and damage before playing.':
      '試玩前請先檢查格擋窗口、命中時間、恢復及傷害數值。',
    'This file belongs to a different project, plugin or engine.': '檔案所屬的專案、插件或引擎不同。',
    'Incomplete value report.': '數值報告並不完整。',
    'More than one constant has this name.': '有多於一個同名常數。',
    'No matching literal constants found.': '找不到名稱相符的常數。',
    'Unexpected value type in this report.': '報告中的數值類型不符。',
    'Choose a matching unit.': '請選擇相符的單位。',
    'Choose a matching numeric property.': '請選擇相符的數值屬性。',
    'Use a six-digit colour.': '請使用六位色碼。',
    'This is a calculated value. Edit its inputs instead.': '此項為計算結果，請修改其輸入。',
    'This event follows a property. Edit the input or unlink it in the timeline.':
      '這個事件連到屬性。請修改來源或在時間軸解除連結。',
    'Choose a visible property with its exact name.': '請以完整名稱指定可供助理查看的屬性。',
    'Choose a new property name.': '請選擇新的屬性名稱。',
    'UI draft restored': '已還原介面草稿',
    'UI draft updated. Play is unchanged.': '已更新介面草稿。試玩仍使用現用版本。',
    'Draft already matches this proposal.': '草稿已符合建議。',
    'Review the UI draft before applying.': '套用前請先檢查介面草稿。',
    'The draft or game has changed. Later edits were kept.': '草稿或遊戲已更改，後續修改已保留。',
    'The screen changed. Review it again before editing the draft.': '畫面已更改，修改草稿前請再核對。',
    'The proposed UI changes do not fit this screen. Your draft was kept.':
      '介面建議不適用於這個畫面，已保留草稿。',
    'This selection changed. Reopen it before sending.': '所選內容已變更，請重新選擇後再發送。',
    'Choose the matching UI screen.': '請選擇相符的遊戲介面。',
    'The game sprites differ from the bundled artwork. Use Assets instead.':
      '遊戲原稿與隨附版本不符，請從素材匯入。',
    'Choose a reference for this screen.': '請為這個畫面選取參考圖。',
    'The game or project changed. No layout was applied.': '遊戲或企劃已變更，未套用版面。',
    'This version of the game does not support sprite labels.': '這個遊戲版本不支援角色圖示。',
    'The game or project changed. No mix was applied.': '遊戲或企劃已變更，未套用混音。',
    'The game already uses this mix.': '遊戲已使用這份混音。',
    'This audio clip is missing or damaged.': '這段音訊遺失或損壞。',
    'Invalid WAV data.': 'WAV 資料無效。',
    'Audio clip does not match this version.': '音訊與此版本不符。',
    'Unexpected set of audio clips.': '音訊與企劃紀錄不符。',
    'Change the clip timing first.': '請先更改片段時序。',
    'Another save is in progress. Retry after it finishes.': '另一個儲存正在進行。完成後請重試。',
    'Project is too large. Split it into smaller chapters.': '企劃過大。請分拆成較小的章節。',
    'Too many images in this project.': '此企劃的圖片數量已達上限。',
    'Project media limit exceeded.': '企劃素材超出容量上限。',
    'Image missing. Keep the original or restore a backup.': '缺少圖片。請保留原檔或還原備份。',
    'A newer revision exists. Export your draft or reopen the saved version.':
      '已有較新版本。請匯出草稿，或重開已儲存的版本。',
    'This project uses an unsupported version. The original was left untouched.':
      '不支援此企劃版本。已保留原檔。',
    'Image is damaged.': '圖片已損壞。',
    'Unexpected set of images.': '圖片與企劃紀錄不符。',
    'Project no longer exists.': '企劃已不存在。',
    'Limit of 350 images or 60 MB per project.': '每份企劃最多 350 張圖片，媒體總容量上限為 60 MB。',
    'A capture is in progress.': '正在擷取實機。',
    'Studio could not complete this operation. Check local storage and try again.':
      '操作未完成。請核對本機儲存空間再重試。',
    'Studio request failed.': 'Studio 操作失敗。',
    'Session unavailable.': '暫時無法連接 Studio。',
    'Scene changed while capturing. No new image was published.': '擷取期間場景有變。未加入新圖片。',
    'Reopen the local Studio session.': '請重新開啟本機 Studio。',
    'Invalid JSON. The original project is unchanged.': 'JSON 無效。原有企劃保持不變。',
    'Data is too large.': '資料過大。',
    'Project changed. Reopen before connecting.': '企劃已更新。請重開再連接。',
  }),
);

export function serviceText(message: string, language = document.documentElement.lang) {
  if (language === 'zh-Hant') return chinese.get(message) ?? message;
  const light = /^兩條通道均通過，引路燈可見 (\d+)\/15。核對檔案版本。$/.exec(message);
  if (light) return 'Both routes passed. Guide light ' + light[1] + '/15. Checking file versions.';
  return english.get(message) ?? message;
}
