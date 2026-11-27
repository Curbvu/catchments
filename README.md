# Catchments

A prototype of a wilderness puzzle game on a hex map, made for a phone. You tend a wild valley one tile at a time. Each season you get a bar of life, every tile costs 1, and what the valley pays at the end of the season is next season's life.

- **Play (graphics):** `/play/`, which uses Flowgrow's 3D island look.
- **Simple game:** `/simple/`, with flat hexes and no graphics, for testing the rules.
- **Home:** `/`, a page that links both.

Both games use the same rules and share one saved run, so you can switch between them mid-run (Menu). Add `?seed=123` to the address to start a fixed valley.

Plain HTML/JS, with no build step and no framework. It is hosted on GitHub Pages by `.github/workflows/pages.yml` on every push to `main`. Dan's settled rules are in [CANON.md](CANON.md), and every number is in `catchments.config.js`.

## How to play

- **Life.**
  - The first spring gives 8 life.
  - Placing a tile from your hand costs 1 life.
  - At 0 life, the season ends.
- **The hand.** You hold 3 tiles (grassland, trees, marsh or river), drawn from the season's own mix. Tap one to select it. Rings on the valley show where it does well:
  - green where it would thrive;
  - gold where it can level up a tile;
  - blue for the river.
- **Placing.**
  - **Open ground:** a tile there starts at level 0.
  - **A tile of the same kind:** it raises that tile a level, if the tile's sun, water and nutrients are in the next level's range.
  - **Specializations:** levels 1 and 3 are one-way picks that cost extra. Grassland and trees have four lines each, and marsh has two.
  - **River tiles** extend the river (next to it) or widen it (on it).
- **Pay.** Each kind pays in its own season: marsh in spring, grassland in summer, trees in autumn, river in winter. The tiles' pay is next season's life. Gold badges on the simple map show what each tile pays this season.
- **Stats** run from 1 to 5.
  - **Water:** the river and wetlands raise it, and summer heat dries open ground unless tall trees shade it.
  - **Sun:** the open sky gives it, and mountains and tall trees next door take it away.
  - **Nutrients:** they come mostly from fire and flood.
  - **Pay:** a tile outside its range pays half (one step out) or nothing.
- **Events.** When life runs out, you choose how the season ends.
  - **Calm** is always on offer and harms nothing.
  - **Harsh events** (snowmelt, thunderstorm, heatwave, autumn storm, hard frost) flood, burn or kill tiles. They add nutrients, and they give bonus tiles for next season, which cost life like any tile.
  - **Each event card** shows exactly what it would do and what next season would get.
- **Upgrades.** Tap a tile to see its stats and buy upgrades: more pay, a longer season, resilience to fire, flood or frost, a bonus for neighbours, seeds for your hand, and water or sun shifts. Each upgrade on a tile costs 1 more than the last, until it specializes again.
- **Undo** takes back this season's moves until you choose the event.
- **A run** lasts two years. The score is the life the valley earned.

## Files

| File | What it is |
|---|---|
| `catchments.config.js` | Every number: the map, costs, pay, stats, mixes, events, the tile trees, upgrades, and the 3D look's settings |
| `catchments.rules.js` | The rules: plain functions that never touch the page (Node loads them too) |
| `catchments.js` | The page, for both games: the simple look, and the bridge to the 3D look |
| `catchments.css` | The screen |
| `look3d/` | Flowgrow's 3D look, copied from DanRossLi/flowgrow. Changed only so it reads `window.CATCHMENTS` and can hide the level numbers |
| `vendor/three.r128.min.js` | three.js, for the 3D look |
| `tools/sim.mjs` | The simulator: bots play whole runs and it checks the rules |
| `tools/smoke.cjs` | The browser check: both games at phone size |

## Checks after any change

- `node tools/sim.mjs --test` prints PASS. It checks that nothing crashes, no number is NaN or negative, and every run rebuilds exactly from its seed and moves. `node tools/sim.mjs 200` also reports how much life random, greedy and bold bots earn.
- Serve the folder (`python3 -m http.server 8765`), run `node tools/smoke.cjs`, and look at the screenshots in `shots/`. Neither game may log an error.
