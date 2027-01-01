// Fig. 5: the Oahu renderer and engine on the 500-bus South Carolina case,
// after the cascade of the lesson's seventh step.
//
//   DEBUG=1 sh oahu/build-sc.sh
//   node paper/tools/mkfig5.js
//   sh oahu/build-sc.sh          # put the page back without the debug hook
//
// Playwright is kept out of this repo. Install it in a scratch folder and run
// this with NODE_PATH pointing at that folder's node_modules, the way
// mkfigs.js is run. The debug build is needed for window.__gt.
//
// Step 7 runs at 98% of peak demand and trips Rock Hill 3 to York 2. Rock
// Hill 1 to Fort Mill 1 goes from 58% to 121% and overheats at t = 10 s, and
// two more follow by t = 21.5 s. The shot is taken after that, with the view
// refitted to the whole state, because what the figure carries is how far the
// blackout reaches: 89 of the 187 towns lose power and 97 keep it in full.
//
// The whole window is captured, not the canvas alone. The panels carry what
// the map cannot: the header reading 4 of 597 branches out and 42% of
// customers with power, the lesson step written for this footprint, the
// record of the student's own trip, and an event log naming the split, the
// overheated branches and the 3,715 MW shed to hold voltage. The figure is
// set full width in the paper, where that text prints at about 4.2 pt, the
// same size as the text in Fig. 1. At one column it would print at 2.2 pt.
// The window is 1600 by 930 to match Fig. 1's.
const { chromium } = require('playwright');
const OUT = 'paper/fig/fig5-sc.png';
const shut = pg => pg.evaluate(() => { const d = document.getElementById('hello'); if (d && d.open) d.close(); });
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const pg = await browser.newPage({ viewport: { width: 1600, height: 930 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file:///' + process.cwd().replace(/\\/g, '/') + '/oahu/index-sc.html');
  // the 500-bus Newton-Raphson solve takes about two seconds
  await pg.waitForFunction(() => window.__gt && window.__gt.S && window.__gt.S.t > 1, null, { timeout: 60000 });
  await shut(pg);
  await pg.evaluate(() => window.__gt.goStep(6));   // step 7 of 9
  await pg.waitForTimeout(1200);
  await shut(pg);
  await pg.evaluate(() => document.getElementById('tripPC').click());
  await pg.waitForFunction(() => window.__gt.S.t > 40, null, { timeout: 200000 });
  await pg.evaluate(() => document.getElementById('zFit').click());
  await pg.waitForTimeout(2500);
  const st = await pg.evaluate(() => {
    const g = window.__gt, S = g.S, B = g.BUSES || [];
    const site = {};
    B.forEach((b, i) => {
      if (!b.load) return;
      const s = site[b.n] || (site[b.n] = [0, 0]);
      s[0] += b.load;
      s[1] += b.load * (S.bus[i].dead ? 0 : S.bus[i].served);
    });
    const v = Object.values(site), tot = v.reduce((a, x) => a + x[0], 0), got = v.reduce((a, x) => a + x[1], 0);
    return { t: +S.t.toFixed(1), out: S.line.filter(l => !l.on).length,
             served: +(100 * got / tot).toFixed(1), towns: v.length,
             dark: v.filter(x => x[1] / x[0] < .15).length, lit: v.filter(x => x[1] / x[0] > .99).length };
  });
  await pg.screenshot({ path: OUT });
  console.log(OUT, JSON.stringify(st), errs.length ? 'ERR ' + errs[0] : 'no page errors');
  await browser.close();
})();
