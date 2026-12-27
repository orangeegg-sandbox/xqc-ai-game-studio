# Studio value plugins

A value plugin maps named Game Bible properties to the primitive fields that one game consumes. Studio stores each mapping and its latest checks in the project. A manifest is JSON data. It cannot name a command, a network destination or an output directory. Engine code stays in the game.

## Connect a merchant

1. Create **Hotaru · Linked workshop**. Open **Canvas → Plugins → Install from JSON** and choose [merchant.studio-plugin.json](merchant.studio-plugin.json). Check the field list and install. Each new mapping starts disabled.
2. Map `price` to **Lantern stall · Sale price**, `cost` to **Craft lantern · Unit cost** and `batch` to **Craft lantern · Batch size**. Enable the plugin and choose the engine. The initial values are 55, 41 and 4.
3. Choose **Download values**. Alternatively, prepare **Game values** in **Engine files**, check the destination and review the proposed files. For managed folders keep the manifest with the data. Studio checks previously written hashes before replacing files.
4. Validate the file against the game’s expected project, plugin, engine, version, types and gameplay constraints before applying anything. After the game loads the settings, export the actual in-memory fields and use **Check game file → Save check**. A check is a snapshot. Check again after changing the game.

## Manifest contract

Use UTF-8 JSON, up to 64,000 bytes when installed through Studio. Objects are strict. Extra keys are rejected. Each project supports up to 24 distinct plugin IDs.

| Key | Accepted value |
| --- | --- |
| `format` | `studio-values-plugin-1` |
| `id` | 2–40 characters matching `^[a-z][a-z0-9-]{1,39}$`. Use your own ID for a different game contract |
| `version` | Integer from 1 to 9999. Changing a contract requires a matching reader and fresh reports |
| `name` | Display name, 1–80 characters after trimming |
| `engines` | One to five distinct entries from `three`, `godot`, `unity`, `unreal`, `custom` |
| `fields` | 1–32 objects, each with a unique `key`, a `label`, a `type` and an optional number `unit` |

Field keys match `^[a-z][a-z0-9_]{0,47}$`. The names `constructor` and `prototype` are reserved. A label follows the same length rule as the display name. Units are case-sensitive and may contain letters, digits, underscore, ², ³, %, /, · or a hyphen, up to 20 characters. Studio only exports an enabled mapping when every field has an available, compatible source. Human-only sources and dependent private values are excluded.

| Type | Design property | JSON field |
| --- | --- | --- |
| `ms` | `0.16 s` or `160 ms` | Integer `160` in the range 0–3,600,000 |
| `number` | `55 coins` with `"unit": "coins"`, or a unitless number with no unit | Finite number with magnitude at most 10¹². A value of `25%` mapped with unit `%` exports 25 |
| `colour` | `#ffc56b` | Uppercase six-digit string `"#FFC56B"` |
| `text` | Nonempty property | Trimmed string up to 500 characters |

## Data and runtime reports

An example download for a custom engine follows. Use the actual UUID and engine in the downloaded file. Importing a backup gives the copy its own project ID.

```json
{
  "format": "studio-values-1",
  "project": "4c5276b2-9853-4996-8cc7-5c17247480dc",
  "engine": "custom",
  "plugin": "merchant",
  "version": 1,
  "values": { "price": 55, "cost": 41, "batch": 4 }
}
```

For a shop with whole coins and whole batches, a small reader can validate the contract before updating game state. Pass the project ID from the game's own configuration. This example deliberately allows zero stock.

```js
function readMerchant(text, expectedProject) {
  const data = JSON.parse(text);
  if (data?.format !== 'studio-values-1' || typeof expectedProject !== 'string' ||
      data.project !== expectedProject || data.engine !== 'custom' ||
      data.plugin !== 'merchant' || data.version !== 1) {
    throw new Error('Unexpected merchant file');
  }
  const v = data.values;
  if (!v || Object.keys(v).sort().join(',') !== 'batch,cost,price' ||
      ![v.price, v.cost, v.batch].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1e12)) {
    throw new Error('Expected three nonnegative whole numbers');
  }
  return { price: v.price, materialCost: v.cost, batchSize: v.batch };
}
```

For a runtime report use `studio-runtime-1` with the same identity and the complete set of field names. Read the values from the running game. A minimal exporter for a JavaScript game could use the following function after validation and initialisation.

```js
function merchantReport(config, shop) {
  const { project, engine, plugin, version } = config;
  return JSON.stringify({
    format: 'studio-runtime-1',
    project, engine, plugin, version,
    values: {
      price: shop.price,
      cost: shop.materialCost,
      batch: shop.batchSize,
    },
  });
}
```

Save that text to a local JSON file under 512 KiB. Missing or extra fields, wrong primitive types and mismatched identity are rejected. A difference in a valid field is shown against the current design. Reports are supplied by the game and do not authenticate gameplay. The project retains the latest saved snapshot per engine for each plugin.

For a limited source check, choose a local `.gd`, `.ts`, `.js`, `.mjs`, `.cs`, `.cpp` or `.h` file. The browser recognises simple one-line declarations such as `const PRICE = 55;` and compares matching names case-insensitively. It never evaluates code. Expressions, conditional compilation and actual runtime overrides require an emitted report. Only matching constants, the base filename and check metadata are retained.

## Godot editor

The **Godot test** download includes an editor plugin. In a trusted Godot 4.7 project, copy `addons/studio_values` under the project root, enable the plugin under **Project Settings → Plugins**, and place a Godot values JSON under `res://`. Select one node with matching script exports, for example `@export var price: int = 0`. Open **Project → Tools → Studio · Import game values…**. Review the node and old and new values before applying. Compatible exports include integers, floats, strings and colours. Unmatched fields are skipped. A change to the selection or a previewed property cancels the pending edit. Use the editor’s Undo to restore the previous values.

The supplied guard scene reads its JSON on startup. Turn off **Read Json At Start** on the root to test Inspector overrides. Press **P** to write its runtime report. Other games supply their own reporting code. The starter and editor plugin are separate from installation of the JSON manifest in Studio.

Only the built-in Lantern Guard contract includes playable Three.js and Godot starters. Studio can exchange data with Unity, Unreal and custom projects that have a compatible reader. A new mapping does not install a runner, execute engine scripts, monitor a folder or transmit the game source.

For a screenshot and selected values together, connect an existing game and use [Capture kit](../../../docs/engine-bridge.md#bring-a-screenshot-back-from-unity-unreal-or-a-custom-engine). The [engine helpers](../capture/README.md) produce a matched PNG and report. Approving that pair saves a manual Compare version and updates the latest check. Unity reads serialized script fields during Play. Unreal reads editor properties. Custom games can supply either kind of snapshot.
