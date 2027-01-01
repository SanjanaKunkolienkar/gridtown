// Fetch a real height map for whatever case the reader opened.
//
// terrain.js and terrain-sc.js are built ahead of time by tools/mkterrain.py,
// which pulls the same tiles over the network and decodes the PNGs with
// stdlib zlib. This is that script in the browser, where a PNG decoder comes
// free: createImageBitmap and a canvas read the pixels.
//
// It runs once, when the reader picks a file, and the result is stored beside
// the case and read back synchronously on the reload. So the page itself
// still draws from a height map that is already in hand, the way the two
// built-in pages do, and index.html and index-sc.html touch the network
// never. This page touches it once per case, and says so.
//
// The tiles are AWS Terrain Tiles, the "terrarium" encoding: metres are
// r * 256 + g + b / 256 - 32768. No key, no token, and CORS allows a browser
// to read the pixels back out of a canvas.
const TILEURL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%z/%x/%y.png';
const TS = 256;                  // pixels a tile
const TILEMAX = 48;              // how many tiles one case may pull
const CELLS = 28000;             // grid cells, bounded by frame time, not by bytes
const RIDGE = .45;               // how far a cell leans from its mean toward its tallest pixel

const lon2px = (l, n) => (l + 180) / 360 * n * TS;
const lat2py = (l, n) => (1 - Math.asinh(Math.tan(l * Math.PI / 180)) / Math.PI) / 2 * n * TS;

// The coarsest zoom is not the cheapest: a tile is a tile. Take the finest
// zoom whose tile count over this case is still inside TILEMAX, so a small
// case gets fine ground and a whole state still loads.
function pickZoom(lo0, la0, lo1, la1) {
  for (let z = 12; z >= 5; z--) {
    const n = 2 ** z;
    const tx0 = Math.floor(lon2px(lo0, n) / TS), tx1 = Math.floor(lon2px(lo1, n) / TS);
    const ty0 = Math.floor(lat2py(la1, n) / TS), ty1 = Math.floor(lat2py(la0, n) / TS);
    if ((tx1 - tx0 + 1) * (ty1 - ty0 + 1) <= TILEMAX) return { z, tx0, tx1, ty0, ty1 };
  }
  return null;
}

async function tilePixels(z, tx, ty) {
  const url = TILEURL.replace('%z', z).replace('%x', tx).replace('%y', ty);
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error('tile ' + z + '/' + tx + '/' + ty + ': HTTP ' + res.status);
  const bmp = await createImageBitmap(await res.blob());
  const cv = (typeof OffscreenCanvas !== 'undefined')
    ? new OffscreenCanvas(TS, TS) : Object.assign(document.createElement('canvas'), { width: TS, height: TS });
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0);
  bmp.close && bmp.close();
  return cx.getImageData(0, 0, TS, TS).data;
}

// meta is what caseFromAux returned: the origin and the kilometres per degree
// it projected the buses with, so the ground and the network cannot drift
// apart. onStep is called with (done, total) so the picker can count tiles.
async function fetchTerrain(BUS, meta, onStep) {
  // The area to cover is the network's, plus a margin, because this map is
  // about the network and not about the landscape around it.
  const tt = (e, n) => [(e - n) / 2, (-e - n) / 2];        // = ui.js toT
  const P = BUS.map(b => tt(b.e, b.nn));
  const wx = P.map(p => p[0]), wy = P.map(p => p[1]);
  const pad = Math.max(1.5, .07 * Math.max(Math.max(...wx) - Math.min(...wx),
                                           Math.max(...wy) - Math.min(...wy)));
  const X0 = Math.min(...wx) - pad, X1 = Math.max(...wx) + pad;
  const Y0 = Math.min(...wy) - pad, Y1 = Math.max(...wy) + pad;
  // world back to lon/lat, inverting caseload.js's projection
  const w2ll = (x, y) => [meta.lon0 + (x - y) / meta.kmLon, meta.lat0 + (-(x + y)) / meta.kmLat];
  // the lon/lat box the world box needs, from its four corners
  const C = [[X0, Y0], [X1, Y0], [X0, Y1], [X1, Y1]].map(p => w2ll(p[0], p[1]));
  const lo0 = Math.min(...C.map(c => c[0])), lo1 = Math.max(...C.map(c => c[0]));
  const la0 = Math.min(...C.map(c => c[1])), la1 = Math.max(...C.map(c => c[1]));

  const T = pickZoom(lo0, la0, lo1, la1);
  if (!T) throw new Error('This case spans too much of the world to fetch ground for.');
  const { z, tx0, tx1, ty0, ty1 } = T;
  const n = 2 ** z, W = (tx1 - tx0 + 1) * TS, H = (ty1 - ty0 + 1) * TS;
  const total = (tx1 - tx0 + 1) * (ty1 - ty0 + 1);
  const el = new Float32Array(W * H);
  let done = 0;
  for (let ty = ty0; ty <= ty1; ty++) {
    // a row of tiles at a time: enough parallelism to be quick, not so much
    // that a slow link opens two dozen connections at once
    const row = [];
    for (let tx = tx0; tx <= tx1; tx++) row.push(tilePixels(z, tx, ty).then(d => [tx, d]));
    for (const p of await Promise.all(row)) {
      const [tx, d] = p, ox = (tx - tx0) * TS, oy = (ty - ty0) * TS;
      for (let j = 0; j < TS; j++) {
        const r0 = (oy + j) * W + ox, b0 = j * TS * 4;
        for (let i = 0; i < TS; i++) {
          const k = b0 + i * 4;
          el[r0 + i] = d[k] * 256 + d[k + 1] + d[k + 2] / 256 - 32768;
        }
      }
      if (onStep) onStep(++done, total);
    }
  }

  // Square cells, about CELLS of them over the world box.
  const sx = X1 - X0, sy = Y1 - Y0;
  const c = Math.sqrt(sx * sy / CELLS);
  const NX = Math.max(8, Math.round(sx / c)), NY = Math.max(8, Math.round(sy / c));
  const DX = sx / (NX - 1), DY = sy / (NY - 1);

  // One grid node is wider than a tile pixel, so average the pixels inside it
  // rather than sampling the middle. A single sample planes a crest off and
  // loses a narrow inlet. Counting how many of them are at or below sea level
  // keeps a cell that is mostly water wet, and leaning each cell RIDGE of the
  // way from its mean toward its tallest pixel puts the crests back: a ridge
  // is narrower than a cell, so a plain mean shortens every summit.
  const mPerPx = 156543.03 * Math.cos(meta.lat0 * Math.PI / 180) / n;   // metres a tile pixel
  const cellM = DX * Math.SQRT2 * 1000;
  const half = Math.max(0, Math.floor(cellM / mPerPx / 2));
  const h = new Float32Array(NX * NY);
  let maxH = 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const ll = w2ll(X0 + i * DX, Y0 + j * DY);
    const u = lon2px(ll[0], n) - tx0 * TS, v = lat2py(ll[1], n) - ty0 * TS;
    const ci = Math.round(u), cj = Math.round(v);
    let sum = 0, cnt = 0, wet = 0, hi = -1e9;
    for (let b = -half; b <= half; b++) for (let a = -half; a <= half; a++) {
      const pi = ci + a, pj = cj + b;
      if (pi < 0 || pj < 0 || pi >= W || pj >= H) continue;
      const e = el[pj * W + pi];
      sum += e; cnt++; if (e <= 0) wet++; if (e > hi) hi = e;
    }
    if (!cnt) { h[j * NX + i] = -1; continue;  }
    const mean = sum / cnt;
    // mostly water, or below the sea, is sea
    h[j * NX + i] = (wet * 2 > cnt || mean <= 0) ? -1 : mean + RIDGE * (hi - mean);
    if (h[j * NX + i] > maxH) maxH = h[j * NX + i];
  }

  // One byte a cell: 0 is sea, else metres / step + 1, so step has to be
  // coarse enough that the tallest ground still fits under 255.
  const step = Math.max(5, Math.ceil(maxH / 253));
  let s = '';
  for (let k = 0; k < h.length; k++)
    s += String.fromCharCode(h[k] < 0 ? 0 : Math.min(255, Math.round(h[k] / step) + 1));

  // Vertical exaggeration. At true scale a 50 km island 1.2 km tall reads as a
  // pancake, which is why Oahu asks for 2.4 and South Carolina, five times as
  // wide, asks for 6. Scaling with the square root of the width lands on both.
  const spanKm = Math.max(sx, sy) * Math.SQRT2;
  const exag = Math.min(8, Math.max(2.4, 2.4 * Math.sqrt(spanKm / 50)));

  return { nx: NX, ny: NY, x0: X0, y0: Y0, dx: DX, dy: DY, step,
           exag: Math.round(exag * 100) / 100, d: btoa(s),
           src: { z, tiles: total, maxH: Math.round(maxH), cellM: Math.round(cellM) } };
}
