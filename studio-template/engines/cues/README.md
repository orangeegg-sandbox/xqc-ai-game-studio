# Play this cue

Serve the extracted directory with your usual local static server. For example, run `python -m http.server 8080 --bind 127.0.0.1` here, open [the example](http://127.0.0.1:8080/), then click **Play**. The example needs no Studio connection or third-party libraries.

For a browser game, keep these files together and substitute your own DOM elements. A Three.js game can use a canvas texture and set `texture.needsUpdate = true` during playback.

```js
import { loadCue } from './cues/player.mjs';
const cue = await loadCue(new URL('./cues/cue.json', import.meta.url));
const canvas = document.querySelector('#actor');
const target = document.querySelector('#action');
cue.draw(canvas);
target.addEventListener('click', () => cue.play({ canvas, target }));
window.addEventListener('pagehide', () => cue.dispose(), { once: true });
```

Use `cue.stop()` to interrupt a run. `cue.play` accepts optional `onCue(event)` and `onEnd()` callbacks. Events play once. A clip exported on its own respects its loop setting.

For another engine read `cue.json`. Draw each source rectangle from `clip.sheet` for its `durationMs`. Coordinates are pixels from the top left. Frames start at zero. At `event.atMs` from the start of the clip, play `mix.wav` once and apply the UI effect to the element matching `event.ui.screen` and `event.ui.layer`. With no clip, the cue fires immediately. A null layer means the entire interface. The sample uses a stand-in UI target. Your game owns its UI and trigger logic.

The WAV includes track delays, pitch and gain plus the event master. For a custom mix, use the individual track files instead. Delays are in milliseconds, pitch in semitones and gain from 0 to 100. Muted tracks are omitted. See `media` for asset and version IDs, paths and recorded credits.

## 繁體中文

解壓縮後，以本機靜態伺服器開啟此資料夾，按「Play」試播。瀏覽器遊戲可沿用上方範例，換成自己的角色畫布和介面元素。

在其他引擎讀取 `cue.json`。從左上角按像素裁取 `clip.sheet` 的各幀，依 `durationMs` 播放。幀索引由零開始。到達 `event.atMs` 時播放 `mix.wav`，並在 `event.ui` 指定的畫面或圖層套用效果。範例以示意按鈕代替遊戲介面。混音已包括音軌延遲、音高和音量，若自行混音則使用各音軌檔案。素材來源和署名載於 `media`。
