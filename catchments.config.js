// Catchments: every number the prototype uses, in one place. The design is the Claude Doc "Design: a wilderness watershed
// puzzle game", section "The placement loop". Only Dan's own rules are settled (CANON.md); every number here is a placeholder.
window.CATCHMENTS = {
  // The valley, in map codes, every row the same length:
  //   T the river's source, R river, _ open ground, B mountain.
  // The river runs from T along the R cells. You place everything else.
  map: ["____BB_______",
        "___BB________",
        "_____TR______",
        "______R______",
        "__B___R______",
        "______R_____B",
        "_______R_____",
        "_______RR____",
        "_________R___"],

  years: 2,                 // a run is 2 years of 4 seasons
  startLife: 8,             // the first season's life (Dan, Nov 27: "You start with 8 to begin")
  // After that, each season's life is exactly the life the map paid at the end of the season before (Dan: "each season you
  // get life based on the map"). No floor and no curve.

  // ---------- the hand (Dan chose a hand of 3 over a free choice)
  handSize: 3,
  swapCost: 1,              // putting back a tile you can't use costs 1 life (a placeholder; open in the doc)
  // each season deals its own mix (Dan: "Each season gives a mix"): how many of each kind in 10 draws
  mix: [
    {g: 3, m: 3, t: 2, r: 2},   // spring: grassland and marsh
    {g: 5, m: 1, t: 3, r: 1},   // summer: grassland and trees
    {g: 1, m: 2, t: 5, r: 2},   // autumn: trees and river
    {g: 2, m: 3, t: 2, r: 3}    // winter
  ],

  // ---------- costs. Placing a tile costs 1 life (Dan). A tile placed on a tile of its own kind raises it a level. Levels 1
  // and 3 are a one-way specialization pick and cost extra on top of the tile (Dan: "lastly invest in specialization").
  placeCost: 1,
  specCost: [0, 3, 0, 6, 0],   // extra life to reach each level (level 1: 3, level 3: 6)
  upgradeStart: 1,             // a tile's first upgrade costs 1, each one after it 1 more, until the tile specializes again

  // ---------- payouts. Each kind pays in its own season (Dan's idea, Nov 27), and nothing in the others, unless an upgrade
  // stretches it. Deep tiles pay the most. Pay by level 0 to 4:
  pay: [2, 3, 5, 8, 12],
  riverPay: [0, 2, 3, 4, 5, 6, 7, 8],   // a river tile pays in winter, by its level (1 to 7)
  season: {m: 0, g: 1, t: 2, r: 3},     // marsh spring, grassland summer, trees autumn, river winter
  fitOneOff: 0.5,                       // a stat one step outside the tile's range pays half; two or more steps pays nothing
  fitTwoOff: 0,

  // ---------- stats, 1 to 5 (Dan, Nov 27: "Rivers, rain and snow change water, Sun is based on adjacent tile types and the
  // base rate and terrain, nutrients are through fire and flood")
  baseSun: 4, mountainShade: 1,         // sun lost beside a mountain
  baseWater: 2, dryWater: 1,            // ground 3 or more tiles from any water is dry
  riverWater: 1,                        // beside a river tile
  wetlandWater: 1,                      // beside a marsh tile (Dan: "Water can also come from wetlands")
  marshWater: 2,                        // a marsh tile holds 2 more water itself
  springWater: 1,                       // snow melting in spring: +1 beside the river
  summerWater: -1,                      // summer heat: -1, unless a tall tree shades the tile
  nutrientsMin: 1, nutrientsMax: 2,     // the soil starts poor: nutrients come from fire and flood

  // ---------- the events. At the end of each season you choose one (Dan); Calm is always on offer (Dan: "Yes always pick
  // calm"). Harsh events pay bonus tiles, which cost 1 life to place like any other (Dan: "bonus tiles are not free"), and
  // they are tiles the season's mix never deals.
  events: [
    [{id: "melt", name: "Snowmelt", text: "The snow melts in a rush. Tiles beside the river that are 2 over their water range flood: they reset to level 0, and the silt gives +1 nutrients.", flood: 2, floodWater: 1, bonus: [{k: "m", tag: "silt"}, {k: "m", tag: "silt"}]}],
    [{id: "storm", name: "Thunderstorm", text: "Lightning strikes dry ground and fire runs downwind through dry tiles. Burned tiles go back to level 0 with rich ash: +1 to +3 nutrients.", fire: 2, bonus: [{k: "t", tag: "ash"}, {k: "t", tag: "ash"}, {k: "g", tag: "ash"}]},
     {id: "heat", name: "Heatwave", text: "Every tile not shaded by tall trees loses 1 more water this season, so it pays less. A seed-rich summer follows.", heat: 1, bonus: [{k: "g", tag: "seed"}]}],
    [{id: "flood", name: "Autumn storm", text: "Heavy rain: tiles beside the river get 2 more water, and any 2 over their range flood (level 0, +1 nutrients).", flood: 2, floodWater: 2, bonus: [{k: "r", tag: "silt"}, {k: "m", tag: "silt"}]}],
    [{id: "frost", name: "Hard frost", text: "Level 0 tiles without frost shelter die back to open ground. In spring the meltwater brings new river tiles.", frost: 1, bonus: [{k: "r", tag: "melt"}, {k: "r", tag: "melt"}]}]
  ],
  calm: {id: "calm", name: "Calm", text: "A quiet season: nothing is harmed. One extra tile from the season's mix.", bonus: [{k: "mix"}]},
  burnWater: 2,             // a tile burns only if its water is at or below this
  ashNutrients: [1, 1, 2, 3, 3],   // nutrients a burned tile gains, by its level
  bonusNutrient: 1,         // an ash or silt bonus tile adds this to the ground it is placed on

  // ---------- what each tile can become. Gates are [sun, water, nutrients], each [low, high]; a tile pays fully only inside
  // its gate, and it can only be raised to a node whose gate it meets. Grassland and trees have four lines each (the design
  // doc's tech trees); marsh keeps the older two-branch tree until Dan redoes it. fx are the effects the prototype builds.
  nodes: {
    g0: {name: "Grassland", gate: [[3, 5], [2, 3], [1, 3]], next: ["wild1", "graze1", "wet1", "scrub1"]},
    wild1: {name: "Wildflower meadow", gate: [[4, 5], [2, 3], [1, 2]], next: ["wild2"], fx: {pollinate: 1}, does: "Pollinators: each neighbour pays 1 more when it pays."},
    wild2: {name: "Flower-rich meadow", gate: [[4, 5], [2, 3], [1, 2]], next: ["wild3a", "wild3b"], fx: {pollinate: 1}, does: "Pollinators: each neighbour pays 1 more."},
    wild3a: {name: "Ancient hay meadow", gate: [[4, 5], [3, 3], [2, 2]], next: ["wild4a"], fx: {pollinate: 2}, does: "Neighbours pay 2 more."},
    wild3b: {name: "Butterfly bank", gate: [[5, 5], [1, 2], [1, 1]], next: ["wild4b"], fx: {pollinate: 1, noHeat: 1}, does: "Never loses water to heat."},
    wild4a: {name: "Seed-bank meadow", gate: [[4, 5], [3, 3], [2, 2]], fx: {pollinate: 2, seedHand: "g"}, does: "Neighbours pay 2 more, and a grassland joins your hand each season."},
    wild4b: {name: "Butterfly hill", gate: [[5, 5], [1, 2], [1, 1]], fx: {pollinate: 1, noHeat: 1, stretch: 1}, does: "Pays in early autumn too."},
    graze1: {name: "Grazing lawn", gate: [[3, 5], [2, 3], [3, 5]], next: ["graze2"], fx: {firebreak: 1}, does: "Short turf: fire can't burn it or cross it."},
    graze2: {name: "Grazed sward", gate: [[3, 5], [2, 3], [3, 5]], next: ["graze3a", "graze3b"], fx: {firebreak: 1, nbNut: 1}, does: "Firebreak, and droppings give neighbours +1 nutrients."},
    graze3a: {name: "Warren", gate: [[3, 5], [1, 2], [3, 5]], next: ["graze4a"], fx: {firebreak: 1, nbNut: 1, floor: 6}, does: "Always pays at least 6 in its season."},
    graze3b: {name: "Deer lawn", gate: [[3, 4], [3, 3], [4, 5]], next: ["graze4b"], fx: {firebreak: 1, nbNut: 1}, does: "Deer: neighbours +1 nutrients."},
    graze4a: {name: "Hunting grounds", gate: [[3, 5], [1, 2], [3, 5]], fx: {firebreak: 1, nbNut: 1, floor: 10, shield: 2}, does: "Birds of prey: tiles within 2 keep half their pay in any event."},
    graze4b: {name: "Deer trail", gate: [[3, 4], [3, 3], [4, 5]], fx: {firebreak: 1, nbNut: 1, seedHand: "t"}, does: "Deer carry seed: a trees tile joins your hand each season."},
    wet1: {name: "Wet meadow", gate: [[3, 5], [3, 5], [1, 5]], next: ["wet2"], fx: {sponge: 1, season: 0}, does: "Flood sponge, and it pays in spring instead of summer."},
    wet2: {name: "Flood meadow", gate: [[3, 5], [4, 5], [1, 5]], next: ["wet3a", "wet3b"], fx: {sponge: 1, season: 0}, does: "Flood sponge. Pays in spring."},
    wet3a: {name: "Wader meadow", gate: [[4, 5], [4, 4], [2, 3]], next: ["wet4a"], fx: {sponge: 1, season: 0, shield: 2}, does: "Waders: tiles within 2 keep half their pay in any event."},
    wet3b: {name: "Water meadow", gate: [[3, 5], [5, 5], [3, 5]], next: ["wet4b"], fx: {sponge: 1, season: 0, guard: 1}, does: "Its neighbours never flood."},
    wet4a: {name: "Migration stopover", gate: [[4, 5], [4, 4], [2, 3]], fx: {sponge: 1, season: 0, shield: 2, stretch: 1}, does: "Passing flocks: pays in summer too."},
    wet4b: {name: "Floodplain", gate: [[3, 5], [5, 5], [3, 5]], fx: {sponge: 1, season: 0, guard: 1, nbNut: 1}, does: "Neighbours never flood and get +1 nutrients."},
    scrub1: {name: "Scrub edge", gate: [[2, 4], [3, 4], [3, 5]], next: ["scrub2"], fx: {burnsEasy: 1, seedHand: "g"}, does: "Thrushes sow seed: a grassland joins your hand each season. Burns easily."},
    scrub2: {name: "Thicket", gate: [[2, 4], [3, 4], [3, 5]], next: ["scrub3a", "scrub3b"], fx: {burnsEasy: 1, seedHand: "g", nbSun: -1}, does: "Its light shade takes 1 sun from neighbours."},
    scrub3a: {name: "Thorn thicket", gate: [[3, 4], [3, 3], [3, 5]], next: ["scrub4a"], fx: {burnsEasy: 1, seedHand: "g", nbSun: -1}, does: "Songbirds sow seed."},
    scrub3b: {name: "Woodland edge", gate: [[2, 3], [3, 4], [4, 5]], next: ["scrub4b"], fx: {nbNut: 1}, does: "Badgers: neighbours +1 nutrients. Wants shade from trees next door."},
    scrub4a: {name: "Songbird haven", gate: [[3, 4], [3, 3], [3, 5]], fx: {burnsEasy: 1, seedHand: "g", stretch: 1}, does: "Pays in early autumn too."},
    scrub4b: {name: "Woodland gateway", gate: [[2, 3], [3, 4], [4, 5]], fx: {nbNut: 1, seedHand: "t"}, does: "Trees follow: a trees tile joins your hand each season."},

    t0: {name: "Saplings", gate: [[3, 5], [3, 4], [2, 4]], next: ["broad1", "pine1", "willow1", "birch1"], fx: {burnsEasy: 1}},
    broad1: {name: "Broadleaf grove", gate: [[3, 5], [3, 4], [3, 5]], next: ["broad2"], fx: {burnsEasy: 1, nbNut: 1}, does: "Leaf fall: neighbours +1 nutrients."},
    broad2: {name: "Mature grove", gate: [[3, 4], [3, 4], [3, 5]], next: ["broad3a", "broad3b"], fx: {nbNut: 1, shade: 1}, does: "Canopy: neighbours lose 1 sun."},
    broad3a: {name: "Oakwood", gate: [[3, 4], [3, 4], [4, 5]], next: ["broad4a"], fx: {nbNut: 1, shade: 1, payPlus: 2}, does: "Pays 2 more: oak feeds more creatures than any tree."},
    broad3b: {name: "Beechwood", gate: [[2, 3], [3, 3], [3, 4]], next: ["broad4b"], fx: {nbNut: 1, shade: 2, fireproof: 1}, does: "Deep shade (2 sun). Fire can't enter it."},
    broad4a: {name: "Ancient oak", gate: [[3, 4], [3, 4], [4, 5]], fx: {nbNut: 1, shade: 2, payPlus: 2, boost2: 1}, does: "Owls and bats: every tile within 2 pays 1 more."},
    broad4b: {name: "Cathedral wood", gate: [[2, 3], [3, 3], [3, 4]], fx: {nbNut: 1, shade: 2, fireproof: 2}, does: "Fire can't enter any tile within 2."},
    pine1: {name: "Pine stand", gate: [[4, 5], [2, 3], [1, 3]], next: ["pine2"], fx: {burnsEasy: 1, stretch: 1}, does: "Evergreen: pays in winter too."},
    pine2: {name: "Pine forest", gate: [[4, 5], [2, 3], [1, 3]], next: ["pine3a", "pine3b"], fx: {shade: 1, stretch: 1}, does: "Evergreen. Canopy shade begins."},
    pine3a: {name: "Fire pinewood", gate: [[4, 5], [1, 2], [1, 2]], next: ["pine4a"], fx: {shade: 1, stretch: 1, floorFire: 1}, does: "Fire burns only the floor: it keeps its level and gains 1 nutrient."},
    pine3b: {name: "Snow forest", gate: [[3, 4], [3, 3], [1, 2]], next: ["pine4b"], fx: {shade: 1, stretch: 1, guard: 1}, does: "Holds snow: its neighbours never flood."},
    pine4a: {name: "Ancient pinewood", gate: [[4, 5], [1, 2], [1, 2]], fx: {shade: 2, stretch: 2, floorFire: 1}, does: "Pays 2 in winter too."},
    pine4b: {name: "Snowline forest", gate: [[3, 4], [3, 3], [1, 2]], fx: {shade: 2, stretch: 2, guard: 2}, does: "No tile within 2 floods."},
    willow1: {name: "Willow and alder", gate: [[2, 5], [4, 5], [2, 4]], next: ["willow2"], fx: {noBurn: 1, sponge: 1}, does: "Never burns, and floods never reset it."},
    willow2: {name: "Carr woodland", gate: [[2, 4], [4, 5], [3, 4]], next: ["willow3a", "willow3b"], fx: {noBurn: 1, sponge: 1, shade: 1}, does: "Kingfishers."},
    willow3a: {name: "Beaver woodland", gate: [[2, 4], [4, 4], [3, 4]], next: ["willow4a"], fx: {noBurn: 1, sponge: 1, shade: 1, nbWater: 1}, does: "Beaver dams: neighbours +1 water."},
    willow3b: {name: "Flooded forest", gate: [[1, 3], [5, 5], [3, 5]], next: ["willow4b"], fx: {noBurn: 1, sponge: 1, shade: 1, guard: 1}, does: "Its neighbours never flood."},
    willow4a: {name: "Beaver wetland", gate: [[2, 4], [4, 4], [3, 4]], fx: {noBurn: 1, sponge: 1, shade: 2, nbWater: 1, seedHand: "m"}, does: "Beaver ponds: a marsh joins your hand each season."},
    willow4b: {name: "Riverwood", gate: [[1, 3], [5, 5], [3, 5]], fx: {noBurn: 1, sponge: 1, shade: 2, guard: 1, riverPay: 2}, does: "Cool water for fish: each river tile it touches pays 2 more."},
    birch1: {name: "Pioneer birchwood", gate: [[4, 5], [2, 4], [1, 5]], next: ["birch2"], fx: {burnsEasy: 1}, does: "Grows almost anywhere sunny."},
    birch2: {name: "Birch woodland", gate: [[3, 5], [2, 4], [2, 4]], next: ["birch3a", "birch3b"], fx: {}, does: "Light shade: takes no sun from neighbours."},
    birch3a: {name: "Pioneer front", gate: [[4, 5], [2, 4], [1, 5]], next: ["birch4a"], fx: {shade: 1, seedHand: "t"}, does: "Spreads: a trees tile joins your hand each season."},
    birch3b: {name: "Nurse wood", gate: [[3, 4], [3, 4], [3, 4]], next: ["birch4b"], fx: {shade: 1, nbNut: 1}, does: "Shelters young trees: neighbours +1 nutrients."},
    birch4a: {name: "Wildwood edge", gate: [[4, 5], [2, 4], [1, 5]], fx: {shade: 1, seedHand: "t", stretch: 1}, does: "Spreads, and pays in winter too."},
    birch4b: {name: "Mother tree", gate: [[3, 4], [3, 4], [3, 4]], fx: {shade: 1, nutFloor: 3}, does: "Fungi link the trees within 2: none falls below 3 nutrients."},

    m0: {name: "Wet ground", gate: [[2, 5], [4, 5], [1, 3]], next: ["reed1", "moss1"], fx: {noBurn: 1, sponge: 1}},
    reed1: {name: "Reed bed", gate: [[3, 5], [4, 5], [2, 4]], next: ["reed2"], fx: {noBurn: 1, sponge: 1}, does: "Filters the water."},
    reed2: {name: "Fen", gate: [[3, 5], [4, 5], [3, 4]], next: ["reed3"], fx: {noBurn: 1, sponge: 1, nbWater: 1}, does: "Frogs and dragonflies: neighbours +1 water."},
    reed3: {name: "Great fen", gate: [[4, 5], [5, 5], [3, 4]], next: ["reed4"], fx: {noBurn: 1, sponge: 1, nbWater: 1, seedHand: "m"}, does: "Cranes: a marsh joins your hand each season."},
    reed4: {name: "Crane marsh", gate: [[4, 5], [5, 5], [3, 4]], fx: {noBurn: 1, sponge: 1, nbWater: 1, seedHand: "m", stretch: 1}, does: "Pays in summer too."},
    moss1: {name: "Moss hollow", gate: [[2, 4], [4, 5], [1, 2]], next: ["moss2"], fx: {noBurn: 1, sponge: 1}, does: "Soaks the rain."},
    moss2: {name: "Peat bog", gate: [[2, 4], [5, 5], [1, 2]], next: ["moss3"], fx: {noBurn: 1, sponge: 1, bogKeep: 1}, does: "Stores water: neighbours keep 3 water through summer."},
    moss3: {name: "Raised bog", gate: [[3, 5], [5, 5], [1, 1]], next: ["moss4"], fx: {noBurn: 1, sponge: 1, bogKeep: 1, firewall: 1}, does: "Fire never spreads past it."},
    moss4: {name: "Blanket bog", gate: [[3, 5], [5, 5], [1, 1]], fx: {noBurn: 1, sponge: 1, bogKeep: 1, firewall: 1, stretch: 1}, does: "Pays in summer too."}
  },

  // ---------- upgrades: bought on a tile with life (Dan: "upgrades can improve life payout, resilience, nutrients, bonus for
  // neighbors"). Each upgrade on a tile costs 1 more than the last, until the tile specializes again.
  upgrades: [
    {id: "pay", name: "Richer growth", text: "Pays 1 more in its season", max: 3},
    {id: "stretch", name: "Long season", text: "Also pays 1 in the next season", max: 1},
    {id: "fire", name: "Firebreak", text: "Fire can't burn it", max: 1},
    {id: "flood", name: "Flood sponge", text: "Floods never reset it", max: 1},
    {id: "frost", name: "Frost shelter", text: "Frost never kills it", max: 1},
    {id: "nb", name: "Good neighbour", text: "Each neighbour pays 1 more", max: 1},
    {id: "seed", name: "Seeds", text: "A tile of its kind joins your hand each season", max: 1},
    {id: "wet", name: "Hold water", text: "Water +1", max: 2, d: [0, 1, 0]},
    {id: "dry", name: "Drain", text: "Water -1", max: 2, d: [0, -1, 0]},
    {id: "open", name: "Open up", text: "Sun +1", max: 1, d: [1, 0, 0]},
    {id: "shelter", name: "Shelter", text: "Sun -1", max: 1, d: [-1, 0, 0]},
    {id: "roots", name: "Deep roots", text: "Nutrients +1 (the only bought nutrients; the rest come from fire and flood)", max: 1, d: [0, 0, 1]}
  ],

  // ---------- the graphics game's look: Flowgrow's 3D look, unchanged (look3d/). Nothing here is a rule.
  look3d: {
    quality: "auto", lod: "auto", dayNight: "cycle", dayLength: 240, startPhase: 0.20, azimuth: 0.62, polar: 0.98, fov: 30, nearTilesAcross: 4,
    budget: {triangles: 250000, drawCalls: 150, fps: 30}, budgetScale: {low: 0.5, med: 1, high: 2.2}, shadowMap: {low: 0, med: 1024, high: 2048}, pixelRatio: {touch: 1.5, other: 2},
    numbers: false,
    numeral: {x: 0.02, z: 0.74, width: 0.62, stretch: 1.5, lift: 0.034, clear: 0.36, grow: 2, glow: 0.5},
    riverStageOf: [1, 2, 3, 4, 4, 5, 5, 5, 6, 6, 6, 6, 6, 6, 7],
    riverColor: {a: ["#78e6d2", "#2fa6b2"], b: ["#3fb3b6", "#0f5f7c"]},
    riverStages: [
      {name: "Trickle",     width: 0.24, amp: 0.16, flow: 1.50, foam: 1.00, stones: 9, tufts: 14, flowers: 0,  reeds: 0,  lilies: 0, willow: 0,    birch: 0,    willow2: 0,    ferns: 0, sandbars: 0, ducks: 0, heron: 0, gull: 0, mist: 0},
      {name: "Brook",       width: 0.34, amp: 0.15, flow: 1.25, foam: 0.90, stones: 7, tufts: 17, flowers: 5,  reeds: 0,  lilies: 0, willow: 0,    birch: 0,    willow2: 0,    ferns: 0, sandbars: 0, ducks: 0, heron: 0, gull: 0, mist: 0},
      {name: "Stream",      width: 0.44, amp: 0.14, flow: 1.05, foam: 0.80, stones: 5, tufts: 20, flowers: 7,  reeds: 6,  lilies: 3, willow: 0,    birch: 0,    willow2: 0,    ferns: 0, sandbars: 0, ducks: 0, heron: 0, gull: 0, mist: 0},
      {name: "Creek",       width: 0.54, amp: 0.13, flow: 0.88, foam: 0.62, stones: 3, tufts: 23, flowers: 9,  reeds: 8,  lilies: 3, willow: 0.42, birch: 0,    willow2: 0,    ferns: 0, sandbars: 0, ducks: 1, heron: 0, gull: 0, mist: 0},
      {name: "River",       width: 0.70, amp: 0.11, flow: 0.70, foam: 0.45, stones: 2, tufts: 26, flowers: 11, reeds: 10, lilies: 6, willow: 0.62, birch: 0.50, willow2: 0,    ferns: 3, sandbars: 1, ducks: 2, heron: 0, gull: 0, mist: 0},
      {name: "Broad river", width: 0.86, amp: 0.09, flow: 0.55, foam: 0.30, stones: 1, tufts: 29, flowers: 13, reeds: 12, lilies: 6, willow: 0.80, birch: 0.65, willow2: 0.70, ferns: 4, sandbars: 1, ducks: 2, heron: 1, gull: 0, mist: 1},
      {name: "Great river", width: 1.04, amp: 0.07, flow: 0.40, foam: 0.20, stones: 0, tufts: 32, flowers: 15, reeds: 14, lilies: 6, willow: 0.98, birch: 0.80, willow2: 0.85, ferns: 5, sandbars: 2, ducks: 3, heron: 1, gull: 1, mist: 1}
    ]
  }
};
