# Connect an existing game

[繁體中文](engine-bridge.zh-Hant.md) · [Studio guide](guide.md) · [Engine file delivery](guide.md#plan-a-scene-and-hand-it-to-another-agent)

Open a Studio project. In the top bar, choose the arrow next to **Play**, **Preview** or **Connect**, then **Open existing game**. Choose the engine and paste the full path to your game folder. The game and Studio project need separate folders.

On Windows, **Browse** opens the File Explorer folder picker. Use the address bar or search to find the game root, then choose **Select Folder**. This fills **Game folder**. **Cancel** preserves the previous path. Check the path before choosing **Connect game**.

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

## Bring a screenshot back from Unity, Unreal or a custom engine

Select a saved Unity scene under `Assets`, an Unreal map under `Content`, or a recognized custom scene such as `Harbor.level.json`. Choose a Game Bible requirement and open **Capture kit**. Unity and Unreal run in their own editors. Studio leaves the game folder untouched.

1. Keep **Screenshot only** or choose an enabled [value plugin](../studio-template/engines/guard/plugins.md) under **Game values**. All its fields need visible Game Bible properties. Choose a new review or an existing linked review.
2. Click **Download kit** and extract it outside the game. Read the included [instructions](../studio-template/engines/capture/README.md) and helper. The request references the saved scene and requirement. The optional `design-values.json` contains the values to compare against.
3. Use the helper for your engine to record a PNG and the actual game values. Leave the original image intact. In Studio, choose or drop `capture.png` and `report.json` together. Review the picture and field differences, then click **Import into Compare**.

| Engine | How to supply a numeric `price` |
| --- | --- |
| Unity 6 | Copy `StudioCapture.cs` into an unused `Assets/Editor` location in a trusted project. Enter Play mode with the saved scene active. Select a GameObject with a serialized MonoBehaviour field named `price`. Choose a capture command under **Studio**, then select the extracted `request.json`. |
| Unreal Engine 5 | Stop Play, frame the map and select an actor with a `price` editor property. With the Python Editor Script Plugin enabled, run `studio_capture.py` from the extracted kit. The report records the editor value and level viewport. |
| Custom | Save `capture.png` and an `observed.json` file beside `request.json`. For the example below, the game emitted `{"scene":"Harbor.level.json","values":{"price":47,"route":"Pier 3"}}`. Run `node collect.mjs` there to create `report.json`. Use the exact scene path and field keys in your own kit. |

![The returned ticket shows 47 coins, compared with a design price of 55. The boarding location matches.](studio-plan/evidence/engine-capture-return.png)

Unity offers two explicit views. Keep the GameObject with the requested fields selected for either command.

- **Studio → Capture for Studio…** requests the full Game view. Use it for Screen Space – Overlay UI and multiple cameras. Keep the Game view active.
- **Studio → Capture Main Camera for Studio…** renders a single camera offscreen. It requires the Built-in Render Pipeline and one enabled camera tagged `MainCamera` in the active scene. It leaves out Screen Space – Overlay canvases and other cameras. Studio labels this return **Main Camera**.

Both commands create a fresh `Return-…` directory beside the selected `request.json`. Use the PNG and report from that same directory.

Imported images appear as **Manual import**. Plugins keeps the latest check for that engine, and Game Bible keeps the design values. Unreal editor observations appear as a data check. A mismatch can flag a design issue for review. Importing a Studio backup keeps the image and field mappings but clears the previous project's checks.

Studio verifies that the report matches the PNG, scene contents, design and selected plugin. This detects mixed files and stale returns. It does not authenticate external gameplay. Select the same scene, requirement and plugin again after reconnecting. If a source changed, download a fresh kit. Limits are 256 MiB for the scene and 8 MiB for a still PNG up to 4096 pixels per side.

## Reproduce the check

From `studio-template`, run `npm run build` and `npm run check:engine-bridge -- --require-godot`. This opens disposable Studio, Godot and Three.js projects, checks the section link and two sizes, restores the original scene bytes and checks the interface in English and Traditional Chinese. Omitting `--require-godot` allows the native capture step to be skipped when Godot is unavailable. No AI account or personal game is needed.

`npm run check:capture-kit` exercises a browser canvas and the downloaded custom collector, then verifies both Unity view labels and the Unity and Unreal package contents. `npm run check:capture-helpers` exercises the Unreal Python helper with a simulated editor API. Set `STUDIO_TEST_PYTHON` to a Python 3 executable if needed. Set `STUDIO_TEST_UNITY_DATA` to a Unity 6 `Editor/Data` directory to compile the C# helper against its assemblies with `dotnet`. These checks do not launch either editor. A live Unreal viewport remains unverified.

### Optional Unity Play mode check

On Windows, use an already activated Unity 6 installation with a graphics device. Run this from `studio-template` in PowerShell, adjusting the version or installation directory as needed.

```powershell
$env:STUDIO_TEST_UNITY_DATA = Join-Path $env:ProgramFiles 'Unity\Hub\Editor\6000.3.28f1\Editor\Data'
npm run check:unity-capture
```

The [check](../studio-template/scripts/check-unity-capture.mjs) starts a hidden editor with `-batchmode -noUpm`, uses only built-in modules and removes its temporary projects. It accepts no game path. It keeps a sample PNG under `.studio/checks/`.

Unity 6000.3.28f1 on Direct3D 11 rendered [this 640 × 480 Main Camera image](studio-plan/evidence/unity-camera-ticket.png). The test read **47** from both the pixels and the selected object's serialized price. The route was **Pier 3**. Studio imported the pair as a manual version and kept the design price of **55**. The ordinary Game view produced no PNG within the helper's 20-second limit in batch mode. The interactive file picker, full Game view and overlay UI remain unverified.
