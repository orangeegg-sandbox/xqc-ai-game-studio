# Connect an existing game

[繁體中文](engine-bridge.zh-Hant.md) · [Studio guide](guide.md) · [Engine file delivery](guide.md#plan-a-scene-and-hand-it-to-another-agent)

Open a Studio project. In the top bar, choose the arrow next to **Play**, **Preview** or **Connect**, then **Open existing game**. Choose the engine and paste the full path to your game folder. Windows also has **Browse**. The game and Studio project need separate folders.

**Connect game** reads the scene list without launching an editor, installing a plugin or running project scripts. The connection belongs to the local host session. Reconnect after a browser reload. **Disconnect** stops the preview and leaves the game files in place. A shared editor or an imported backup cannot grant access to a local game folder.

| Engine | Folder to choose | What Studio can inspect |
| --- | --- | --- |
| Godot 4 | The folder containing `project.godot` | Nodes, cameras and supported properties in `.tscn` scenes |
| Three.js | A project with `package.json` or a static build with `index.html` | Named HTML elements, glTF and Three.js scene outlines |
| Unity | The project with `Assets` and `ProjectSettings` | GameObject names in text `.unity` scenes and prefabs |
| Unreal Engine | The folder containing the `.uproject` file | Modules, enabled plugins and binary map filenames and sizes |
| Custom | A local project folder | Recognized scene, level and asset files, including named JSON nodes |

Use **Refresh** after external edits. The list skips links and hidden or generated directories. It stops at 1,000 scenes, 25,000 scanned entries or 14 directory levels. The inspector reads UTF-8 files up to 2 MiB. Binary and larger assets may show only file information.

## Check a Godot scene against the Game Bible

1. In Game Bible, write a short requirement and paste a reference image, if you have one. For the example below, the sign should tell players which pier to use.
2. Connect the game. Choose **Game scene** and **Game Bible requirement**. **Read requirement** expands the linked text. Sections marked **Human only** are omitted.
3. In **Inspect**, search for the node by name, path or type. Choose **Property**, enter a new value and click **Review change**. Check the scene, node, line and before and after values. Only **Apply to scene** writes to the game.
4. Choose **Run & compare**. Keep the game camera or pick a named Camera2D or Camera3D. Choose a resolution, an optional second size, a frame count and a review destination.
5. Approve execution only for a game you trust. **Play scene** opens the selected scene. **Capture & compare** starts a fresh run for each requested size and opens Compare. The capture uses the game viewport. It never records your desktop.
6. A new review uses the linked reference, when available, as A. Captures are B versions. **Capture details** includes the scene, view, dimensions, frame count and scene or build identifier. Select **Run & compare** again to add another version to this review.

![The original sign and a real Godot capture after the change, with two resolutions in version history](studio-plan/evidence/engine-bridge-compare.png)

**Restore previous value** shows the reverse change before you confirm. Studio keeps the most recent property change per game in the local Studio project. It can restore the original file after a reconnect if its contents still match. Another edit in Godot or a source editor will block a stale write or restore. Use version control for longer history.

The inspector edits one explicitly stored value at a time, including single-line captions, line-edit hints, 2D positions, control offsets and numeric values on range controls. It preserves unrelated text and line endings. It does not edit scripts or inherited defaults. Save unsaved work in the native editor before applying a change. Reload the scene there afterward.

## Running local games

- **Godot** needs a compatible Godot 4 executable, imported assets and any compiled C# project dependencies. If discovery fails, set `STUDIO_GODOT` to the absolute executable path before starting Studio. A capture renders at a fixed 60 Hz for up to 240 frames. A scene that changes level or replaces the selected camera during capture may fail verification. The scene identifier covers the selected text scene. Keep linked scripts and assets stable during the test.
- **Three.js and custom web builds** need a built `index.html`, relative local dependencies and Chrome for capture. Package scripts, development servers, remote libraries and worker scripts are unavailable. For Vite, build with a relative base such as `vite build --base ./`. Choose the built entry rather than a source page requiring a development server. Studio serves an immutable snapshot on a separate loopback origin, up to 48 MiB and 1,000 allowed files. Stop the preview when finished. The link expires after 30 minutes.
- **Trust matters.** Godot executes local game code under your account. The temporary runtime profile and filtered environment are not a security sandbox. Run only games you trust. Drop a failed capture by cancelling it. If a capture completed just before cancellation, check Compare before retrying.

## Reproduce the check

From `studio-template`, run `npm run build` and `npm run check:engine-bridge -- --require-godot`. This opens disposable Studio, Godot and Three.js projects, checks the section link and two sizes, restores the original scene bytes and checks the interface in English and Traditional Chinese. Omitting `--require-godot` allows the native capture step to be skipped when Godot is unavailable. No AI account or personal game is needed.
