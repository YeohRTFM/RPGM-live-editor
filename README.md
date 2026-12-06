# RPG Maker Live Editor v1.4.1

Unofficial add-on for RPG Maker MV and MZ. An HTML overlay toggled with F6 to edit the game state in memory.

## Installing on a compiled game

1. Make a full copy of the game.
2. Put `RPGLiveEditor.js` in `js/plugins/` (or `www/js/plugins/` if the game uses a `www` folder).
3. Add an entry to the `$plugins` array in `js/plugins.js`, keeping the other entries:
   ```js
   {
     "name": "RPGLiveEditor",
     "status": true,
     "description": "Live editor",
     "parameters": {}
   }
   ```
4. Check the array syntax and the commas between entries.
5. Start a game and press F6.

## Tabs

- **Characters**: level, HP/MP/TP, effective parameters and internal parameter bonuses.
- **Gold**: the party's gold.
- **Variables**: game variables (counters, skill points, quest progress…).
- **Inventory**: items, weapons and armors, with their quantities.
- **Snapshot**: session snapshot, comparison with the current state and restore.

## Changelog

### v1.4.1 (fix)

- **Blurry / pixelated text** on some games (notably old MV/NW.js engines), mostly in the bottom bar ("Refresh", "Undo changes"). The overlay is no longer centered with `transform: translateX(-50%)`, which could land on a half pixel, but with automatic margins. A width fallback is provided for engines too old to support `min()`.
- An `image-rendering` imposed globally by the game (e.g. `pixelated`) is neutralized inside the overlay.
- The two buttons of the bottom bar are separated by a small gap.

### v1.4.0

#### Removals
- The **Equipment** and **Skills / States** tabs are removed, along with their write code (`changeEquip`, `learnSkill`, `forgetSkill`, `addState`, `removeState`). They were unreliable and could disturb some games.
- The snapshot no longer captures, compares or restores equipment, skills and states. It covers gold, inventory, variables and, for each character, level/EXP, HP/MP/TP and parameter bonuses.

#### Quantity search (Inventory and Variables)
- A bare number (`5`) finds entries whose name or ID contains `5`, **or** whose quantity/value is exactly 5.
- Operators on the quantity/value: `=5` (exact), `>0`, `<10`, `>=1`, `<=3`. They can be combined with words: `potion >0`.
- For text variables, the text of the value is searched as well.

#### Variables
- "Non-zero values only" is now **ticked by default**.

### v1.3.0

#### Variables tab
- New **Variables** tab to read and edit game variables (`$gameVariables`): counters, skill points, quest progress, etc.
- Names come from the game's database (`$dataSystem.variables`). The ID range is the one accepted by `Game_Variables.setValue`.
- Search by **name** or **ID** (with or without `#`), case- and accent-insensitive, multiple words allowed. The field keeps focus and caret while typing.
- Filters: "Named variables only" (on by default, since many games have hundreds of unnamed variables) and "Non-zero values only".
- **Text** variables (set by script) are edited as text. Values of another type (object, boolean…) are shown read-only.
- Display is limited to the first 200 results to stay fast; use the search to narrow down.
- Variables are included in the **snapshot**: capture, comparison (Snapshot tab) and restore ("Undo changes").
- Numeric values are truncated to integers, as the engine does.
- An empty variable (never used, `null` after loading a save) is treated as `0`, like the engine: only variables that really changed show up in the snapshot comparison.

### v1.2.0

#### Search
- Inventory search covers the **name**, the **ID** (with or without `#`) and the **category** (Items, Weapons, Armors), not only the ID.
- Case- and accent-insensitive: "epee" finds "Épée".
- Several words allowed, in any order: "potion heal".
- Bug fix: the search field lost its listener after the first keystroke. Only the results list is now replaced; the field keeps focus and caret.

#### Ergonomics
- **No more jump to the top** after an edit. The main scroll position, the inner list scroll positions and the open/closed state of "Internal bonuses" are preserved.
- **In-place value updates**: numeric fields are no longer recreated on each change, so the ▲▼ arrows work on successive clicks and the field keeps focus.
- Dependent values are synchronized after each edit: HP/MP and their displayed maximum, effective parameters, bonuses, gold total.
- **Mouse cursor always visible** inside the overlay, even when the game or a plugin hides it (`cursor:none`). The game itself is not modified.

#### Fixes
- `RPGLiveEditor.refresh()` called a non-existent method; it now redraws the overlay.

### v1.1

- Editable effective parameters, in addition to `_paramPlus` bonuses.
- Extended snapshot: gold, inventory, level/EXP, HP/MP/TP and parameter bonuses.
- Snapshot / current state comparison.
- Refresh of several known standard windows.
- Keyboard, mouse, pointer, touch and wheel isolation inside the overlay.
- Console warning if enabled plugins seem to intercept input.

## Limitations

- The snapshot is in-memory only and does not survive closing the game.
- Switches, quests, custom currencies, plugin-added parameters and arbitrary data from third-party plugins are not included.
- Editing an effective parameter uses `addParam` to offset the current value; caps, traits, states or third-party plugins may prevent reaching exactly the requested target.
- Restoring the snapshot restores level/EXP, but does not remove skills that may have been learned through a level change (skills are no longer managed).
- Windows added by third-party plugins cannot all be detected/refreshed automatically.
- Inventory search does not cover item descriptions.
- Does not bypass encryption, protections or integrity checks.
- Test on a working copy. Use must respect the rights and terms that apply to the game.

## Parameters

| Parameter | Default | Description |
|---|---:|---|
| ToggleKey | F6 | Overlay shortcut |
| IncludeEquipped | false | Option passed to gainItem |
| MaxGold | 99 999 999 | Gold limit |
| MaxItemCount | 999 | Quantity limit |
| MaxLevel | 99 | Level limit |
| MaxParameter | 999 999 | Effective parameter limit |

## Developer API

```js
RPGLiveEditor.open();
RPGLiveEditor.close();
RPGLiveEditor.refresh();   // redraws the overlay
RPGLiveEditor.captureSnapshot();
RPGLiveEditor.restoreSnapshot();
RPGLiveEditor.getSnapshotDiff();
RPGLiveEditor.getEngine();
```

## Structure

```text
rpgm-live-editor-v1.4.1/
├── js/plugins/RPGLiveEditor.js
└── README.md
```
