// Fig. 5: the Oahu renderer and engine on the 500-bus South Carolina case.
//
//   sh oahu/build-sc.sh
//   node paper/tools/mkfig5.js
//
// Playwright is kept out of this repo. Install it in a scratch folder and run
// this with NODE_PATH pointing at that folder's node_modules, the way
// mkfigs.js is run.
//
// The case's published state leaves one 138 kV circuit at 101.1%, so it trips
// in the first frame and three neighbours take up its power. The shot is taken
// in the window after that trip and before the second one at t = 20 s.
const { chromium } = require('playwright');
const OUT = 'paper/fig/fig5-sc.png';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const pg = await browser.newPage({ viewport: { width: 1600, height: 930 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file:///' + process.cwd().replace(/\\/g, '/') + '/oahu/index-sc.html');
  // the 500-bus Newton-Raphson solve takes about two seconds
  await pg.waitForFunction(() => window.__gt && window.__gt.S && window.__gt.S.t > 1, null, { timeout: 60000 });
  await pg.evaluate(() => { const d = document.getElementById('hello'); if (d && d.open) d.close(); });
  await pg.waitForFunction(() => window.__gt.S.t > 4 && window.__gt.S.t < 18, null, { timeout: 60000 });
  const st = await pg.evaluate(() => {
    const g = window.__gt;
    return { t: +g.S.t.toFixed(1), out: g.S.line.filter(l => !l.on).length, z: +g.cam.z.toFixed(4), objs: g.OBJ.length };
  });
  await pg.screenshot({ path: OUT });
  console.log(OUT, JSON.stringify(st), errs.length ? 'ERR ' + errs[0] : 'no page errors');
  await browser.close();
})();
