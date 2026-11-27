// Catchments: the page. Both games use this file. window.CATCHMENTS_LOOK is "simple" (flat hexes drawn here, no graphics) or
// "3d" (Flowgrow's 3D look, look3d/, which only reads the game and calls tap()). The rules are catchments.rules.js and every
// number is in catchments.config.js. Both games share one saved run, so you can switch between them mid-run.
(() => {
"use strict";
const G = window, R = G.CatchmentsRules, CFG = G.CATCHMENTS, GRID = R.grid(CFG), W = GRID.W, H = GRID.H, LOOK = G.CATCHMENTS_LOOK || "simple";
const $ = id => document.getElementById(id), now = () => performance.now(), reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const mem = {get(k) { try { return localStorage.getItem("catchments." + k) } catch (_) { return null } }, set(k, v) { try { localStorage.setItem("catchments." + k, v) } catch (_) {} }};
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;"})[c]);
const KN = R.KIND_NAME, SEAS = R.SEASONS;

// ---------- the run: a seed and its moves, saved after every move
let run = null, S = null, sel = 0, focus = null;   // sel: the tile in hand; focus: the cell whose panel is open
const fx = [], pops = {};
function load() { try { const v = JSON.parse(mem.get("run.v1") || "null"); if (v && Number.isFinite(v.seed) && Array.isArray(v.moves)) return v } catch (_) {} return null }
function save() { mem.set("run.v1", JSON.stringify(run)) }
function rebuild() { const r = R.replay(CFG, run.seed, run.moves); if (r.bad) { run.moves = r.S.moves.slice(); save() } S = r.S; if (sel >= S.hand.length) sel = 0 }
function newRun(seed) { run = {seed:seed != null ? seed : Math.floor(Math.random() * 1e9), moves:[]}; save(); rebuild(); focus = null; sel = 0; closeSheet(); sync() }
function act(m) { const before = S.life, ok = m.a === "close" ? R.closeSeason(S) : R.apply(S, m); if (!ok) return null; run.moves = S.moves.slice(); save();
  if (m.k) { const p = R.unkey(m.k); pops[m.k] = now(); if (before !== S.life) fx.push({p, text:"−" + (before - S.life), t0:now()}) }
  if (S.phase === "event") openEvents(); sync(); return ok }
function undo() { if (!R.canUndo(S)) return; run.moves.pop(); save(); rebuild(); focus = null; closeSheet(); sync() }

// ---------- words
const nodeName = id => CFG.nodes[id].name;
const tileText = k => { if (k in S.r) return `River, level ${S.r[k].l}`; const t = S.t[k]; if (t) return `${nodeName(t.n)} (${KN[R.nodeKind(t.n)].toLowerCase()}, level ${R.levelOf(t.n)})`; return GRID.code[k] === "B" ? "Mountain" : "Open ground" };
const paysIn = k => k in S.r ? SEAS[CFG.season.r] : S.t[k] ? SEAS[R.paySeason(CFG, S.t[k])] : "";
const kindSeason = kd => SEAS[CFG.season[kd]];
const TAGS = {ash:"ash", silt:"silt", seed:"seed", melt:"melt"};

// ---------- the top line and the dock
function syncTop() { const s = R.seasonOf(S.i), y = R.yearOf(S.i);
  $("sName").textContent = S.over ? "The run is over" : `${SEAS[s]}, year ${y}`;
  $("sNote").textContent = S.over ? `${S.earned} life earned` : `${kindsPaying(s)} pays`;
  const start = Math.max(S.life, startLife()), pct = start ? 100 * S.life / start : 0; $("lifeFill").style.width = pct + "%";
  $("lifeNum").textContent = S.over ? "" : `${S.life} life`;
  $("payNum").textContent = S.over ? "" : `pays at season's end: ${R.totalPay(S)}`;
  $("undoBtn").disabled = !R.canUndo(S) }
const startLife = () => S.i === 0 ? CFG.startLife : (S.hist[S.i - 1] || {}).total || 0;
// the cells worth showing for the tile in hand: where it would thrive (open ground with its stats in range), every level up, every river move
const shown = () => S.phase === "place" && !S.over ? R.targets(S, sel).filter(x => x.ok && (x.opts[0].does !== "plant" || x.opts[0].fit === 1)) : [];
function kindsPaying(s) { const k = Object.keys(CFG.season).filter(kd => CFG.season[kd] === s).map(kd => KN[kd]); return (k.join(" and ") || "Nothing") }
function syncDock() { const d = $("handRow"); d.innerHTML = "";
  if (S.over || S.phase !== "place") { $("dock").hidden = true; return } $("dock").hidden = false;
  S.hand.forEach((t, i) => { const b = document.createElement("button"); b.className = "htile" + (i === sel ? " sel" : ""); b.setAttribute("aria-label", KN[t.k] + (t.tag ? ", " + t.tag : ""));
    b.innerHTML = `<span class="hx ${t.k}">${KN[t.k]}</span>` + (t.tag ? `<span class="tag">${TAGS[t.tag] || t.tag}</span>` : ""); b.onclick = () => { sel = i; focus = null; closeSheet(); sync() }; d.appendChild(b) });
  const t = S.hand[sel], info = document.createElement("div"); info.className = "handinfo";
  if (t) { const tg = shown().length, any = R.targets(S, sel).some(x => x.ok);
    info.innerHTML = `<b>${KN[t.k]}</b>pays in ${kindSeason(t.k)}${t.tag === "ash" || t.tag === "silt" ? " · +1 nutrients where placed" : ""}<br>${tg ? `${tg} good spot${tg === 1 ? "" : "s"} (ringed)` : any ? "No spot where it thrives" : "Nowhere to put it: put it back"}` }
  d.appendChild(info) }
function sync() { syncTop(); syncDock(); if (L3) L3.sync(); draw() }

// ---------- taps on the valley
function tap(p) { if (!p || S.over) return; const k = R.key(p); if (GRID.code[k] === "B") { say("A mountain: nothing grows here, and it shades its neighbours."); return }
  if (S.phase === "event") { openEvents(); return }
  const opts = R.placeOptions(S, sel, k), okOpts = opts.filter(o => !o.why);
  // a quick place: open ground or the river, with exactly one thing to do
  if (okOpts.length === 1 && (okOpts[0].does === "plant" || okOpts[0].does === "extend") && focus !== k) { act({a:"place", h:sel, k}); return }
  focus = k; openTile(k) }
function say(t) { const e = $("toast"); e.textContent = t; e.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => e.hidden = true, 3200) }

// ---------- the sheet
function openSheet(html) { $("sheet").innerHTML = html; $("sheet").hidden = false; $("scrim").hidden = false; $("sheet").scrollTop = 0; const x = $("sheet").querySelector(".x"); if (x) x.onclick = () => { focus = null; closeSheet(); sync() } }
function closeSheet() { $("sheet").hidden = true; $("scrim").hidden = true }
const statBox = (st, gate) => R.STAT.map((n, i) => `<div class="stat ${gate ? (st[i] >= gate[i][0] && st[i] <= gate[i][1] ? "ok" : "off") : ""}"><b>${st[i]}</b>${n}${gate ? `<br>${R.range(gate[i])}` : ""}</div>`).join("");
function optBtn(o, main) { return `<button class="opt${main ? " main" : ""}" data-o='${esc(JSON.stringify(o.move))}' ${o.why ? "disabled" : ""}><span><b>${esc(o.name)}</b><small${o.why ? ' class="why"' : ""}>${esc(o.why || o.text || "")}</small></span><span class="cost">${o.cost}</span></button>` }
function openTile(k) { const t = S.t[k], hand = S.hand[sel], opts = R.placeOptions(S, sel, k);
  let h = `<button class="x" aria-label="Close">×</button><h2>${esc(tileText(k))}</h2>`;
  if (k in S.r) h += `<p class="sub">Pays ${R.payOf({...S, i:CFG.season.r + 4 * Math.floor(S.i / 4)}, k)} life in winter. River tiles water the ground beside them.</p>`;
  else if (t) { const n = CFG.nodes[t.n], st = R.stats(S, k), fit = R.fitOf(CFG, st, n.gate);
    h += `<p class="sub">Pays in ${paysIn(k)}${R.payOf(S, k) ? ` · pays <b>${R.payOf(S, k)}</b> this season` : ""}${fit < 1 ? " · its stats are outside its range, so it pays " + (fit ? "half" : "nothing") : ""}</p>`;
    if (n.does) h += `<p class="sub">${esc(n.does)}</p>`;
    h += `<div class="stats">${statBox(st, n.gate)}</div>` }
  else { const st = hand && hand.k !== "r" ? R.stats(S, k, hand.k) : R.stats(S, k, "g"), gate = hand && hand.k !== "r" ? CFG.nodes[hand.k + "0"].gate : null;
    h += `<p class="sub">Open ground. ${hand && hand.k !== "r" ? `What a ${KN[hand.k].toLowerCase()} would have here, and the range it likes:` : "Its stats:"}</p><div class="stats">${statBox(st, gate)}</div>` }
  if (hand && opts.length) { h += `<div class="sec">With the ${KN[hand.k].toLowerCase()} in your hand</div><div class="opts">`;
    for (const o of opts) h += optBtn({...o, text:o.does === "specialize" ? `Level ${o.level}, a one-way choice. ${o.text}` : o.does === "grow" ? `Level ${o.level}. ${o.text}` : o.fit != null && o.fit < 1 ? "It would pay " + (o.fit ? "half" : "nothing") + " here" : "", move:{a:"place", h:sel, k, ...(o.n ? {n:o.n} : {})}}, true);
    h += "</div>" }
  else if (hand && t && R.nodeKind(t.n) !== hand.k) h += `<p class="sub">A ${KN[hand.k].toLowerCase()} can't go on a ${KN[R.nodeKind(t.n)].toLowerCase()} tile: only fire and flood clear ground.</p>`;
  if (t) { const ups = R.upgradeOptions(S, k); h += `<div class="sec">Upgrades</div><div class="opts">${ups.map(o => optBtn({...o, move:{a:"up", k, u:o.u}})).join("")}</div>` }
  openSheet(h); bindOpts() }
function bindOpts() { for (const b of $("sheet").querySelectorAll(".opt[data-o]")) b.onclick = () => { const m = JSON.parse(b.dataset.o), k = m.k; if (!act(m)) return; if (S.phase === "place" && k && S.t[k] && m.a === "up") openTile(k); else if (S.phase === "place") { focus = null; closeSheet() } sync() } }

// the events: when life runs out you choose one (Dan); each card shows what it would do and what next season would get
function openEvents() { if (S.over) return openOver(); const evs = R.eventsFor(CFG, S.i);
  let h = `<h2>${SEAS[R.seasonOf(S.i)]} is over</h2><p class="sub">Choose how the season ends. Every tile that pays in ${SEAS[R.seasonOf(S.i)].toLowerCase()} pays after the event, and that is next season's life.</p>`;
  for (const e of evs) { const T = R.replay(CFG, run.seed, run.moves.concat([{a:"event", e:e.id}])).S, rep = T.hist[T.hist.length - 1], hits = [];
    if (rep.flooded.length) hits.push(`<span class="bad">floods ${rep.flooded.length}</span>`); if (rep.burned.length) hits.push(`<span class="bad">burns ${rep.burned.length}</span>`);
    if (rep.frosted.length) hits.push(`<span class="bad">kills ${rep.frosted.length}</span>`); if (rep.floor.length) hits.push(`<span>${rep.floor.length} floor fire</span>`);
    const bonus = e.bonus.map(b => `<i class="chip ${b.k}"></i>`).join("");
    h += `<button class="ev" data-e="${e.id}"><b>${esc(e.name)}</b><p>${esc(e.text)}</p><div class="res">${hits.join("")}<span class="good">next season ${rep.total} life</span><span>bonus ${bonus}</span></div></button>` }
  openSheet(h); for (const b of $("sheet").querySelectorAll(".ev")) b.onclick = () => { const r = R.apply(S, {a:"event", e:b.dataset.e}); if (!r) return; run.moves = S.moves.slice(); save(); closeSheet();
    const rep = r.rep, bits = [`${rep.event}: paid ${rep.total} life`]; if (rep.burned.length) bits.push(`${rep.burned.length} burned`); if (rep.flooded.length) bits.push(`${rep.flooded.length} flooded`); if (rep.frosted.length) bits.push(`${rep.frosted.length} lost to frost`);
    for (const k in rep.pay) fx.push({p:R.unkey(k), text:"+" + rep.pay[k], t0:now()});
    say(bits.join(" · ")); if (S.over) openOver(); else if (S.phase === "event") openEvents(); sync() } }
function openOver() { const best = Math.max(Number(mem.get("best") || 0), S.earned); mem.set("best", String(best));
  let h = `<h2>Two years in the valley</h2><p class="sub">Life earned over the run</p><div class="big">${S.earned}</div><p class="sub">Best on this device: ${best}</p><table class="hist">`;
  for (const r of S.hist) h += `<tr><td>${SEAS[R.seasonOf(r.i)]} ${R.yearOf(r.i)}</td><td>${esc(r.event)}</td><td>${r.total}</td></tr>`;
  h += `</table><button class="pill" id="againBtn" style="width:100%">New valley</button>`; openSheet(h); $("againBtn").onclick = () => newRun() }
function openMenu() { const other = LOOK === "3d" ? ["../simple/", "Simple game (no graphics)"] : ["../play/", "Graphics game"];
  openSheet(`<button class="x" aria-label="Close">×</button><h2>Menu</h2><div class="opts menu">
    <button class="opt" id="mHelp"><span><b>How to play</b></span></button>
    <button class="opt" id="mEnd" ${S.phase !== "place" || S.over ? "disabled" : ""}><span><b>End the season now</b><small>Unspent life is lost: there is no carry-over</small></span></button>
    <button class="opt" id="mNew"><span><b>New valley</b><small>Starts a new run</small></span></button>
    <a class="opt" href="${other[0]}" style="text-decoration:none"><span><b>${other[1]}</b><small>The same run, another look</small></span></a></div>`);
  $("mHelp").onclick = openHelp; $("mNew").onclick = () => newRun(); $("mEnd").onclick = () => { closeSheet(); act({a:"close"}) } }
function openHelp() { openSheet(`<button class="x" aria-label="Close">×</button><div class="help"><h2>How to play</h2>
  <p><b>Life.</b> Each season starts with a bar of life: 8 in the first spring. Every tile you place costs 1 life. When it runs out, the season ends.</p>
  <p><b>Your hand.</b> You hold 3 tiles: grassland, trees, marsh or river. Each season deals its own mix. Tap a tile in your hand, then tap the valley.</p>
  <p><b>Rings</b> show where the tile in hand would do well: green where it thrives, gold where it can level up a tile, blue for the river. You can also place it anywhere else on open ground, where it pays less. Tap any tile to see its stats and buy upgrades.</p>
  <p><b>Placing.</b> On open ground a tile starts at level 0. On a tile of its own kind it raises it a level, if the tile's sun, water and nutrients are in the next level's range. Levels 1 and 3 are a one-way specialization and cost extra. River tiles extend or widen the river.</p>
  <p><b>Pay.</b> Each kind pays in its own season: marsh in spring, grassland in summer, trees in autumn, river in winter. What the valley pays is next season's life, so plan for the season you'll be short in. Deep, specialized tiles pay the most.</p>
  <p><b>Stats.</b> Water comes from the river and wetlands (marsh), and summer heat dries open ground. Sun comes from the open sky, less beside mountains and tall trees. Nutrients come mostly from fire and flood.</p>
  <p><b>Events.</b> When life runs out you choose how the season ends. Calm harms nothing. A harsh event floods or burns tiles back to level 0, but adds nutrients and gives bonus tiles for next season. Bonus tiles cost life too.</p>
  <p><b>Upgrades.</b> Tap a tile to buy upgrades: more pay, a longer season, resilience to fire, flood or frost, help for neighbours, seeds. Each costs 1 more than the last on that tile.</p>
  <p><b>The run</b> lasts two years. Your score is the life the valley earned.</p></div>`) }

// ---------- the simple look: flat hexes, as in Flowgrow's test build
const cv = $("cv"), ctx = cv.getContext("2d"), R0 = 46, SQ3 = Math.sqrt(3), TAU = Math.PI * 2, HAND = "'M PLUS Rounded 1c', Nunito, sans-serif";
const world = (x, y) => [x * SQ3 * R0 + (y & 1 ? SQ3 * R0 / 2 : 0), y * 1.5 * R0];
const PAL = {sea:"#e9f0f3", ground:"#f4f3ee", wet:"#e2f0dc", mtn:"#aeb7bf", mtnInk:"#77828d", edge:"rgba(25,55,65,.28)",
  r:["#5aaeea", "#2f86d6", "#2a76c4", "#2566b0", "#20579c", "#1c4a88", "#183e75"], g:["#ffe866", "#fbd83d", "#f3c51f", "#e2ac14", "#c9920f"],
  t:["#2a8a5a", "#217a4e", "#196a43", "#135b39", "#0e4d30"], m:["#5fe3d3", "#34cfc0", "#1db8ab", "#12a095", "#0c887f"]};
let lay = {s:1, ox:0, oy:0, dpr:1};
function layout() { const r = $("board").getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 3); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const top = $("top").offsetHeight + 4, bot = ($("dock").hidden ? 0 : $("dock").offsetHeight) + 6, ww = (W + .5) * SQ3 * R0, hh = (H - 1) * 1.5 * R0 + 2 * R0;
  const s = Math.min((r.width - 12) / ww, (r.height - top - bot) / hh); lay = {s:s * dpr, dpr, ox:(r.width - ww * s) / 2 * dpr + SQ3 * R0 / 2 * s * dpr, oy:(top + ((r.height - top - bot) - hh * s) / 2) * dpr + R0 * s * dpr} }
const toScr = (x, y) => { const [wx, wy] = world(x, y); return [lay.ox + wx * lay.s, lay.oy + wy * lay.s] };
function hexPath(cx, cy, r) { ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (60 * i - 90) * Math.PI / 180, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) } ctx.closePath() }
function cellAt(px, py) { const r = cv.getBoundingClientRect(), x = (px - r.left) * lay.dpr, y = (py - r.top) * lay.dpr; let best = null, bd = 1e9;
  for (const k of GRID.cells) { const p = R.unkey(k), [cx, cy] = toScr(p[0], p[1]), d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; best = p } } return bd <= R0 * lay.s ? best : null }
function draw() { if (LOOK === "3d" && L3) return; if (!S) return; const T = now();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = PAL.sea; ctx.fillRect(0, 0, cv.width, cv.height);
  const rr = R0 * lay.s, tg = shown(), tgt = {}; for (const x of tg) tgt[x.k] = x;
  const s = R.seasonOf(S.i);
  for (const k of GRID.cells) { const p = R.unkey(k), [cx, cy] = toScr(p[0], p[1]), code = GRID.code[k], t = S.t[k], rv = S.r[k];
    const a = pops[k] ? Math.min(1, (T - pops[k]) / 260) : 1, sc = a < 1 && !reduce ? .8 + .2 * a : 1; if (a >= 1) delete pops[k];
    let fill = PAL.ground; if (code === "B") fill = PAL.mtn; else if (rv) fill = PAL.r[Math.min(rv.l, 7) - 1]; else if (t) fill = PAL[R.nodeKind(t.n)][R.levelOf(t.n)]; else if (R.stats(S, k, "g")[1] >= 3) fill = PAL.wet;
    hexPath(cx, cy, (rr - 1.6 * lay.s) * sc); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = PAL.edge; ctx.lineWidth = 1.4 * lay.s; ctx.stroke();
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    if (code === "B") { ctx.beginPath(); ctx.moveTo(cx - 15 * lay.s, cy + 11 * lay.s); ctx.lineTo(cx, cy - 15 * lay.s); ctx.lineTo(cx + 15 * lay.s, cy + 11 * lay.s); ctx.closePath(); ctx.fillStyle = PAL.mtnInk; ctx.fill() }
    if (code === "T") { ctx.beginPath(); ctx.arc(cx, cy, rr * .72, 0, TAU); ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 2.4 * lay.s; ctx.stroke() }
    if (t) { const kd = R.nodeKind(t.n), lv = R.levelOf(t.n), dark = kd === "t" || lv >= 3; ctx.fillStyle = dark ? "#fff" : kd === "g" ? "#4a3a05" : "#0c3b38";
      ctx.font = `800 ${rr * .78}px ${HAND}`; ctx.fillText(String(lv), cx, cy - rr * .08);
      ctx.font = `800 ${rr * .27}px ${HAND}`; ctx.fillText(SEAS[R.paySeason(CFG, t)].slice(0, 3), cx, cy + rr * .5);
      if (lv >= 1) { hexPath(cx, cy, rr - 6 * lay.s); ctx.strokeStyle = lv >= 3 ? "#e0a31c" : "rgba(255,255,255,.75)"; ctx.lineWidth = 2.6 * lay.s; ctx.stroke() } }
    if (rv) { ctx.fillStyle = "#fff"; ctx.font = `800 ${rr * .4}px ${HAND}`; if (rv.l > 1) ctx.fillText(String(rv.l), cx, cy) }
    const pay = (t || rv) ? R.payOf(S, k) : 0;
    if (pay && S.phase === "place") { const bx = cx + rr * .55, by = cy - rr * .55; ctx.beginPath(); ctx.arc(bx, by, rr * .3, 0, TAU); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = "#e0a31c"; ctx.lineWidth = 2 * lay.s; ctx.stroke(); ctx.fillStyle = "#7a5a12"; ctx.font = `800 ${rr * .3}px ${HAND}`; ctx.fillText(String(pay), bx, by + 1) }
    const tg1 = tgt[k]; if (tg1) { hexPath(cx, cy, rr - 4 * lay.s); ctx.setLineDash([6 * lay.s, 5 * lay.s]); ctx.strokeStyle = !tg1.ok ? "rgba(120,130,135,.55)" : tg1.opts[0].does === "plant" ? "#3f9a5a" : tg1.opts[0].does === "extend" || tg1.opts[0].does === "widen" ? "#2f86d6" : "#d9961a"; ctx.lineWidth = 3 * lay.s; ctx.stroke(); ctx.setLineDash([]) }
    if (focus === k) { hexPath(cx, cy, rr - 2 * lay.s); ctx.strokeStyle = "#173c2a"; ctx.lineWidth = 3.4 * lay.s; ctx.stroke() } }
  for (let i = fx.length - 1; i >= 0; i--) { const f = fx[i], a = (T - f.t0) / 1100; if (a >= 1) { fx.splice(i, 1); continue } const [cx, cy] = toScr(f.p[0], f.p[1]);
    ctx.globalAlpha = a < .5 ? 1 : (1 - a) / .5; ctx.font = `800 ${18 * lay.dpr}px ${HAND}`; ctx.lineWidth = 4 * lay.dpr; ctx.strokeStyle = "rgba(255,255,255,.95)"; const y = cy - rr * .4 - 30 * lay.dpr * a;
    ctx.strokeText(f.text, cx, y); ctx.fillStyle = f.text[0] === "+" ? "#2f7d3a" : "#9a4b12"; ctx.fillText(f.text, cx, y); ctx.globalAlpha = 1 } }
function loop() { if (LOOK !== "3d" || !L3) draw(); requestAnimationFrame(loop) }

// ---------- the graphics look: Flowgrow's 3D look, mounted with a bridge that shows Catchments' state in Flowgrow's terms
let L3 = null;
const LOOK_KIND = {g:"p", t:"t", m:"m"}, LOOK_UP = {wild:"meadow", graze:"steppe", pine:"pine", willow:"roots"};
function lookState() { const h = {}, hb = {}, hf = {}, r = {};
  for (const k in S.t) { const t = S.t[k], kd = R.nodeKind(t.n), lv = R.levelOf(t.n); h[k] = lv + 1; hb[k] = LOOK_KIND[kd]; const line = (t.n.match(/^[a-z]+/) || [""])[0]; if (LOOK_UP[line]) hf[k] = LOOK_UP[line] }
  for (const k in S.r) r[k] = {l:S.r[k].l, from:S.r[k].from};
  return {seed:run.seed, h, hb, hf, r, lk:{}, pend:focus && GRID.code[focus] !== "B" ? [focus] : [], over:S.over, q:[]} }
const lookCfg = {map:CFG.map.map(row => row.replace(/R/g, "_")), elevation:false, stackSize:0};
const lookRules = {riverStage:l => Math.max(1, Math.min(7, l)), reachOf:st => new Set(Object.keys(st.h).concat(Object.keys(st.r))), elevOf:() => null, copiesOf:() => ({from:[], high:[]}), left:() => 0};
function lookOptions() { if (!S || S.phase !== "place" || S.over) return []; return shown().map(x => ({p:R.unkey(x.k), does:x.opts[0].does === "plant" ? "plant" : x.opts[0].does === "extend" ? "extend" : x.opts[0].does === "widen" ? "widen" : "combine", o:x.opts[0]})) }
const optLabel = o => o.does === "combine" ? {main:"Lv " + o.o.level} : {main:""};
const bridge = () => ({board:$("board"), cv, top:$("top"), cfg:lookCfg, grid:{nb:GRID.nb}, rules:lookRules, W, H, key:R.key, unkey:R.unkey, step:R.step, reduce, state:lookState, options:lookOptions, tap, say,
  bottom:() => $("dock").hidden ? 0 : $("dock").offsetHeight, optLabel, lock:() => ({mode:false, sel:null, list:[]}), pops:{}, fx, widenText:() => "", marshMult:() => 1,
  upgradeOf:(c, t) => t.b === "m" && t.l >= 2 ? "reed" : t.l >= 2 ? t.f || "" : "", levelName:(c, l) => "Level " + (l - 1), tileText:(c, t) => t.k === "r" ? "River" : ({p:"Grassland", t:"Trees", m:"Marsh"}[t.b] || "Tile") + ", level " + (t.l - 1), BIOME_NAME:{p:"Grassland", m:"Marsh", t:"Trees"}, mem});
function load3d() { const files = ["../vendor/three.r128.min.js", "../look3d/look3d.js", "../look3d/look3d.art.js", "../look3d/look3d.sky.js"];
  return files.reduce((p, f) => p.then(() => new Promise((ok, bad) => { const s = document.createElement("script"); s.src = f; s.onload = ok; s.onerror = () => bad(new Error("Couldn't load " + f)); document.head.appendChild(s) })), Promise.resolve()) }
async function enter3d() { try { await load3d(); const ctl = G.Flowgrow3D && G.Flowgrow3D.mount(bridge()); if (!ctl) throw new Error("no WebGL"); L3 = ctl; cv.style.visibility = "hidden"; L3.resize(); L3.sync(); (function f(t) { if (L3) L3.draw(now(), t / 1000); requestAnimationFrame(f) })(0) }
  catch (e) { say("This device can't draw the 3D look, so it shows the simple one."); document.querySelector(".app").dataset.look = "simple" } }

// ---------- wiring
function onResize() { layout(); if (L3) L3.resize(); draw() }
addEventListener("resize", onResize);
$("undoBtn").onclick = undo; $("menuBtn").onclick = openMenu; $("scrim").onclick = () => { if (S.phase === "event" && !S.over) return; focus = null; closeSheet(); sync() };
$("putBack").onclick = () => { if (S.hand[sel]) act({a:"swap", h:sel}) };
$("board").addEventListener("pointerup", e => { if (LOOK === "3d" && L3) return; tap(cellAt(e.clientX, e.clientY)) });
document.querySelector(".app").dataset.look = LOOK;
run = load(); if (!run) run = {seed:Math.floor(Math.random() * 1e9), moves:[]};
const qs = new URLSearchParams(location.search); if (qs.has("seed")) run = {seed:R.seedOf(qs.get("seed")), moves:[]};
save(); rebuild(); layout(); sync(); requestAnimationFrame(loop);
if (S.over) openOver(); else if (S.phase === "event") openEvents(); else if (!mem.get("seenHelp")) { mem.set("seenHelp", "1"); openHelp() }
if (LOOK === "3d") enter3d();
G.__catchments = {state:() => S, act, tap, newRun, undo};
})();
