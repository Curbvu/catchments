# Catchments canon

These are Dan's instructions for this project, in his words where he gave them. They are settled: don't change, undo or "improve" any of them on your own. If something here seems wrong, or a task would break it, ask Dan first. Add each new instruction here as Dan gives it. When a later instruction replaces an earlier one, mark the old one superseded instead of deleting it.

The full design is the Claude Doc "Design: a wilderness watershed puzzle game", in its section "The placement loop". Everything that is not quoted below is a placeholder for the prototype. Its numbers are in `catchments.config.js`.

## The repo (Nov 26, 2026)

- "design this in a repo call catchments, make it a github pages prototype game, use the same style and design from flowtile with the hex based layout, create a "simple game" and a graphics game"
- **The simple game** is `/simple/`: flat hexes, no graphics. **The graphics game** is `/play/`: Flowgrow's 3D look (`look3d/`, copied from DanRossLi/flowgrow and changed only to read this game's config). Both share the rules file and one saved run.
- **The game** is a wilderness ecosystem on a hex map, with the same mechanics as a city builder but nature in place of buildings ("instead of "city building" it's the same concept but with an ecosystem / wilderness").

## The loop (Nov 26 and 27)

1. **A life bar, spent each season:** "we get an allocation of life at the start, we place tiles down 1 life each. When we run out of life for a season, it moves to the next season."
2. **Starting life:** "Let's say you start with 8 life", and "You start with 8 to begin and each season you get life based on the map". There is no floor and no curve.
3. **A hand of 3 tiles.** Dan chose a hand of 3 tiles over a free choice of tiles.
4. **Season mixes and chosen events:** "Each season gives a mix, but at the end of the season you can choose the event type and it'll reward bonus tiles"
5. **Calm, and what bonus tiles cost:** "Yes always pick calm, bonus tiles are not free, have them cost life"
6. **Each kind pays in its own season.** Dan asked "Since we we have 4 tile types should we have each type / subtype pay on a specific season?" and then "Correct this makes it a good puzzle". As built:
   - Marsh pays in spring.
   - Grassland pays in summer.
   - Trees pay in autumn.
   - River pays in winter.
   - Some specializations move or stretch their season.
7. **Upgrades:** "upgrades can improve life payout, resilience, nutrients, bonus for neighbors, etc...."
8. **Spending, and the big payoffs:** "you can place tiles, upgrades, state improvements, and then lastly invest in specialization. The larger payoffs are deeply specialized tiles, with deep improvements, however they'll take a lot of upgrades and such...and you'll need a lot of events in order to make it work, events provide nutrients"
9. **Stats:** "Rivers, rain and snow change water, Sun is based on adjacent tile types and the 'base rate' and terrain, and yes nutrients are through fire and flood, likewise you can get them through specializations and upgrades but really you need fire to do it. On example is deep roots or mother tree". Also: "Water can also come from wetlands as an example"

## Earlier rules that still hold (Nov 26 and 27)

- **Four basic tiles:** "you have the river, grasslands, trees, marsh". Each land tile has sunlight, water and nutrients, and it produces life by how well they suit it.
- **No delete:** "There is no delete tile button, only through fires / flooding etc...do tiles reset". A fire adds nutrients and a flood deposits sediment, but either can wipe a tile's life.
- **Undo:** "You can undo your moves". As built, undo takes back this season's moves only, until the event is chosen.
- **Three systems: upgrades, level ups and specialization.**
  - Upgrades cost an increasing amount until the tile specializes.
  - Level ups need the tile's stats in range ("Level up requires stats as a gate").
  - "Specialization is a one way choice, which gives a bonus, benefits, but also closes out other options".
- **Neighbours:** "choices you make also affect the tile choices of neighboring tiles", with "tall trees in one tile will negatively impact tiles next to it". This gives path dependency: "if big redwoods are made, then it's tough to make trees next to it, but if all redwoods grow at the same time then you can have multiple redwood tiles."
- **The map:** "This is a hex map".

## Open for Dan (placeholders, not rules)

- **The numbers:**
  - Pay by level is 2, 3, 5, 8 and 12.
  - Specializing costs 3 extra life at level 1 and 6 at level 3.
  - Upgrades start at 1 life and cost 1 more each time.
  - The season mixes, the events and their bonus tiles are guesses.
- **Putting a tile back** costs 1 life.
- **Ending a season early** is in the menu, and unspent life is lost.
- **A run** is 2 years, and the score is the life earned over the run.
- **The marsh tree** keeps the older two-branch tree from the design doc, until Dan redoes it.
- **The tree lines** are placeholders until Dan picks the end forests.
- **Not built yet:**
  - The "held a year" rule for level 4.
  - Trees waiting seasons between levels.
  - Animals.
  - Feature tiles (logs, stone lines).
  - Sound.
