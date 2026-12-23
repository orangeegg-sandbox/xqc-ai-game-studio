# Hotaru · Lantern Guard

The values file controls the guard window, the moment of impact, recovery, damage and two colours. The players and bridge are original geometry for this timing test. It is a small practice scene, independent of Hotaru Crossing.

**Three.js** — Run `node serve.mjs --open` from this directory with Node.js 22 or newer. On Windows you can also open Play.cmd. This starts a local server for the files in this folder.

**Godot** — Open project.godot with Godot 4.7 or newer. Press F6 on Main.tscn or run the project. The bundled Studio values editor plugin adds a menu item under Project → Tools. To use it in a trusted game, copy only addons/studio_values to that project, enable the plugin, select one node with matching exported variables, choose the JSON and review the changes before applying. Editor Undo restores the old values. This sample reads the JSON at launch. Untick Read Json At Start on the scene root if testing inspector overrides.

**Drill** — Space starts the wind-up. Tap Space again while the diamond is visible. Press J immediately after a successful deflection to counter. R resets the current attempt. In Godot press S for practice speeds and M to reduce camera motion. The browser has a speed button and optional sound. The interval is half open, so the impact instant is too late.

**Check values** — In the browser choose Save report. In Godot press P and open the user data folder from the Project menu. C saves the current native viewport. Open Studio → Plugins → Lantern Guard, select the corresponding engine, then Check game file. Review and save the result. A report compares values read by the game at one point in time. It cannot verify the rest of the game logic.

Update the JSON with the file from Download values, or prepare Game values in Engine files using the default Three.js or Godot folders. Preserve the original project identifier. Importing the Studio backup as a new project creates a different identifier, so export a matching starter from the new copy.
