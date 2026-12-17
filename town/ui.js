// ===== Scene =====
const $ = id => document.getElementById(id);
const cv = $('town'), ctx = cv.getContext('2d');
const TW = 64, TH = 32, ZH = 30, MW = 36, MD = 28, DT = 0.02;
const iso = (x, y, z = 0) => [(x - y) * TW / 2, (x + y) * TH / 2 - z * ZH];

const PAL = {
  day: { sky1: '#bfe3dc', sky2: '#e9f4ea', land: '#d9d4a0', land2: '#c9c58f', side1: '#b98350', side2: '#93623a', water1: '#6cb8d2', water2: '#3f8fb4', shore: '#eef3e2', tree1: '#5f9550', tree2: '#3e7334', trunk: '#7a5a3c', wall: '#ece6d6', wall2: '#d6cdb6', conc: '#dedad0', brick: '#c26e4e', glass: '#87bccb', roof: '#8a5a48', metal: '#c3cbcb', steel: '#56656a', white: '#f6f7f4', panel: '#25496f', lawn: '#a9c77c', gravel: '#c8c4b2', win: '#f6dc86', winOff: '#5b6c72', label: '#10292e', labelBg: 'rgba(255,255,255,.9)', shadow: 'rgba(52,62,40,.2)', cond: '#33454a', smoke: '232,236,236' },
  night: { sky1: '#0c2630', sky2: '#17404a', land: '#2d443f', land2: '#273b37', side1: '#3b2d22', side2: '#2a2019', water1: '#1b4862', water2: '#0f3046', shore: '#3c5650', tree1: '#2f5d3d', tree2: '#224830', trunk: '#3b2d22', wall: '#4a595c', wall2: '#3e4b4f', conc: '#56625f', brick: '#6b4234', glass: '#2f505b', roof: '#43302a', metal: '#7d8b8c', steel: '#9aa9a9', white: '#b9c2c0', panel: '#1b324c', lawn: '#34523a', gravel: '#46524c', win: '#ffd36b', winOff: '#1f2a2d', label: '#e8f2ef', labelBg: 'rgba(9,28,34,.88)', shadow: 'rgba(0,0,0,.28)', cond: '#a8bcbc', smoke: '150,162,166' },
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
let seed = 11;
const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

function path(pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); }
function fillP(pts, c) { path(pts); ctx.fillStyle = c; ctx.fill(); }
const quad = (x, y, w, d, z = 0) => [iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)];
function box(x, y, w, d, h, c, z = 0) {
  fillP([iso(x, y + d, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x, y + d, z + h)], shade(c, .86));
  fillP([iso(x + w, y, z), iso(x + w, y + d, z), iso(x + w, y + d, z + h), iso(x + w, y, z + h)], shade(c, .68));
  fillP(quad(x, y, w, d, z + h), shade(c, 1.05));
  ctx.strokeStyle = shade(c, 1.25); ctx.lineWidth = 1;
  ctx.beginPath(); const a = iso(x, y + d, z + h), b = iso(x + w, y + d, z + h), e = iso(x + w, y, z + h);
  ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
}
function windows(x, y, w, d, h, floors, lit, k, z = 0) {
  const cw = Math.max(2, Math.round(w * 2.6)), cd = Math.max(2, Math.round(d * 2.6));
  for (let f = 0; f < floors; f++) {
    const z1 = z + h * (f + .3) / floors, z2 = z + h * (f + .72) / floors;
    for (let c = 0; c < cw; c++) {
      const a = x + w * (c + .2) / cw, b = x + w * (c + .8) / cw;
      fillP([iso(a, y + d, z1), iso(b, y + d, z1), iso(b, y + d, z2), iso(a, y + d, z2)], hash(k, f, c) < lit ? P.win : P.winOff);
    }
    for (let c = 0; c < cd; c++) {
      const a = y + d * (c + .2) / cd, b = y + d * (c + .8) / cd;
      fillP([iso(x + w, a, z1), iso(x + w, b, z1), iso(x + w, b, z2), iso(x + w, a, z2)], hash(k, f, c + 50) < lit ? shade(P.win, .9) : shade(P.winOff, .85));
    }
  }
}
function cyl(cx, cy, r, h, c, z = 0) {
  const [X, Y0] = iso(cx, cy, z), Y1 = iso(cx, cy, z + h)[1], rx = r * TW / Math.SQRT2, ry = r * TH / Math.SQRT2;
  const g = ctx.createLinearGradient(X - rx, 0, X + rx, 0);
  g.addColorStop(0, shade(c, .98)); g.addColorStop(1, shade(c, .62));
  ctx.beginPath(); ctx.ellipse(X, Y0, rx, ry, 0, 0, Math.PI); ctx.lineTo(X - rx, Y1); ctx.lineTo(X + rx, Y1); ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.ellipse(X, Y1, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = shade(c, 1.08); ctx.fill();
  return [X, Y1, rx, ry];
}
function dome(cx, cy, r, h, c) {
  const [X, Y1, rx, ry] = cyl(cx, cy, r, h, c);
  const g = ctx.createRadialGradient(X - rx * .4, Y1 - rx * .5, 2, X, Y1, rx * 1.1);
  g.addColorStop(0, shade(c, 1.15)); g.addColorStop(1, shade(c, .7));
  ctx.beginPath(); ctx.ellipse(X, Y1, rx, rx * .85, 0, Math.PI, 0); ctx.ellipse(X, Y1, rx, ry, 0, 0, Math.PI); ctx.fillStyle = g; ctx.fill();
}
let T = 0;
function puffs(X, Y, on, size, n = 6, col = P.smoke, rise = 70, drift = 26) {
  if (on <= 0) return;
  for (let k = 0; k < n; k++) {
    const p = (T * .22 + k / n) % 1;
    ctx.beginPath(); ctx.arc(X + p * drift, Y - p * rise, size * (.45 + p * 1.2), 0, 7);
    ctx.fillStyle = `rgba(${col},${(1 - p) * .55 * on})`; ctx.fill();
  }
}
function coolTower(x, y, r, h, on) {
  const [X, Yb] = iso(x, y, 0), Yt = iso(x, y, h)[1], rb = r * TW / Math.SQRT2, rt = rb * .6, ryb = rb / 2, ryt = rt / 2;
  const g = ctx.createLinearGradient(X - rb, 0, X + rb, 0);
  g.addColorStop(0, shade(P.conc, 1.02)); g.addColorStop(1, shade(P.conc, .62));
  ctx.beginPath(); ctx.moveTo(X - rb, Yb);
  ctx.quadraticCurveTo(X - rb * .42, Yb + (Yt - Yb) * .78, X - rt, Yt); ctx.lineTo(X + rt, Yt);
  ctx.quadraticCurveTo(X + rb * .42, Yb + (Yt - Yb) * .78, X + rb, Yb);
  ctx.ellipse(X, Yb, rb, ryb, 0, 0, Math.PI); ctx.fillStyle = g; ctx.fill();
  ctx.beginPath(); ctx.ellipse(X, Yt, rt, ryt, 0, 0, 7); ctx.fillStyle = shade(P.conc, .45); ctx.fill();
  ctx.strokeStyle = shade(P.conc, 1.1); ctx.lineWidth = 1.5; ctx.stroke();
  puffs(X, Yt - 6, on, rt * .9, 7, P.smoke, 90, 34);
}

// ---- static layout
const LAKE = [[0.4, 11.2], [2.8, 10.9], [5.6, 11.6], [7.2, 13.4], [7.2, 17.0], [5.2, 18.9], [2.2, 19.2], [0.4, 17.8]];
const RIVER = [[0.5, 0], [2.0, 0], [2.4, 6], [3.0, 11.3], [1.3, 11.5], [0.9, 6]];
const HARBOR = [[34.6, 14.6], [36, 14.2], [36, 28], [33.6, 28], [34.1, 21]];
const DIST = [
  { k: 'nuc', n: 'Riverbend Nuclear', x: 3.2, y: .9, w: 4.2, d: 4.6, h: 2.6, sel: { gen: 0 } },
  { k: 'wind', n: 'Ridgeline Wind', x: 25.5, y: .5, w: 9.5, d: 7.2, h: 3, sel: { gen: 2 } },
  { k: 'dam', n: 'Lake Dam Hydro', x: 7.1, y: 13.8, w: 2.4, d: 2.8, h: 1, sel: { gen: 3 } },
  { k: 'solar', n: 'Sunfield Solar', x: 1, y: 20.4, w: 6.4, d: 6.6, h: .6, sel: { gen: 4 } },
  { k: 'steam', n: 'Harbor Steam Plant', x: 28.8, y: 23, w: 4.8, d: 3.6, h: 3.4, sel: { gen: 5 } },
  { k: 'peak', n: 'Mesa Gas Peakers', x: 20.9, y: 24.8, w: 3.9, d: 2.4, h: 1.2, sel: { gen: 6 } },
  { k: 'batt', n: 'Downtown Battery', x: 20.6, y: 13.5, w: 2.8, d: 1.5, h: .6, sel: { gen: 7 } },
  { k: 'north', n: 'Northside homes', x: 8.2, y: 7.6, w: 5.4, d: 4.6, h: 1, sel: { load: 0 } },
  { k: 'down', n: 'Downtown', x: 21.2, y: 8, w: 4.6, d: 4.0, h: 4.6, sel: { load: 1 } },
  { k: 'south', n: 'Southside homes', x: 8.6, y: 16.9, w: 5.8, d: 3.8, h: 1, sel: { load: 2 } },
  { k: 'data', n: 'Data center', x: 18.8, y: 1.1, w: 5, d: 4.1, h: .9, sel: { load: 3 } },
  { k: 'campus', n: 'Campus', x: 17.6, y: 16, w: 4.4, d: 3.4, h: 2.4, sel: { load: 4 } },
  { k: 'ind', n: 'Industrial park', x: 24.2, y: 15.3, w: 6.8, d: 3.3, h: 1.8, sel: { load: 5 } },
  { k: 'ctrl', n: 'Control room', x: 16.4, y: 8.2, w: 2.1, d: 1.7, h: 1.6, sel: { op: 1 } },
];
const DK = Object.fromEntries(DIST.map(d => [d.k, d]));
const OBJ = [], SHADOWS = [];
const add = (x, y, w, d, h, f) => { OBJ.push({ k: x + w / 2 + y + d / 2, f }); if (h > .25) SHADOWS.push([x, y, w, d, h]); };
const inside = (x, y, m = 0) => DIST.some(D => x > D.x - m && x < D.x + D.w + m && y > D.y - m && y < D.y + D.d + m) ||
  BUSES.some(b => Math.abs(x - b.x) < .8 + m && Math.abs(y - b.y) < .8 + m);
const inPoly = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const wet = (x, y) => inPoly(x, y, LAKE) || inPoly(x, y, RIVER) || inPoly(x, y, HARBOR);

// served fraction of a load, on/off of a gen
const lit = i => S.bus[LOADS[i].bus].dead ? 0 : S.load[i].served;
const gOn = i => S.gen[i].on ? 1 : 0;
const gOut = i => S.gen[i].on ? Math.max(0, S.gen[i].pm) / GENS[i].pmax : 0;

// Nuclear: two cooling towers, two containment domes, a turbine hall
[[4.3, 2.0, 0], [6.5, 2.1, 1]].forEach(([x, y, u]) => add(x - .95, y - .95, 1.9, 1.9, 2.6, () => coolTower(x, y, .95, 2.5, gOut(u))));
add(3.5, 3.3, 3.7, .8, .75, () => box(3.5, 3.3, 3.7, .8, .75, P.wall2));
[[4.2, 4.8], [6.3, 4.8]].forEach(([x, y]) => add(x - .7, y - .7, 1.4, 1.4, 1.6, () => dome(x, y, .68, .85, P.wall)));
// Wind turbines
const WT = [[26.4, 1.4], [29.3, 1.1], [32.4, 1.5], [27.6, 4.3], [30.6, 4.0], [33.6, 4.4], [32.3, 7.2], [25.9, 6.8]];
const rot = { a: 0 };
WT.forEach(([x, y], k) => add(x - .2, y - .2, .4, .4, 2.6, () => {
  const [bx, by] = iso(x, y, 0), [hx, hy] = iso(x, y, 2.7);
  fillP([[bx - 2.6, by], [bx + 2.6, by], [hx + 1.2, hy], [hx - 1.2, hy]], P.white);
  fillP([[hx - 3, hy - 2], [hx + 6, hy - 1], [hx + 6, hy + 2], [hx - 3, hy + 2]], shade(P.white, .8));
  for (let b = 0; b < 3; b++) {
    const a = rot.a + k * .7 + b * 2.0944, c = Math.cos(a), s = Math.sin(a), L = 30;
    fillP([[hx - s * 1.6, hy + c * 1.6], [hx + c * L * .55, hy + s * L], [hx + s * 1.6, hy - c * 1.6]], P.white);
  }
  ctx.beginPath(); ctx.arc(hx, hy, 2.4, 0, 7); ctx.fillStyle = shade(P.white, .7); ctx.fill();
}));
// Hydro dam
add(7.15, 13.9, .55, 2.7, .8, () => {
  box(7.15, 13.9, .55, 2.7, .8, P.conc);
  if (gOn(3)) { const [X, Y] = iso(7.9, 15.2, .1); puffs(X, Y, .5, 4, 4, '255,255,255', 8, 18); }
});
add(8.0, 14.4, 1.4, 1.8, .9, () => { box(8.0, 14.4, 1.4, 1.8, .9, P.wall2); windows(8.0, 14.4, 1.4, 1.8, .9, 1, gOn(3), 31); });
// Solar rows
for (let r = 0; r < 7; r++) {
  const y = 20.7 + r * .9;
  add(1.2, y, 6, .55, .3, () => {
    fillP([iso(1.2, y + .55, .2), iso(7.2, y + .55, .2), iso(7.2, y, .5), iso(1.2, y, .5)], P.panel);
    ctx.strokeStyle = shade(P.panel, gOn(4) ? 1.6 : 1.15); ctx.lineWidth = 1; ctx.beginPath();
    for (let c = 0; c <= 12; c++) { const a = iso(1.2 + c * .5, y + .55, .2), b = iso(1.2 + c * .5, y, .5); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
    const a = iso(1.2, y, .5), b = iso(7.2, y, .5); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  });
}
// Steam plant
add(29.0, 23.3, 2.5, 1.9, 1.7, () => { box(29.0, 23.3, 2.5, 1.9, 1.7, P.wall2); windows(29.0, 23.3, 2.5, 1.9, 1.7, 2, gOn(5) * .7, 51); });
add(31.8, 23.6, 1.8, 1.5, .95, () => box(31.8, 23.6, 1.8, 1.5, .95, P.conc));
[[30.1, 25.9], [31.2, 26.1]].forEach(([x, y]) => add(x - .3, y - .3, .6, .6, 3.4, () => {
  const [X, Y] = cyl(x, y, .26, 3.4, P.brick); puffs(X, Y - 4, gOut(5), 7, 6, P.smoke, 80, 40);
}));
// Peakers
for (let k = 0; k < 3; k++) {
  const x = 21.1 + k * 1.25;
  add(x, 25.0, .85, 1.2, .65, () => box(x, 25.0, .85, 1.2, .65, P.metal));
  add(x + .2, 26.5, .4, .4, 1.2, () => { const [X, Y] = cyl(x + .4, 26.7, .15, 1.2, P.steel); puffs(X, Y - 2, gOut(6) > .05 ? .6 : 0, 4, 4, P.smoke, 40, 14); });
}
// Battery containers
for (let k = 0; k < 4; k++) {
  const x = 20.8 + k * .65;
  add(x, 13.6, .48, 1.25, .45, () => {
    box(x, 13.6, .48, 1.25, .45, P.white);
    const p = S.gen[7].pm, [X, Y] = iso(x + .24, 14.85, .3);
    ctx.beginPath(); ctx.arc(X, Y, 2.6, 0, 7); ctx.fillStyle = !gOn(7) ? '#6b7678' : p > 5 ? '#ff8a3d' : '#3fd2a8'; ctx.fill();
  });
}
// Homes
function house(x, y, w, d, h, c, li, k) {
  box(x, y, w, d, h, c);
  const r = .38, a = iso(x + w * .3, y + d, h * .35), b = iso(x + w * .55, y + d, h * .75);
  fillP([a, [b[0], a[1]], b, [a[0], b[1]]], li ? P.win : P.winOff);
  fillP([iso(x - .06, y - .06, h), iso(x + w + .06, y - .06, h), iso(x + w + .06, y + d / 2, h + r), iso(x - .06, y + d / 2, h + r)], shade(P.roof, .78));
  fillP([iso(x + w, y, h), iso(x + w, y + d, h), iso(x + w, y + d / 2, h + r)], shade(c, .68));
  fillP([iso(x - .06, y + d + .06, h), iso(x + w + .06, y + d + .06, h), iso(x + w + .06, y + d / 2, h + r), iso(x - .06, y + d / 2, h + r)], P.roof);
}
function homes(D, li, k0) {
  const cols = Math.floor(D.w / 1.35), rows = Math.floor(D.d / 1.5), walls = ['#ece6d6', '#e6c9a8', '#cfdcd6', '#f0d9b5'];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = D.x + .2 + i * 1.35 + (j % 2) * .15, y = D.y + .2 + j * 1.5, k = k0 + i * 7 + j;
    if (hash(k, 3, 3) < .12) continue;
    add(x, y, .95, 1.0, .5, () => house(x, y, .95, 1.0, .5, dark ? shade(walls[k % 4], .38) : walls[k % 4], hash(k, 1, 1) < lit(li), k));
  }
}
homes(DK.north, 0, 100); homes(DK.south, 2, 300);
// Downtown towers
[[21.4, 8.2, 1.4, 1.4, 3.6, 'glass'], [23.1, 8.1, 1.2, 1.2, 4.6, 'wall'], [24.6, 8.4, 1.1, 1.3, 2.7, 'glass'],
 [21.5, 10.2, 1.3, 1.3, 2.3, 'wall'], [23.1, 10.0, 1.5, 1.5, 3.2, 'glass'], [24.9, 10.4, .9, 1.2, 1.9, 'wall']].forEach(([x, y, w, d, h, c], k) =>
  add(x, y, w, d, h, () => { box(x, y, w, d, h, P[c]); windows(x, y, w, d, h, Math.round(h * 2.6), lit(1), 500 + k); box(x + w * .3, y + d * .3, w * .35, d * .35, .2, P.metal, h); }));
// Data center
[[19.0, 1.3, 4.6, .95], [19.0, 2.7, 4.6, .95], [19.0, 4.1, 3.4, .8]].forEach(([x, y, w, d], k) => add(x, y, w, d, .7, () => {
  box(x, y, w, d, .7, P.wall);
  const on = lit(3);
  for (let c = 0; c < 8; c++) { const a = x + w * (c + .2) / 8, b = x + w * (c + .7) / 8; fillP([iso(a, y + d, .2), iso(b, y + d, .2), iso(b, y + d, .5), iso(a, y + d, .5)], hash(700 + k, c, 0) < on ? (dark ? '#4ee6d0' : '#2aa89a') : P.winOff); }
  for (let c = 0; c < 3; c++) box(x + .4 + c * 1.3, y + .25, .5, .45, .18, P.metal, .7);
}));
// Control room
add(16.5, 8.3, 1.9, 1.5, 1.0, () => {
  box(16.5, 8.3, 1.9, 1.5, 1.0, P.wall2); windows(16.5, 8.3, 1.9, 1.5, 1.0, 2, 1, 900);
  const [X, Y] = iso(17.0, 8.8, 1.0), [, Y2] = iso(17.0, 8.8, 2.1);
  ctx.strokeStyle = P.steel; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y2); ctx.stroke();
  ctx.beginPath(); ctx.arc(X, Y2, 2.5, 0, 7); ctx.fillStyle = S.cfg.op ? '#ff5a1f' : P.steel; ctx.fill();
  const [dx, dy] = iso(18.0, 9.2, 1.25); ctx.beginPath(); ctx.ellipse(dx, dy, 9, 6, -.5, 0, 7); ctx.fillStyle = P.white; ctx.fill();
});
// Campus
[[17.8, 16.2, 1.4, 1.0, 1.0], [19.6, 16.1, 2.2, .9, .8], [17.9, 18.1, 1.0, 1.2, .9], [20.8, 17.6, 1.0, 1.5, 1.1]].forEach(([x, y, w, d, h], k) =>
  add(x, y, w, d, h, () => { box(x, y, w, d, h, P.brick); windows(x, y, w, d, h, 2, lit(4), 800 + k); }));
add(19.4, 18.3, .5, .5, 2.2, () => {
  box(19.4, 18.3, .5, .5, 1.9, P.brick);
  fillP([iso(19.4, 18.8, 1.9), iso(19.9, 18.8, 1.9), iso(19.65, 18.55, 2.5)], shade(P.roof, .9));
  fillP([iso(19.9, 18.3, 1.9), iso(19.9, 18.8, 1.9), iso(19.65, 18.55, 2.5)], shade(P.roof, .7));
  const [X, Y] = iso(19.65, 18.8, 1.55); ctx.beginPath(); ctx.arc(X - 4, Y + 2, 3, 0, 7); ctx.fillStyle = lit(4) ? P.win : P.winOff; ctx.fill();
});
// Industrial park
[[24.4, 15.5, 2.6, 1.4, .8], [27.4, 15.5, 2.0, 1.3, .9], [24.6, 17.3, 1.8, 1.0, .6]].forEach(([x, y, w, d, h], k) => add(x, y, w, d, h, () => {
  box(x, y, w, d, h, P.metal);
  for (let t = 0; t < Math.floor(w / .5); t++) fillP([iso(x + t * .5, y, h), iso(x + t * .5 + .5, y, h), iso(x + t * .5 + .5, y + d, h + .22), iso(x + t * .5, y + d, h + .22)], shade(P.metal, t % 2 ? .82 : 1.1));
  windows(x, y, w, d, h, 1, lit(5), 600 + k);
}));
[[30.1, 16.0, .55, .9], [30.3, 17.6, .5, .8], [29.0, 17.9, .42, .7]].forEach(([x, y, r, h]) => add(x - r, y - r, 2 * r, 2 * r, h, () => cyl(x, y, r, h, P.white)));
add(27.6, 17.7, .4, .4, 2, () => { const [X, Y] = cyl(27.8, 17.9, .16, 2.1, P.brick); puffs(X, Y - 3, lit(5) * .7, 5, 5, P.smoke, 55, 24); });

// Substations: gravel pad, transformers and a gantry where lines land
BUSES.forEach((b, i) => add(b.x - .6, b.y - .6, 1.2, 1.2, 1.0, () => {
  box(b.x - .45, b.y - .1, .35, .45, .4, P.steel); box(b.x + .05, b.y - .1, .35, .45, .4, P.steel);
  const l = iso(b.x - .55, b.y + .55, 0), r = iso(b.x + .55, b.y - .55, 0), lt = iso(b.x - .55, b.y + .55, 1), rt = iso(b.x + .55, b.y - .55, 1);
  ctx.strokeStyle = P.steel; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(l[0], l[1]); ctx.lineTo(lt[0], lt[1]); ctx.lineTo(rt[0], rt[1]); ctx.lineTo(r[0], r[1]); ctx.stroke();
  const [X, Y] = iso(b.x, b.y, 1.15); ctx.beginPath(); ctx.arc(X, Y, 3.2, 0, 7);
  ctx.fillStyle = S.bus[i].dead ? '#7a8486' : '#3fd2a8'; ctx.fill();
}));

// Line routes: towers every ~2.4 tiles with sagging conductors between them
const LP = LINES.map((l, i) => {
  const A = BUSES[l.a], B = BUSES[l.b], n = Math.max(1, Math.round(Math.hypot(B.x - A.x, B.y - A.y) / 2.4)), tw = [];
  for (let k = 0; k <= n; k++) { const t = k / n; tw.push([A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t, k === 0 || k === n ? 1.0 : 1.35]); }
  const pts = [];
  for (let k = 0; k < n; k++) {
    const p = iso(...tw[k]), q = iso(...tw[k + 1]);
    for (let s = 0; s < 8; s++) { const t = s / 8; pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 10 * 4 * t * (1 - t)]); }
  }
  pts.push(iso(...tw[n]));
  for (let k = 1; k < n; k++) {
    const [x, y] = tw[k];
    if (inside(x, y, -.1)) continue;
    add(x - .15, y - .15, .3, .3, 1.35, () => {
      const [bx, by] = iso(x, y, 0), [tx, ty] = iso(x, y, 1.35);
      ctx.strokeStyle = P.steel; ctx.lineWidth = 1.3; ctx.beginPath();
      ctx.moveTo(bx - 5, by); ctx.lineTo(tx, ty - 4); ctx.lineTo(bx + 5, by);
      ctx.moveTo(tx - 9, ty); ctx.lineTo(tx + 9, ty); ctx.moveTo(tx - 6, ty + 9); ctx.lineTo(tx + 6, ty + 9);
      ctx.moveTo(bx - 3.6, by - 8); ctx.lineTo(bx + 3, by - 15); ctx.moveTo(bx + 3.6, by - 8); ctx.lineTo(bx - 3, by - 15);
      ctx.stroke();
    });
  }
  return { pts, mid: pts[pts.length >> 1], tw };
});
const nearLine = (x, y, m) => LINES.some(l => {
  const A = BUSES[l.a], B = BUSES[l.b], dx = B.x - A.x, dy = B.y - A.y, t = clamp(((x - A.x) * dx + (y - A.y) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(A.x + dx * t - x, A.y + dy * t - y) < m;
});
// Trees, kept out of buildings, water and line corridors
for (let n = 0; n < 900 && OBJ.length < 420; n++) {
  const x = .4 + rnd() * (MW - .8), y = .4 + rnd() * (MD - .8);
  if (inside(x, y, .35) || wet(x, y) || nearLine(x, y, .55)) continue;
  const s = .7 + rnd() * .6, tone = rnd() < .5;
  add(x - .2, y - .2, .4, .4, .3, () => {
    const [X, Y] = iso(x, y, 0);
    ctx.strokeStyle = P.trunk; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X, Y - 9 * s); ctx.stroke();
    ctx.beginPath(); ctx.arc(X, Y - 13 * s, 7.5 * s, 0, 7); ctx.fillStyle = tone ? P.tree1 : P.tree2; ctx.fill();
    ctx.beginPath(); ctx.arc(X - 2.5 * s, Y - 15.5 * s, 3.4 * s, 0, 7); ctx.fillStyle = shade(tone ? P.tree1 : P.tree2, 1.25); ctx.fill();
  });
}
OBJ.sort((a, b) => a.k - b.k);

// Hit shapes for districts: silhouette of the footprint box
DIST.forEach(D => {
  const { x, y, w, d, h } = D;
  D.poly = [iso(x, y, h), iso(x + w, y, h), iso(x + w, y, 0), iso(x + w, y + d, 0), iso(x, y + d, 0), iso(x, y + d, h)];
  D.c = iso(x + w / 2, y + d / 2, h * .5);
});

function ground() {
  fillP([iso(0, MD), iso(MW, MD), iso(MW, MD, -1.1), iso(0, MD, -1.1)], P.side1);
  fillP([iso(MW, 0), iso(MW, MD), iso(MW, MD, -1.1), iso(MW, 0, -1.1)], P.side2);
  const g = ctx.createLinearGradient(0, 0, 0, iso(MW, MD)[1]);
  g.addColorStop(0, P.land); g.addColorStop(1, P.land2);
  fillP(quad(0, 0, MW, MD), g);
  const w = ctx.createLinearGradient(0, iso(0, 10)[1], 0, iso(MW, MD)[1]);
  w.addColorStop(0, P.water1); w.addColorStop(1, P.water2);
  for (const poly of [RIVER, LAKE, HARBOR]) {
    path(poly.map(p => iso(...p))); ctx.fillStyle = w; ctx.fill(); ctx.strokeStyle = P.shore; ctx.lineWidth = 2; ctx.stroke();
  }
  fillP(quad(17.4, 15.8, 4.8, 3.8), P.lawn);
  fillP(quad(.8, 20.3, 6.8, 6.8), shade(P.gravel, .95));
  fillP(quad(20.6, 13.4, 2.8, 1.6), P.gravel);
  BUSES.forEach(b => {
    fillP(quad(b.x - .75, b.y - .75, 1.5, 1.5), P.gravel);
    path(quad(b.x - .75, b.y - .75, 1.5, 1.5)); ctx.strokeStyle = shade(P.gravel, .7); ctx.lineWidth = 1; ctx.stroke();
  });
  ctx.fillStyle = P.shadow;
  for (const [x, y, w, d, h] of SHADOWS) { path([iso(x + w, y), iso(x + w + h * .7, y + .15), iso(x + w + h * .7, y + d + .15), iso(x + w, y + d)]); ctx.fill(); }
}

// ===== Simulation driver =====
const SCEN = [
  { id: 'calm', n: 'Calm afternoon', load: 90, ren: 25, op: 0, sched: [],
    note: 'Moderate demand with margin to spare. Click any line or plant and trip it: the town rides through any single line outage.' },
  { id: 'heat', n: 'Heat wave', load: 115, ren: 15, op: 0, sched: [{ t: 3, line: 2, why: 'faulted in the heat and tripped' }],
    note: 'Air conditioners push demand to 115%. One line faults at 0:03 and its flow piles onto its neighbours. Turn the operator on in Settings and replay to see the cascade stopped.' },
  { id: 'plant', n: 'Big plant trip', load: 100, ren: 30, op: 0, sched: [{ t: 3, gen: 5, why: 'tripped offline' }],
    note: 'The steam plant trips at 0:03. Inertia slows the fall, the battery and governors catch it, and the first stage of load shedding fires.' },
  { id: 'storm', n: 'Storm at the nuclear plant', load: 100, ren: 30, op: 0, sched: [{ t: 3, line: 0, why: 'was struck by lightning' }, { t: 8, line: 1, why: 'was struck by lightning' }],
    note: 'Lightning takes out both lines leaving the nuclear plant. The plant becomes its own island, over-speeds and trips, and the rest of the town loses 900 MW at once.' },
];
const SPEEDS = [.25, .5, 1, 2, 4, 8];
const st = { sc: 'heat', load: 115, ren: 15, op: 0, sp: 3, follow: 0, labels: 1, run: 1 };
let S, running = true, stepping = 0, stepFrom = 0, acc = 0, sel = null, logN = -1;
const lp = LINES.map(() => 0), bursts = [];

function config() {
  const sc = SCEN.find(s => s.id === st.sc);
  return { load: st.load / 100, ren: st.ren / 100, op: st.op, sched: sc ? sc.sched : [] };
}
function reset() {
  S = newSim(config()); acc = 0; logN = -1; bursts.length = 0; seen = 0;
  ui(true);
}
let seen = 0;
function onEvents() {
  for (; seen < S.events.length; seen++) {
    const e = S.events[seen], r = e.ref || {};
    if (r.line != null) bursts.push({ at: LP[r.line].mid, t0: T, c: e.cat === 'op' ? '#4cc7bd' : '#ff5a1f' });
    if (r.gen != null && e.cat !== 'op') { const D = DIST.find(D => D.sel.gen === r.gen || (D.k === 'nuc' && r.gen <= 1)); if (D) bursts.push({ at: D.c, t0: T, c: '#ff5a1f' }); }
    if (st.follow && e.cat !== 'island') { const p = refPos(r); if (p) flyTo(p, Math.max(cam.z, 0.9)); }
  }
}
function refPos(r) {
  if (r.line != null) return LP[r.line].mid;
  if (r.gen != null) { const D = DIST.find(D => D.sel.gen === r.gen || (D.k === 'nuc' && r.gen <= 1)); return D && D.c; }
  if (r.load != null) return DIST.find(D => D.sel.load === r.load).c;
  if (r.bus != null) return iso(BUSES[r.bus].x, BUSES[r.bus].y, .5);
}
function mainF() { const m = mainIsland(S); return m ? F0 + S.bus[m.buses[0]].df : null; }

// ===== Camera and drawing =====
const cam = { x: 0, y: 0, z: .5, tx: null, ty: 0, tz: .5 };
let W = 0, H = 0, dpr = 1, fitted = false;
function bounds() { return { x0: iso(0, MD)[0], x1: iso(MW, 0)[0], y0: iso(0, 0, 3.4)[1], y1: iso(MW, MD, -1.1)[1] }; }
function fit(instant) {
  const b = bounds(), z = Math.min(W / (b.x1 - b.x0) * .97, H / (b.y1 - b.y0 + 60) * .97);
  let x = (b.x0 + b.x1) / 2, y = (b.y0 + b.y1) / 2 + 26 / z, zz = z;
  if (W < 640) { zz = Math.min(z * 1.9, H / (b.y1 - b.y0) * .95); [x, y] = iso(17, 14, 0); }
  if (instant) Object.assign(cam, { x, y, z: zz, tx: null }); else flyTo([x, y], zz);
  fitted = true;
}
function flyTo([x, y], z = cam.z) { cam.tx = x; cam.ty = y; cam.tz = z; }
function resize() {
  dpr = Math.min(2, devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  if (!fitted || autoFit) fit(true);
}
let autoFit = true;
const toScr = ([X, Y]) => [(X - cam.x) * cam.z + W / 2, (Y - cam.y) * cam.z + H / 2];
const toIso = (sx, sy) => [(sx - W / 2) / cam.z + cam.x, (sy - H / 2) / cam.z + cam.y];

function loadColor(L) {
  const stops = [[0, [47, 166, 160]], [.6, [64, 170, 150]], [.85, [233, 190, 50]], [1, [255, 120, 30]], [1.25, [222, 34, 40]]];
  for (let i = 1; i < stops.length; i++) if (L <= stops[i][0]) {
    const [a, ca] = stops[i - 1], [b, cb] = stops[i], t = (L - a) / (b - a);
    return `rgb(${ca.map((v, k) => Math.round(v + (cb[k] - v) * t)).join(',')})`;
  }
  return 'rgb(222,34,40)';
}
function strokePts(pts) { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke(); }

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.sky1); g.addColorStop(1, P.sky2);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z), dpr * (H / 2 - cam.y * cam.z));
  ground();
  for (const o of OBJ) o.f();
  // conductors and moving flow
  const sz = 1 / cam.z;
  ctx.lineCap = 'round';
  LINES.forEach((l, i) => {
    const s = S.line[i], pts = LP[i].pts, picked = sel && sel.line === i;
    if (picked) { ctx.strokeStyle = 'rgba(255,90,31,.35)'; ctx.lineWidth = 13 * sz; ctx.setLineDash([]); strokePts(pts); }
    if (!s.on) {
      ctx.strokeStyle = dark ? 'rgba(160,175,175,.5)' : 'rgba(70,85,88,.45)'; ctx.lineWidth = 1.8 * sz; ctx.setLineDash([5 * sz, 5 * sz]); strokePts(pts); ctx.setLineDash([]);
      for (const p of [pts[0], pts[pts.length - 1]]) { ctx.fillStyle = '#2fa36a'; ctx.fillRect(p[0] - 4 * sz, p[1] - 4 * sz, 8 * sz, 8 * sz); }
      return;
    }
    const L = Math.abs(s.flow) / l.rate, dead = S.bus[l.a].dead;
    ctx.setLineDash([]); ctx.strokeStyle = P.cond; ctx.globalAlpha = .5; ctx.lineWidth = 1.1 * sz; strokePts(pts); ctx.globalAlpha = 1;
    if (dead) return;
    ctx.strokeStyle = loadColor(L); ctx.lineWidth = (2.2 + 3.2 * Math.min(L, 1.4)) * sz;
    ctx.setLineDash([10 * sz, 8 * sz]); ctx.lineDashOffset = -lp[i] * sz; strokePts(pts);
  });
  ctx.setLineDash([]);
  bursts.forEach(b => {
    const a = (T - b.t0) / 1.4; if (a > 1) return;
    ctx.beginPath(); ctx.arc(b.at[0], b.at[1], 10 + a * 46, 0, 7); ctx.strokeStyle = b.c; ctx.globalAlpha = 1 - a; ctx.lineWidth = 4 * (1 - a) + 1; ctx.stroke(); ctx.globalAlpha = 1;
  });
  // selected district outline
  if (sel) {
    const D = DIST.find(D => sameSel(D.sel, sel));
    if (D) { path(D.poly); ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 2.5 / cam.z; ctx.setLineDash([8 / cam.z, 6 / cam.z]); ctx.stroke(); ctx.setLineDash([]); }
    if (sel.bus != null) { const b = BUSES[sel.bus]; path(quad(b.x - .9, b.y - .9, 1.8, 1.8)); ctx.strokeStyle = '#ff5a1f'; ctx.lineWidth = 2.5 / cam.z; ctx.stroke(); }
  }
  // labels in screen space
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  placed.length = 0;
  ctx.font = '600 13px "Barlow Semi Condensed", Barlow, sans-serif'; ctx.textBaseline = 'middle';
  LINES.forEach((l, i) => {
    const s = S.line[i]; if (!s.on || S.bus[l.a].dead) return;
    const L = Math.abs(s.flow) / l.rate;
    if (L < .95 && !(sel && sel.line === i)) return;
    const [sx, sy] = toScr(LP[i].mid); tag(sx, sy - 14, Math.round(L * 100) + '%', loadColor(L), false, true);
  });
  if (st.labels) {
    LABEL_ORDER.forEach(D => {
      const [sx, sy] = toScr(iso(D.x + D.w / 2, D.y + D.d / 2, D.h + .6));
      tag(sx, sy, D.short || D.n, statusColor(D.sel), false, false, sameSel(D.sel, sel));
    });
    if (cam.z > .55) BUSES.forEach((b, i) => {
      if (['North', 'Central', 'East', 'South'].includes(b.s)) { const [sx, sy] = toScr(iso(b.x, b.y, 1.6)); tag(sx, sy, b.n, S.bus[i].dead ? '#7a8486' : '#3fd2a8', true); }
    });
  }
}
const placed = [];
const LABEL_ORDER = ['down', 'north', 'south', 'ind', 'data', 'campus', 'nuc', 'steam', 'dam', 'wind', 'solar', 'peak', 'batt', 'ctrl'].map(k => DK[k]);
DK.batt.short = 'Battery';
function tag(x, y0, text, dot, small, bold, force) {
  const w = ctx.measureText(text).width + (dot && !bold ? 26 : 14), h = small ? 20 : 22;
  let y = y0;
  const box = y => [x - w / 2 - 2, y - h / 2 - 2, x + w / 2 + 2, y + h / 2 + 2];
  const free = r => !placed.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
  if (!force) { y = [y0, y0 - 24, y0 + 24].find(v => free(box(v))); if (y == null) return; }
  placed.push(box(y));
  ctx.fillStyle = bold ? dot : P.labelBg;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, 6) : ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill();
  if (dot && !bold) { ctx.beginPath(); ctx.arc(x - w / 2 + 10, y, 4, 0, 7); ctx.fillStyle = dot; ctx.fill(); }
  ctx.fillStyle = bold ? '#fff' : P.label; ctx.fillText(text, x - w / 2 + (dot && !bold ? 19 : 7), y + 1);
}
function statusColor(s) {
  if (s.op) return S.cfg.op ? '#ff5a1f' : '#7a8486';
  if (s.gen != null) { const ids = s.gen === 0 ? [0, 1] : [s.gen]; const on = ids.filter(gOn).length; return on === ids.length ? '#3fd2a8' : on ? '#e9be32' : '#7a8486'; }
  if (s.load != null) { const f = lit(s.load); return f > .995 ? '#3fd2a8' : f > 0 ? '#e9be32' : '#7a8486'; }
}
const sameSel = (a, b) => a && b && ['line', 'gen', 'load', 'bus', 'op'].some(k => a[k] != null && a[k] === b[k]);

// ===== Interaction =====
const ptr = new Map(); let downAt = null, moved = 0, pinch = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]); downAt = [e.offsetX, e.offsetY]; moved = 0; cv.classList.add('drag'); if (ptr.size === 2) pinch = dist2(); });
cv.addEventListener('pointermove', e => {
  if (!ptr.has(e.pointerId)) { hover(e.offsetX, e.offsetY); return; }
  const [px, py] = ptr.get(e.pointerId); ptr.set(e.pointerId, [e.offsetX, e.offsetY]);
  if (ptr.size === 2) { const d = dist2(); if (pinch) zoomAt(W / 2, H / 2, d / pinch); pinch = d; moved = 99; return; }
  const dx = e.offsetX - px, dy = e.offsetY - py; moved += Math.abs(dx) + Math.abs(dy);
  if (moved > 4) { cam.x -= dx / cam.z; cam.y -= dy / cam.z; cam.tx = null; autoFit = false; }
});
const up = e => {
  ptr.delete(e.pointerId); if (ptr.size < 2) pinch = 0; cv.classList.remove('drag');
  if (moved <= 4 && downAt && ptr.size === 0) pick(downAt[0], downAt[1]);
  downAt = null;
};
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', e => { e.preventDefault(); zoomAt(e.offsetX, e.offsetY, Math.exp(-e.deltaY * .0015)); }, { passive: false });
function dist2() { const [a, b] = [...ptr.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); }
function zoomAt(sx, sy, k) {
  const [ix, iy] = toIso(sx, sy), z = clamp(cam.z * k, .2, 3);
  cam.x = ix - (sx - W / 2) / z; cam.y = iy - (sy - H / 2) / z; cam.z = z; cam.tx = null; autoFit = false;
}
function hit(sx, sy) {
  const [X, Y] = toIso(sx, sy), tol = 10 / cam.z;
  let best = null, bd = tol;
  LP.forEach((p, i) => {
    for (let k = 1; k < p.pts.length; k++) {
      const [ax, ay] = p.pts[k - 1], [bx, by] = p.pts[k], dx = bx - ax, dy = by - ay;
      const t = clamp(((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1), d = Math.hypot(ax + dx * t - X, ay + dy * t - Y);
      if (d < bd) { bd = d; best = { line: i }; }
    }
  });
  if (best) return best;
  for (let i = 0; i < BUSES.length; i++) { const b = BUSES[i]; if (inPoly(X, Y, [iso(b.x - .8, b.y - .8, 1.2), iso(b.x + .8, b.y - .8, 1.2), iso(b.x + .8, b.y - .8), iso(b.x + .8, b.y + .8), iso(b.x - .8, b.y + .8), iso(b.x - .8, b.y + .8, 1.2)])) return { bus: i }; }
  const D = DIST.filter(D => inPoly(X, Y, D.poly)).sort((a, b) => (b.x + b.y + b.w + b.d) - (a.x + a.y + a.w + a.d))[0];
  return D ? { ...D.sel } : null;
}
function hover(sx, sy) { cv.style.cursor = hit(sx, sy) ? 'pointer' : ''; }
function pick(sx, sy) { sel = hit(sx, sy); ui(true); }

// ===== Panel =====
const CAT = { start: ['Initiating event', '#ff5a1f'], trip: ['Overheated', '#d4361f'], relay: ['Relay trip', '#b02a5b'], island: ['Islanding', '#6b4fbf'], shed: ['Load shed', '#c98a00'], gen: ['Unit trip', '#8a5a2b'], dark: ['Blackout', '#46555a'], op: ['Operator', '#0d7a76'], you: ['You', '#ff5a1f'] };
const fmt = n => Math.round(n).toLocaleString('en-US');
const clock = t => { t = Math.floor(t + 1e-6); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const meter = (lab, v, max, col, right) => `<div class="mlab"><span>${lab}</span><span>${right}</span></div><div class="meter"><i style="width:${clamp(v / max * 100, 0, 100)}%;background:${col}"></i></div>`;

function phase() {
  const tot = S.cfg.load * TOTAL, sv = served(S);
  if (sv < 1) return ['Blackout', 'var(--bad)'];
  const isl = islandOf(S).filter(I => I.buses.some(b => !S.bus[b].dead));
  const swing = isl.some(I => Math.abs(S.bus[I.buses[0]].df) > .08);
  const over = LINES.some((l, i) => S.line[i].on && Math.abs(S.line[i].flow) / l.rate > 1);
  const recentTrips = S.events.filter(e => S.t - e.t < 20 && ['trip', 'relay', 'gen', 'dark'].includes(e.cat)).length;
  if (!S.events.length) return over ? ['Overloaded', 'var(--warn)'] : ['Steady state', 'var(--teal)'];
  if (recentTrips >= 2) return ['Cascading', 'var(--bad)'];
  if (swing) return ['Frequency swing', 'var(--warn)'];
  if (over) return ['Lines overloaded', 'var(--warn)'];
  if (S.t - S.lastEv < 6) return ['Disturbance', 'var(--warn)'];
  return sv < tot * .995 ? ['Stable, load lost', 'var(--bad)'] : ['Recovered', 'var(--teal)'];
}

function details() {
  const el = $('det');
  if (!sel) {
    setHTML(el, `<h2>Selected</h2><p class="note" style="margin:0">Click a power line, plant, neighbourhood or substation to see what it is doing. Trip it from here to start a disturbance of your own.</p>`);
    return;
  }
  let h = '';
  if (sel.line != null) {
    const i = sel.line, l = LINES[i], s = S.line[i], L = Math.abs(s.flow) / l.rate;
    const [from, to] = s.flow >= 0 ? [l.a, l.b] : [l.b, l.a];
    h = `<h3>${esc(l.n)} line</h3><p class="sub">${s.on ? `Carrying ${fmt(Math.abs(s.flow))} MW from ${esc(BUSES[from].s)} to ${esc(BUSES[to].s)}` : `Out of service: ${esc(s.why)}`}</p>`;
    if (s.on) {
      h += meter('Loading', L, 1.4, loadColor(L), `${Math.round(L * 100)}% of ${fmt(l.rate)} MW`);
      h += meter('Conductor heat', s.heat, 1, s.heat > .85 ? '#ff5a1f' : 'var(--teal)', s.heat >= .99 ? 'tripping' : `${Math.round(s.heat * 100)}% of trip point`);
      const o = outage(i);
      h += o.split ? `<p class="note">Losing this line would split the grid.</p>` :
        `<p class="note" style="margin-bottom:2px">If it trips, its flow moves to:</p><ul>${o.top.map(t => `<li>${esc(LINES[t.i].n)}: ${Math.round(t.from * 100)}% → <b style="color:${loadColor(t.to)}">${Math.round(t.to * 100)}%</b></li>`).join('')}</ul>`;
      h += `<button class="danger" data-trip-line="${i}" type="button">Trip this line</button>`;
    }
    h += `<dl class="kv"><dt>Reactance</dt><dd>${l.x.toFixed(4)} pu</dd><dt>Rating</dt><dd>${fmt(l.rate)} MW</dd></dl>`;
  } else if (sel.gen != null) {
    const ids = sel.gen <= 1 ? [0, 1] : [sel.gen];
    h = `<h3>${esc(ids.length > 1 ? 'Riverbend Nuclear' : GENS[sel.gen].n)}</h3>`;
    ids.forEach(i => {
      const G = GENS[i], g = S.gen[i], kind = { nuclear: 'Nuclear unit', wind: 'Wind farm', solar: 'Solar farm', hydro: 'Hydro unit', steam: 'Gas-fired steam unit', peaker: 'Gas turbines', battery: 'Battery storage' }[G.type];
      h += `<p class="sub">${kind}${ids.length > 1 ? `, unit ${i + 1}` : ''}: ${g.on ? 'running' : esc(g.why || 'off')}</p>`;
      if (g.on) h += meter('Electrical output', Math.abs(g.pe), G.pmax, 'var(--teal)', `${fmt(g.pe)} of ${fmt(G.pmax)} MW`);
      h += `<dl class="kv"><dt>Inertia</dt><dd>${G.H ? `H = ${G.H} s, ${fmt(G.H * mva(G))} MW·s` : 'None, connects through inverters'}</dd>
        <dt>Governor</dt><dd>${G.R ? '5% droop' : G.type === 'battery' ? 'Fast response below 59.8 Hz' : G.type === 'nuclear' ? 'None, runs at set output' : 'None'}</dd>
        <dt>Follows AGC</dt><dd>${G.agc ? 'Yes' : 'No'}</dd></dl>`;
      if (g.on) h += `<button class="danger" data-trip-gen="${i}" type="button">Trip ${ids.length > 1 ? 'unit ' + (i + 1) : 'this unit'}</button>`;
    });
  } else if (sel.load != null) {
    const i = sel.load, Lo = LOADS[i], dem = demand(S, i), f = lit(i), b = S.bus[Lo.bus];
    h = `<h3>${esc(Lo.n)}</h3><p class="sub">${b.dead ? 'In the dark: its island lost every spinning generator' : f < .995 ? 'Partly shed' : 'Fully served'}</p>`;
    h += meter('Served', f, 1, f > .995 ? 'var(--teal)' : f > 0 ? 'var(--warn)' : 'var(--bad)', `${fmt(dem * f)} of ${fmt(dem)} MW`);
    h += `<dl class="kv"><dt>Shed or lost</dt><dd>${fmt(dem * (1 - f))} MW</dd><dt>Local frequency</dt><dd>${b.dead ? 'none' : (F0 + b.df).toFixed(3) + ' Hz'}</dd><dt>Substation</dt><dd>${esc(BUSES[Lo.bus].n)}</dd></dl>`;
  } else if (sel.bus != null) {
    const i = sel.bus, b = BUSES[i], ls = LINES.map((l, k) => k).filter(k => LINES[k].a === i || LINES[k].b === i);
    h = `<h3>${esc(b.n)}</h3><p class="sub">${S.bus[i].dead ? 'De-energized' : 'Energized'} · voltage angle ${(S.th[i] * 180 / Math.PI).toFixed(1)}°</p>`;
    h += `<p class="note" style="margin:6px 0 2px">Lines landing here:</p><ul>${ls.map(k => `<li>${esc(LINES[k].n)}: ${S.line[k].on ? fmt(Math.abs(S.line[k].flow)) + ' MW' : 'open'}</li>`).join('')}</ul>`;
  } else if (sel.op) {
    const last = [...S.events].reverse().find(e => e.cat === 'op');
    h = `<h3>Control room</h3><p class="sub">Operator ${S.cfg.op ? 'on duty' : 'off duty'}</p>
      <p class="note" style="margin:4px 0 8px">Every 4 seconds the operator finds the worst overloaded line, picks the generator pair whose shift unloads it most (using distribution factors), and sheds load where that is not enough.</p>
      ${last ? `<p class="note" style="margin:0 0 8px">Last action: ${esc(last.text)}</p>` : ''}
      <button class="danger" id="opToggle" type="button" style="background:${S.cfg.op ? 'var(--ink)' : 'var(--acc)'}">${S.cfg.op ? 'Send the operator home' : 'Put the operator on duty'}</button>`;
  }
  setHTML(el, `<h2>Selected</h2>` + h);
}
function setHTML(el, h) { if (el._h !== h) { el._h = h; el.innerHTML = h; } }
// Static check: what happens to every other line if line k opens (same injections)
function outage(k) {
  const was = S.line[k].on; S.line[k].on = 0; Sref = S;
  const I = islandOf(S).find(I => I.set.has(LINES[k].a)), split = I.set.has(LINES[k].b) === false;
  let top = [];
  if (!split) {
    const th = angles(I.buses, S.P);
    top = LINES.map((l, i) => ({ i, from: Math.abs(S.line[i].flow) / l.rate, to: Math.abs((th[l.a] - th[l.b]) / l.x * BASE) / l.rate }))
      .filter(t => t.i !== k && S.line[t.i].on && I.set.has(LINES[t.i].a)).sort((a, b) => (b.to - b.from) - (a.to - a.from)).slice(0, 3);
  }
  S.line[k].on = was;
  return { split, top };
}
$('det').addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.tripLine) { tripLine(S, +t.dataset.tripLine, 'was opened by you', 'you'); network(S); go(); }
  if (t.dataset.tripGen) { tripGen(S, +t.dataset.tripGen, 'was tripped by you', 'you'); network(S); go(); }
  if (t.id === 'opToggle') { $('op').checked = !$('op').checked; $('op').dispatchEvent(new Event('change')); }
  ui(true);
});
function go() { running = true; stepping = 0; }

function chart() {
  const c = $('fchart'), w = c.clientWidth, h = c.clientHeight, x = c.getContext('2d'), r = Math.min(2, devicePixelRatio || 1);
  if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h);
  const cs = getComputedStyle(c), ink = cs.color, mute = getComputedStyle($('angRange')).color;
  const hist = S.hist, t1 = Math.max(90, S.t), t0 = t1 - 90;
  let lo = 59.0, hi = 60.4;
  hist.forEach(p => { if (p.f != null) { lo = Math.min(lo, p.f - .1); hi = Math.max(hi, p.f + .1); } });
  lo = Math.max(lo, 57.2); hi = Math.min(hi, 63);
  const L = 40, X = t => L + (t - t0) / 90 * (w - L - 6), Y = f => 8 + (hi - f) / (hi - lo) * (h - 26);
  x.font = '500 12px Barlow, sans-serif'; x.fillStyle = mute; x.strokeStyle = mute; x.lineWidth = 1;
  [[60, ''], ...UFLS.map(([f], k) => [f, ' shed ' + (k + 1)])].forEach(([f, lab]) => {
    if (f < lo || f > hi) return;
    x.globalAlpha = .5; x.setLineDash(f === 60 ? [] : [3, 4]); x.beginPath(); x.moveTo(L, Y(f)); x.lineTo(w - 6, Y(f)); x.stroke(); x.setLineDash([]); x.globalAlpha = 1;
    x.fillText(f.toFixed(1), 2, Y(f) + 4); if (lab) x.fillText(lab.trim(), w - 50, Y(f) - 4);
  });
  if (hi > 60.6) x.fillText(hi.toFixed(1), 2, Y(hi) + 10);
  x.fillText(clock(t0), L, h - 4); x.fillText(clock(t1), w - 34, h - 4);
  x.strokeStyle = '#ff5a1f'; x.lineWidth = 2; x.beginPath();
  let pen = false;
  let key = null;
  hist.forEach(p => { if (p.t < t0 || p.f == null) { pen = false; return; } const px = X(p.t), py = Y(clamp(p.f, lo, hi)); if (p.k !== key) pen = false; key = p.k; pen ? x.lineTo(px, py) : x.moveTo(px, py); pen = true; });
  x.stroke();
  // angle strip
  const m = new Map(); islandOf(S).forEach(I => { const live = I.buses.filter(b => !S.bus[b].dead); const avg = live.reduce((s, b) => s + S.th[b], 0) / (live.length || 1); live.forEach(b => m.set(b, (S.th[b] - avg) * 180 / Math.PI)); });
  let mn = 0, mx = 0; m.forEach(v => { mn = Math.min(mn, v); mx = Math.max(mx, v); });
  setHTML($('strip'), BUSES.map((b, i) => {
    const v = m.get(i);
    const col = v == null ? 'var(--soft)' : v < 0 ? `rgb(${Math.round(225 + 200 * v / 30)},${Math.round(232 + 60 * v / 30)},250)` : `rgb(250,${Math.round(228 - 120 * v / 30)},${Math.round(190 - 150 * v / 30)})`;
    return `<i style="background:${col}" title="${esc(b.s)}: ${v == null ? 'dark' : v.toFixed(1) + '°'}"></i>`;
  }).join(''));
  $('angRange').textContent = `${mn.toFixed(0)}° to +${mx.toFixed(0)}°`;
}

function logView() {
  if (logN === S.events.length) return;
  logN = S.events.length;
  $('log').innerHTML = S.events.length ? [...S.events].map((e, k) => [e, k]).reverse().map(([e, k]) =>
    `<li data-k="${k}"><time>${clock(e.t)}</time><div><span class="tag" style="--c:${CAT[e.cat][1]}">${CAT[e.cat][0]}</span>${esc(e.text)}</div></li>`).join('')
    : `<li style="cursor:default;grid-template-columns:1fr"><div class="note" style="margin:0">Nothing yet. ${S.sched.length ? 'The scenario\'s first event is on its way.' : 'Trip a line or plant to start.'}</div></li>`;
}
$('log').addEventListener('click', e => {
  const li = e.target.closest('li[data-k]'); if (!li) return;
  const ev = S.events[+li.dataset.k], r = ev.ref || {}, p = refPos(r);
  if (p) { flyTo(p, Math.max(cam.z, 1.1)); autoFit = false; }
  if (r.line != null) sel = { line: r.line }; else if (r.gen != null) sel = { gen: r.gen }; else if (r.bus != null) sel = { bus: r.bus };
  ui(true);
});

let lastUi = 0;
function ui(force) {
  const now = performance.now(); if (!force && now - lastUi < 180) return; lastUi = now;
  const [ph, c] = phase(), f = mainF(), tot = S.cfg.load * TOTAL, sv = served(S);
  $('hPhase').textContent = ph; $('hPhase').style.setProperty('--c', c);
  $('hFreq').textContent = f == null ? 'none' : f.toFixed(3) + ' Hz';
  $('hFreq').style.color = f == null || Math.abs(f - 60) > .7 ? 'var(--bad)' : Math.abs(f - 60) > .1 ? 'var(--warn)' : '';
  $('hLoad').textContent = `${Math.round(sv / tot * 100)}%`; $('hLoad').title = `${fmt(sv)} of ${fmt(tot)} MW`;
  $('hLines').textContent = `${S.line.filter(s => !s.on).length} of ${LINES.length}`;
  $('hIsl').textContent = islandOf(S).filter(I => I.buses.some(b => !S.bus[b].dead) && (I.gens.length || I.loads.length)).length;
  $('hTime').textContent = clock(S.t);
  $('runBtn').textContent = running ? 'Pause' : S.t > 0 ? 'Resume' : 'Run';
  details(); logView(); chart();
}

// ===== Controls =====
$('chips').innerHTML = SCEN.map(s => `<button type="button" data-sc="${s.id}">${esc(s.n)}</button>`).join('');
function syncControls() {
  document.querySelectorAll('#chips button').forEach(b => b.setAttribute('aria-pressed', b.dataset.sc === st.sc));
  const sc = SCEN.find(s => s.id === st.sc);
  $('scNote').textContent = sc ? sc.note : `Custom: ${st.load}% demand, ${st.ren}% wind and solar. Trip a line or plant to start.`;
  $('load').value = st.load; $('loadV').textContent = st.load + '%';
  $('ren').value = st.ren; $('renV').textContent = st.ren + '%';
  $('speed').value = st.sp; $('speedV').textContent = SPEEDS[st.sp] + '×';
  $('op').checked = !!st.op; $('follow').checked = !!st.follow; $('labels').checked = !!st.labels;
}
$('chips').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const sc = SCEN.find(s => s.id === b.dataset.sc);
  Object.assign(st, { sc: sc.id, load: sc.load, ren: sc.ren, op: sc.op }); syncControls(); reset(); go(); snap();
});
['load', 'ren'].forEach(id => $(id).addEventListener('input', () => { st[id] = +$(id).value; st.sc = 'custom'; syncControls(); reset(); snap(); }));
$('speed').addEventListener('input', () => { st.sp = +$('speed').value; syncControls(); snap(); });
$('op').addEventListener('change', () => { st.op = $('op').checked ? 1 : 0; S.cfg.op = st.op; S.opT = 0; ui(true); snap(); });
$('follow').addEventListener('change', () => { st.follow = $('follow').checked ? 1 : 0; snap(); });
$('labels').addEventListener('change', () => { st.labels = $('labels').checked ? 1 : 0; snap(); });
$('runBtn').addEventListener('click', () => { running = !running; stepping = 0; ui(true); });
$('stepBtn').addEventListener('click', () => { running = true; stepping = 1; stepFrom = S.t; ui(true); });
$('resetBtn').addEventListener('click', () => { reset(); running = false; ui(true); });
$('zIn').addEventListener('click', () => zoomAt(W / 2, H / 2, 1.3));
$('zOut').addEventListener('click', () => zoomAt(W / 2, H / 2, 1 / 1.3));
$('zFit').addEventListener('click', () => { autoFit = true; fit(false); });
$('aboutBtn').addEventListener('click', () => $('about').showModal());
$('aboutClose').addEventListener('click', () => $('about').close());
addEventListener('keydown', e => {
  if (e.target.closest('input,button,dialog')) return;
  if (e.key === ' ') { e.preventDefault(); $('runBtn').click(); }
  else if (e.key === 'n') $('stepBtn').click();
});
const snap = () => { try { window.claude?.hot?.snapshot?.(() => ({ ...st })); } catch (e) {} };

// ===== Loop =====
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(.1, (now - lastT) / 1000); lastT = now; T += dt;
  if (running) {
    acc += dt * SPEEDS[st.sp];
    let n = 0;
    while (acc >= DT && n < 500) {
      const ne = S.nEv; step(S, DT); acc -= DT; n++;
      if (Math.round(S.t / DT) % 5 === 0) { const m = mainIsland(S); S.hist.push({ t: S.t, f: mainF(), k: m && m.buses[0] }); if (S.hist.length > 2000) S.hist.splice(0, 500); }
      if (stepping && (S.nEv > ne || S.t - stepFrom > 60)) { running = false; stepping = 0; acc = 0; break; }
    }
    onEvents();
  }
  LINES.forEach((l, i) => { const s = S.line[i]; if (s.on) lp[i] += Math.sign(s.flow) * (14 + 40 * Math.min(1.5, Math.abs(s.flow) / l.rate)) * dt; });
  rot.a += dt * (gOn(2) ? .5 + 3 * gOut(2) : 0);
  if (cam.tx != null) {
    const k = 1 - Math.exp(-dt * 5);
    cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * k; cam.z += (cam.tz - cam.z) * k;
    if (Math.abs(cam.tx - cam.x) < .5 && Math.abs(cam.tz - cam.z) < .002) cam.tx = null;
  }
  draw(); ui();
  requestAnimationFrame(frame);
}

function start(saved) {
  if (saved && typeof saved === 'object' && saved.sc) Object.assign(st, saved);
  syncControls(); S = null; reset(); snap();
  new ResizeObserver(resize).observe(cv); resize();
  requestAnimationFrame(frame);
}
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
