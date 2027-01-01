// Regenerate the paper's four figures from the app itself, so that a figure can
// never drift away from what the page actually does.
//
//   cd <a scratch folder outside this repo>
//   npm i playwright                     # keep it out of the repo: no package.json here
//   DEBUG=1 sh oahu/build.sh             # the capture needs window.__gt
//   node <scratch>/node_modules/.bin/../../  ... or simply:
//   node paper/tools/mkfigs.js           # with NODE_PATH pointing at that scratch folder
//   sh oahu/build.sh                     # put the clean build back
//
// On Windows with Playwright installed in C:\tmp\pw, that last part is:
//   NODE_PATH=C:/tmp/pw/node_modules node paper/tools/mkfigs.js
//
// chromium.launch({ channel: 'chrome' }) drives the Chrome already installed,
// so Playwright downloads no browser of its own.

const { chromium } = require('playwright');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..').replace(/\\/g, '/');
const PAGE = 'file:///' + ROOT + '/oahu/index.html';
const OUT = ROOT + '/paper/fig/';

// The welcome dialog opens by itself on a fresh profile and is modal, so it has
// to be shut before every screenshot, not only at the start: goStep can reopen
// one, and a dialog over the map ruins the figure silently.
const shutDialogs = pg => pg.evaluate(
  () => document.querySelectorAll('dialog').forEach(d => { if (d.open) d.close(); }));

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  const errs = [];

  // ---- Fig. 1: the whole interface at step 1 -----------------------------
  // 1500 x 760 rather than a taller window: at 880 the bottom fifth of the
  // canvas is empty ocean, and in a two-column paper that empty fifth costs
  // about twenty lines of text.
  let pg = await browser.newPage({ viewport: { width: 1500, height: 760 }, deviceScaleFactor: 2 });
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(PAGE);
  await pg.waitForFunction(() => !!window.__gt);
  await pg.waitForTimeout(900); await shutDialogs(pg);
  await pg.evaluate(() => window.__gt.goStep(0));
  await pg.waitForTimeout(1400); await shutDialogs(pg);
  await pg.screenshot({ path: OUT + 'fig1-overview.png' });

  // ---- Fig. 2: the current divider of step 2 -----------------------------
  // Cropped to the widget and its slider. The surrounding prose is quoted in
  // the paper, and at column width a whole panel would be six inches tall.
  await pg.setViewportSize({ width: 1500, height: 900 });
  await pg.evaluate(() => window.__gt.goStep(1));
  await pg.waitForTimeout(1200); await shutDialogs(pg);
  const d = await pg.evaluate(() => {
    const s = document.getElementById('div').getBoundingClientRect();
    const r = document.getElementById('xr').closest('.row').getBoundingClientRect();
    return { x: Math.min(s.x, r.x) - 6, y: s.y - 4,
             width: Math.max(s.right, r.right) - Math.min(s.x, r.x) + 12,
             height: r.bottom - s.y + 8 };
  });
  await pg.screenshot({ path: OUT + 'fig4-divider.png', clip: d });

  // ---- Fig. 3: the N-1 result at 102% demand -----------------------------
  // The sweep lists every outage by its worst consequence, so the list is far
  // longer than the five the verdict line counts. Cut after the fourth row,
  // which is a whole row: a half-drawn bar reads as a rendering fault.
  await pg.evaluate(() => window.__gt.goStep(5));
  await pg.waitForTimeout(700); await shutDialogs(pg);
  await pg.click('#n1Btn');
  await pg.waitForTimeout(7000); await shutDialogs(pg);
  const n = await pg.evaluate(() => {
    const o = document.getElementById('n1Out'), e = o.getBoundingClientRect();
    const rows = o.querySelectorAll('ul.res > li');
    return { x: e.x - 6, y: e.y - 4, width: e.width + 12,
             height: Math.round(rows[3].getBoundingClientRect().bottom - e.top) + 10 };
  });
  await pg.screenshot({ path: OUT + 'fig2-n1.png', clip: n });
  await pg.close();

  // ---- Fig. 4: the cascade, run to the end -------------------------------
  // Step 8 schedules the Pearl City-Waipahu outage at t = 2 s. Take no action
  // and it cascades; the last event is at t = 48.2 s, so wait past 56 s. There
  // is no speed control, by design, so this really does take a minute and a
  // half of wall clock.
  pg = await browser.newPage({ viewport: { width: 1560, height: 690 }, deviceScaleFactor: 2 });
  pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(PAGE);
  await pg.waitForFunction(() => !!window.__gt);
  await pg.waitForTimeout(900); await shutDialogs(pg);
  await pg.evaluate(() => window.__gt.goStep(7));
  await pg.waitForTimeout(600); await shutDialogs(pg);
  await pg.waitForFunction(() => window.__gt.S.t > 56, null, { timeout: 200000 });
  await shutDialogs(pg);
  await pg.screenshot({ path: OUT + 'fig3-cascade.png' });

  const end = await pg.evaluate(() => ({
    t: +window.__gt.S.t.toFixed(1),
    out: window.__gt.S.line.filter(s => !s.on).length,
    events: window.__gt.S.events.length,
  }));
  await browser.close();

  // These three are quoted in Section V and in the Fig. 4 caption. If they ever
  // come out different, the paper is wrong, not the capture.
  console.log('cascade end state:', JSON.stringify(end), '(expect out 12, events 14)');
  console.log('page errors:', errs.length, errs.slice(0, 3).join(' / '));
}

main();
