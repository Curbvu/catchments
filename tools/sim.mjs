// Catchments simulator: plays whole runs with simple bots through the game's own rules (catchments.rules.js), checks that
// nothing crashes, no number is NaN or negative, and every run rebuilds exactly from its seed and moves, then reports.
//   node tools/sim.mjs            200 runs per bot
//   node tools/sim.mjs 500
//   node tools/sim.mjs --test     a quick pass that exits non-zero on any failure
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path"; import url from "node:url";
const dir = path.dirname(path.dirname(url.fileURLToPath(import.meta.url)));
const ctx = {console, Math, JSON}; ctx.window = ctx; vm.createContext(ctx);
for (const f of ["catchments.config.js", "catchments.rules.js"]) vm.runInContext(fs.readFileSync(path.join(dir, f), "utf8"), ctx, {filename: f});
const R = ctx.CatchmentsRules, CFG = ctx.CATCHMENTS, g = R.grid(CFG);
const args = process.argv.slice(2), TEST = args.includes("--test"), N = Number(args.find(a => /^\d+$/.test(a))) || (TEST ? 40 : 200);

// The bots. random: any legal placement. greedy: the placement or upgrade that adds the most pay this year, picking Calm.
// bold: like greedy, but always picks the harsh event (for its bonus tiles and nutrients).
function seasonGain(S, m) { const T = R.replay(CFG, S.seed, S.moves.concat([m])).S; if (T.moves.length !== S.moves.length + 1) return -1e9; let v = 0;
  for (let s = 0; s < 4; s++) { const i = T.i; T.i = S.i + s; v += R.totalPay(T); T.i = i } return v }
function pickMove(S, kind, rnd) { const moves = [];
  for (let h = 0; h < S.hand.length; h++) for (const t of R.targets(S, h)) for (const o of t.opts) if (!o.why) moves.push({a:"place", h, k:t.k, ...(o.n ? {n:o.n} : {})});
  if (kind !== "random") for (const k in S.t) for (const o of R.upgradeOptions(S, k)) if (!o.why && ["pay", "nb", "wet", "dry", "open", "roots"].includes(o.u)) moves.push({a:"up", k, u:o.u});
  if (!moves.length) return S.life >= CFG.swapCost ? {a:"swap", h:0} : null;
  if (kind === "random") return moves[Math.floor(rnd() * moves.length)];
  // greedy: score a sample of moves by the pay they add over the next four seasons
  const sample = moves.length > 40 ? moves.filter((_, i) => i % Math.ceil(moves.length / 40) === 0) : moves; let best = null, bv = -1e9;
  for (const m of sample) { const v = seasonGain(S, m) - (m.a === "up" ? 0.5 : 0); if (v > bv) { bv = v; best = m } } return best }
function check(S, where) { if (!Number.isFinite(S.life) || S.life < 0) throw new Error(where + ": bad life " + S.life);
  for (const k in S.t) { const st = R.stats(S, k); if (st.some(v => !Number.isFinite(v) || v < 1 || v > 5)) throw new Error(where + ": bad stats at " + k); const p = R.payOf(S, k); if (!Number.isFinite(p) || p < 0) throw new Error(where + ": bad pay at " + k) } }
function run(seed, kind) { let r = seed >>> 0; const rnd = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296 };
  const S = R.fresh(CFG, seed); let guard = 0;
  while (!S.over && guard++ < 2000) { check(S, `seed ${seed} ${kind} season ${S.i}`);
    if (S.phase === "place") { const m = pickMove(S, kind, rnd); if (!m) { R.closeSeason(S); continue } if (!R.apply(S, m)) throw new Error("illegal move " + JSON.stringify(m)) }
    else { const evs = R.eventsFor(CFG, S.i); const e = kind === "bold" ? evs[0] : kind === "random" ? evs[Math.floor(rnd() * evs.length)] : evs[evs.length - 1]; R.apply(S, {a:"event", e:e.id}) } }
  if (!S.over) throw new Error(`seed ${seed} ${kind}: stuck`);
  const again = R.replay(CFG, seed, S.moves); if (again.bad || JSON.stringify(again.S.hist) !== JSON.stringify(S.hist) || JSON.stringify(again.S.t) !== JSON.stringify(S.t)) throw new Error(`seed ${seed} ${kind}: replay differs`);
  const lv = Object.values(S.t).map(t => R.levelOf(t.n));
  return {earned:S.earned, bars:S.hist.map(h => h.total), tiles:Object.keys(S.t).length, top:Math.max(0, ...lv), deep:lv.filter(l => l >= 3).length, burned:S.hist.reduce((a, h) => a + h.burned.length, 0), flooded:S.hist.reduce((a, h) => a + h.flooded.length, 0)} }
const avg = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10;
let fails = 0;
for (const kind of ["random", "greedy", "bold"]) { const res = [], n = kind === "random" ? N : Math.max(10, Math.round(N / 10));
  for (let s = 1; s <= n; s++) { try { res.push(run(s * 7919, kind)) } catch (e) { fails++; console.log("FAIL", e.message); if (fails > 5) process.exit(1) } }
  if (!res.length) continue;
  console.log(`${kind.padEnd(7)} runs ${res.length}  life earned ${avg(res.map(r => r.earned))}  life by season ${res[0].bars.map((_, i) => avg(res.map(r => r.bars[i] || 0))).join(" ")}  tiles ${avg(res.map(r => r.tiles))}  top level ${avg(res.map(r => r.top))} (max ${Math.max(...res.map(r => r.top))})  level 3+ ${avg(res.map(r => r.deep))}  burned ${avg(res.map(r => r.burned))}  flooded ${avg(res.map(r => r.flooded))}`) }
console.log(fails ? `${fails} FAILED` : "PASS: no crashes, no bad numbers, every run rebuilt exactly from its seed and moves");
process.exit(fails ? 1 : 0);
