// Fig. 5: the Oahu renderer and engine on the 500-bus South Carolina case.
//
//   sh oahu/build-sc.sh
//   node paper/tools/mkfig5.js
//
// Playwright is kept out of this repo. Install it in a scratch folder and run
// this with NODE_PATH pointing at that folder's node_modules, the way
// mkfigs.js is run.
//
// The shot is the map at step 1 of the lesson, which runs at 95% of peak
// demand. Nothing is over its rating there: the busiest branch is a York 2
// transformer at 91%.
//
// Only the canvas is captured, because this figure is about the renderer on a
// second case and Fig. 1 already carries the whole interface. The window is
// widened so that the canvas keeps its full width once the lesson panel has
// taken its own. An earlier
// version of this figure was taken before the South Carolina lesson existed,
// when the page was a bare renderer with no side panel, so a full-page shot
// no longer frames the map the way the surrounding text describes.
const { chromium } = require('playwright');
const OUT = 'paper/fig/fig5-sc.png';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  const pg = await browser.newPage({ viewport: { width: 2000, height: 900 }, deviceScaleFactor: 2 });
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
  const clip = await pg.evaluate(() => {
    const r = document.getElementById('map').getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  await pg.screenshot({ path: OUT, clip });
  console.log(OUT, JSON.stringify(st), errs.length ? 'ERR ' + errs[0] : 'no page errors');
  await browser.close();
})();
