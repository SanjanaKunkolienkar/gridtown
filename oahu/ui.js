// ===== Map of Oahu =====
const $ = id => document.getElementById(id);
const cv = $('map'), ctx = cv.getContext('2d');
const DT = 0.02;
// Camera projection: yaw turns the island around its vertical axis, pitch tilts from low angle to straight down.
const SX = 32 * Math.SQRT2, P0 = Math.PI / 6;
let YAW = Math.PI / 4, PITCH = P0, cY = Math.cos(YAW), sY = Math.sin(YAW), K = Math.sin(PITCH), ZP = 30;
let GZ = 0;   // ground height under whatever is being drawn
const iso = (x, y, z = 0) => { const u = x * cY - y * sY, v = x * sY + y * cY; return [u * SX, v * SX * K - (z + GZ) * ZP]; };
const groundAt = (X, Y) => { const u = X / SX, v = Y / (SX * K); return [u * cY + v * sY, -u * sY + v * cY]; };
const depth = (x, y) => x * sY + y * cY;
const lightOf = (nx, ny) => .62 + .3 * Math.max(0, -.55 * nx + .83 * ny);
const toT = (e, n) => [(e - n) / 2, (-e - n) / 2];
// Where a step wants the camera: one substation's name, or several, in which
// case the middle of them. Names rather than coordinates, because a lesson
// about another place would otherwise need this file's own latitude in it.
const LL = where => {
  const want = [].concat(where), pts = [];
  for (const n of want) { const b = BUSES.find(x => x.n === n); if (b) pts.push(toT(b.e, b.nn)); }
  if (!pts.length) return [0, 0];
  return [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
};

const PAL = {
  day: { sea1: '#9fd8e2', sea2: '#5fb2cc', land: '#cdd29c', land2: '#bfc78c', sand: '#efe2b4', side1: '#b98350', side2: '#93623a', hill: ['#a9c07f', '#8fae6b', '#76995a'], water: '#5aaac6', tree1: '#5f9550', tree2: '#3e7334', trunk: '#7a5a3c', wall: '#ece6d6', wall2: '#d6cdb6', conc: '#dedad0', glass: '#87bccb', roof: '#8a5a48', metal: '#c3cbcb', steel: '#56656a', white: '#f6f7f4', panel: '#25496f', coal: '#3a3a38', gravel: '#c8c4b2', win: '#f6dc86', winOff: '#5b6c72', label: '#10292e', labelBg: 'rgba(255,255,255,.92)', shadow: 'rgba(52,62,40,.2)', cond: '#33454a', smoke: '232,236,236' },
  night: { sea1: '#0f3445', sea2: '#0a2230', land: '#2e4740', land2: '#283e38', sand: '#4b5848', side1: '#3b2d22', side2: '#2a2019', hill: ['#34553f', '#2d4c38', '#264331'], water: '#123a52', tree1: '#2f5d3d', tree2: '#224830', trunk: '#3b2d22', wall: '#4a595c', wall2: '#3e4b4f', conc: '#56625f', glass: '#2f505b', roof: '#43302a', metal: '#7d8b8c', steel: '#9aa9a9', white: '#b9c2c0', panel: '#1b324c', coal: '#1c1c1b', gravel: '#46524c', win: '#ffd36b', winOff: '#1f2a2d', label: '#e8f2ef', labelBg: 'rgba(9,28,34,.9)', shadow: 'rgba(0,0,0,.28)', cond: '#a8bcbc', smoke: '150,162,166' },
};
let P = PAL.day, dark = false;
function theme() {
  const t = document.documentElement.dataset.theme;
  dark = t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  P = dark ? PAL.night : PAL.day;
}
theme();
new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', theme);

const SC = {};
function shade(h, k) {
  const key = h + k; if (SC[key]) return SC[key];
  const n = parseInt(h.slice(1), 16), f = v => Math.round(k > 1 ? v + (255 - v) * (k - 1) : v * k);
  return SC[key] = `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
}
const hash = (a, b, c) => { let t = (a * 374761393 + b * 668265263 + c * 1442695041) | 0; t = Math.imul(t ^ t >>> 13, 1274126177); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
let seed = 5;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function path(pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); }
function fillP(pts, c) { path(pts); ctx.fillStyle = c; ctx.fill(); }
const quad = (x, y, w, d, z = 0) => [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)];
// Only the two side faces turned toward the camera are drawn; each is lit by a fixed sun.
const faceY = (y, d) => cY > 0 ? [y + d, 1] : [y, -1], faceX = (x, w) => sY > 0 ? [x + w, 1] : [x, -1];
function box(x, y, w, d, h, c, z = 0) {
  const [fy, ny] = faceY(y, d), [fx, nx] = faceX(x, w);
  fillP([iso(x, fy, z), iso(x + w, fy, z), iso(x + w, fy, z + h), iso(x, fy, z + h)], shade(c, lightOf(0, ny) + .02));
  fillP([iso(fx, y, z), iso(fx, y + d, z), iso(fx, y + d, z + h), iso(fx, y, z + h)], shade(c, lightOf(nx, 0) + .02));
  fillP(quad(x, y, w, d, z + h), shade(c, 1.05));
}
function windows(x, y, w, d, h, floors, lit, k) {
  const cw = Math.max(2, Math.round(w * 5)), cd = Math.max(2, Math.round(d * 5));
  for (let f = 0; f < floors; f++) {
    const z1 = h * (f + .3) / floors, z2 = h * (f + .72) / floors;
    const [fy] = faceY(y, d), [fx] = faceX(x, w);
    for (let c = 0; c < cw; c++) { const a = x + w * (c + .2) / cw, b = x + w * (c + .8) / cw; fillP([iso(a, fy, z1), iso(b, fy, z1), iso(b, fy, z2), iso(a, fy, z2)], hash(k, f, c) < lit ? P.win : P.winOff); }
    for (let c = 0; c < cd; c++) { const a = y + d * (c + .2) / cd, b = y + d * (c + .8) / cd; fillP([iso(fx, a, z1), iso(fx, b, z1), iso(fx, b, z2), iso(fx, a, z2)], hash(k, f, c + 50) < lit ? shade(P.win, .9) : shade(P.winOff, .85)); }
  }
}
function cyl(cx, cy, r, h, c, z = 0) {
  const [X, Y0] = iso(cx, cy, z), Y1 = iso(cx, cy, z + h)[1], rx = r * SX, ry = r * SX * K;
  const g = ctx.createLinearGradient(X - rx, 0, X + rx, 0); g.addColorStop(0, shade(c, .98)); g.addColorStop(1, shade(c, .62));
  ctx.beginPath(); ctx.ellipse(X, Y0, rx, ry, 0, 0, Math.PI); ctx.lineTo(X - rx, Y1); ctx.lineTo(X + rx, Y1); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.ellipse(X, Y1, rx, ry, 0, 0, 7); ctx.fillStyle = shade(c, 1.08); ctx.fill();
  return [X, Y1];
}
let T = 0;
function puffs(X, Y, on, size, n = 5, rise = 40, drift = 16) {
  if (on <= 0) return;
  for (let k = 0; k < n; k++) {
    const p = (T * .22 + k / n) % 1;
    ctx.beginPath(); ctx.arc(X + p * drift, Y - p * rise * (.3 + ZP / 43), size * (.45 + p * 1.2), 0, 7);
    ctx.fillStyle = `rgba(${P.smoke},${(1 - p) * .5 * on})`; ctx.fill();
  }
}

// ---- geography (approximate coastline of Oahu, lon/lat)
const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y); };

// ===== Real terrain =====
// TERRAIN is a height grid of Oahu, laid out in this same world space, built by
// tools/mkterrain.py from open elevation tiles. One byte a cell: 0 is sea,
// otherwise (metres / step) + 1. A metre is 1/(1000*sqrt 2) world units, which
// puts Kaala at about 0.85, roughly where the old hand-drawn ridges topped out.

// Vertical exaggeration, as any relief model has. A terrain file may carry its
// own: Oahu's does not and takes 2.4, and a flatter footprint needs more to
// read as landform at all.
const EXAG = TERRAIN.exag || 2.4;
const W2M = 1000 / (2 ** .5 * EXAG);    // world height back to metres, for the color bands
const TG = (() => {
  const raw = atob(TERRAIN.d), n = raw.length;
  const h = new Float32Array(n), wet = new Uint8Array(n);
  const vs = TERRAIN.step * (2 ** .5 / 1000) * EXAG;
  for (let i = 0; i < n; i++) { const v = raw.charCodeAt(i); wet[i] = v ? 0 : 1; h[i] = v ? (v - 1) * vs : 0; }
  const { nx, ny } = TERRAIN;
  // A smoothed copy, for the shading and the color bands only: the mesh keeps the
  // real heights. What this takes out is the cell-to-cell jitter that 330 m
  // sampling puts in the slope, which flat shading turns into speckle.
  const hs = Float32Array.from(h), tmp = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      tmp[k] = ((i ? hs[k - 1] : hs[k]) + 2 * hs[k] + (i < nx - 1 ? hs[k + 1] : hs[k])) / 4;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      hs[k] = ((j ? tmp[k - nx] : tmp[k]) + 2 * tmp[k] + (j < ny - 1 ? tmp[k + nx] : tmp[k])) / 4;
    }
  }
  // Water touching the edge of the grid is open sea; anything else is a harbour
  // or a reservoir, and gets drawn as water rather than left as a hole.
  const sea = new Uint8Array(n), q = [];
  for (let i = 0; i < nx; i++) { for (const j of [0, ny - 1]) { const k = j * nx + i; if (wet[k] && !sea[k]) { sea[k] = 1; q.push(k); } } }
  for (let j = 0; j < ny; j++) { for (const i of [0, nx - 1]) { const k = j * nx + i; if (wet[k] && !sea[k]) { sea[k] = 1; q.push(k); } } }
  for (let t = 0; t < q.length; t++) {
    const k = q[t], i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
      const m = b * nx + a; if (wet[m] && !sea[m]) { sea[m] = 1; q.push(m); }
    }
  }
  return { h, hs, wet, sea };
})();
// leftmost and rightmost land in every row: a tight outline to frame the view
const OUTLINE = (() => {
  const o = [], nx = TERRAIN.nx, ny = TERRAIN.ny;
  for (let j = 0; j < ny; j++) {
    let a = -1, b = -1;
    for (let i = 0; i < nx; i++) if (!TG.wet[j * nx + i]) { if (a < 0) a = i; b = i; }
    if (a >= 0) o.push([TERRAIN.x0 + a * TERRAIN.dx, TERRAIN.y0 + j * TERRAIN.dy],
                       [TERRAIN.x0 + b * TERRAIN.dx, TERRAIN.y0 + j * TERRAIN.dy]);
  }
  return o;
})();
const tX = i => TERRAIN.x0 + i * TERRAIN.dx, tY = j => TERRAIN.y0 + j * TERRAIN.dy;
const tI = x => (x - TERRAIN.x0) / TERRAIN.dx, tJ = y => (y - TERRAIN.y0) / TERRAIN.dy;
// Ground height at a world point, bilinear, 0 off the grid.
function gz(x, y) {
  const u = tI(x), v = tJ(y), i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= TERRAIN.nx - 1 || j >= TERRAIN.ny - 1) return 0;
  const fu = u - i, fv = v - j, n = TERRAIN.nx, H = TG.h;
  return (H[j * n + i] * (1 - fu) + H[j * n + i + 1] * fu) * (1 - fv)
       + (H[(j + 1) * n + i] * (1 - fu) + H[(j + 1) * n + i + 1] * fu) * fv;
}
const tAt = (x, y) => { const i = Math.round(tI(x)), j = Math.round(tJ(y));
  return (i < 0 || j < 0 || i >= TERRAIN.nx || j >= TERRAIN.ny) ? -1 : j * TERRAIN.nx + i; };
const land = (x, y) => { const k = tAt(x, y); return k >= 0 && !TG.wet[k]; };
// Keep clutter off anything steep: half a cell of rise over a cell is plenty.
const onHill = (x, y) => {
  const d = TERRAIN.dx, lim = .085 * EXAG;   // the same real slope, whatever the exaggeration
  return Math.abs(gz(x + d, y) - gz(x - d, y)) > lim || Math.abs(gz(x, y + d) - gz(x, y - d)) > lim;
};
// Flat shading: a few elevation bands, each lit in a few steps.
const BANDS = [10, 80, 200, 400, 700];
const bandOf = m => { let b = 0; while (b < BANDS.length && m >= BANDS[b]) b++; return b; };
const LITE = 5;

// ---- substations
const BP = BUSES.map(b => toT(b.e, b.nn));
const SITES = [];
BUSES.forEach((b, i) => { let s = SITES.find(s => s.n === b.n); if (!s) SITES.push(s = { n: b.n, buses: [] }); s.buses.push(i); });
SITES.forEach(s => {
  // A substation is one place. Both data tools ring its buses around its
  // centre so that two voltage levels do not draw as one dot, and the mean of
  // a full ring is that centre, so the mean is the substation's own
  // coordinate. Every bus of it is then put at that point, because the ring
  // is a drawing device and nothing else: left in, it strings a 2 km corridor
  // across open country between two voltage levels of the same yard, and the
  // branches between them, which are transformers, are drawn as if they were
  // transmission lines. Where a line lands inside a yard is not something
  // this map has to say.
  s.x = s.buses.reduce((a, i) => a + BP[i][0], 0) / s.buses.length;
  s.y = s.buses.reduce((a, i) => a + BP[i][1], 0) / s.buses.length; s.z = gz(s.x, s.y);
  s.buses.forEach(i => { BP[i] = [s.x, s.y]; });
  s.hub = s.buses.slice().sort((a, b) => BUSES[b].kv - BUSES[a].kv)[0];
  s.load = s.buses.reduce((a, i) => a + BUSES[i].load, 0); s.pmax = s.buses.reduce((a, i) => a + BUSES[i].pmax, 0);
  s.renCap = s.buses.reduce((a, i) => a + BUSES[i].renCap, 0);
  s.fuel = s.buses.map(i => BUSES[i].fuel).find(Boolean) || ''; s.rk = s.buses.map(i => BUSES[i].rk).find(Boolean) || '';
  s.kv = [...new Set(s.buses.map(i => BUSES[i].kv))].sort((a, b) => b - a);
});
const siteOf = b => SITES.find(s => s.buses.includes(b));

// ---- line geometry: parallel circuits side by side, transformers as short links
let LP = [];
// Where each transformer stands in its own substation's yard. A transformer
// is a machine on a pad between two voltage levels of one yard, so it cannot
// be drawn as a span: every one of them in both cases joins two buses of the
// same substation, and with those buses now at one point a span would have
// no length at all. They are laid out in a row across the yard instead, each
// a short bar a reader can still point at and select.
// Laid out across the yard rather than back along it: in this projection a
// box standing behind another hides it, so a row in depth reads as one box.
const XFL = .4, XFPITCH = .42;
const XFSLOT = new Map();
SITES.forEach(s => {
  s.xf = LINES.map((l, i) => i).filter(i => LINES[i].xf && s.buses.includes(LINES[i].a));
  s.xf.forEach((i, k) => XFSLOT.set(i, [k, s.xf.length, s]));
  // A yard is as wide as the machines standing in it.
  s.pad = Math.max(.55, (s.xf.length - 1) * XFPITCH / 2 + .4);
});
const xfU = (k, m) => (k - (m - 1) / 2) * XFPITCH;
function buildLP() { LP = LINES.map((l, i) => {
  if (l.xf && XFSLOT.has(i)) {
    const [k, m, s] = XFSLOT.get(i), g = gz(s.x, s.y) + .34, u = xfU(k, m);
    const A = [s.x + u, s.y - XFL / 2], B = [s.x + u, s.y + XFL / 2];
    const pts = [iso(A[0], A[1], g), iso(B[0], B[1], g)];
    return { pts, mid: [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], tw: [],
             len: 0, wm: [s.x + u, s.y] };
  }
  const A = BP[l.a], B = BP[l.b], zt = l.xf ? .45 : l.kv === 138 ? 1.25 : .95;
  const gA = gz(A[0], A[1]), gB = gz(B[0], B[1]);
  const dist = Math.hypot(B[0] - A[0], B[1] - A[1]), n = l.xf ? 1 : Math.max(1, Math.round(dist / 2.6));
  const tw = []; for (let k = 0; k <= n; k++) { const t = k / n;
    const x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t;
    // ends sit on their substation pad, spans on whatever ground they cross
    const g = k === 0 ? gA : k === n ? gB : Math.max(gz(x, y), gA + (gB - gA) * t);
    tw.push([x, y, g + (k === 0 || k === n ? .6 : zt), g]); }
  let pts = [];
  for (let k = 0; k < n; k++) {
    const p = iso(...tw[k]), q = iso(...tw[k + 1]);
    for (let s = 0; s < 8; s++) { const t = s / 8; pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + (l.xf ? 0 : 7 * ZP / 30 * 4 * t * (1 - t))]); }
  }
  pts.push(iso(...tw[n]));
  const p0 = pts[0], p1 = pts[pts.length - 1], dx = p1[0] - p0[0], dy = p1[1] - p0[1], m = Math.hypot(dx, dy) || 1;
  const off = (l.ci - (l.nc - 1) / 2) * 4.5;
  pts = pts.map(([x, y]) => [x - dy / m * off, y + dx / m * off]);
  return { pts, mid: pts[pts.length >> 1], tw, len: dist, wm: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2] };
}); }
buildLP();
const corridorPts = LINES.map((l, i) => l.ci === 0 && !l.xf ? i : -1).filter(i => i >= 0);
const nearLine = (x, y, m) => LINES.some(l => !l.xf && segD(x, y, BP[l.a], BP[l.b]) < m);

// ---- objects, sorted back to front
const OBJ = [], SHADOWS = [], taken = [];
// ns: draw this object at true scale, whatever PROPMIN says. A line tower is
// the one thing that cannot be magnified, because the conductor is strung to
// the height tw records and is drawn outside this list.
const add = (x, y, w, d, h, f, g, ns) => { const cx = x + w / 2, cy = y + d / 2, b = g === undefined ? gz(cx, cy) : g;
  OBJ.push({ cx, cy, gz: b, f, ns }); if (h > .25) SHADOWS.push([x, y, w, d, h, b]); taken.push([cx, cy, Math.max(w, d) * .7]); };
const free = (x, y, r) => land(x, y) && !onHill(x, y) && !taken.some(([a, b, q]) => Math.hypot(a - x, b - y) < q + r) && !nearLine(x, y, .28);
// How far a site is into being offline, which is not the same as how much of
// it is unserved. A town getting most of its power is not a blackout and must
// not be drawn as one; a town getting almost none is, whichever way it got
// there, whether its buses are dead or the shedding took everything. So this
// is zero until a site is nearly out and reaches 1 when it has nothing.
const DARKAT = .15;
const offline = s => { const f = lit(s); return f >= DARKAT ? 0 : 1 - f / DARKAT; };
const lit = s => { const b = s.buses.map(i => S.bus[i]); if (b.every(x => x.dead)) return 0; const L = s.buses.reduce((a, i) => a + BUSES[i].load * (S.bus[i].dead ? 0 : S.bus[i].served), 0); return s.load ? L / s.load : 1; };
const genOut = s => s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : S.G[i]), 0);
// Dispatchable output at a site. S.gset, not S.G: S.G carries the site's wind and
// solar as well, which would put Waipahu over its own limit.
const genSet = s => s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : S.gset[i]), 0);
const URBAN = ['Honolulu', 'Surf', 'Mahalo', 'Flower'];

function house(x, y, c, li) {
  const w = .38, d = .38, h = .22, r = .16;
  // A house with no power is grey, roof included. Greying the walls alone did
  // almost nothing: seen from above the roof is most of a house, and it was
  // drawn in the same warm colour whether the lights were on or off, so a
  // South Carolina town at 56% served looked exactly like one at 100%. That
  // left the map saying two things at once, a network carrying power into
  // towns that all looked dark, and the reader has no way to tell which half
  // of the customers actually lost supply.
  const rf = li ? P.roof : (dark ? '#2f383a' : '#8d9590');
  if (!li) c = dark ? '#394446' : '#9ba49f';
  box(x, y, w, d, h, c);
  const [fy] = faceY(y, d), [fx, nx] = faceX(x, w), yf = cY > 0 ? y + d + .03 : y - .03, yb = cY > 0 ? y - .03 : y + d + .03;
  const a = iso(x + w * .3, fy, h * .35), b = iso(x + w * .6, fy, h * .8);
  fillP([a, iso(x + w * .6, fy, h * .35), b, iso(x + w * .3, fy, h * .8)], li ? P.win : P.winOff);
  fillP([iso(x - .03, yb, h), iso(x + w + .03, yb, h), iso(x + w + .03, y + d / 2, h + r), iso(x - .03, y + d / 2, h + r)], shade(rf, .78));
  fillP([iso(fx, y, h), iso(fx, y + d, h), iso(fx, y + d / 2, h + r)], shade(c, lightOf(nx, 0)));
  fillP([iso(x - .03, yf, h), iso(x + w + .03, yf, h), iso(x + w + .03, y + d / 2, h + r), iso(x - .03, y + d / 2, h + r)], rf);
}
function solarBlock(x0, y0, rows, len, s) {
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * .42;
    add(x0, y, len, .26, .1, () => {
      fillP([iso(x0, y + .26, .08), iso(x0 + len, y + .26, .08), iso(x0 + len, y, .25), iso(x0, y, .25)], P.panel);
      ctx.strokeStyle = shade(P.panel, genOut(s) > 1 ? 1.6 : 1.15); ctx.lineWidth = .8; ctx.beginPath();
      for (let c = 0; c <= len / .3; c++) { const a = iso(x0 + c * .3, y + .26, .08), b = iso(x0 + c * .3, y, .25); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke();
    });
  }
}
const rot = { a: 0 };
function turbine(x, y, k, s) {
  add(x - .1, y - .1, .2, .2, 2, () => {
    const [bx, by] = iso(x, y, 0), [hx, hy] = iso(x, y, 1.9);
    fillP([[bx - 1.8, by], [bx + 1.8, by], [hx + .8, hy], [hx - .8, hy]], P.white);
    const on = genOut(s) > 1;
    for (let b = 0; b < 3; b++) {
      const a = (on ? rot.a : 0) + k * .9 + b * 2.0944, c = Math.cos(a), si = Math.sin(a), L = 20;
      fillP([[hx - si * 1.2, hy + c * 1.2], [hx + c * L * .55, hy + si * L], [hx + si * 1.2, hy - c * 1.2]], P.white);
    }
    ctx.beginPath(); ctx.arc(hx, hy, 1.8, 0, 7); ctx.fillStyle = shade(P.white, .7); ctx.fill();
  });
}
// A power station drawn from its fuel and its capacity, for a case whose
// substations this file cannot know by name. Oahu's six are drawn by hand
// below and never reach here: every site on that island with dispatchable
// capacity is one of the six, so the fallback is dead there and the figures
// in paper/ do not move. South Carolina has 22 generating sites over five
// fuels, and before this it drew exactly one of them, the single solar farm,
// through the generic renewable branch. 3,555 MW of hydro, 2,696 MW of
// nuclear, 1,286 MW of coal and 1,216 MW of gas stood on the map as bare
// yards.
//
// The whole station is one OBJ entry and not one per part. Below PROPMIN the
// draw loop magnifies each object about its own feet, so a station assembled
// from four separate add() calls would have each part grow in place while the
// gaps between them stayed where they were, and at the 3.4x South Carolina
// needs the parts would pile into one another. Inside one closure every
// offset is under the same transform, so the station holds its proportions at
// any zoom. The pivot is the substation itself, which is what keeps the
// station beside its own yard instead of on top of it: the yard's pad grows
// with the same factor.
//
// No shadow. add() derives the caster from the footprint, and a footprint
// wide enough to hold the station at full magnification would lay a square of
// shade across the county.
function plantGeneric(s) {
  const out = () => genOut(s) / (s.pmax || 1);
  // Capacity sets the size, by square root, because area is what a reader
  // compares. Clamped so that Seneca 3 at 1,491 MW stays on its own pad and
  // Greenville 4 at 1 MW is still findable.
  // The closure is already under the draw loop's magnification, so these are
  // Oahu's own world dimensions and not bigger ones: a hall about 1.2 units
  // across, the size Kahe is drawn at. Sized for the 3.4x South Carolina gets
  // they came out five times too large, dams reading as runways across the
  // upstate.
  const u = Math.min(1.15, Math.max(.6, Math.sqrt(s.pmax / 1500)));
  const x = s.x + .9 * u, y = s.y - 1.5 * u;
  // ky is the vertical squash: K leaves a flat pile, a larger value lifts a
  // hemisphere off the ground.
  const dome = (X, Y, r, ky, c) => { ctx.beginPath(); ctx.ellipse(X, Y, r * SX, r * SX * ky, 0, Math.PI, 0); ctx.fillStyle = c; ctx.fill(); };
  add(s.x - 4 * u, s.y - 4 * u, 8 * u, 8 * u, 0, () => {
    if (s.fuel === 'nuclear') {
      // A containment dome and a cooling tower. Those two shapes are what the
      // fuel looks like from the air, and no other station has either.
      // cyl() and box() parse a hex to shade their faces, so both colours here
      // have to be palette hexes. Handed the rgb() string shade() returns, the
      // parse gives NaN and the cooling tower is drawn pure black, which is
      // what it did on the first build.
      box(x + .62 * u, y + .1 * u, .8 * u, .6 * u, .42 * u, P.wall2);
      const [X, Y] = cyl(x, y + .3 * u, .34 * u, .42 * u, P.white);
      dome(X, Y, .34 * u, .7, shade(P.white, 1.03));
      const [CX, CY] = cyl(x - .85 * u, y + .4 * u, .3 * u, .8 * u, P.conc);
      puffs(CX, CY - 3, out(), 3.4 * u, 5, 24 * u, 8);
    } else if (s.fuel === 'hydro') {
      // A dam holds water back, so the water is drawn too. A wall alone on
      // open ground reads as a wall.
      // The reservoir is drawn at the crest and not on the ground. Held at
      // z = 0 it read as a blue field lying beside a white wall, which is the
      // one thing a dam is not.
      fillP(quad(x - 1.0 * u, y - .8 * u, 2.0 * u, .82 * u, .4 * u), P.water);
      box(x - 1.0 * u, y, 2.0 * u, .24 * u, .5 * u, P.conc);
      box(x - .18 * u, y + .24 * u, .55 * u, .4 * u, .26 * u, P.wall2);
    } else {
      // Coal and gas are both a hall and stacks. The coal pile beside it is
      // the only thing on the ground that tells the two apart, so coal also
      // gets the taller stacks and the wider hall.
      const cl = s.fuel === 'coal', w = (cl ? 1.3 : 1.0) * u, d = .8 * u, h = .75 * u;
      box(x, y, w, d, h, P.wall2); windows(x, y, w, d, h, 2, out() > .02 ? .7 : 0, 53);
      for (let k = 0; k < (cl ? 2 : 3); k++) {
        const [X, Y] = cyl(x + (.3 + k * .38) * u, y + d + .18 * u, .07 * u, (cl ? 1.7 : 1.25) * u, '#b8b2a6');
        puffs(X, Y - 3, out(), 3 * u, 4, 22 * u, 10);
      }
      // The pile is drawn lighter than the palette's coal. At Kalaeloa that
      // colour sits on a grey pad beside a dark plant; here it is a mound on
      // pale gravel, and unlifted it reads as a hole in the ground.
      if (cl) dome(...iso(x - .62 * u, y + .44 * u, 0), .32 * u, K * .95, shade(P.coal, 1.45));
    }
  });
}
function plant(s) {
  const out = () => genOut(s) / (s.pmax || 1), x = s.x + .6, y = s.y - 1.4;
  if (s.n === 'Kahe') {
    add(x, y, 1.2, .8, 1.1, () => { box(x, y, 1.2, .8, 1.1, P.wall2); windows(x, y, 1.2, .8, 1.1, 2, out() > .02 ? .7 : 0, 41); });
    [[x + .3, y + 1.05], [x + .7, y + 1.1], [x + 1.1, y + 1.05]].forEach(([a, b]) => add(a - .1, b - .1, .2, .2, 2.4, () => { const [X, Y] = cyl(a, b, .09, 2.4, '#b8b2a6'); puffs(X, Y - 3, out(), 4.5); }));
    [[x - .6, y + .2], [x - .6, y + .8]].forEach(([a, b]) => add(a - .25, b - .25, .5, .5, .4, () => cyl(a, b, .24, .35, P.white)));
  } else if (s.n === 'Kalaeloa') {
    add(x, y, 1.0, .9, .9, () => { box(x, y, 1.0, .9, .9, P.wall2); windows(x, y, 1.0, .9, .9, 2, out() > .02 ? .7 : 0, 43); });
    add(x - .9, y + .1, .7, .7, .3, () => { const [X, Y] = iso(x - .55, y + .45, 0); ctx.beginPath(); ctx.ellipse(X, Y, 20, 18 * K, 0, Math.PI, 0); ctx.fillStyle = P.coal; ctx.fill(); });
    add(x + .5, y + 1.1, .2, .2, 2.6, () => { const [X, Y] = cyl(x + .6, y + 1.2, .11, 2.6, '#a9a39a'); puffs(X, Y - 3, out(), 5); });
  } else if (s.n === 'Waipahu') {
    add(x, y, 1.0, .7, .9, () => { box(x, y, 1.0, .7, .9, P.wall2); windows(x, y, 1.0, .7, .9, 2, out() > .02 ? .7 : 0, 47); });
    [[x + .3, y + .9], [x + .7, y + .95]].forEach(([a, b]) => add(a - .1, b - .1, .2, .2, 1.9, () => { const [X, Y] = cyl(a, b, .08, 1.9, '#b8b2a6'); puffs(X, Y - 3, out(), 4); }));
    solarBlock(s.x - 2.2, s.y + .6, 3, 1.2, s);
  } else if (s.n === 'Schofield' || s.n === 'Cogen' || s.n === 'Aloha') {
    const n = s.n === 'Schofield' ? 4 : 2;
    for (let k = 0; k < n; k++) {
      const a = x + k * .38;
      add(a, y, .28, .5, .3, () => box(a, y, .28, .5, .3, P.metal));
      add(a + .08, y + .6, .12, .12, .8, () => { const [X, Y] = cyl(a + .14, y + .66, .05, .8, P.steel); puffs(X, Y - 2, out(), 2.5, 4, 24, 10); });
    }
  } else if (s.pmax > 0) plantGeneric(s);
  if (s.rk === 'wind') for (let k = 0; k < (s.n === 'Kahuku' ? 5 : 3); k++) { const a = k * 1.3; turbine(s.x - 1.4 + Math.cos(a) * 1.5, s.y - 1.2 + Math.sin(a) * .9, k, s); }
  if (s.rk === 'solar' && s.n !== 'Waipahu') solarBlock(s.x + .9, s.y + .5, 3, 1.4, s);
  if (s.n === 'Haleiwa') solarBlock(s.x + .6, s.y + .9, 3, 1.4, s);
}
// A transformer is a machine standing on the yard, so it is drawn as one: a
// box on the pad, in the colour of its own loading, at the slot the hit test
// puts it. A substation with no transformer keeps the two plain steel boxes
// it always had, so every yard still has gear on it.
SITES.forEach(s => {
  add(s.x - s.pad, s.y - s.pad, s.pad * 2, s.pad * 2, .4, () => {
    if (!s.xf.length) {
      box(s.x - .3, s.y - .1, .22, .28, .25, P.steel); box(s.x + .05, s.y - .1, .22, .28, .25, P.steel);
    } else s.xf.forEach(i => {
      const u = xfU(...XFSLOT.get(i));
      box(s.x + u - .14, s.y - .13, .28, .26, .26, isOut(i) ? P.steel : loadHex(loadOf(i)));
    });
    const [X, Y] = iso(s.x, s.y, s.pad + .1); ctx.beginPath(); ctx.arc(X, Y, 2.6, 0, 7);
    ctx.fillStyle = s.buses.every(i => S.bus[i].dead) ? '#7a8486' : '#3fd2a8'; ctx.fill();
  });
  plant(s);
});
// Downtown towers, then homes around each substation in proportion to its demand
SITES.filter(s => URBAN.includes(s.n)).forEach((s, si) => {
  for (let k = 0, n = 0; k < 60 && n < (s.n === 'Honolulu' ? 7 : 4); k++) {
    const a = rnd() * 6.283, r = .9 + rnd() * 1.4, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
    if (!free(x, y, .25)) continue;
    const w = .32 + rnd() * .18, h = 1.2 + rnd() * (s.n === 'Honolulu' ? 2.6 : 1.3), c = rnd() < .5 ? 'glass' : 'wall', id = 300 + si * 10 + n;
    add(x, y, w, w, h, () => { box(x, y, w, w, h, P[c]); windows(x, y, w, w, h, Math.round(h * 3), lit(s), id); });
    n++;
  }
});
SITES.forEach((s, si) => {
  const want = Math.round(clamp(s.load / 6, 0, 13));
  for (let k = 0, n = 0; k < 140 && n < want; k++) {
    const a = rnd() * 6.283, r = .75 + rnd() * 2.1, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
    if (!free(x, y, .2)) continue;
    const walls = ['#ece6d6', '#e6c9a8', '#cfdcd6', '#f0d9b5'], c = walls[(si + n) % 4], id = si * 40 + n;
    add(x, y, .38, .38, .3, () => house(x, y, dark ? shade(c, .4) : c, hash(id, 1, 1) < lit(s)));
    n++;
  }
});
// Towers along each corridor
corridorPts.forEach(i => {
  const t = LP[i].tw, l = LINES[i], big = l.kv === 138;
  for (let k = 1; k < t.length - 1; k++) {
    const [x, y, z, g] = t[k];
    if (!land(x, y)) continue;
    // tw holds absolute heights, but the draw loop sets GZ to the ground under this
    // tower and iso() adds it back, so take it off here. Leave it in and the ground
    // counts twice: on the Koolau the tower floats a whole hillside above its feet,
    // with its own shadow, which is drawn with GZ at 0, left behind on the ridge.
    // A span crossing a gully is held on the straight line between its ends so the
    // conductor does not dive into the hillside, which leaves g above the real
    // ground. The conductor should fly, but the tower has to stand on something:
    // its feet go on the ground at 0 and its legs stretch up to meet the wire.
    const gc = gz(x, y);
    add(x - .05, y - .05, .1, .1, z - gc, () => {
      const [bx, by] = iso(x, y, 0), [tx, ty] = iso(x, y, z - gc), w = big ? 4 : 2.5;
      ctx.strokeStyle = P.steel; ctx.lineWidth = 1.1; ctx.beginPath();
      ctx.moveTo(bx - w, by); ctx.lineTo(tx, ty - 3); ctx.lineTo(bx + w, by);
      ctx.moveTo(tx - (l.nc > 1 ? 8 : 6), ty); ctx.lineTo(tx + (l.nc > 1 ? 8 : 6), ty); ctx.stroke();
    }, undefined, 1);
  }
});
// Trees on the lowlands
for (let n = 0; n < 9000 && OBJ.length < 900; n++) {
  const x = TERRAIN.x0 + rnd() * (TERRAIN.nx - 1) * TERRAIN.dx, y = TERRAIN.y0 + rnd() * (TERRAIN.ny - 1) * TERRAIN.dy;
  if (!free(x, y, .15)) continue;
  const s = .5 + rnd() * .4, tone = rnd() < .5;
  OBJ.push({ cx: x, cy: y, gz: gz(x, y), f: () => {
    const [X, Y] = iso(x, y, 0);
    ctx.strokeStyle = P.trunk; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 7 * s); ctx.stroke();
    ctx.beginPath(); ctx.arc(X, Y - 10 * s, 5.5 * s, 0, 7); ctx.fillStyle = tone ? P.tree1 : P.tree2; ctx.fill();
  } });
}
const sortObj = () => OBJ.sort((a, b) => depth(a.cx, a.cy) - depth(b.cx, b.cy));
sortObj();

// Paint the heightfield back to front. Rows run along the grid, and cells that
// come out the same colour are merged into one polygon, which the flat shading
// makes worth doing: a few hundred fills instead of fifteen thousand.
let TC = null, TCfor = null;
function tcols() {
  if (TCfor === P) return TC;
  const base = [P.sand, P.land, P.land2, P.hill[0], P.hill[1], P.hill[2]];
  TC = [];
  base.forEach((c, b) => { for (let q = 0; q < LITE; q++) TC[b * LITE + q] = shade(c, .58 + q / (LITE - 1) * .62); });
  TCfor = P; return TC;
}
const SEAK = -1, WATK = -2, SKIRT = -1.2;
function terrain() {
  const T = TERRAIN, nx = T.nx, ny = T.ny, Hh = TG.h, Hs = TG.hs, wet = TG.wet, sea = TG.sea, col = tcols();
  const xs = sY > 0 ? 1 : -1, ys = cY > 0 ? 1 : -1;
  const iA = xs > 0 ? 0 : nx - 2, iB = xs > 0 ? nx - 1 : -1;
  const jA = ys > 0 ? 0 : ny - 2, jB = ys > 0 ? ny - 1 : -1;
  // same sun as the box faces, tilted up out of the ground plane
  const Lx = -.41, Ly = .62, Lz = .67;
  const dry = (i, j) => { const k = j * nx + i; return !(wet[k] && wet[k + 1] && wet[k + nx] && wet[k + nx + 1]); };
  const open = (i, j) => { if (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1) return true;
    const k = j * nx + i; return sea[k] && sea[k + 1] && sea[k + nx] && sea[k + nx + 1]; };
  const skirts = [];
  for (let j = jA; j !== jB; j += ys) {
    let ra = -1, rb = -1, key = SEAK;
    skirts.length = 0;
    const flush = () => {
      if (ra < 0 || key === SEAK) { ra = -1; return; }
      const a = Math.min(ra, rb), b = Math.max(ra, rb), pts = [];
      for (let t = a; t <= b + 1; t++) pts.push(iso(tX(t), tY(j), Hh[j * nx + t]));
      for (let t = b + 1; t >= a; t--) pts.push(iso(tX(t), tY(j + 1), Hh[(j + 1) * nx + t]));
      fillP(pts, key === WATK ? P.water : col[key]);
      ra = -1;
    };
    for (let i = iA; i !== iB; i += xs) {
      const k = j * nx + i;
      let c;
      if (dry(i, j)) {
        const s00 = Hs[k], s10 = Hs[k + 1], s01 = Hs[k + nx], s11 = Hs[k + nx + 1];
        const gx = (s10 + s11 - s00 - s01) / (2 * T.dx), gy = (s01 + s11 - s00 - s10) / (2 * T.dy);
        const m = Math.sqrt(gx * gx + gy * gy + 1);
        const lit = (-gx * Lx - gy * Ly + Lz) / m;
        const q = clamp(Math.round((.70 + .48 * lit - .58) / .62 * (LITE - 1)), 0, LITE - 1);
        c = bandOf((s00 + s10 + s01 + s11) / 4 * W2M) * LITE + q;
        // the island sits on a slab, so drop a wall where it meets open water
        if (open(i + xs, j)) { const t = xs > 0 ? i + 1 : i; skirts.push([t, j, t, j + 1, lightOf(xs, 0)]); }
        if (open(i, j + ys)) { const u = ys > 0 ? j + 1 : j; skirts.push([i, u, i + 1, u, lightOf(0, ys)]); }
      } else c = sea[k] ? SEAK : WATK;
      if (c !== key) { flush(); key = c; ra = i; }
      rb = i;
    }
    flush();
    for (const [ai, aj, bi, bj, li] of skirts) {
      const ax = tX(ai), ay = tY(aj), bx = tX(bi), by = tY(bj);
      fillP([iso(ax, ay, Hh[aj * nx + ai]), iso(bx, by, Hh[bj * nx + bi]),
             iso(bx, by, SKIRT), iso(ax, ay, SKIRT)], shade(P.side1, li));
    }
  }
}
function ground() {
  terrain();
  // The graded pad under a substation grows with the gear standing on it.
  const pp = Math.max(1, PROPMIN / cam.z) * .6;
  SITES.forEach(s => { const q = Math.max(pp, s.pad); fillP(quad(s.x - q, s.y - q, q * 2, q * 2, s.z), P.gravel); });
  ctx.fillStyle = P.shadow;
  // A shadow grows with the thing that casts it, by the same factor the draw
  // loop magnifies props by, about the same footprint centre. Left out, a
  // magnified prop stands on a shadow a third its size.
  const ps = Math.max(1, PROPMIN / cam.z);
  for (let [x, y, w, d, h, g] of SHADOWS) {
    if (ps !== 1) {
      const cx = x + w / 2, cy = y + d / 2;
      x = cx + (x - cx) * ps; y = cy + (y - cy) * ps; w *= ps; d *= ps; h *= ps;
    }
    path([iso(x + w, y, g), iso(x + w + h * .5, y + .08 * ps, g), iso(x + w + h * .5, y + d + .08 * ps, g), iso(x + w, y + d, g)]); ctx.fill();
  }
}

// ===== Simulation driver =====
const st = { load: 1, op: 0, sched: [] };
let S, acc = 0, sel = null, logN = -1, seen = 0, view = null, sweep = null, n1 = null;
const lp = LINES.map(() => 0), bursts = [];
// The two plants the redispatch slider moves output between, named by the
// lesson. A plant is a substation and may hold several machines, so each end
// is a set: South Carolina's York 2 is two units of 603 MW and Oahu's Waipahu
// is one of 457.
// Progress, the welcome card and the gesture hint are remembered per lesson.
// Both pages are served from the same origin, so one key would have the South
// Carolina page overwrite how far the reader had got on Oahu.
const KEY = k => 'gridtown-' + (LESSON.key || 'oahu') + '-' + k;
const genAt = n => BUSES.map((b, i) => i).filter(i => BUSES[i].n === n && BUSES[i].pmax > 0);
const SH_TO = genAt(LESSON.to), SH_FROM = genAt(LESSON.from);
// Set the shift to v MW outright, from the dispatch the sim was built with,
// spread over each plant's machines by what they have to give or to take.
// Absolute rather than incremental, so dragging the slider cannot drift.
function setShift(v) {
  const head = SH_TO.map(i => Math.max(0, BUSES[i].pmax - S.g0[i])), H = head.reduce((a, b) => a + b, 0);
  const out = SH_FROM.map(i => S.g0[i]), O = out.reduce((a, b) => a + b, 0);
  const mw = Math.min(v, H, O);
  SH_TO.forEach((i, k) => { S.gset[i] = S.g0[i] + (H > 0 ? head[k] / H * mw : 0); });
  SH_FROM.forEach((i, k) => { S.gset[i] = S.g0[i] - (O > 0 ? out[k] / O * mw : 0); });
  S.shift = v;
}
const siteGen = set => set.reduce((t, i) => t + S.gset[i], 0);

// Undo keeps whole snapshots of the sim, not a list of things to put back. A trip
// starts a cascade, so there is no undoing one line in isolation: one undo after
// the step 7 cascade has to return all sixteen branches and the load they carried.
// S holds nothing but plain objects and arrays, so a structured clone is the state.
const UNDO = [], UNDOMAX = 24;
// What you did, as against what the grid did about it. The event log is the
// model's: it is wiped whenever the sim is rebuilt, which a demand change does,
// and your own moves are three lines among twenty-three. This keeps yours, in
// order, until you leave the step. A move you undo is struck through, not
// deleted: that you tried it is part of the record.
const ACTS = [], ACTMAX = 60;
let actDirty = 1;
function act(text, key) {
  const last = ACTS[ACTS.length - 1];
  // Dragging a slider lands many times. Only the newest entry coalesces, so a
  // trip in between still breaks the run into two.
  if (key && last && last.key === key && !last.undone) { last.text = text; actDirty = 1; return last; }
  const a = { n: (last ? last.n : 0) + 1, text, key, undone: 0 };
  ACTS.push(a); if (ACTS.length > ACTMAX) ACTS.shift();
  actDirty = 1; return a;
}
function actView() {
  if (!actDirty) return;
  actDirty = 0;
  $('actSec').hidden = !ACTS.length;
  setHTML($('acts'), ACTS.slice().reverse().map(a =>
    `<li class="${a.undone ? 'undone' : ''}"><b>${a.n}</b><span>${esc(a.text)}</span></li>`).join(''));
}
function mark(text) {
  const a = text ? act(text) : null;
  UNDO.push({ S: self.structuredClone ? structuredClone(S) : JSON.parse(JSON.stringify(S)), a });
  if (UNDO.length > UNDOMAX) UNDO.shift();
}
function undo() {
  if (!UNDO.length) return;
  const u = UNDO.pop();
  S = u.S;
  if (u.a) { u.a.undone = 1; actDirty = 1; }
  acc = 0; view = null; sweep = null; bursts.length = 0;
  logN = -1; seen = S.events.length;   // restored events must not fire their bursts again
  ui(true);
}
function reset() {
  S = newSim({ load: st.load, op: st.op, sched: st.sched }); S.shift = 0; S.g0 = S.gset.slice();
  acc = 0; logN = -1; seen = 0; bursts.length = 0; view = null; sweep = null; UNDO.length = 0;
  ui(true);
}
function onEvents() {
  for (; seen < S.events.length; seen++) {
    const e = S.events[seen], r = e.ref || {};
    if (r.line != null && e.cat !== 'island') bursts.push({ at: LP[r.line].mid, t0: T, c: e.cat === 'op' ? '#4cc7bd' : '#ff5a1f' });
  }
}
const busiest = () => { let k = -1, v = 0; LINES.forEach((l, i) => { const s = S.line[i]; if (s.on) { const L = s.mva / l.rate; if (L > v) { v = L; k = i; } } }); return [k, v]; };

// ===== Camera and drawing =====
// The hint telling you how to pan and rotate goes away once you have done it.
let taught = false;
function learnt() {
  if (taught) return;
  taught = true;
  document.documentElement.classList.add('gone');
  try { localStorage.setItem(KEY('gest'), '1'); } catch (e) {}
}
try { if (localStorage.getItem(KEY('gest'))) { taught = true; document.documentElement.classList.add('gone'); } } catch (e) {}
// The zoom below which a prop stops shrinking with the map. Oahu's own fit
// lands between 0.40 and 0.69 depending on the window, so at every size the
// island is drawn at this is inert and the picture is the one it always was.
// It bites on a footprint too wide to fit any other way: South Carolina fits
// at 0.12, where a house would otherwise be two pixels.
const PROPMIN = .4;
const cam = { wx: 0, wy: 0, z: .5, tw: null, tz: .5 };
const C = () => iso(cam.wx, cam.wy);
let W = 0, H = 0, dpr = 1, autoFit = true;
function fit(instant) {
  const xs = OUTLINE.map(p => iso(...p)), x0 = Math.min(...xs.map(p => p[0])), x1 = Math.max(...xs.map(p => p[0])), y0 = Math.min(...xs.map(p => p[1])) - 60, y1 = Math.max(...xs.map(p => p[1])) + 40;
  let z = Math.min(W / (x1 - x0), (H - 70) / (y1 - y0)) * .96, x = (x0 + x1) / 2, y = (y0 + y1) / 2 + 30 / z;
  if (W < 640) { z = Math.min(z * 1.8, 1); [x, y] = iso(...LL([-157.97, 21.42])); }
  if (instant) { [cam.wx, cam.wy] = groundAt(x, y); cam.z = z; cam.tw = null; } else flyTo([x, y], z);
}
function flyTo([x, y], z = cam.z) { cam.tw = groundAt(x, y); cam.tz = z; }
function flyToW(w, z = cam.z) { cam.tw = w; cam.tz = z; }
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (autoFit) fit(true);
}
const toScr = ([X, Y]) => { const c = C(); return [(X - c[0]) * cam.z + W / 2, (Y - c[1]) * cam.z + H / 2]; };
const toIso = (sx, sy) => { const c = C(); return [(sx - W / 2) / cam.z + c[0], (sy - H / 2) / cam.z + c[1]]; };
function loadRGB(L) {
  const stops = [[0, [47, 166, 160]], [.6, [64, 170, 150]], [.85, [233, 190, 50]], [1, [255, 120, 30]], [1.25, [222, 34, 40]]];
  for (let i = 1; i < stops.length; i++) if (L <= stops[i][0]) {
    const [a, ca] = stops[i - 1], [b, cb] = stops[i], t = (L - a) / (b - a);
    return ca.map((v, k) => Math.round(v + (cb[k] - v) * t));
  }
  return [222, 34, 40];
}
function loadColor(L) { return `rgb(${loadRGB(L).join(',')})`; }
// box() shades its faces by parsing a hex, so anything solid painted in the
// loading colour needs it in that form. Handed an rgb() string it parses NaN
// and the object comes out black.
function loadHex(L) { return '#' + loadRGB(L).map(v => v.toString(16).padStart(2, '0')).join(''); }
function strokePts(pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }
// Where to break a branch that is open, and which way the break faces. A
// static grey dash was not enough to say "this line is not there". Every live
// branch on this map dashes, and a transformer dashes too, so in a still
// picture, and at a glance in a moving one, a tripped line read as an
// ordinary circuit: the four that South Carolina's cascade opens sat across
// the middle of the map looking like any other grey line. It is cut instead,
// with a bar across each cut end, the way a one-line diagram draws a switch
// that is not closed.
function openGap(pts, g) {
  const seg = []; let tot = 0;
  for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); seg.push(d); tot += d; }
  if (!(tot > g * 2.4)) return null;
  const at = t => { let r = t * tot;
    for (let k = 0; k < seg.length; k++) { if (r <= seg[k] || k === seg.length - 1) { const u = seg[k] ? Math.min(1, r / seg[k]) : 0;
      return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u, k]; } r -= seg[k]; } };
  const h = g / tot / 2, p1 = at(.5 - h), p2 = at(.5 + h);
  return { a: pts.slice(0, p1[2] + 1).concat([[p1[0], p1[1]]]), b: [[p2[0], p2[1]]].concat(pts.slice(p2[2] + 1)), p1, p2 };
}
const flowOf = i => view ? (view.f ? view.f[i].p : 0) : S.line[i].flow;
const IDLE = .01;
const loadOf = i => (view ? (view.f ? view.f[i].s : 0) : S.line[i].mva) / LINES[i].rate;
const isOut = i => view ? (i === view.k || !S.line[i].on) : !S.line[i].on;

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.sea1); g.addColorStop(1, P.sea2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const cc = C(); ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cc[0] * cam.z), dpr * (H / 2 - cc[1] * cam.z));
  ground();
  // Props are sized in pixels, not in kilometres, the way carolina/ui.js sizes
  // them. Everything a prop draws is in world units and the canvas transform
  // multiplies it by cam.z, so a substation that fills the canvas on a 51 km
  // island is a speck on a 249 km state, and the reader has to recognise the
  // same object in both. Below PROPMIN the extra magnification goes on as a
  // transform about the object's own feet, so one factor covers the world
  // coordinates, the ellipse radii and the pixel literals alike. At or above
  // PROPMIN it is exactly 1 and nothing moves: Oahu fits at 0.40 to 0.69
  // depending on the window, so the island is untouched at every size it is
  // drawn at. There is no ceiling, because zooming in on a diorama should
  // bring the detail up with it.
  const ps = Math.max(1, PROPMIN / cam.z);
  for (const o of OBJ) {
    GZ = o.gz || 0;
    if (ps === 1 || o.ns) { o.f(); continue; }
    const [ax, ay] = iso(o.cx, o.cy, 0);
    ctx.save(); ctx.translate(ax, ay); ctx.scale(ps, ps); ctx.translate(-ax, -ay);
    o.f(); ctx.restore();
  }
  GZ = 0;
  // shade the areas that have lost power
  // How dark a place has gone, by the share of it that is off. Gated on every
  // bus being dead, this never appeared on a grid that sheds a fraction of
  // each load instead of killing buses: South Carolina's cascade takes half
  // the state's customers off without one bus going dead, and the map said
  // nothing. Oahu's islands do go dead, and there the patch is unchanged.
  // The patch means the lights are out here, and it is drawn for any site that
  // is offline however it got there. It used to be drawn from the share of a
  // site's load that was not being served, which conflates two different
  // things: a town with no power, and a town that has power and is getting by
  // on less of it. On Oahu they coincide, because its cascade kills islands.
  // On South Carolina nothing is cut off and all 187 towns shed the same
  // fraction, so every one of them wore a patch saying its lights were out,
  // and the map contradicted itself: live conductors running into towns marked
  // as disconnected. A partial shed is carried by the houses instead, which is
  // exact and proportional.
  SITES.forEach(s => { if (!s.load) return; const off = offline(s); if (off <= 0) return;
    const [X, Y] = iso(s.x, s.y, s.z); ctx.beginPath(); ctx.ellipse(X, Y - 10 * ZP / 30, 130, 130 * K, 0, 0, 7);
    const a = (dark ? .35 : .32) * off; ctx.fillStyle = dark ? `rgba(0,0,0,${a})` : `rgba(18,32,48,${a})`; ctx.fill(); });
  const sz = 1 / cam.z;
  ctx.lineCap = 'round';
  // The dash offset is what makes power look like it is moving, so every branch
  // that is not carrying any has to clear it. Leave it and a line inherits the
  // offset of whichever live line was drawn before it, and a tripped line crawls.
  LINES.forEach((l, i) => {
    const pts = LP[i].pts, picked = sel && sel.line === i, L = loadOf(i);
    ctx.lineDashOffset = 0; ctx.setLineDash([]);
    if (picked) { ctx.strokeStyle = 'rgba(255,90,31,.4)'; ctx.lineWidth = 12 * sz; strokePts(pts); }
    if (isOut(i)) {
      const pv = view && i === view.k;
      ctx.strokeStyle = pv ? '#7b5cff' : dark ? 'rgba(170,184,184,.6)' : 'rgba(70,85,88,.55)'; ctx.lineWidth = (pv ? 3 : 1.6) * sz;
      const g = openGap(pts, 20 * sz);
      ctx.setLineDash([5 * sz, 5 * sz]); strokePts(g ? g.a : pts); if (g) strokePts(g.b); ctx.setLineDash([]);
      if (g) {
        const dx = g.p2[0] - g.p1[0], dy = g.p2[1] - g.p1[1], m = Math.hypot(dx, dy) || 1;
        const nx = -dy / m * 6.5 * sz, ny = dx / m * 6.5 * sz;
        ctx.lineWidth = 2.9 * sz;
        [g.p1, g.p2].forEach(q => { ctx.beginPath(); ctx.moveTo(q[0] - nx, q[1] - ny); ctx.lineTo(q[0] + nx, q[1] + ny); ctx.stroke(); });
      }
      return;
    }
    // Connected and intact, but carrying nothing: grey and solid, never the
    // moving dashes, because the dashes are the one thing on this map that
    // says power is moving. A branch into a town whose load has been shed
    // away carries about zero, and it was still drawn flowing: after South
    // Carolina's cascade 140 live branches carry under 1% of their rating,
    // and all of them claimed to be delivering. Solid is what de-energized
    // means here, and this is the same state arrived at from the other side.
    // A healthy grid has few: 41 of South Carolina's 597 and 2 of Oahu's 89.
    if (S.bus[l.a].dead || L < IDLE) { ctx.strokeStyle = P.cond; ctx.globalAlpha = .35; ctx.lineWidth = 1 * sz; strokePts(pts); ctx.globalAlpha = 1; return; }
    if (L > 1 && !view) { ctx.strokeStyle = `rgba(255,70,30,${.25 + .2 * Math.sin(T * 6)})`; ctx.lineWidth = 14 * sz; strokePts(pts); }
    ctx.strokeStyle = P.cond; ctx.globalAlpha = .45; ctx.lineWidth = 1 * sz; strokePts(pts); ctx.globalAlpha = 1;
    ctx.strokeStyle = loadColor(L); ctx.lineWidth = (l.kv === 138 ? 2.4 : 1.7) * (1 + .8 * Math.min(L, 1.4)) * sz;
    // A transformer gets moving dashes like anything else, on a shorter
    // pitch because it is a shorter span. Drawn solid, it could not be told
    // from a de-energized branch, which is what solid means two lines up.
    // That was tolerable while a transformer was 12 of Oahu's 89 branches
    // and nobody zoomed in on one; on South Carolina 302 of 597 branches are
    // transformers, so half the map was drawn as carrying nothing.
    ctx.setLineDash(l.xf ? [4.5 * sz, 4 * sz] : [8 * sz, 7 * sz]); ctx.lineDashOffset = -lp[i] * sz; strokePts(pts);
  });
  ctx.setLineDash([]);
  bursts.forEach(b => {
    const a = (T - b.t0) / 1.4; if (a > 1) return;
    ctx.beginPath(); ctx.arc(b.at[0], b.at[1], 8 + a * 40, 0, 7); ctx.strokeStyle = b.c; ctx.globalAlpha = 1 - a; ctx.lineWidth = (3 * (1 - a) + 1); ctx.stroke(); ctx.globalAlpha = 1;
  });
  if (sel && sel.site) { const s = SITES.find(s => s.n === sel.site); path(quad(s.x - 1.1, s.y - 1.1, 2.2, 2.2)); ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 2.5 * sz; ctx.setLineDash([7 * sz, 5 * sz]); ctx.stroke(); ctx.setLineDash([]); }
  // labels in screen space
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  placed.length = 0;
  ctx.font = '600 13px "Barlow Semi Condensed", Barlow, sans-serif'; ctx.textBaseline = 'middle';
  const hot = [];
  LINES.forEach((l, i) => {
    if (isOut(i)) return;
    const L = loadOf(i);
    if (L >= .97 || (sel && sel.line === i)) hot.push([L, i]);
  });
  hot.sort((a, b) => b[0] - a[0]).slice(0, 10).forEach(([L, i]) => {
    const [sx, sy] = toScr(LP[i].mid), s = S.line[i];
    tag(sx, sy - 14, Math.round(L * 100) + '%', loadColor(L), 1, L > 1 && !view ? clamp(s.heat, 0, 1) : null);
  });
  // Thirty-one names at once bury the lines, which are the thing being taught, and
  // thinning them by screen room still left a dozen standing over the island. So a
  // name is drawn only when it is asked for, and nothing is named by default: point
  // at a substation and it names itself, point at a line and both of its ends do,
  // and the selection keeps its name so the map and the side panel agree. A step
  // that sends the reader to a particular place gives them a button that goes there.
  const keep = new Set();
  const ends = i => { const l = LINES[i]; keep.add(siteOf(l.a).n); keep.add(siteOf(l.b).n); };
  if (hov && hov.site) keep.add(hov.site);
  if (hov && hov.line != null) ends(hov.line);
  if (sel && sel.site) keep.add(sel.site);
  if (sel && sel.line != null) ends(sel.line);
  shown.length = 0;
  // Only a handful are ever on screen now, so every one of them is drawn: the
  // screen-room test that used to thin thirty-one names has nothing left to thin.
  const order = SITE_ORDER.filter(s => keep.has(s.n));
  order.forEach(s => {
    const [sx, sy] = toScr(iso(s.x, s.y, s.z + 1.6));
    // A plant carries how hard it is working on the end of its own name, in the
    // colors the lines use: warm means close to the limit, so nothing left to give.
    // On the name, not beside it, or the figure floats clear of what it belongs to.
    // A chip means this place makes power, and every place that does gets one.
    // Only the six dispatchable plants used to, so Haleiwa sat there with 118 MW of
    // wind and no figure at all while Cogen showed one for 13 MW, which reads as
    // arbitrary. The colour carries the difference: the line colours for a plant,
    // where warm means nothing left to give, and green for wind and solar, whose
    // output is the weather's and not yours to turn up.
    let ex = null;
    if (!s.buses.every(i => S.bus[i].dead)) {
      if (s.pmax) { const f = clamp(genSet(s) / s.pmax, 0, 1); ex = [Math.round(f * 100) + '%', loadColor(f)]; }
      else if (s.renCap) {
        const r = s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : S.ren[i]), 0), f = clamp(r / s.renCap, 0, 1);
        ex = [Math.round(f * 100) + '%', '#5aaa3c'];
      }
    }
    if (tag(sx, sy, s.n, siteColor(s), 0, null, 1, LABGAP, ex)) shown.push(s.n);
  });
}
const LABGAP = 44;
const shown = [];   // site names actually drawn this frame
// Which names earn the room when they cannot all fit: what the place is worth to
// the grid, which is its demand, its plant, and how many branches meet there. The
// last term is what keeps a hub like Pearl City on the map; it carries little load
// of its own but the whole lesson runs through it.
const SITE_DEG = {};
LINES.forEach(l => { const a = siteOf(l.a).n, b = siteOf(l.b).n; SITE_DEG[a] = (SITE_DEG[a] || 0) + 1; if (b !== a) SITE_DEG[b] = (SITE_DEG[b] || 0) + 1; });
const siteRank = s => s.load + s.pmax * .6 + s.renCap + 24 * (SITE_DEG[s.n] || 0);
const SITE_ORDER = SITES.slice().sort((a, b) => siteRank(b) - siteRank(a));
function siteColor(s) { const f = lit(s); return f > .995 ? '#3fd2a8' : f > 0 ? '#e9be32' : '#7a8486'; }
const placed = [];
function tag(x, y0, text, dot, bold, heat, force, gap = 0, ex = null) {
  const ew = ex ? ctx.measureText(ex[0]).width + 13 : 0;
  const w = ctx.measureText(text).width + (bold ? 14 : 24) + ew, h = heat != null ? 28 : 21;
  // gap only widens the test, never what is recorded, so the halo does not compound
  const bx = (y, g) => [x - w / 2 - 2 - g, y - h / 2 - 2 - g * .4, x + w / 2 + 2 + g, y + h / 2 + 2 + g * .4];
  const ok = y => { const r = bx(y, gap); return !placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]); };
  let y = y0; if (!force) { y = [y0, y0 - 22, y0 + 22].find(ok); if (y == null) return false; }
  placed.push(bx(y, 0));
  ctx.fillStyle = bold ? dot : P.labelBg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, 6) : ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
  if (!bold) { ctx.beginPath(); ctx.arc(x - w / 2 + 9, y, 3.6, 0, 7); ctx.fillStyle = dot; ctx.fill(); }
  ctx.fillStyle = bold ? '#fff' : P.label; ctx.fillText(text, x - w / 2 + (bold ? 7 : 17), y + (heat != null ? -4 : 1));
  if (ex) {
    const bx0 = x + w / 2 - ew - 3, bh = h - 6;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx0, y - bh / 2, ew, bh, 5) : ctx.rect(bx0, y - bh / 2, ew, bh);
    ctx.fillStyle = ex[1]; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(ex[0], bx0 + 6.5, y + 1);
  }
  if (heat != null) { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - w / 2 + 6, y + 6, w - 12, 4); ctx.fillStyle = '#fff'; ctx.fillRect(x - w / 2 + 6, y + 6, (w - 12) * heat, 4); }
  return true;
}

// ===== Interaction =====
const ptr = new Map(); let downAt = null, downBtn = 0, moved = 0, pinch = null, orbit = false, orbitMode = false;
// What the pointer is over. Site names are drawn for this and little else, so
// pointing at the map is how you read its names.
let hov = null, hovXY = [0, 0];
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]); downAt = [e.offsetX, e.offsetY]; downBtn = e.button; moved = 0; orbit = e.button === 2 || e.shiftKey || orbitMode; cv.classList.add('drag'); if (ptr.size === 2) pinch = two(); });
cv.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) { const h = hit(e.offsetX, e.offsetY); hov = siteNear(e.offsetX, e.offsetY) || h; hovXY = [e.offsetX, e.offsetY]; cv.style.cursor = h ? 'pointer' : ''; hcard(); return; }
  const [px, py] = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptr.size === 2) {
    const t = two();
    if (pinch) { zoomAt(t.x, t.y, t.d / pinch.d); let da = t.a - pinch.a; da = Math.atan2(Math.sin(da), Math.cos(da)); turn(da, -(t.y - pinch.y) * .006); }
    pinch = t; moved = 99; return;
  }
  const dx = e.offsetX - px, dy = e.offsetY - py; moved += Math.abs(dx) + Math.abs(dy);
  if (moved > 4) learnt();
  if (moved > 4 && (orbit || e.shiftKey)) { turn(dx * .008, -dy * .006); autoFit = false; }
  else if (moved > 4) { const c = C(); [cam.wx, cam.wy] = groundAt(c[0] - dx / cam.z, c[1] - dy / cam.z); cam.tw = null; autoFit = false; }
});
const up = e => {
  ptr.delete(e.pointerId); if (ptr.size < 2) pinch = null; cv.classList.remove('drag');
  if (moved <= 4 && downAt && !ptr.size) {
    sel = hit(...downAt);
    // A right click that did not turn into a rotate drag is Trip this line, on
    // whatever line it landed on. The same guard as the panel button: in service,
    // energized, and not while a planning preview is up.
    if (downBtn === 2 && sel && sel.line != null && !view) {
      const l = LINES[sel.line], i = sel.line;
      if (S.line[i].on && !S.bus[l.a].dead) { mark('Tripped ' + LINES[i].n); tripLine(S, i, 'was opened by you', 'you'); }
      else if (!S.line[i].on) { mark('Put ' + LINES[i].n + ' back in service'); closeLine(S, i); }
    }
    ui(true);
  }
  downAt = null;
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('pointerleave', () => { hov = null; hcard(); });
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * .0015)); }, { passive: false });
function two() { const [a, b] = [...ptr.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; }
function zoomAt(sx, sy, k) {
  const g = groundAt(...toIso(sx, sy)), z = clamp(cam.z * k, .25, 4), p = iso(...g);
  [cam.wx, cam.wy] = groundAt(p[0] - (sx - W / 2) / z, p[1] - (sy - H / 2) / z); cam.z = z; cam.tw = null; autoFit = false;
}
// ---- view angle
const VW = { y: YAW, p: PITCH, ty: YAW, tp: PITCH };
const PMIN = .3, PMAX = 1.553;
function setView(y, p) {
  YAW = y; PITCH = clamp(p, PMIN, PMAX); cY = Math.cos(YAW); sY = Math.sin(YAW); K = Math.sin(PITCH); ZP = 30 * Math.cos(PITCH) / Math.cos(P0);
  VW.y = YAW; VW.p = PITCH; buildLP(); sortObj(); compass();
}
function turn(dy, dp) { setView(YAW + dy, PITCH + dp); VW.ty = YAW; VW.tp = PITCH; $('topBtn').textContent = PITCH > 1.4 ? '3D view' : 'Top view'; }
function aimView(y, p) { VW.ty = y; VW.tp = clamp(p, PMIN, PMAX); $('topBtn').textContent = VW.tp > 1.4 ? '3D view' : 'Top view'; }
function compass() { const a = iso(-.707, -.707), o = iso(0, 0), ang = Math.atan2(a[1] - o[1], a[0] - o[0]) * 180 / Math.PI + 90; $('needle').style.transform = `rotate(${ang}deg)`; }
function hit(sx, sy) {
  const [X, Y] = toIso(sx, sy);
  let best = null, bd = 9 / cam.z;
  LP.forEach((p, i) => { for (let k = 1; k < p.pts.length; k++) { const d = segD(X, Y, p.pts[k - 1], p.pts[k]); if (d < bd) { bd = d; best = { line: i }; } } });
  if (best) return best;
  let bs = null, sd = Math.max(26, 14 / cam.z);
  SITES.forEach(s => { const c = iso(s.x, s.y, s.z + .4), d = Math.hypot(c[0] - X, c[1] - Y); if (d < sd) { sd = d; bs = { site: s.n }; } });
  return bs;
}
// hit() answers lines before substations, so a pointer resting on a substation
// usually lands on a line that ends there and would name both of its ends. For a
// name that is the wrong answer: point at a place and it should say that place.
function siteNear(sx, sy) {
  const [X, Y] = toIso(sx, sy);
  let bs = null, sd = Math.max(26, 14 / cam.z);
  SITES.forEach(s => { const c = iso(s.x, s.y, s.z + .4), d = Math.hypot(c[0] - X, c[1] - Y); if (d < sd) { sd = d; bs = { site: s.n }; } });
  return bs;
}
function focusLine(i, z = 1.4) { flyToW(LP[i].wm, Math.max(cam.z, z)); autoFit = false; }

// ===== Panel: details of the selection =====
const CAT = { start: ['First outage', '#ff5a1f'], you: ['You', '#ff5a1f'], trip: ['Overheated', '#d4361f'], island: ['Split', '#6b4fbf'], shed: ['Customers cut', '#c98a00'], dark: ['Blackout', '#46555a'], op: ['Operator', '#0d7a76'], uvls: ['Low voltage', '#b47a00'], collapse: ['Voltage collapse', '#8e1b1b'], join: ['Back on', '#0d7a76'] };
const catOf = e => CAT[e.cat] || ['Event', '#46555a'];
const fmt = n => Math.round(n).toLocaleString('en-US');
const clock = t => { t = Math.floor(t + 1e-6); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const meter = (lab, v, max, col, right) => `<div class="mlab"><span>${lab}</span><span>${right}</span></div><div class="meter"><i style="width:${clamp(v / max * 100, 0, 100)}%;background:${col}"></i></div>`;
function setHTML(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } }
const pct = v => Math.round(v * 100) + '%';

function details() {
  const el = $('det');
  if (!sel) { el.hidden = true; setHTML(el, ''); return; }
  el.hidden = false;
  let h = '';
  if (sel.line != null) {
    const i = sel.line, l = LINES[i], s = S.line[i], f = s.flow, L = s.mva / l.rate;
    const [fr, to] = f >= 0 ? [l.a, l.b] : [l.b, l.a];
    h = `<h4>${esc(l.n)}${l.xf ? '' : ' line'}</h4><p class="sub">${l.xf ? `Steps ${BUSES[l.a].kv} kV down to ${BUSES[l.b].kv} kV` : `${l.kv} kV`} · limit ${fmt(l.rate)} MVA</p>`;
    if (s.on && !S.bus[l.a].dead) {
      const end = b => l.xf ? `${BUSES[b].kv} kV` : esc(BUSES[b].n);
      h += `<p class="sub">Carrying ${fmt(Math.abs(f))} MW and ${fmt(Math.abs(s.q))} MVAr from ${end(fr)} toward ${end(to)}${l.xf ? ` at ${esc(BUSES[l.a].n)}` : ''}, so ${fmt(s.mva)} MVA in all</p>`;
      h += meter('Loading', L, 1.4, loadColor(L), `${pct(L)} of its limit`);
      h += meter('Heat', s.heat, 1, s.heat > .85 ? '#ff5a1f' : 'var(--teal)', L > 1 ? `heating: ${pct(clamp(s.heat, 0, 1))} of the way to tripping` : `${pct(clamp(s.heat, 0, 1))} of the trip point`);
      const o = outage(S, i);
      h += o.split ? `<p class="note">This is the only link to ${esc(siteBeyond(i))}: losing it would cut that area off.</p>`
        : `<p class="note" style="margin-bottom:2px">If it trips, its flow moves mostly to:</p><ul>${o.top.map(t => { const r = LINES[t.i].rate; return `<li>${esc(LINES[t.i].n)}: ${pct(t.fromS / r)} → <b style="color:${loadColor(t.toS / r)}">${pct(t.toS / r)}</b></li>`; }).join('')}</ul>`;
      if (!view) h += `<button class="danger" data-trip="${i}" type="button" title="Or right-click the line on the map">Trip this line</button>`;
    } else if (!s.on) {
      h += `<p class="sub">Out of service: it ${esc(s.why)}.</p>`;
      // The line comes back cold. If what overloaded it is still there it will heat
      // up and go straight back out, which is the point.
      if (!view) h += `<button class="restore" data-close="${i}" type="button" title="Or right-click the line on the map">Put this line back in service</button>`;
      if (s.before) {
        const moves = LINES.map((m, j) => ({ j, a: s.before[j], b: S.line[j].flow, bs: S.line[j].mva })).filter(t => t.j !== i && S.line[t.j].on)
          .sort((p, q) => Math.abs(Math.abs(q.b) - Math.abs(q.a)) - Math.abs(Math.abs(p.b) - Math.abs(p.a))).slice(0, 4);
        h += `<p class="note" style="margin-bottom:2px">It was carrying ${fmt(Math.abs(s.lost))} MW. The biggest changes since it opened:</p><ul>${moves.map(t => `<li>${esc(LINES[t.j].n)}: ${fmt(Math.abs(t.a))} → <b style="color:${loadColor(t.bs / LINES[t.j].rate)}">${fmt(Math.abs(t.b))} MW</b> (${pct(t.bs / LINES[t.j].rate)})</li>`).join('')}</ul>`;
      }
    } else h += `<p class="sub">De-energized: this part of the grid is dark.</p>`;
  } else if (sel.site) {
    const s = SITES.find(s => s.n === sel.site), dem = s.buses.reduce((a, i) => a + demand(S, i), 0), f = lit(s), g = genOut(s);
    const ls = LINES.map((l, k) => k).filter(k => !LINES[k].xf && (s.buses.includes(LINES[k].a) || s.buses.includes(LINES[k].b)));
    const fuel = { oil: 'oil-fired units', coal: 'coal and oil units', bio: 'biofuel engines' }[s.fuel], ren = { wind: 'wind farm', solar: 'solar farm' }[s.rk];
    h = `<h4>${esc(s.n)} substation</h4><p class="sub">${s.kv.join(' and ')} kV${s.buses.every(i => S.bus[i].dead) ? ' · de-energized' : ''}</p>`;
    // voltage: the quantity the AC solve adds over a DC one
    const vb = s.buses.filter(i => !S.bus[i].dead && S.vm[i] > .2);
    if (vb.length) {
      const v = vb.reduce((a, i) => a + S.vm[i], 0) / vb.length;
      const vc = v < .95 || v > 1.05 ? 'var(--bad)' : v < .97 || v > 1.03 ? 'var(--warn)' : 'var(--teal)';
      h += meter('Voltage', (v - .9) / .2, 1, vc, `${v.toFixed(3)} per unit, ${fmt(v * s.kv[0])} kV of ${fmt(s.kv[0])} kV`);
    }
    if (dem > .5) h += meter('Customers with power', f, 1, f > .995 ? 'var(--teal)' : f > 0 ? 'var(--warn)' : 'var(--bad)', `${fmt(dem * f)} of ${fmt(dem)} MW`);
    if (s.pmax) {
      const set = s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : S.gset[i]), 0), sp = Math.max(0, s.pmax - set);
      const f2 = clamp(set / s.pmax, 0, 1);
      h += meter('Generating', set, s.pmax, f2 > .98 ? 'var(--bad)' : f2 > .9 ? 'var(--warn)' : 'var(--teal)',
        `${fmt(set)} of ${fmt(s.pmax)} MW${fuel ? ` (${fuel})` : ''}, ${fmt(sp)} MW spare`);
    }
    if (s.renCap) {
      const rg = s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : S.ren[i]), 0);
      h += meter('Wind and solar', rg, s.renCap, '#5aaa3c', `${fmt(rg)} of ${fmt(s.renCap)} MW${ren ? ` (${ren})` : ''}, whatever the weather gives`);
    }
    h += `<p class="note" style="margin-bottom:2px">Lines landing here:</p><ul>${ls.map(k => `<li>${esc(LINES[k].n)}: ${S.line[k].on ? `${fmt(Math.abs(S.line[k].flow))} MW (${pct(S.line[k].mva / LINES[k].rate)})` : 'out'}</li>`).join('')}</ul>`;
  }
  setHTML(el, `<h3 class="sec">Selected</h3>` + h);
}
// What a substation is, without having to click it. The name alone says where you
// are; this says what is there. It is a strict subset of the Selected panel and
// reads the same numbers, so the two can never disagree.
//
// Power factor is worth being careful about. This case has unity power factor
// loads, so at a site that only draws power the figure is 1.00 by construction and
// saying so is more honest than printing it as if it were measured. Where there are
// machines it is their own, and it moves: a generator holding its bus voltage up
// swings its vars about, and the card shows it against the limits it has to stay in.
function hcard() {
  const el = $('hcard');
  if (!hov || !hov.site) { if (!el.hidden) { el.hidden = true; el._h = ''; } return; }
  const s = SITES.find(x => x.n === hov.site);
  const dead = s.buses.every(i => S.bus[i].dead), f = lit(s);
  const dem = s.buses.reduce((a, i) => a + demand(S, i), 0);
  const set = s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : S.gset[i]), 0);
  const rg = s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : S.ren[i]), 0);
  const q = s.buses.reduce((a, i) => a + (S.bus[i].dead ? 0 : (S.qg[i] || 0)), 0);
  const qmx = s.buses.reduce((a, i) => a + BUSES[i].qmax, 0), qmn = s.buses.reduce((a, i) => a + BUSES[i].qmin, 0);
  const vb = s.buses.filter(i => !S.bus[i].dead && S.vm[i] > .2);
  const nl = LINES.filter((l, k) => s.buses.includes(l.a) || s.buses.includes(l.b)).length;
  const out = LINES.filter((l, k) => !S.line[k].on && (s.buses.includes(l.a) || s.buses.includes(l.b))).length;
  const fuel = { oil: 'Oil', coal: 'Coal and oil', bio: 'Biofuel' }[s.fuel] || '';
  const ren = { wind: 'Wind', solar: 'Solar' }[s.rk] || '';
  const row = (k, v, c) => `<dt>${k}</dt><dd${c ? ` style="color:${c}"` : ''}>${v}</dd>`;
  let h = `<h5>${esc(s.n)}</h5><p class="kv">${s.kv.join(' and ')} kV${s.buses.length > 1 ? `, ${s.buses.length} buses` : ''}${dead ? ' · dark' : ''}</p><dl>`;
  if (vb.length) {
    const v = vb.reduce((a, i) => a + S.vm[i], 0) / vb.length;
    const vc = v < .95 || v > 1.05 ? 'var(--bad)' : v < .97 || v > 1.03 ? 'var(--warn)' : '';
    h += row('Voltage', `${v.toFixed(3)} pu`, vc);
  }
  if (dem > .5) h += row('Demand', `${fmt(dem)} MW`) + (f < .995 ? row('Served', pct(f), f > 0 ? 'var(--warn)' : 'var(--bad)') : '');
  if (s.pmax) {
    const fr = clamp(set / s.pmax, 0, 1);
    h += row(fuel || 'Plant', `${fmt(set)} of ${fmt(s.pmax)} MW`, loadColor(fr));
    h += row('Spare', `${fmt(Math.max(0, s.pmax - set))} MW`);
  }
  if (s.renCap) h += row(ren || 'Renewable', `${fmt(rg)} of ${fmt(s.renCap)} MW`, '#5aaa3c');
  if (!dead && (s.pmax || s.renCap) && Math.abs(qmx - qmn) > .1) {
    const atLim = q > qmx - .5 || q < qmn + .5;
    h += row('Reactive', `${q >= 0 ? '+' : ''}${fmt(q)} MVAr`, atLim ? 'var(--warn)' : '');
    h += row('Var limits', `${fmt(qmn)} to ${qmx >= 0 ? '+' : ''}${fmt(qmx)}`);
  }
  const P = set + rg;
  if (!dead && P > .5) h += row('Power factor', `${(P / Math.hypot(P, q)).toFixed(3)}${Math.abs(q) < .05 ? '' : q > 0 ? ' lag' : ' lead'}`);
  else if (!dead && dem > .5) h += row('Power factor', '1.00, no VAr load');
  h += `</dl><p class="fin">${nl} branch${nl === 1 ? '' : 'es'} land${nl === 1 ? 's' : ''} here${out ? `, ${out} out` : ''}. Click for more.</p>`;
  if (el._h !== h) { el._h = h; el.innerHTML = h; }
  el.hidden = false;
  // park it clear of the pointer, and flip it back inside when it would hang off
  const r = el.getBoundingClientRect(), b = cv.getBoundingClientRect();
  let x = hovXY[0] + 16, y = hovXY[1] + 16;
  if (x + r.width > b.width - 6) x = hovXY[0] - r.width - 16;
  if (y + r.height > b.height - 6) y = Math.max(6, hovXY[1] - r.height - 16);
  el.style.left = Math.max(6, x) + 'px'; el.style.top = Math.max(6, y) + 'px';
}
function siteBeyond(i) {
  const l = LINES[i]; S.line[i].on = 0; const I = islandOf(S); S.line[i].on = 1;
  const a = I.find(I => I.set.has(l.a)), b = I.find(I => I.set.has(l.b)), small = a.buses.length < b.buses.length ? a : b;
  return [...new Set(small.buses.map(x => BUSES[x].n))].join(' and ');
}
$('det').addEventListener('click', e => {
  const t = e.target.closest('[data-trip]');
  if (t) {
    mark('Tripped ' + LINES[+t.dataset.trip].n);
    tripLine(S, +t.dataset.trip, 'was opened by you', 'you'); ui(true); return;
  }
  const c = e.target.closest('[data-close]'); if (!c) return;
  mark('Put ' + LINES[+c.dataset.close].n + ' back in service');
  closeLine(S, +c.dataset.close); ui(true);
});

// The page's own version, reported by the About box. Bump it with anything a reader
// would notice, and name that version in CHANGELOG.md. The page itself carries no
// change log: it was taken back out, so there is nothing else to keep in step.
const VERSION = '2.4.0';

// The lesson itself is a part of its own, in lesson.js, so that a second
// location can bring its own without touching the renderer.
let cur = 0; const done = STEPS.map(() => 0);
function n1Sum(r, long) {
  const sp = r.res.filter(x => x.split).length, ok = r.res.length - sp;
  const w = r.res.filter(x => !x.split).sort((a, b) => b.worst - a.worst)[0];
  const v = r.res.filter(x => !x.split && x.worst > 1.01);
  const edge = r.res.filter(x => !x.split && x.worst > 1 && x.worst <= 1.01);
  const radial = long && sp ? ` ${sp} radial line${sp > 1 ? 's' : ''} would cut off a small area, which planners accept.` : '';
  if (!v.length && !edge.length) return `All ${ok} outages that keep the grid in one piece leave every branch under its limit${w ? `; the closest call is ${LINES[w.wi].n} at ${pct(w.worst)} if ${LINES[w.k].n} is lost` : ''}.${radial} This grid is N-1 secure.`;
  if (!v.length) return `No outage overloads anything by a margin worth the name, but ${edge.length} of the ${ok} put ${LINES[edge[0].wi].n} exactly on its limit, at ${(edge[0].worst * 100).toFixed(1)}%.${radial} Call this grid N-1 secure with nothing to spare: at this demand there is no room left.`;
  return `${v.length} of ${ok} single outages would overload another branch. The grid is not N-1 secure${long ? ', and nothing has even failed yet' : ''}.`;
}
function goStep(i) {
  cur = clamp(i, 0, STEPS.length - 1);
  ACTS.length = 0; actDirty = 1;
  const c = STEPS[cur].set;
  Object.assign(st, { load: c.load, op: 0, sched: c.sched || [] });
  if (cur === STEPS.length - 1) st.load = free1.load, st.op = free1.op;
  n1 = null; sel = null;
  reset(); renderLesson();
  if (c.view) { autoFit = false; flyToW(LL(c.view), clamp(W / 1150, .5, 1.05)); } else if (!autoFit && cur < 2) { autoFit = true; fit(false); }
  try { localStorage.setItem(KEY('step'), cur); } catch (e) {}
  snap();
}
// What the free-play step remembers between visits. It starts at whatever
// demand that step's own config asks for, which is not the same on every
// location: South Carolina's published case is already over a rating at 100%.
const free1 = { load: STEPS[STEPS.length - 1].set.load ?? 1, op: 0 };
function renderLesson() {
  const L = STEPS[cur], d = done[cur] || (L.done && L.done());
  if (d) done[cur] = 1;
  $('lesson').innerHTML = `<div class="prog">${STEPS.map((_, k) => `<i class="${k === cur ? 'now' : done[k] ? 'on' : ''}"></i>`).join('')}</div>
    <p class="stepno">Step ${cur + 1} of ${STEPS.length}</p><h2>${esc(L.t)}</h2>${L.body()}
    ${L.task ? `<div class="task${d ? ' done' : ''}" id="task"><b>${d ? 'Done' : 'Try it'}</b><p>${d ? L.ok() : esc(L.task)}</p>${!d && L.help ? `<div class="btns"><button type="button" id="help">${esc(L.help[0])}</button></div>` : ''}</div>` : ''}
    <div class="nav"><button type="button" id="prev" ${cur ? '' : 'disabled'}>Back</button>${cur < STEPS.length - 1 ? `<button type="button" class="next${!L.task || d ? ' ready' : ''}" id="next">Next: ${esc(STEPS[cur + 1].t)}</button>` : ''}</div>`;
  wire();
}
function wire() {
  const L = STEPS[cur];
  $('prev').onclick = () => goStep(cur - 1);
  if ($('next')) $('next').onclick = () => goStep(cur + 1);
  if ($('help')) $('help').onclick = () => { L.help[1](); ui(true); };
  if ($('xr')) { const f = () => divider(+$('xr').value); $('xr').oninput = f; f(); }
  if ($('n1Btn')) { $('n1Btn').onclick = () => { view = null; sweep = { t: 0, res: nMinus1(S), load: st.load }; act(`Ran the N-1 check at ${Math.round(st.load * 100)}% demand`, 'n1'); }; if (n1 && n1.load === st.load) n1View(); }
  if ($('tripPC')) $('tripPC').onclick = () => { const k = LESSON.trip(); sel = { line: k }; mark('Tripped ' + LINES[k].n); tripLine(S, k, 'was opened by you', 'start'); ui(true); };
  // Restore the dial from the model, the way #dem is restored from st.load.
  // renderLesson() runs again the moment the task is done and rebuilds the
  // body from its HTML, so without this the slider springs back to zero while
  // the shift that is holding the grid up stays in place.
  if ($('shift')) { $('shift').value = S.shift || 0; $('shiftV').textContent = (S.shift || 0) + ' MW'; }
  if ($('shift')) $('shift').oninput = () => { const v = +$('shift').value; setShift(v); $('shiftV').textContent = v + ' MW'; network(S); };
  if ($('shift')) $('shift').onchange = () => { const v = +$('shift').value;
    act(v ? `Shifted ${v} MW from ${LESSON.from} to ${LESSON.to}` : 'Put the shift back to zero', 'shift'); ui(true); };
  if ($('replay')) $('replay').onclick = () => { st.op = 0; reset(); act('Replayed the outage'); $('shift').value = 0; $('shiftV').textContent = '0 MW'; };
  if ($('opRun')) $('opRun').onclick = () => { st.op = 1; reset(); act('Handed it to the operator'); $('shift').value = 0; $('shiftV').textContent = '0 MW'; };
  if ($('dem')) { $('dem').value = Math.round(st.load * 100); $('demV').textContent = $('dem').value + '%'; $('dem').oninput = () => { st.load = free1.load = +$('dem').value / 100; $('demV').textContent = $('dem').value + '%'; n1 = null; $('n1Out').innerHTML = ''; reset(); snap(); };
    $('dem').onchange = () => { act(`Set demand to ${$('dem').value}%`, 'dem'); ui(true); }; }
  if ($('opT')) { $('opT').checked = !!st.op; $('opT').onchange = () => { st.op = free1.op = S.cfg.op = $('opT').checked ? 1 : 0; S.opT = 0;
    act($('opT').checked ? 'Switched the operator on' : 'Switched the operator off', 'op'); snap(); ui(true); }; }
}
// Which plant has room left. S.G carries renewable output too, so the headroom
// question is about S.gset against pmax: wind and solar are not yours to turn up.
const PLANTS = BUSES.map((b, i) => i).filter(i => BUSES[i].pmax > 0).sort((a, b) => BUSES[b].pmax - BUSES[a].pmax);
function genRows() {
  return `<p class="note" style="margin:0 0 6px">Output against its limit, and the spare room on the right, in MW. Wind and solar are left out: you cannot turn them up.</p><ul class="res">${PLANTS.map(i => {
    const b = BUSES[i], dead = S.bus[i].dead, p = dead ? 0 : S.gset[i], sp = Math.max(0, b.pmax - p), f = clamp(p / b.pmax, 0, 1);
    const c = dead ? 'var(--mute)' : f > .98 ? 'var(--bad)' : f > .9 ? 'var(--warn)' : 'var(--teal)';
    return `<li data-g="${i}" title="${esc(b.n)}: ${fmt(p)} MW out of a ${fmt(b.pmax)} MW limit">`
      + `<div>${esc(b.n)} <span style="color:var(--mute)">${fmt(p)} of ${fmt(b.pmax)} MW</span>`
      + `<div class="rb"><i style="width:${f * 100}%;background:${c}"></i></div></div>`
      + `<em style="color:${sp < 1 ? 'var(--bad)' : 'inherit'}">${dead ? 'dark' : fmt(sp)}</em></li>`;
  }).join('')}</ul>`;
}
// The slider moves two plants in opposite directions, which is the part a reader
// new to dispatch does not expect. Print both, so it is not a hidden second half.
function shiftView() {
  const el = $('shiftNow'); if (!el) return;
  const w = siteGen(SH_FROM), k = siteGen(SH_TO);
  setHTML(el, `${LESSON.from} ${fmt(w)} MW, ${LESSON.to} ${fmt(k)} MW, ${fmt(w + k)} MW between them. The slider takes from the first and gives it to the second.`);
}
function genView() {
  const out = $('gen'); if (!out) return;
  setHTML(out, `<h3 class="sec" style="margin-top:4px">Plants, and how much room each has left</h3>` + genRows());
  out.querySelectorAll('li[data-g]').forEach(li => li.onclick = () => {
    const st = siteOf(+li.dataset.g); sel = { site: st.n }; flyToW([st.x, st.y], Math.max(cam.z, 1)); autoFit = false; ui(true);
  });
}
function n1View() {
  const out = $('n1Out'); if (!out || !n1) return;
  const rows = n1.res.filter(x => !x.split).sort((a, b) => b.worst - a.worst).slice(0, 8);
  out.innerHTML = `<p class="sum">${esc(n1Sum(n1))}</p><p class="note" style="margin:0 0 4px">Worst result for each outage, highest first. Click one to preview it.</p>
    <ul class="res">${rows.map(r => `<li data-k="${r.k}"><div>Lose ${esc(LINES[r.k].n)} → ${esc(LINES[r.wi].n)} reaches<div class="rb"><i style="width:${clamp(r.worst / 1.3 * 100, 0, 100)}%;background:${loadColor(r.worst)}"></i></div></div><em style="color:${r.worst > 1 ? 'var(--bad)' : 'inherit'}">${pct(r.worst)}</em></li>`).join('')}</ul>`;
  out.querySelectorAll('li').forEach(li => li.onclick = () => { const k = +li.dataset.k; view = { k, f: contFlows(S, k), pin: 1 }; focusLine(k, 1); });
}
function divider(v) {
  const r = 2 ** v, s1 = r / (1 + r), s2 = 1 / (1 + r), svg = $('div'), w = svg.clientWidth || 340, h = 150;
  $('xrV').textContent = `${r >= 1 ? r.toFixed(r % 1 ? 2 : 0) : '1/' + (1 / r).toFixed(0)}×`;
  const mid = w / 2;
  // Colors stay as currentColor and CSS vars: this is only redrawn when the slider moves,
  // so a baked-in color would survive a theme switch and go invisible.
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.innerHTML = `<path d="M40 75 Q ${mid} 0 ${w - 40} 75" fill="none" stroke="#2fa6a0" stroke-width="${2 + 18 * s1}" stroke-linecap="round"/>
    <path d="M40 75 Q ${mid} 150 ${w - 40} 75" fill="none" stroke="#2fa6a0" stroke-width="${2 + 18 * s2}" stroke-linecap="round"/>
    <circle cx="40" cy="75" r="14" fill="currentColor"/><circle cx="${w - 40}" cy="75" r="14" fill="currentColor"/>
    <text x="40" y="80" text-anchor="middle" fill="var(--bg)" font-size="13" font-weight="700">A</text><text x="${w - 40}" y="80" text-anchor="middle" fill="var(--bg)" font-size="13" font-weight="700">B</text>
    <text x="${mid}" y="30" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">P = ${Math.round(100 * s1)} MW<tspan dx="15" fill="var(--mute)" font-size="13" font-weight="500">X = 1</tspan></text>
    <text x="${mid}" y="132" text-anchor="middle" fill="currentColor" font-size="15" font-weight="600">P = ${Math.round(100 * s2)} MW<tspan dx="15" fill="var(--mute)" font-size="13" font-weight="500">X = ${$('xrV').textContent.replace('×', '')}</tspan></text>
    <text x="40" y="112" text-anchor="middle" fill="currentColor" font-size="13">100 MW in</text>`;
}

// ===== HUD, log, controls =====
function status() {
  const tot = TOTAL * st.load, sv = served(S), [, mx] = busiest();
  if (sv < 1) return ['Blackout', 'var(--bad)'];
  const trips = S.events.filter(e => S.t - e.t < 15 && (e.cat === 'trip' || e.cat === 'dark')).length;
  if (trips >= 2) return ['Cascading', 'var(--bad)'];
  if (mx > 1) return ['Overloaded', 'var(--warn)'];
  if (sv < tot * .995) return ['Customers cut off', 'var(--bad)'];
  if (S.line.some(s => !s.on)) return ['Holding', 'var(--warn)'];
  return ['Normal', 'var(--teal)'];
}
function logView() {
  if (logN === S.events.length) return;
  logN = S.events.length;
  $('logSec').hidden = !S.events.length;
  $('log').innerHTML = S.events.map((e, k) => [e, k]).reverse().map(([e, k]) => `<li data-k="${k}"><time>${clock(e.t)}</time><div><span class="tag" style="--c:${catOf(e)[1]}">${catOf(e)[0]}</span>${esc(e.text)}</div></li>`).join('');
}
$('log').addEventListener('click', e => {
  const li = e.target.closest('li[data-k]'); if (!li) return;
  const r = S.events[+li.dataset.k].ref || {};
  if (r.line != null) { sel = { line: r.line }; focusLine(r.line, 1.2); }
  else if (r.bus != null) { const s = siteOf(r.bus); sel = { site: s.n }; flyToW([s.x, s.y], Math.max(cam.z, 1)); autoFit = false; }
  ui(true);
});
let lastUi = 0;
function ui(force) {
  const now = performance.now(); if (!force && now - lastUi < 200) return; lastUi = now;
  const [s, c] = status(), tot = TOTAL * st.load, sv = served(S);
  $('hStat').textContent = s; $('hStat').style.setProperty('--c', c);
  $('hLoad').textContent = pct(sv / tot); $('hLoad').title = `${fmt(sv)} of ${fmt(tot)} MW`;
  $('hOut').textContent = `${S.line.filter(x => !x.on).length} of ${LINES.length}`;
  $('undoBtn').disabled = !UNDO.length;
  const bn = $('banner');
  if (sweep) { const k = sweep.res[Math.min(sweep.res.length - 1, Math.floor(sweep.t / .035))]; bn.hidden = false; bn.textContent = `Checking outage ${sweep.res.indexOf(k) + 1} of ${sweep.res.length}: ${LINES[k.k].n}`; }
  else if (view) { bn.hidden = false; bn.innerHTML = `<span>Preview: ${esc(LINES[view.k].n)} out. A planning study: nothing has tripped.</span><button type="button" id="live">Back to live</button>`; $('live').onclick = () => { view = null; ui(true); }; }
  else bn.hidden = true;
  details(); actView(); logView(); genView(); shiftView(); hcard();
  const bot = $('actSec').hidden && $('logSec').hidden;
  if ($('sideBot').hidden !== bot) $('sideBot').hidden = bot;
  const L = STEPS[cur];
  if (L.done && !done[cur] && L.done()) { done[cur] = 1; renderLesson(); }
}
$('undoBtn').onclick = undo;
$('actClear').onclick = () => { ACTS.length = 0; actDirty = 1; ui(true); };
$('resetBtn').onclick = () => goStep(cur);
$('zIn').onclick = () => zoomAt(W / 2, H / 2, 1.3);
$('zOut').onclick = () => zoomAt(W / 2, H / 2, 1 / 1.3);
$('zFit').onclick = () => { autoFit = true; fit(false); };
const turnBy = d => aimView(VW.ty + d, VW.tp);
$('topBtn').onclick = () => aimView(VW.ty, VW.tp > 1.4 ? P0 : PMAX);
$('dragBtn').onclick = () => {
  orbitMode = !orbitMode;
  $('dragBtn').setAttribute('aria-pressed', orbitMode);
  cv.classList.toggle('rot', orbitMode);
};
$('north').onclick = () => { const n = Math.round((VW.ty - Math.PI / 4) / (2 * Math.PI)); aimView(Math.PI / 4 + n * 2 * Math.PI, P0); };
$('aboutBtn').onclick = () => $('about').showModal();
const HKEY = KEY('hello');
const helloShut = () => { try { localStorage.setItem(HKEY, '1'); } catch (e) {} $('hello').close(); };
$('helloGo').onclick = helloShut;
$('helloTour').onclick = () => { helloShut(); tourOpen(); };
$('hello').addEventListener('close', () => { try { localStorage.setItem(HKEY, '1'); } catch (e) {} });
$('aboutClose').onclick = () => $('about').close();
addEventListener('keydown', e => {
  if (tourOn() || e.target.closest('input,button,dialog')) return;
  if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); undo(); }
  else if (e.key === 'q' || e.key === 'Q') turnBy(-Math.PI / 4);
  else if (e.key === 'e' || e.key === 'E') turnBy(Math.PI / 4);
  else if (e.key === 't' || e.key === 'T') $('topBtn').click();
  else if (e.key === 'r' || e.key === 'R') $('dragBtn').click();
});
const snap = () => { try { window.claude?.hot?.snapshot?.(() => ({ step: cur, free1, done })); } catch (e) {} };

// ===== Tour of the controls =====
// What the lesson does not cover: how to drive the page. It runs itself once on
// a first visit, and from the How to use button after that. Each stop dims the
// page, cuts a hole over the control it is talking about, and puts a card by it.
const TKEY = 'gridtown-oahu-tour';
const TOUR = [
  { t: 'The island and the grid', at: ['map', 'legend'],
    p: `How to read the island. The moving dashes are power flowing, and which way they move is which way it goes. A line's color is how much of its limit it is using, from cool to hot. Substations are the dots: <span class="g-fine">point at one and it names itself</span><span class="g-coarse">tap one and it names itself</span>, and a name with a figure on the end is a place that makes power, showing how much of its own limit it is making. Green means wind or solar, which you cannot turn up.` },
  { t: 'Move around, and click things', at: ['map'],
    p: `<span class="g-fine">Drag to pan, scroll to zoom, and shift-drag or right-drag to turn and tilt the island.</span><span class="g-coarse">One finger pans. Two fingers zoom, turn and tilt the island.</span> <span class="g-fine">Point at anything to name it, and click it to see its numbers in the side panel.</span><span class="g-coarse">Tap anything to name it and see its numbers in the side panel.</span><span class="g-fine"> Right-click a line to trip it.</span>` },
  { t: 'Turn it, or flatten it', at: ['viewBtns', 'zoomBtns'],
    p: `Face north again, or switch to a straight-down map. Rotate makes dragging turn the island instead of moving it. Below those, zoom in and out, or press Fit to put the whole island back in view.`,
    k: 'Keys: Q and E turn, T is top view, R is rotate mode.' },
  { t: 'Taking it back', at: ['timeBar'],
    p: `The model runs the whole time, in real time. Undo puts the grid back the way it was before your last move, cascade and all, and you can press it more than once. Reset step puts the whole step back to how it started.`,
    k: 'Keys: Ctrl+Z undoes.' },
  { t: 'The lesson', at: ['lesson'],
    p: `Nine steps, each with a Try it box holding something to do on the map. It ticks over to Done on its own when you have done it. Details of whatever you select, and the log of what has happened, appear underneath.` },
  { t: 'The live numbers', at: ['hud'],
    p: `The state of the grid right now: whether anything is wrong, the share of customers who still have power, and how many of the 89 branches are out.` },
];
let tcur = -1;
const tourOn = () => !$('tour').hidden;
const rrect = (x, y, w, h, r) => {
  r = Math.min(r, w / 2, h / 2);
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
};
function tourPlace() {
  if (tcur < 0) return;
  const els = (TOUR[tcur].at || []).map($).filter(e => e && e.getClientRects().length);
  // On the phone layout the panel sits below the map, so bring the target into view first.
  if (els.length) { const b = els[0].getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight) els[0].scrollIntoView({ block: 'center' }); }
  const VW_ = innerWidth, VH = innerHeight, pad = 7, g = 12;
  let d = `M0 0H${VW_}V${VH}H0Z`, x0 = VW_, y0 = VH, x1 = 0, y1 = 0;
  els.forEach(e => {
    const b = e.getBoundingClientRect();
    const x = Math.max(2, b.left - pad), y = Math.max(2, b.top - pad);
    const w = Math.min(VW_ - 2, b.right + pad) - x, h = Math.min(VH - 2, b.bottom + pad) - y;
    if (w <= 0 || h <= 0) return;
    d += rrect(x, y, w, h, 12);
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h);
  });
  $('tourMask').firstElementChild.setAttribute('d', d);
  if (x1 <= x0) { x0 = 0; x1 = VW_; y0 = 0; y1 = VH; }   // nothing on screen to point at: just center the card
  const c = $('tourCard'), cw = c.offsetWidth, ch = c.offsetHeight;
  // A big target, the map say, leaves nowhere outside it to stand: sit low inside
  // it instead of dead center, so the island above stays visible.
  const big = (x1 - x0) * (y1 - y0) > .45 * VW_ * VH, inside = y1 - ch - 62;
  const top = big && inside > y0 + 10 ? inside
    : VH - y1 - g - ch >= 10 ? y1 + g
    : y0 - g - ch >= 10 ? y0 - g - ch
    : clamp((VH - ch) / 2, 10, Math.max(10, VH - ch - 10));
  c.style.top = Math.round(top) + 'px';
  c.style.left = Math.round(clamp((x0 + x1) / 2 - cw / 2, 10, Math.max(10, VW_ - cw - 10))) + 'px';
}
function tourGo(i) {
  tcur = clamp(i, 0, TOUR.length - 1);
  const T = TOUR[tcur], last = tcur === TOUR.length - 1;
  $('tourNo').textContent = `${tcur + 1} of ${TOUR.length}`;
  $('tourH').textContent = T.t;
  $('tourP').innerHTML = `<p>${T.p}</p>${T.k ? `<p class="keys">${T.k}</p>` : ''}`;
  $('tourDots').innerHTML = TOUR.map((_, k) => `<i class="${k === tcur ? 'on' : ''}"></i>`).join('');
  $('tourBack').hidden = !tcur;
  $('tourNext').textContent = last ? 'Start the lesson' : 'Next';
  tourPlace();
}
function tourOpen() {
  if (tourOn()) return;
  try { localStorage.setItem(TKEY, '1'); } catch (e) {}
  $('tour').hidden = false;
  tourGo(0);
  $('tourNext').focus();
  addEventListener('resize', tourPlace);
}
function tourClose(finished) {
  if (!tourOn()) return;
  $('tour').hidden = true; tcur = -1;
  removeEventListener('resize', tourPlace);
  if (finished) learnt();   // they have just been told the gestures, so retire the hint
  $('tourBtn').focus();
}
$('tourBtn').onclick = () => tourOpen();
$('tourSkip').onclick = () => tourClose(0);
$('tourBack').onclick = () => tourGo(tcur - 1);
$('tourNext').onclick = () => tcur === TOUR.length - 1 ? tourClose(1) : tourGo(tcur + 1);
$('tour').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); tourClose(0); }
  else if (e.key === 'ArrowRight') $('tourNext').click();
  else if (e.key === 'ArrowLeft' && tcur > 0) $('tourBack').click();
  else if (e.key === 'Tab') {
    const f = [...$('tourCard').querySelectorAll('button:not([hidden])')];
    e.preventDefault();
    f[(f.indexOf(document.activeElement) + (e.shiftKey ? f.length - 1 : 1) + f.length) % f.length].focus();
  }
});

// ===== Loop =====
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - lastT) / 1000); lastT = now; T += dt;
  if (sweep) {
    sweep.t += dt; const k = Math.floor(sweep.t / .035);
    if (k >= sweep.res.length) { n1 = { load: sweep.load, res: sweep.res }; sweep = null; view = null; n1View(); ui(true); }
    else view = { k: sweep.res[k].k, f: contFlows(S, sweep.res[k].k) };
  } else if (!(view && view.pin)) {
    acc += dt;
    let n = 0;
    while (acc >= DT && n < 400) { step_(); acc -= DT; n++; }
    onEvents();
  }
  LINES.forEach((l, i) => { const f = flowOf(i); if (!isOut(i)) lp[i] += Math.sign(f) * (12 + 36 * Math.min(1.5, Math.abs(f) / l.rate)) * dt; });
  rot.a += dt * 2.2;
  if (cam.tw) {
    const k = 1 - Math.exp(-dt * 5);
    cam.wx += (cam.tw[0] - cam.wx) * k; cam.wy += (cam.tw[1] - cam.wy) * k; cam.z += (cam.tz - cam.z) * k;
    if (Math.hypot(cam.tw[0] - cam.wx, cam.tw[1] - cam.wy) < .01 && Math.abs(cam.tz - cam.z) < .002) cam.tw = null;
  }
  if (Math.abs(VW.ty - YAW) > 1e-4 || Math.abs(VW.tp - PITCH) > 1e-4) {
    const k = 1 - Math.exp(-dt * 6);
    setView(Math.abs(VW.ty - YAW) < .002 ? VW.ty : YAW + (VW.ty - YAW) * k, Math.abs(VW.tp - PITCH) < .002 ? VW.tp : PITCH + (VW.tp - PITCH) * k);
  }
  draw(); ui();
  requestAnimationFrame(frame);
}
function step_() { step(S, DT); }

function start(saved) {
  if (saved && typeof saved === 'object' && saved.step != null) {
    Object.assign(free1, saved.free1 || {}); (saved.done || []).forEach((v, k) => done[k] = v);
  }
  let s0 = saved && saved.step != null ? saved.step : 0;
  try { if (saved?.step == null) s0 = +(localStorage.getItem(KEY('step')) || 0); } catch (e) {}
  new ResizeObserver(resize).observe(cv);
  S = newSim({ load: 1 }); compass(); resize();
  $('ver').textContent = VERSION;
  goStep(s0 || 0);
  requestAnimationFrame(frame);
  // What is this and what do I do: that, before any lesson in how to rotate the
  // island. The tour is still a click away, from here or from How to use.
  let met = 0; try { met = localStorage.getItem(HKEY); } catch (e) {}
  if (!met && !s0) setTimeout(() => $('hello').showModal(), 450);
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
