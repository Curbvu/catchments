// Catchments rules: plain functions on plain data that never touch the page. tools/sim.mjs loads this same file in Node, so
// the simulator and both games (simple and graphics) can't drift apart. Every number is in catchments.config.js.
//
// The loop (Dan, Nov 27): each season starts with a bar of life (8 the first season). Placing a tile from your hand of 3
// costs 1 life. When life runs out you choose the season's event (Calm is always on offer); harsh events pay bonus tiles.
// Then every tile pays in its own season, and that pay is next season's life.
//
// A run is its seed and its moves: the state is always rebuilt by replaying them, so undo just drops the last move of the
// season. Random things (draws, lightning) come from the seed and a counter, never from the clock.
(() => {
"use strict";
const G = typeof window !== "undefined" ? window : globalThis;

// ---------- the hex grid (offset rows, odd rows shifted right: the same maths as Flow Tile and Flowgrow)
const HEX = [[[1,0],[0,-1],[-1,-1],[-1,0],[-1,1],[0,1]], [[1,0],[1,-1],[0,-1],[-1,0],[0,1],[1,1]]];
const step = ([x, y], d) => { const o = HEX[y & 1][((d % 6) + 6) % 6]; return [x + o[0], y + o[1]] };
const key = p => p[0] + "," + p[1], unkey = k => k.split(",").map(Number);
const cube = ([x, y]) => { const q = x - (y - (y & 1)) / 2; return [q, y, -q - y] };
const hexDist = (a, b) => { const A = cube(a), B = cube(b); return Math.max(Math.abs(A[0] - B[0]), Math.abs(A[1] - B[1]), Math.abs(A[2] - B[2])) };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function hash(...parts) { let h = 2166136261; for (const ch of parts.join("|")) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0 } return h >>> 0 }
const unit = (...parts) => { let s = hash(...parts); s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
const seedOf = v => { const n = Number(v); return v !== "" && v != null && Number.isFinite(n) ? Math.abs(Math.floor(n)) % 4294967296 : hash(String(v)) };

// ---------- the map, worked out once per config
const GRIDS = new WeakMap();
function grid(c) { let g = GRIDS.get(c); if (g) return g;
  const H = c.map.length, W = c.map[0].length, inside = p => p[0] >= 0 && p[1] >= 0 && p[0] < W && p[1] < H;
  g = {W, H, cells:[], nb:{}, code:{}, land:[], src:null, river0:{}, near2:{}};
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const k = key([x, y]), ch = c.map[y][x]; g.cells.push(k); g.code[k] = ch;
    g.nb[k] = [0, 1, 2, 3, 4, 5].map(d => step([x, y], d)).filter(inside).map(key); if (ch === "T") g.src = k; if (ch === "_") g.land.push(k) }
  for (const k of g.cells) g.near2[k] = g.cells.filter(q => q !== k && hexDist(unkey(k), unkey(q)) <= 2);
  // the map's river: each tile flows from the one it was reached from, walking out from the source
  if (g.src) { g.river0[g.src] = {l:1, from:null}; const q = [g.src]; while (q.length) { const k = q.shift(); for (const n of g.nb[k]) if (g.code[n] === "R" && !(n in g.river0)) { g.river0[n] = {l:1, from:k}; q.push(n) } } }
  GRIDS.set(c, g); return g }

const KINDS = ["g", "t", "m", "r"], KIND_NAME = {g:"Grassland", t:"Trees", m:"Marsh", r:"River"};
const SEASONS = ["Spring", "Summer", "Autumn", "Winter"];
const seasonOf = i => i % 4, yearOf = i => Math.floor(i / 4) + 1;
const nodeKind = id => /^(t0|willow|broad|pine|birch)/.test(id) ? "t" : /^(g0|wild|graze|wet|scrub)/.test(id) ? "g" : "m";
const levelOf = id => id.endsWith("0") ? 0 : Number(id.match(/(\d)[ab]?$/)[1]);
const fxOf = (c, id) => (c.nodes[id] && c.nodes[id].fx) || {};

// ---------- a new run
function fresh(cfg, seed) { seed = seedOf(seed); const g = grid(cfg), S = {cfg, seed, i:0, life:cfg.startLife, t:{}, r:{}, nut:{}, hand:[], queue:[], draws:0, moves:[], hist:[], earned:0, over:false, phase:"place"};
  for (const k in g.river0) S.r[k] = {...g.river0[k]};
  for (const k of g.land) S.nut[k] = cfg.nutrientsMin + Math.floor(unit(seed, "soil", k) * (cfg.nutrientsMax - cfg.nutrientsMin + 1));
  refill(S); return S }
// draw from the bonus queue first, then from the season's mix
function draw(S) { if (S.queue.length) return S.queue.shift(); const mix = S.cfg.mix[seasonOf(S.i)], tot = KINDS.reduce((a, k) => a + (mix[k] || 0), 0);
  let r = unit(S.seed, "draw", S.draws++) * tot; for (const k of KINDS) { r -= mix[k] || 0; if (r < 0) return {k} } return {k:"g"} }
function refill(S) { while (S.hand.length < S.cfg.handSize) S.hand.push(draw(S)) }
const newTile = (n, i) => ({n, ups:{}, upN:0, mods:[0, 0, 0], born:i});

// ---------- stats, each 1 to 5
const isTall = (c, t) => t && levelOf(t.n) >= 2 && (fxOf(c, t.n).shade || 0) > 0;
function shadedBy(S, k) { const c = S.cfg; return grid(c).nb[k].some(n => isTall(c, S.t[n])) || isTall(c, S.t[k]) }
// kind: work the stats out for a tile of this kind on open ground (the preview before placing)
function stats(S, k, kind, opts = {}) { const c = S.cfg, g = grid(c), t = kind ? null : S.t[k], kd = kind || (t ? nodeKind(t.n) : ""), lvl = t ? levelOf(t.n) : 0, s = seasonOf(S.i), nbs = g.nb[k];
  const near = q => g.near2[k].includes(q);
  let sun = c.baseSun, water = 0, nut = S.nut[k] || 1;
  if (nbs.some(n => g.code[n] === "B")) sun -= c.mountainShade;
  const byRiver = nbs.some(n => n in S.r), byMarsh = nbs.some(n => S.t[n] && nodeKind(S.t[n].n) === "m");
  water = byRiver || byMarsh || nbs.some(n => g.nb[n].some(q => q in S.r)) ? c.baseWater : c.dryWater;
  if (byRiver) water += c.riverWater; if (byMarsh) water += c.wetlandWater; if (kd === "m") water += c.marshWater;
  let bog = false;
  for (const n of nbs) { const o = S.t[n]; if (!o) continue; const f = fxOf(c, o.n);
    // shade: between two tree tiles it is relative to height (Dan, Nov 27: big trees make it hard to grow trees next to them)
    if (f.shade) sun -= kd === "t" && nodeKind(o.n) === "t" ? Math.max(0, levelOf(o.n) - lvl) : (levelOf(o.n) >= 4 ? 2 : f.shade);
    if (f.nbSun) sun += f.nbSun; if (f.nbNut) nut += f.nbNut; if (f.nbWater) water += f.nbWater; if (f.bogKeep) bog = true }
  if (s === 0 && byRiver) water += c.springWater;
  const fx = t ? fxOf(c, t.n) : {};
  if (s === 1 && !shadedBy(S, k) && !fx.noHeat) water += c.summerWater + (opts.heat ? -opts.heat : 0);
  if (bog && s === 1) water = Math.max(water, 3);
  if (opts.floodWater && byRiver) water += opts.floodWater;
  if (t) { sun += t.mods[0]; water += t.mods[1]; nut += t.mods[2] }
  if (kd === "t") for (const q of g.near2[k]) if (S.t[q] && fxOf(c, S.t[q].n).nutFloor) nut = Math.max(nut, fxOf(c, S.t[q].n).nutFloor);
  return [clamp(sun, 1, 5), clamp(water, 1, 5), clamp(nut, 1, 5)] }
const STAT = ["sun", "water", "nutrients"];
const gaps = (st, gate) => st.map((v, i) => v < gate[i][0] ? v - gate[i][0] : v > gate[i][1] ? v - gate[i][1] : 0);
const inGate = (st, gate) => gaps(st, gate).every(d => !d);
const fitOf = (c, st, gate) => { const d = Math.max(...gaps(st, gate).map(Math.abs)); return d === 0 ? 1 : d === 1 ? c.fitOneOff : c.fitTwoOff };
const range = ([a, b]) => a === b ? String(a) : a === 1 && b === 5 ? "any" : a + "–" + b;
const whyGate = (st, gate) => gaps(st, gate).map((d, i) => d ? `${STAT[i]} ${st[i]} (needs ${range(gate[i])})` : "").filter(Boolean).join(", ");

// ---------- pay: what a tile pays at the end of season s
const paySeason = (c, t) => { const f = fxOf(c, t.n); return f.season != null ? f.season : c.season[nodeKind(t.n)] };
function payOf(S, k, opts = {}) { const c = S.cfg, g = grid(c), s = seasonOf(S.i);
  if (k in S.r) { if (s !== c.season.r) return 0; let v = c.riverPay[Math.min(S.r[k].l, c.riverPay.length - 1)];
    for (const n of g.nb[k]) if (S.t[n]) v += fxOf(c, S.t[n].n).riverPay || 0; return v }
  const t = S.t[k]; if (!t) return 0; const n = c.nodes[t.n], f = n.fx || {}, lvl = levelOf(t.n), home = paySeason(c, t);
  let v = 0;
  if (s === home) v = c.pay[lvl] + (t.ups.pay || 0) + (f.payPlus || 0);
  else if (s === (home + 1) % 4) v = (t.ups.stretch ? 1 : 0) + (f.stretch || 0);
  if (!v) return 0;
  v *= fitOf(c, stats(S, k, null, opts), n.gate);
  // what neighbours add, only when this tile pays: pollinators, a good neighbour, the ancient oak's insects
  let bonus = 0; for (const q of g.nb[k]) { const o = S.t[q]; if (!o) continue; bonus += (fxOf(c, o.n).pollinate || 0) + (o.ups.nb ? 1 : 0) }
  for (const q of g.near2[k]) if (S.t[q] && fxOf(c, S.t[q].n).boost2) bonus += 1;
  v += Math.min(bonus, 4);
  if (f.floor && s === home) v = Math.max(v, f.floor);
  return Math.round(v * 2) / 2 }
const totalPay = (S, opts) => { let v = 0; for (const k in S.t) v += payOf(S, k, opts); for (const k in S.r) v += payOf(S, k, opts); return Math.round(v * 2) / 2 };

// ---------- what the tile in hand (index h) can do on cell k
function placeOptions(S, h, k) { const c = S.cfg, g = grid(c), tile = S.hand[h], out = []; if (!tile || S.phase !== "place" || S.over) return out;
  const cost0 = c.placeCost, poor = n => n > S.life ? "Not enough life" : "";
  if (tile.k === "r") {
    if (k in S.r) { const l = S.r[k].l; out.push({a:"place", h, k, does:"widen", name:"Widen the river", cost:cost0, why:l >= 7 ? "The river is as wide as it gets" : poor(cost0), level:l + 1}) }
    else if (g.code[k] === "_" && !S.t[k] && g.nb[k].some(n => n in S.r)) out.push({a:"place", h, k, does:"extend", name:"Extend the river", cost:cost0, why:poor(cost0)});
    return out }
  if (g.code[k] !== "_" || k in S.r) return out;
  const t = S.t[k];
  if (!t) { const n0 = tile.k + "0", st = stats(S, k, tile.k); out.push({a:"place", h, k, does:"plant", name:"Plant " + c.nodes[n0].name.toLowerCase(), cost:cost0, why:poor(cost0), fit:fitOf(c, st, c.nodes[n0].gate), st}); return out }
  if (nodeKind(t.n) !== tile.k) return out;
  const cur = c.nodes[t.n], st = stats(S, k);
  for (const id of cur.next || []) { const m = c.nodes[id], lvl = levelOf(id), cost = cost0 + (c.specCost[lvl] || 0);
    out.push({a:"place", h, k, n:id, does:(cur.next.length > 1 ? "specialize" : "grow"), name:m.name, level:lvl, cost, why:!inGate(st, m.gate) ? "Needs " + whyGate(st, m.gate) : poor(cost), gate:m.gate, text:m.does || ""}) }
  return out }
// every cell the tile in hand can go to (for the rings on the map)
function targets(S, h) { const g = grid(S.cfg), out = []; for (const k of g.cells) { const o = placeOptions(S, h, k); if (o.length) out.push({k, opts:o, ok:o.some(x => !x.why)}) } return out }
function upgradeOptions(S, k) { const c = S.cfg, t = S.t[k]; if (!t || S.phase !== "place" || S.over) return [];
  const cost = c.upgradeStart + t.upN;
  return c.upgrades.map(u => { const have = t.ups[u.id] || 0, st = stats(S, k);
    const why = have >= u.max ? (u.max === 1 ? "Already bought" : "Bought the most") : u.d && u.d.every((d, i) => !d || clamp(st[i] + d, 1, 5) === st[i]) ? "Can't go further" : cost > S.life ? "Not enough life" : "";
    return {a:"up", k, u:u.id, name:u.name, text:u.text, cost, why, have} }) }

// ---------- moves
function apply(S, m) { const c = S.cfg, g = grid(c); if (S.over) return null;
  if (m.a === "event") return S.phase === "event" ? endSeason(S, m.e) : null;
  if (S.phase !== "place") return null;
  if (m.a === "swap") { if (!S.hand[m.h] || S.life < c.swapCost) return null; S.life -= c.swapCost; S.hand.splice(m.h, 1); refill(S); return done(S, m, {name:"Put back", cost:c.swapCost}) }
  if (m.a === "up") { const o = upgradeOptions(S, m.k).find(o => o.u === m.u); if (!o || o.why) return null; const t = S.t[m.k], U = c.upgrades.find(u => u.id === m.u);
    S.life -= o.cost; t.ups[m.u] = (t.ups[m.u] || 0) + 1; t.upN++; if (U.d) for (let i = 0; i < 3; i++) t.mods[i] += U.d[i]; return done(S, m, o) }
  if (m.a === "place") { const o = placeOptions(S, m.h, m.k).find(o => (o.n || null) === (m.n || null)); if (!o || o.why) return null; const tile = S.hand[m.h];
    S.life -= o.cost;
    if (o.does === "widen") S.r[m.k].l++;
    else if (o.does === "extend") { const from = g.nb[m.k].find(n => n in S.r); S.r[m.k] = {l:1, from} }
    else if (o.does === "plant") S.t[m.k] = newTile(tile.k + "0", S.i);
    else { const t = S.t[m.k]; t.n = m.n; if (o.does === "specialize") t.upN = 0 }   // a specialization resets the upgrade price
    if (tile.tag === "ash" || tile.tag === "silt") S.nut[m.k] = clamp((S.nut[m.k] || 1) + c.bonusNutrient, 1, 5);
    S.hand.splice(m.h, 1); refill(S); return done(S, m, o) }
  return null }
function done(S, m, o) { S.moves.push(m); if (S.life <= 0) { S.life = 0; S.phase = "event" } return o }
// the season can also be closed early by choosing an event with life left: unspent life is lost (there is no carry-over)
function closeSeason(S) { if (S.phase !== "place" || S.over) return null; S.moves.push({a:"close"}); S.phase = "event"; return {} }
const canUndo = S => S.moves.length > 0 && S.moves[S.moves.length - 1].a !== "event";

// ---------- the events
const eventsFor = (c, i) => c.events[seasonOf(i)].concat([c.calm]);
function canBurn(S, k, opts) { const c = S.cfg, t = S.t[k]; if (!t) return false; const f = fxOf(c, t.n);
  if (f.noBurn || f.firebreak || f.fireproof || t.ups.fire || nodeKind(t.n) === "m") return false;
  if (grid(c).near2[k].some(q => S.t[q] && fxOf(c, S.t[q].n).fireproof === 2)) return false;
  return stats(S, k, null, opts)[1] <= c.burnWater + (f.burnsEasy ? 1 : 0) }
// what an event would do, without doing it: the tiles it floods or burns, or puts at risk
function preview(S, ev) { const c = S.cfg, g = grid(c), out = {flood:[], fire:[], frost:[], held:[]}, opts = {floodWater:ev.floodWater || 0, heat:ev.heat || 0};
  if (ev.flood) { const guard = new Set(); for (const k in S.t) { const f = fxOf(c, S.t[k].n); if (f.guard) for (const q of (f.guard === 2 ? g.near2[k] : g.nb[k])) guard.add(q) }
    for (const k in S.t) { const t = S.t[k]; if (!g.nb[k].some(n => n in S.r)) continue; const n = c.nodes[t.n], st = stats(S, k, null, opts);
      if (st[1] - n.gate[1][1] >= ev.flood) (fxOf(c, t.n).sponge || t.ups.flood || guard.has(k) ? out.held : out.flood).push(k) } }
  if (ev.fire) for (const k in S.t) if (canBurn(S, k, opts)) out.fire.push(k);
  if (ev.frost) for (const k in S.t) { const t = S.t[k]; if (levelOf(t.n) === 0 && !t.ups.frost && nodeKind(t.n) !== "m") out.frost.push(k) }
  return out }
function endSeason(S, id) { const c = S.cfg, g = grid(c), ev = eventsFor(c, S.i).find(e => e.id === id); if (!ev) return null;
  const opts = {floodWater:ev.floodWater || 0, heat:ev.heat || 0}, pv = preview(S, ev), rep = {i:S.i, event:ev.name, flooded:[], burned:[], floor:[], frosted:[], bonus:[]};
  const shielded = k => g.near2[k].some(q => S.t[q] && fxOf(c, S.t[q].n).shield);
  const before = {}; for (const k in S.t) before[k] = payOf(S, k, opts);
  // flood: back to level 0 of its kind, and the silt adds a nutrient
  for (const k of pv.flood) { S.t[k] = newTile(nodeKind(S.t[k].n) + "0", S.i); S.nut[k] = clamp(S.nut[k] + 1, 1, 5); rep.flooded.push(k) }
  // fire: lightning on the driest tiles, spreading downwind (the wind's direction and either side: 3 of 6) through dry tiles
  if (ev.fire && pv.fire.length) { const wind = Math.floor(unit(S.seed, "wind", S.i) * 6), lit = new Set();
    const starts = pv.fire.slice().sort((a, b) => unit(S.seed, "bolt", S.i, a) - unit(S.seed, "bolt", S.i, b)).slice(0, ev.fire);
    const q = [...starts]; for (const k of starts) lit.add(k);
    while (q.length) { const k = q.shift(); if (!S.t[k] || !canBurn(S, k, opts)) continue; const t = S.t[k], lvl = levelOf(t.n), f = fxOf(c, t.n);
      if (f.floorFire) { S.nut[k] = clamp(S.nut[k] + 1, 1, 5); rep.floor.push(k); continue }
      S.nut[k] = clamp(S.nut[k] + c.ashNutrients[lvl], 1, 5); S.t[k] = newTile(nodeKind(t.n) + "0", S.i); rep.burned.push(k);
      if (g.nb[k].some(n => S.t[n] && fxOf(c, S.t[n].n).firewall)) continue;
      for (const d of [wind - 1, wind, wind + 1]) { const n = key(step(unkey(k), d)); if (S.t[n] && !lit.has(n)) { lit.add(n); q.push(n) } } }
    rep.wind = wind }
  for (const k of pv.frost) { delete S.t[k]; rep.frosted.push(k) }
  // pay: every tile in its season, after the event. A shield (waders, birds of prey) keeps half of what a hit tile would have paid
  let total = 0; rep.pay = {};
  const hit = new Set(rep.flooded.concat(rep.burned));   // a tile the event just reset pays nothing this season
  for (const k of Object.keys(S.t).concat(Object.keys(S.r))) { let v = hit.has(k) ? 0 : payOf(S, k, opts); if (!v && before[k] && (rep.flooded.includes(k) || rep.burned.includes(k)) && shielded(k)) v = Math.round(before[k]) / 2; if (v) rep.pay[k] = v; total += v }
  for (const k of rep.frosted) if (before[k] && shielded(k)) total += before[k] / 2;
  total = Math.round(total * 2) / 2;
  // bonus tiles for next season: the event's, then tiles that seed themselves (upgrades and specializations)
  const bonus = []; for (const b of ev.bonus) bonus.push(b.k === "mix" ? null : {k:b.k, tag:b.tag});
  for (const k of Object.keys(S.t).sort()) { const t = S.t[k], f = fxOf(c, t.n); if (f.seedHand) bonus.push({k:f.seedHand, tag:"seed"}); if (t.ups.seed) bonus.push({k:nodeKind(t.n), tag:"seed"}) }
  rep.total = total; rep.bonus = bonus.map(b => b ? b.k : "mix");
  S.earned += total; S.hist.push(rep); S.moves.push({a:"event", e:id}); S.i++;
  if (S.i >= c.years * 4) { S.over = true; S.phase = "over"; S.life = 0; return {rep} }
  S.life = total; S.phase = S.life > 0 ? "place" : "event";
  // the new season deals a new hand: bonus tiles first (Calm's "mix" tile is drawn from the new season's mix), then the mix
  S.queue = []; S.hand = []; for (const b of bonus) S.queue.push(b || null); S.queue = S.queue.map(b => b || drawMix(S)); refill(S);
  return {rep} }
function drawMix(S) { const keep = S.queue; S.queue = []; const t = draw(S); S.queue = keep; return t }

function replay(cfg, seed, moves) { const S = fresh(cfg, seed); for (const m of moves) { const ok = m.a === "close" ? closeSeason(S) : apply(S, m); if (!ok) return {S, bad:m} } return {S, bad:null} }

const rules = {HEX, step, key, unkey, hexDist, grid, fresh, replay, apply, closeSeason, canUndo, placeOptions, targets, upgradeOptions, stats, gaps, inGate, fitOf, whyGate, range, payOf, totalPay,
  eventsFor, preview, paySeason, nodeKind, levelOf, fxOf, seedOf, KINDS, KIND_NAME, SEASONS, seasonOf, yearOf, STAT};
G.CatchmentsRules = rules;
if (typeof module !== "undefined") module.exports = rules;
})();
