// Browser smoke test: serve the repo (python3 -m http.server 8765), then node tools/smoke.cjs. Opens both games at 390x844, plays a season, picks an event, saves screenshots in shots/.
const fs = require('fs'); fs.mkdirSync('./shots', {recursive: true});
const {chromium} = require('playwright');
const OUT = './shots/';
(async () => {
  const b = await chromium.launch({args: ["--use-gl=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]});
  for (const look of ["simple", "play"]) {
    const p = await b.newPage({viewport: {width: 390, height: 844}});
    const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()) });
    await p.goto(`http://localhost:8765/${look}/?seed=42`); await p.waitForTimeout(look === "play" ? 6000 : 1500);
    await p.screenshot({path: `${OUT}${look}-help.png`});
    await p.evaluate(() => { const x = document.querySelector('.x'); if (x) x.click() });
    const log = await p.evaluate(() => { const C = window.__catchments, R = window.CatchmentsRules, out = [];
      for (let n = 0; n < 40; n++) { const S = C.state(); if (S.phase !== "place") break; let done = false;
        for (let h = 0; h < S.hand.length && !done; h++) for (const t of R.targets(S, h)) { const o = t.opts.find(o => !o.why); if (o) { C.act({a: "place", h, k: t.k, ...(o.n ? {n: o.n} : {})}); out.push(o.name + "@" + t.k); done = true; break } }
        if (!done) C.act({a: "swap", h: 0}) }
      return out.join(", ") + " | phase " + C.state().phase + " life " + C.state().life });
    console.log(look, log);
    await p.waitForTimeout(look === "play" ? 2500 : 600);
    await p.screenshot({path: `${OUT}${look}-events.png`});
    await p.evaluate(() => { const e = document.querySelector('.ev'); if (e) e.click() });
    await p.waitForTimeout(look === "play" ? 2500 : 800);
    await p.screenshot({path: `${OUT}${look}-summer.png`});
    await p.evaluate(() => window.__catchments.tap([1, 0])); await p.waitForTimeout(800);
    await p.screenshot({path: `${OUT}${look}-tile.png`});
    console.log(look, "errors:", JSON.stringify(errs.slice(0, 5)));
    await p.close();
  }
  await b.close();
})();
