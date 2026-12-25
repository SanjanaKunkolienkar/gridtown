// Carolina: the map, the panels and the lesson. Everything that touches the
// DOM lives here; engine.js knows nothing about any of it.
const VERSION = '5.1';

const cv = document.getElementById('map');
const ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);

// A custom property comes back as its raw token, and light-dark(...) means
// nothing to a canvas: assigning one is silently ignored, so every stroke
// quietly inherits the colour before it and the whole map comes out one hue.
// Resolve through a probe element instead, and read back a real rgb().
const probe = document.createElement('span');
probe.style.cssText = 'display:none';
document.body.appendChild(probe);
let cmap = {};
function css(n) {
  if (cmap[n]) return cmap[n];
  probe.style.color = 'var(' + n + ')';
  return (cmap[n] = getComputedStyle(probe).color);
}
const dark = () => css('--bg') === css('--ink') ? false :
  (parseInt(css('--bg').slice(4)) < 128);

// ---------------------------------------------------------------- camera --
// The ground is tilted away from the reader and turned about the vertical, so
// the map has a third axis, and the third axis is the price: a bus where a
// megawatt costs more stands taller. That is the whole reason the view is not
// flat. An isometric picture of invented hills stood here once and went,
// because nothing in it moved when the reader did anything. A height that is
// a number moves whenever the number does.
//
// `toScr(x, y, z)` takes kilometres east and north and a height already in
// pixels, and hands back a screen point. Everything downstream, the lines,
// the hit testing, every label hanging off a bus, goes on working in screen
// coordinates and never has to know which way the ground is lying.
// Yaw starts at nothing, and that is deliberate twice over. The two-bus
// network is drawn straight across because on two buses there is nothing a
// direction could mean, and a yaw would put the diagonal straight back; and
// South Carolina is a real shape, which a turned camera would quietly
// misreport. Turn it by hand and both of those become the reader's choice.
let YAW = 0, TILT = 0.85;
let cY = 1, sY = 0, KY = 1, KZ = 0;
function setView(yaw, tilt) {
  YAW = yaw; TILT = Math.max(0, Math.min(1.15, tilt));
  cY = Math.cos(YAW); sY = Math.sin(YAW);
  KY = Math.cos(TILT);              // how far north is squashed toward the horizon
  KZ = Math.sin(TILT);              // how much of a height shows at all
}
setView(YAW, TILT);
// cam.oy pushes the whole picture down the canvas. Everything here stands up
// out of the ground, and the headroom has to come from somewhere.
const cam = { x: 0, y: 0, s: 3, w: 0, h: 0, oy: 0 };
function toScr(wx, wy, z) {
  const dx = (wx - cam.x) * cam.s, dy = (wy - cam.y) * cam.s;
  return [dx * cY + dy * sY + cam.w / 2,
    cam.h / 2 + cam.oy - (-dx * sY + dy * cY) * KY - (z || 0) * KZ];
}
function toWorld(sx, sy) {
  const u = sx - cam.w / 2, v = (cam.h / 2 + cam.oy - sy) / Math.max(KY, 1e-4);
  return [cam.x + (u * cY - v * sY) / cam.s, cam.y + (u * sY + v * cY) / cam.s];
}
// A drag is a screen delta, so it needs the same inverse without the origin.
function panBy(ddx, ddy) {
  const u = ddx, v = -ddy / Math.max(KY, 1e-4);
  return [(u * cY - v * sY) / cam.s, (u * sY + v * cY) / cam.s];
}
// Frame a window about 70 km across on whatever is congested, so a reader who
// cannot find a 3 km line has a button rather than a hunt.
function showLine(k) {
  const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
  cam.x = (a.x + b.x) / 2; cam.y = (a.y + b.y) / 2;
  cam.s = Math.max(1, Math.min(60, cam.w / 70));
  touched = true;
  draw();
}
function fit() {
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (const t of SITE) {
    const u = t.x * cY + t.y * sY, v = -t.x * sY + t.y * cY;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u);
    v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  // Everything on this map stands up out of the ground: a substation, a power
  // station, a town, and above all the price column. Reserve the headroom
  // before fitting, or the dearest price on the network is cropped off the
  // top of the canvas, which is the one price the reader came for.
  const W = Math.max(u1 - u0, 1), H = Math.max((v1 - v0) * KY, TOY ? 1 : 12);
  let m = TOY ? 70 : 26, head = 90, foot = TOY ? 80 : 26;
  // Fit, measure, fit again. A bus is not a dot any more: a power station and
  // a town hang off it sideways with a caption each, and a price column
  // stands above it, and how much room all that needs depends on the scale
  // the fit is trying to work out. Two passes settle it; three is free.
  for (let it = 0; it < 3; it++) {
    cam.s = Math.max(0.05, Math.min((cam.w - 2 * m) / W, (cam.h - head - foot) / H));
    PU = propUnit();
    // Before the step that puts power stations and towns on the map there is
    // nothing hanging off a bus, so nothing needs the room kept for it.
    const reach = shv('sym') ? Math.max(PU * 7.2, 46 + PU * 2.6) : PU * 2.2;
    m = Math.max(TOY ? 56 : 26, Math.min(cam.w * 0.32, TOY ? reach : PU * 2.4));
    // Only reserve the sky when something is going to stand up in it. Before
    // the lesson has reached prices there are no columns, and a third of the
    // canvas held empty for them leaves the diagram sitting on the floor.
    head = shv('price') ? Math.min(cam.h * 0.36, colH * PU * KZ + 42) : 46;
    foot = Math.min(cam.h * 0.3, TOY ? PU * 2.8 + 38 : 30);
  }
  const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  cam.x = uc * cY - vc * sY; cam.y = uc * sY + vc * cY;
  // The headroom is for the tallest column, and the tallest column stands on
  // whichever substation it stands on, not on the topmost one. When the width
  // is what bound the scale there is vertical slack, and holding the reserve
  // anyway leaves a third of the canvas empty above the diagram. So centre
  // the band of substations, and only push it off centre when the reserve
  // would otherwise be eaten.
  const band = (v1 - v0) * KY * cam.s;
  const lo = head + band / 2, hi = cam.h - foot - band / 2;
  cam.oy = (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, cam.h / 2))) - cam.h / 2;
}
let touched = false;              // has the reader moved the view by hand?
function resize() {
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  cam.w = r.width; cam.h = r.height;
}

// ------------------------------------------------------------- structure --
// Three networks go through this page: a three-bus triangle, a six-bus grid
// and the 500-bus case. SITE is one marker per substation, rebuilt whenever
// the network changes. On the real case 205 of its 208 carry less than a
// dollar of price difference between their own buses, so one colour per
// substation hides nothing; the three that do not say so on the hover card.
let NET = null, SITE = [], SITE_OF_BUS = [], TOY = false;
function setNet(net) {
  NET = net;
  TOY = !!net.toy;
  TG = net.real ? realTerrain() : toyTerrain(net);
  SITE = net.subs.map((s, i) => ({ i: i, n: s.n, x: s.x, y: s.y, bus: [], load: 0, gen: [], cap: 0 }));
  net.buses.forEach((b, i) => { SITE[b.sub].bus.push(i); SITE[b.sub].load += b.load; });
  net.gens.forEach((g, i) => { const t = SITE[net.buses[g.bus].sub]; t.gen.push(i); t.cap += g.pmax; });
  SITE_OF_BUS = net.buses.map(b => b.sub);
}

const FUEL = {
  nuclear: { c: '#7b5ea7', n: 'Nuclear' }, coal: { c: '#6b6256', n: 'Coal' },
  ng: { c: '#e08b2e', n: 'Gas' }, hydro: { c: '#2f8fd0', n: 'Hydro' },
  solar: { c: '#e8c33a', n: 'Solar' }, wind: { c: '#57b894', n: 'Wind' }
};
const FUEL_ORDER = ['hydro', 'solar', 'wind', 'nuclear', 'coal', 'ng'];

// ----------------------------------------------------------------- colour --
function mix(a, b, t) {
  return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
}
const C_CHEAP = [33, 102, 172], C_MID = [238, 238, 232], C_DEAR = [178, 24, 43];
const C_MID_D = [40, 58, 66];
function priceColor(v, lam, half) {
  const mid = dark() ? C_MID_D : C_MID;
  let t = half > 0 ? (v - lam) / half : 0;
  t = Math.max(-1, Math.min(1, t));
  return t < 0 ? mix(mid, C_CHEAP, -t) : mix(mid, C_DEAR, t);
}
function loadColor(l) {
  if (l >= 0.999) return css('--bad');
  if (l > 0.9) return css('--warn');
  if (l > 0.7) return css('--ok');
  return css('--mute');
}

// ----------------------------------------------------------------- solids --
// Everything that stands on this map is built out of boxes and cylinders in a
// little space of its own, one unit of which is PU pixels. Props are sized in
// pixels rather than in kilometres on purpose: a substation drawn to scale is
// a speck on a map of a state and fills the canvas on a map of two buses, and
// the reader has to recognise the same object in both.
let PU = 10;
function propUnit() {
  // Two buses and six buses are the same canvas with different amounts in
  // it, so a substation on the two-bus map can afford to be bigger.
  return TOY ? Math.max(9, Math.min(40, cam.s * (SITE.length <= 3 ? 3.3 : 2.6)))
    : Math.max(3.1, Math.min(18, cam.s * 1.15));
}
function rgbOf(c) {
  if (c.charAt(0) === '#') {
    const n = parseInt(c.slice(1), 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  const m = c.match(/[\d.]+/g);
  return [+m[0], +m[1], +m[2]];
}
let shc = {};
function shade(c, k) {
  const key = c + '|' + k.toFixed(3);
  if (shc[key]) return shc[key];
  const v = rgbOf(c);
  const f = x => Math.round(Math.max(0, Math.min(255, k > 1 ? x + (255 - x) * (k - 1) : x * k)));
  return (shc[key] = 'rgb(' + f(v[0]) + ',' + f(v[1]) + ',' + f(v[2]) + ')');
}
// Light a face by where it points on the screen, not by where it points in
// the world. Light it in the world and the sun swings round with the map as
// the reader turns it, and the side facing them goes black at ninety degrees.
function lit(nx, ny) {
  const u = nx * cY + ny * sY, v = (-nx * sY + ny * cY) * KY;
  const m = Math.hypot(u, v) || 1;
  return 0.70 + 0.34 * Math.max(0, (-0.45 * u - 0.89 * v) / m);
}
// Prop space to screen. `a` is where the prop stands, already a screen point.
function pxy(a, x, y, z) {
  const u = x * cY + y * sY, v = -x * sY + y * cY;
  return [a[0] + u * PU, a[1] - v * PU * KY - z * PU * KZ];
}
function poly(pts, c) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[0][0], pts[0][1]);
  }
  ctx.closePath(); ctx.fillStyle = c; ctx.fill();
}
function pad3(a, x, y, w, d, c, z) {
  z = z || 0;
  poly([pxy(a, x, y, z), pxy(a, x + w, y, z), pxy(a, x + w, y + d, z), pxy(a, x, y + d, z)], c);
}
// Only the two sides turned toward the camera are drawn, which is the whole
// trick: three quads a box, and which two depends on where the reader has
// turned the map to.
function box3(a, x, y, w, d, h, c, z) {
  z = z || 0;
  const fy = cY > 0 ? y : y + d, ny = cY > 0 ? -1 : 1;
  const fx = sY > 0 ? x + w : x, nx = sY > 0 ? 1 : -1;
  poly([pxy(a, x, fy, z), pxy(a, x + w, fy, z), pxy(a, x + w, fy, z + h), pxy(a, x, fy, z + h)],
    shade(c, lit(0, ny)));
  poly([pxy(a, fx, y, z), pxy(a, fx, y + d, z), pxy(a, fx, y + d, z + h), pxy(a, fx, y, z + h)],
    shade(c, lit(nx, 0)));
  poly([pxy(a, x, y, z + h), pxy(a, x + w, y, z + h), pxy(a, x + w, y + d, z + h),
    pxy(a, x, y + d, z + h)], shade(c, 1.07));
}
// A cylinder, or a cooling tower when the top radius is given smaller.
function cyl3(a, x, y, r, h, c, z, r1) {
  z = z || 0; if (r1 === undefined) r1 = r;
  const b = pxy(a, x, y, z), t = pxy(a, x, y, z + h);
  const rb = r * PU, rt = r1 * PU;
  ctx.beginPath();
  ctx.ellipse(b[0], b[1], rb, rb * KY, 0, 0, Math.PI);
  ctx.lineTo(t[0] - rt, t[1]); ctx.lineTo(t[0] + rt, t[1]);
  ctx.closePath(); ctx.fillStyle = shade(c, 0.84); ctx.fill();
  ctx.beginPath(); ctx.ellipse(t[0], t[1], rt, rt * KY, 0, 0, 7);
  ctx.fillStyle = shade(c, 1.08); ctx.fill();
  return t;
}
function post3(a, x, y, z0, z1, c, w) {
  const p = pxy(a, x, y, z0), q = pxy(a, x, y, z1);
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
  ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke();
}
function bar3(a, x0, y0, z0, x1, y1, z1, c, w) {
  const p = pxy(a, x0, y0, z0), q = pxy(a, x1, y1, z1);
  ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
  ctx.lineWidth = w; ctx.strokeStyle = c; ctx.stroke();
}
function shadow3(a, r) {
  ctx.beginPath(); ctx.ellipse(a[0], a[1], r * PU, r * PU * KY, 0, 0, 7);
  ctx.fillStyle = dark() ? 'rgba(0,0,0,.26)' : 'rgba(60,66,52,.11)'; ctx.fill();
}

// The materials. Two sets, because a diorama lit for a white page is a grey
// smear on a black one.
function materials() {
  return dark()
    ? { pad: '#39434a', gear: '#6d797d', steel: '#8e9a9d', wall: '#4b555a',
      roof: '#3c3330', conc: '#596360', glass: '#2f505b', dirt: '#453d33',
      water: '#17455f', panel: '#1b324c', white: '#bcc5c3', coal: '#23231f',
      win: '#f0cf7a', energy: '#5d6f78' }
    : { pad: '#c4c2b5', gear: '#a4acac', steel: '#7f8c90', wall: '#ddd6c4',
      roof: '#8d5f4c', conc: '#cbc6b7', glass: '#93bcc9', dirt: '#b9aa8d',
      water: '#5aaac6', panel: '#2b4a74', white: '#dfe2dd', coal: '#3a3a38',
      win: '#f6dc86', energy: '#93a3ab' };
}
let M = materials();

// ------------------------------------------------------------ substations --
// A substation, drawn as one. The marker used to be a circle, and a circle is
// a bus: it says a wire ends here and not one thing more. What actually
// stands at the end of those wires is a graded pad with two transformers on
// it, a busbar up on a gantry and the structures the conductors land on, so
// that is what is drawn now. GANT is where the conductors land, and the hit
// test for a line has to look at the same height or the reader clicks air.
const GANT = 1.3;
function yard3(a, r, c, full) {
  const u = r / 1.15;
  pad3(a, -r, -r, 2 * r, 2 * r, c);
  if (!full) return u;
  box3(a, -0.80 * u, -0.56 * u, 0.44 * u, 0.48 * u, 0.40 * u, M.gear);
  box3(a, -0.80 * u, 0.08 * u, 0.44 * u, 0.48 * u, 0.40 * u, M.gear);
  post3(a, -0.58 * u, -0.32 * u, 0.40 * u, 0.92 * u, M.steel, 1.2);
  post3(a, -0.58 * u, 0.32 * u, 0.40 * u, 0.92 * u, M.steel, 1.2);
  post3(a, 0.66 * u, -0.88 * u, 0, GANT * u, M.steel, 1.5);
  post3(a, 0.66 * u, 0.88 * u, 0, GANT * u, M.steel, 1.5);
  bar3(a, 0.66 * u, -0.95 * u, GANT * u, 0.66 * u, 0.95 * u, GANT * u, M.steel, 1.5);
  bar3(a, -0.58 * u, -0.32 * u, 0.92 * u, 0.66 * u, -0.55 * u, GANT * u * 0.9, M.steel, 0.9);
  bar3(a, -0.58 * u, 0.32 * u, 0.92 * u, 0.66 * u, 0.55 * u, GANT * u * 0.9, M.steel, 0.9);
  return u;
}

// --------------------------------------------------------- the price column --
// The third axis is the price, and that is the only reason the ground is
// tilted at all. The column standing on each pad is as tall as a megawatt
// costs there, and it is cut in two at the price that would hold if no line
// were ever full: everything up to there is what the energy itself costs, and
// everything above it is what the grid getting in the way adds on top. Where a
// bus is cheaper than that, congestion is paying the reader back, and the
// column stops short with the level it did not reach drawn above it.
let colMax = 1, colH = 7.2;
const colZ = v => Math.max(0, v) / colMax * colH;
const COLW = 0.16;
function ghost3(a, w, z0, z1, c) {
  ctx.save(); ctx.setLineDash([3, 3]); ctx.lineWidth = 1.1; ctx.strokeStyle = c;
  const cs = [[-w, -w], [w, -w], [w, w], [-w, w]];
  for (const q of cs) {
    const p0 = pxy(a, q[0], q[1], z0), p1 = pxy(a, q[0], q[1], z1);
    ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.lineTo(p1[0], p1[1]); ctx.stroke();
  }
  ctx.beginPath();
  cs.forEach((q, i) => {
    const p = pxy(a, q[0], q[1], z1);
    if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
  });
  ctx.closePath(); ctx.stroke(); ctx.restore();
}
function column3(a, p, e, w) {
  const zp = colZ(p), ze = colZ(e === undefined ? p : e);
  box3(a, -w, -w, 2 * w, 2 * w, Math.max(Math.min(zp, ze), 0.04), M.energy);
  if (zp > ze + 0.015) box3(a, -w, -w, 2 * w, 2 * w, zp - ze, 'rgb(178,24,43)', ze);
  else if (ze > zp + 0.015) ghost3(a, w, zp, ze, 'rgb(33,102,172)');
  // A cap on the top. The column is a measurement and the eye has to be able
  // to see exactly where it stops, which a shaded box face does not give it.
  const t = pxy(a, 0, 0, zp);
  ctx.beginPath(); ctx.ellipse(t[0], t[1], w * PU * 1.7, w * PU * 1.7 * KY, 0, 0, 7);
  ctx.fillStyle = css('--bg'); ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = zp > ze + 0.015 ? 'rgb(178,24,43)'
    : ze > zp + 0.015 ? 'rgb(33,102,172)' : M.energy;
  ctx.stroke();
  return zp;
}

// -------------------------------------------------------------- the props --
// What a power station looks like, by what it burns. These are the same six
// kinds the fuel colours name, drawn instead of lettered, because the lesson
// keeps saying "the coal plant" and "the gas plant" and the reader should be
// able to see which is which without reading the caption first.
function turbine3(a, x, y, h, k) {
  const b = pxy(a, x, y, 0), t = pxy(a, x, y, h);
  poly([[b[0] - 0.09 * PU, b[1]], [b[0] + 0.09 * PU, b[1]],
    [t[0] + 0.04 * PU, t[1]], [t[0] - 0.04 * PU, t[1]]], shade(M.white, 0.82));
  const R = h * PU * KZ * 0.52;
  ctx.lineWidth = Math.max(1.2, PU * 0.11);
  ctx.strokeStyle = shade(M.white, 0.7); ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const g = 0.7 + k * 0.8 + i * 2.0944;
    ctx.beginPath(); ctx.moveTo(t[0], t[1]);
    ctx.lineTo(t[0] + Math.cos(g) * R * 0.62, t[1] + Math.sin(g) * R); ctx.stroke();
  }
  ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.arc(t[0], t[1], Math.max(1.1, PU * 0.09), 0, 7);
  ctx.fillStyle = shade(M.white, 0.72); ctx.fill();
}
function panels3(a, x0, y0, rows, len) {
  for (let r = 0; r < rows; r++) {
    const y = y0 + r * 0.5;
    poly([pxy(a, x0, y + 0.3, 0.05), pxy(a, x0 + len, y + 0.3, 0.05),
      pxy(a, x0 + len, y, 0.4), pxy(a, x0, y, 0.4)], M.panel);
    ctx.strokeStyle = shade(M.panel, 1.5); ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let c = 0; c <= len / 0.34; c++) {
      const p = pxy(a, x0 + c * 0.34, y + 0.3, 0.05), q = pxy(a, x0 + c * 0.34, y, 0.4);
      ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    }
    ctx.stroke();
  }
}
function plant3(a, fuel) {
  if (fuel === 'wind') {
    const sp = [[-1.25, -0.5], [-0.15, -1.0], [0.6, 0.15], [-0.7, 0.85]];
    sp.map((q, k) => ({ q: q, k: k, v: -q[0] * sY + q[1] * cY }))
      .sort((p, q) => q.v - p.v)
      .forEach(o => turbine3(a, o.q[0], o.q[1], 1.9, o.k));
    return;
  }
  if (fuel === 'solar') { panels3(a, -1.3, -0.9, 4, 1.9); return; }
  if (fuel === 'hydro') {
    pad3(a, -2.1, -1.2, 1.5, 2.4, M.water);
    box3(a, -0.64, -1.2, 0.5, 2.4, 0.95, M.conc);
    box3(a, -0.05, -0.55, 0.75, 1.1, 0.45, M.wall);
    return;
  }
  if (fuel === 'nuclear') {
    cyl3(a, 0.78, 0.04, 0.62, 1.55, M.conc, 0, 0.44);
    cyl3(a, -0.55, -0.05, 0.46, 0.6, M.conc);
    const t = pxy(a, -0.55, -0.05, 0.6);
    ctx.beginPath();
    ctx.ellipse(t[0], t[1], 0.46 * PU, 0.46 * PU * (KY + KZ) / 2, 0, Math.PI, 0);
    ctx.fillStyle = shade(M.conc, 1.05); ctx.fill();
    box3(a, -1.75, -0.5, 0.75, 1.0, 0.45, M.wall);
    return;
  }
  if (fuel === 'ng') {                                  // a hall and one stack
    box3(a, -0.95, -0.55, 1.35, 1.1, 0.6, M.wall);
    box3(a, -1.65, -0.35, 0.55, 0.7, 0.34, M.gear);
    cyl3(a, 0.72, -0.2, 0.14, 1.85, M.conc);
    cyl3(a, 0.72, 0.26, 0.14, 1.5, M.conc);
    return;
  }
  box3(a, -1.0, -0.6, 1.5, 1.2, 0.72, M.wall);          // coal: a shed, two
  cyl3(a, 0.78, -0.25, 0.17, 2.25, M.conc);             // stacks and a pile
  cyl3(a, 0.78, 0.3, 0.17, 1.9, M.conc);
  box3(a, -1.95, -0.5, 0.7, 1.0, 0.32, M.coal);
}

// A place that uses power. The number of buildings rises with the demand,
// which makes it the one thing on this map sized by a figure rather than
// fixed, and it is deliberately rough: it says "a town is here", not "this
// town is one and a half times that one".
const TOWN = [
  [-0.35, -0.3, 0.62, 0.62, 1.25], [0.62, -0.15, 0.5, 0.5, 0.9],
  [-1.3, -0.95, 0.46, 0.46, 0.32], [-0.3, -1.25, 0.46, 0.46, 0.32],
  [0.66, -1.05, 0.5, 0.46, 0.44], [-1.4, 0.15, 0.46, 0.46, 0.32],
  [-1.25, 1.0, 0.46, 0.46, 0.32], [-0.25, 0.85, 0.5, 0.46, 0.38],
  [0.8, 0.95, 0.46, 0.46, 0.32], [0.05, 1.7, 0.46, 0.46, 0.3],
  [1.5, 0.1, 0.46, 0.46, 0.34], [-2.0, 0.6, 0.46, 0.46, 0.3]
];
function house3(a, x, y, w, d, h, c) {
  box3(a, x, y, w, d, h, c);
  const m = y + d / 2, rz = h + Math.min(w, d) * 0.45;
  const near = cY > 0 ? y : y + d, far = cY > 0 ? y + d : y;
  poly([pxy(a, x, far, h), pxy(a, x + w, far, h), pxy(a, x + w, m, rz), pxy(a, x, m, rz)],
    shade(M.roof, 0.7));
  const fx = sY > 0 ? x + w : x;
  poly([pxy(a, fx, y, h), pxy(a, fx, y + d, h), pxy(a, fx, m, rz)], shade(c, lit(sY > 0 ? 1 : -1, 0)));
  poly([pxy(a, x, near, h), pxy(a, x + w, near, h), pxy(a, x + w, m, rz), pxy(a, x, m, rz)],
    shade(M.roof, 1.0));
}
function town3(a, mw, scale) {
  const n = Math.max(3, Math.min(TOWN.length, Math.round(2.5 + Math.sqrt(mw) * 0.85)));
  TOWN.slice(0, n).map((b, k) => ({ b: b, k: k, v: -b[0] * sY + b[1] * cY }))
    .sort((p, q) => q.v - p.v)
    .forEach(o => {
      const b = o.b, x = b[0] * scale, y = b[1] * scale;
      const w = b[2] * scale, d = b[3] * scale, h = b[4] * scale;
      if (b[4] > 0.7) {                                  // a tower downtown
        box3(a, x, y, w, d, h, o.k % 2 ? M.glass : M.wall);
        const fy = cY > 0 ? y : y + d;
        ctx.fillStyle = M.win;
        for (let f = 0; f < Math.round(h * 4); f++) {
          for (let c = 0; c < 3; c++) {
            if ((o.k * 7 + f * 3 + c) % 3 === 0) continue;
            const ax = x + w * (c + 0.22) / 3, bx = x + w * (c + 0.78) / 3;
            const z0 = h * (f + 0.28) / Math.round(h * 4), z1 = h * (f + 0.68) / Math.round(h * 4);
            poly([pxy(a, ax, fy, z0), pxy(a, bx, fy, z0), pxy(a, bx, fy, z1), pxy(a, ax, fy, z1)], M.win);
          }
        }
      } else house3(a, x, y, w, d, h, o.k % 3 ? M.wall : shade(M.wall, 0.92));
    });
}

// ------------------------------------------------------------------ state --
let S = null, sel = null, hov = null, cur = 0;
let half = 1;                      // half-range of the price colour scale
let seenSites = new Set(), seenBr = new Set(), seenLoad = { lo: false, hi: false };
let seenRen = false, everBound = false;
let userRate = {}, userOut = [];
let probed = false, quizPick = null;

// The probe. A locational price is defined as what it costs the system to
// serve one more megawatt at one bus, and until now the page only asserted
// that. PR holds a second solve of the same case with exactly that one extra
// megawatt, kept beside the base solve so the panel can show a before and an
// after: the change in the cost of running the fleet is the price, to the
// penny, and the reader watches the two numbers land on each other.
// It is cleared by anything that changes the case, because a stale after is
// worse than none.
let PR = null;
function probeAt(bus) {
  const d = {}; d[bus] = 1;
  PR = {
    bus: bus,
    S2: newSim({
      load: S.load, ren: S.ren, net: NET, dload: d,
      out: userOut.slice(), rate: Object.assign({}, userRate)
    })
  };
  probed = true;
}
// Which bus a probe should land on. A toy names its buses; on the real case
// the reader picks a substation, and a substation is several buses, so take
// the one carrying the load, or its first.
function probeBusOf(siteIdx) {
  const t = SITE[siteIdx];
  let best = t.bus[0], bl = -1;
  for (const b of t.bus) if (NET.buses[b].load > bl) { bl = NET.buses[b].load; best = b; }
  return best;
}

function rebuild(cfg) {
  const c = Object.assign({ load: 1, ren: 1, net: NET_SC }, cfg || {});
  c.out = userOut.slice();
  c.rate = Object.assign({}, userRate);
  if (c.net !== NET) setNet(c.net);
  PR = null;
  S = newSim(c);
  after();
}
function resolve() {                // same topology, cheap: reuse the factors
  S.cap = new Float64Array(NET.gens.length);
  for (let i = 0; i < NET.gens.length; i++) {
    const g = NET.gens[i], w = g.fuel === 'hydro' || g.fuel === 'solar' || g.fuel === 'wind';
    S.cap[i] = w ? g.pmax * S.ren : g.pmax;
  }
  PR = null;
  solve(S);
  after();
}
let pmid = 0;
function after() {
  half = TOY ? 0.01 : 1;
  pmid = S.lambda;
  if (!S.infeasible && S.lmp) {
    if (TOY) pmid = (Math.max(...S.lmp) + Math.min(...S.lmp)) / 2;
    for (const v of S.lmp) half = Math.max(half, Math.abs(v - pmid));
  }
  if (S.binding && S.binding.length) everBound = true;
  SITE.forEach(s => {
    if (S.infeasible || !S.lmp) { s.p = 0; return; }
    let t = 0; for (const b of s.bus) t += S.lmp[b];
    s.p = t / s.bus.length;
  });
  // What a full-height column is worth. The scale is rebuilt per solve rather
  // than held fixed across the lesson, because a column that stays the same
  // height whatever the reader does would be a decoration: turn the demand up
  // and the dear end of the network has to visibly grow.
  colMax = 1;
  if (!S.infeasible && S.lmp) {
    for (const t of SITE) colMax = Math.max(colMax, t.p);
    colMax = Math.max(colMax, S.lamFree || 0);
  }
  colH = TOY ? 7.2 : 11;
}

// ------------------------------------------------------------------- draw --
// ---------------------------------------------------------------- terrain --
// The ground under the diagram. For the real case it is the real ground:
// `terrain.js` is a 161 x 149 grid of upstate South Carolina at about 2 km a
// cell, built by `tools/mkterrain.py` from the same open elevation tiles Oahu
// uses, and laid out in the page's own kilometres so it needs no projecting
// here. For the small networks there is no real place to draw, so the ground
// is invented, and the rule it is invented by is in `toyTerrain`.
//
// EXAG is vertical exaggeration. South Carolina is 1.8 km of relief over 300
// km, about one part in 170, and at true scale that is not a landscape, it is
// a sheet of paper. Six times over-steepens it to roughly what a relief model
// on a table looks like, which is what a reader expects a map to look like.
const EXAG = 6;
// The light gets its own, much larger exaggeration, and that is not a cheat:
// it is what every shaded relief map does. The Piedmont rises 50 m across a
// 2 km cell, a slope of one in forty, and lit honestly a slope of one in
// forty is a flat green sheet. The geometry stays at EXAG so that nothing
// standing on the ground is thrown off its feet.
const SHADE_EXAG = 21;
let TG = null, TPX = null, TPY = null;

function blur(h, nx, ny) {
  // Shading reads the gradient, and a gradient taken cell by cell off a 2 km
  // DEM is as noisy as the landform it is measuring: the slopes come out
  // speckled. Blur the copy the light uses and leave the geometry alone.
  const b = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      let s = 0, n = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const q = j + dj; if (q < 0 || q >= ny) continue;
        for (let di = -1; di <= 1; di++) {
          const p = i + di; if (p < 0 || p >= nx) continue;
          s += h[q * nx + p]; n++;
        }
      }
      b[j * nx + i] = s / n;
    }
  }
  return b;
}
function field(nx, ny, x0, y0, dx, dy, h, soft) {
  let hi = 0;
  for (let i = 0; i < h.length; i++) if (h[i] > hi) hi = h[i];
  let hs = blur(h, nx, ny);
  // The real grid is a 2 km sample of a real landscape and its cell-to-cell
  // noise is as big as the Piedmont's actual relief, so the light needs a
  // second pass over it or the rolling country comes out scratched.
  for (let k = 1; k < (soft || 1); k++) hs = blur(hs, nx, ny);
  return { nx: nx, ny: ny, x0: x0, y0: y0, dx: dx, dy: dy, h: h, hs: hs, hi: hi };
}

let SCT = null;
function realTerrain() {
  if (SCT) return SCT;
  if (typeof TERRAIN === 'undefined') return null;
  const T = TERRAIN, bin = atob(T.d), n = T.nx * T.ny, h = new Float32Array(n);
  // One byte a cell: 0 is no data, otherwise metres / step + 1. Kilometres
  // here, because everything else on this map is in kilometres.
  for (let i = 0; i < n; i++) {
    const v = bin.charCodeAt(i);
    h[i] = v ? (v - 1) * T.step / 1000 : 0;
  }
  return (SCT = field(T.nx, T.ny, T.x0, T.y0, T.dx, T.dy, h, 2));
}

const hsh = (a, b) => {
  let t = (a * 374761393 + b * 668265263) | 0;
  t = Math.imul(t ^ t >>> 13, 1274126177);
  return ((t ^ t >>> 16) >>> 0) / 4294967296;
};
// Plain value noise makes rounded blobs, which is what a dune field looks
// like. Folding it about its middle puts a crease where it used to peak, and
// creases are what a reader recognises as a ridge line.
const ridged = v => { const r = 1 - Math.abs(2 * v - 1); return r * r; };
function vnoise(x, y, s) {
  const xi = Math.floor(x / s), yi = Math.floor(y / s);
  const fx = x / s - xi, fy = y / s - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hsh(xi, yi), b = hsh(xi + 1, yi);
  const c = hsh(xi, yi + 1), d = hsh(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

const TOYT = {};
function toyTerrain(net) {
  if (TOYT[net.name]) return TOYT[net.name];
  // A landscape for a network that is nowhere. It is invented, and it would
  // be scenery if it were arbitrary, so it is not: coal is mined where there
  // are hills, a wind farm stands on high ground because that is where the
  // wind is, and a city is on flat ground. The ground is built from what the
  // lesson already says is at each bus, so the two-bus line runs down off the
  // coalfield to the city the way such a line really would, and the reader
  // who asks why the coalfield is not simply next to the city can see it.
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const b of net.buses) {
    x0 = Math.min(x0, b.x); x1 = Math.max(x1, b.x);
    y0 = Math.min(y0, b.y); y1 = Math.max(y1, b.y);
  }
  // Padded well past anything the fit will show, because the reader can turn
  // the ground, and a turned rectangle leaves its corners in view.
  const px = Math.max(130, (x1 - x0) * 1.3), py = Math.max(130, (y1 - y0) * 1.7);
  x0 -= px; x1 += px; y0 -= py; y1 += py;
  // Fine enough that a cell is about 7 px on screen at the zoom these
  // networks are shown at. Only the window the canvas can see is ever drawn,
  // so the rest costs nothing but the one pass that builds it.
  const nx = 300, ny = 232;
  const dx = (x1 - x0) / (nx - 1), dy = (y1 - y0) / (ny - 1);
  const h = new Float32Array(nx * ny);
  const pull = [];
  for (const g of net.gens) {
    const b = net.buses[g.bus];
    pull.push({ x: b.x, y: b.y, r: g.fuel === 'wind' ? 30 : 40,
      a: g.fuel === 'wind' ? 0.66 : g.fuel === 'coal' ? 0.74
        : g.fuel === 'hydro' ? 0.42 : 0.1 });
  }
  for (const b of net.buses) if (b.load > 0.01) pull.push({ x: b.x, y: b.y, r: 48, a: -0.44 });
  const span = Math.max(x1 - x0, 1);
  for (let j = 0; j < ny; j++) {
    const y = y0 + j * dy;
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * dx;
      // A broad fall from the west, then four octaves of hills on it. The
      // octaves are short on purpose: the canvas only ever shows about 130 km
      // of this, and a landscape whose shortest feature is 80 km across shows
      // up inside that window as one smooth swell, which is not hill country,
      // it is a dune. Real ridges rise a few hundred metres over a few
      // kilometres, and that is the slope the light has to find.
      // The broad shape carries the story and the octaves are only texture,
      // so the octaves are kept small. Turn them up and the ground becomes
      // the subject of a page about prices.
      let v = 0.34 * (1 - (x - x0) / span) + 0.17 * vnoise(x, y, 44)
        + 0.11 * ridged(vnoise(x, y, 19)) + 0.065 * ridged(vnoise(x, y, 8.5))
        + 0.028 * ridged(vnoise(x, y, 3.8));
      for (const q of pull) {
        const d = Math.hypot(x - q.x, y - q.y) / q.r;
        if (d < 2.2) v += q.a * Math.exp(-d * d);
      }
      h[j * nx + i] = Math.max(0.03, v * 0.9);
    }
  }
  return (TOYT[net.name] = field(nx, ny, x0, y0, dx, dy, h));
}

// Ground height in kilometres at a world point, bilinear between the nodes.
function gz(x, y) {
  const T = TG;
  if (!T) return 0;
  const u = (x - T.x0) / T.dx, v = (y - T.y0) / T.dy;
  let i = Math.floor(u), j = Math.floor(v);
  if (i < 0) i = 0; if (j < 0) j = 0;
  if (i > T.nx - 2) i = T.nx - 2; if (j > T.ny - 2) j = T.ny - 2;
  const fu = Math.max(0, Math.min(1, u - i)), fv = Math.max(0, Math.min(1, v - j));
  const r0 = j * T.nx, r1 = r0 + T.nx;
  return (T.h[r0 + i] * (1 - fu) + T.h[r0 + i + 1] * fu) * (1 - fv)
    + (T.h[r1 + i] * (1 - fu) + T.h[r1 + i + 1] * fu) * fv;
}
// The same, in the pixel height `toScr` takes. Everything that stands on the
// ground goes through this, so nothing floats and nothing sinks.
const gpx = (x, y) => TG ? gz(x, y) * EXAG * cam.s : 0;
const gScr = (x, y, up) => toScr(x, y, gpx(x, y) + (up || 0));

// Hypsometric bands, the usual map convention: green on the bottom land,
// through tan, to a bare grey top. The lesson is not about the geology, so
// these are quiet; the shading carries most of the shape.
// Low chroma on purpose. The only saturated colours on this page mean a
// price, and a landscape that competes with them for the eye has taken the
// page over. Most of the shape comes from the light, not from these.
const BANDS_L = ['#c2c8b4', '#c4c7b0', '#c6c6ac', '#c6c2a7', '#c4bca2', '#c1b69e',
  '#bdb09a', '#bdb4a7', '#c3bdb5'];
const BANDS_D = ['#313a36', '#343c37', '#373e37', '#3a3f36', '#3c3e35', '#3c3b34',
  '#3b3835', '#424040', '#4d4a49'];
// Twenty-four thousand cells a frame, and the colour of each one was being
// looked up by building a string and calling toFixed on a float. That alone
// was most of the cost. Every colour the land can be is one of nine bands at
// one of twenty-four light levels, so there are two hundred and sixteen of
// them: work them out once and index them with two integers.
const TSHADES = 24;
let TLUT = null, TLUTOY = null;
function tlut() {
  let b = dark() ? BANDS_D : BANDS_L;
  // Real ground is information and is drawn at full strength. Invented ground
  // is scenery, so it is washed half way back into the page: on two buses the
  // whole canvas is terrain and perhaps a fiftieth of it is the diagram, and
  // hill country at full strength there is not a backdrop, it is the subject.
  if (TOY) b = b.map(c => mix(rgbOf(c), rgbOf(css('--land')), 0.55));
  const out = new Array(b.length * TSHADES);
  for (let i = 0; i < b.length; i++)
    for (let k = 0; k < TSHADES; k++)
      out[i * TSHADES + k] = shade(b[i], 0.54 + 0.56 * k / (TSHADES - 1));
  return out;
}
function terrain() {
  const T = TG;
  if (!T) return;
  if (!TLUT || TLUTOY !== TOY) { TLUT = tlut(); TLUTOY = TOY; }
  const nb = (dark() ? BANDS_D : BANDS_L).length;
  // the window of the grid that can reach the canvas
  const cs = [toWorld(0, 0), toWorld(cam.w, 0), toWorld(0, cam.h), toWorld(cam.w, cam.h)];
  let wx0 = 1e9, wx1 = -1e9, wy0 = 1e9, wy1 = -1e9;
  for (const p of cs) {
    wx0 = Math.min(wx0, p[0]); wx1 = Math.max(wx1, p[0]);
    wy0 = Math.min(wy0, p[1]); wy1 = Math.max(wy1, p[1]);
  }
  // A hill is drawn above its own ground, so a row off the bottom of the
  // window can still reach into it. Reach back by the tallest thing there is.
  const back = T.hi * EXAG * KZ / Math.max(KY, 0.2);
  const i0 = Math.max(0, Math.floor((wx0 - T.x0) / T.dx) - 1);
  const i1 = Math.min(T.nx - 1, Math.ceil((wx1 - T.x0) / T.dx) + 1);
  const j0 = Math.max(0, Math.floor((wy0 - T.y0) / T.dy) - 1);
  const j1 = Math.min(T.ny - 1, Math.ceil((wy1 + back - T.y0) / T.dy) + 1);
  if (i0 >= i1 || j0 >= j1) return;
  if (!TPX || TPX.length !== T.nx * T.ny) {
    TPX = new Float32Array(T.nx * T.ny); TPY = new Float32Array(T.nx * T.ny);
  }
  const e = EXAG * cam.s, cx = cam.w / 2, cy = cam.h / 2 + cam.oy;
  for (let j = j0; j <= j1; j++) {
    const wy = (T.y0 + j * T.dy - cam.y) * cam.s, row = j * T.nx;
    for (let i = i0; i <= i1; i++) {
      const wx = (T.x0 + i * T.dx - cam.x) * cam.s;
      TPX[row + i] = wx * cY + wy * sY + cx;
      TPY[row + i] = cy - (-wx * sY + wy * cY) * KY - T.h[row + i] * e * KZ;
    }
  }
  // Back to front. With the camera looking from -v, far is large v, and on an
  // axis-aligned grid that is one end of each axis; which end depends on how
  // far the reader has turned the map.
  const jd = cY > 0 ? -1 : 1, id = sY > 0 ? 1 : -1;
  const ja = jd < 0 ? j1 - 1 : j0, jb = jd < 0 ? j0 : j1 - 1;
  const ia = id > 0 ? i0 : i1 - 1, ib = id > 0 ? i1 - 1 : i0;
  const gx2 = 2 * T.dx, gy2 = 2 * T.dy;
  // Neighbouring cells very often come out the same colour, and a fill is far
  // dearer than another four lineTo calls. Collect a run of them into one
  // path and fill it once: it is the same picture at half the cost. Order is
  // safe, because cells of one colour cannot hide each other.
  let run = null;
  const flush = () => { if (run === null) return; ctx.fillStyle = run; ctx.fill(); run = null; };
  for (let j = ja; jd < 0 ? j >= jb : j <= jb; j += jd) {
    flush();
    const r0 = j * T.nx, r1 = r0 + T.nx;
    const jm = Math.max(0, j - 1) * T.nx, jp = Math.min(T.ny - 1, j + 1) * T.nx;
    for (let i = ia; id > 0 ? i <= ib : i >= ib; i += id) {
      const ax = TPX[r0 + i], ay = TPY[r0 + i];
      const bx = TPX[r0 + i + 1], by = TPY[r0 + i + 1];
      const dx2 = TPX[r1 + i + 1], dy2 = TPY[r1 + i + 1];
      const ex = TPX[r1 + i], ey = TPY[r1 + i];
      if (Math.max(ax, bx, dx2, ex) < -4 || Math.min(ax, bx, dx2, ex) > cam.w + 4) continue;
      if (Math.max(ay, by, dy2, ey) < -4 || Math.min(ay, by, dy2, ey) > cam.h + 4) continue;
      const im = Math.max(0, i - 1), ip = Math.min(T.nx - 1, i + 1);
      const sx = (T.hs[r0 + ip] - T.hs[r0 + im]) / gx2 * SHADE_EXAG;
      const sy = (T.hs[jp + i] - T.hs[jm + i]) / gy2 * SHADE_EXAG;
      // Lambert against a sun in the northwest, about 45 degrees up. The
      // light stays in the world, not on the screen, because a landscape whose
      // sun swings round with the reader stops reading as a landscape.
      const nn = Math.sqrt(sx * sx + sy * sy + 1);
      let k = ((0.45 * sx - 0.52 * sy + 0.72) / nn) * (TSHADES - 1) | 0;
      if (k < 0) k = 0; else if (k > TSHADES - 1) k = TSHADES - 1;
      let bi = (T.h[r0 + i] / (T.hi || 1)) * nb | 0;
      if (bi > nb - 1) bi = nb - 1; else if (bi < 0) bi = 0;
      const col = TLUT[bi * TSHADES + k];
      if (col !== run) { flush(); ctx.beginPath(); run = col; }
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(dx2, dy2); ctx.lineTo(ex, ey);
      ctx.closePath();
    }
  }
  flush();
}

// ------------------------------------------------------------- the scene --
// How wide a substation's pad is, in prop units. On a toy they are all the
// same, because there are two of them and they are both the subject; on the
// real case the pad says how much happens there, the way the old disc did.
function yr(s) {
  return TOY ? 1.15 : Math.max(0.7, Math.min(1.8, 0.75 + Math.sqrt(s.load + s.cap * 0.35) * 0.1));
}
// Where a conductor lands: the top of that substation's gantry, in the pixel
// height that `toScr` takes. The hit test calls this too, because a line the
// reader can see at one height and click at another is a line that does not
// work.
const gantPx = s => GANT * (yr(s) / 1.15) * PU;
function brEnds(k) {
  const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
  return [gScr(a.x, a.y, gantPx(SITE[a.sub])), gScr(b.x, b.y, gantPx(SITE[b.sub]))];
}
// Where the power station and the town belonging to each bus stand. On a toy
// they go in the widest angular gap between the conductors leaving that bus
// and the name above it, so a station never sits on a wire; on the real case
// there are two hundred of them and no room to be clever, so they take a
// fixed place beside the yard and turn with it.
let PLAN = [];
function placeProps() {
  PLAN = SITE.map(t => ({ gen: [], load: null }));
  if (S.infeasible) return;
  const R = Math.max(46, PU * 3.6);
  for (const t of SITE) {
    const e = PLAN[t.i], p = gScr(t.x, t.y);
    const want = t.gen.length + (t.load > 0.01 ? 1 : 0);
    if (!want) continue;
    let dirs = [];
    if (TOY) {
      const taken = [-Math.PI / 2];                   // the name sits above
      for (let k = 0; k < NET.br.length; k++) {
        if (S.F.live.indexOf(k) < 0) continue;
        const o = t.bus.indexOf(NET.br[k][0]) >= 0 ? NET.br[k][1]
          : t.bus.indexOf(NET.br[k][1]) >= 0 ? NET.br[k][0] : -1;
        if (o < 0) continue;
        const q = gScr(NET.buses[o].x, NET.buses[o].y);
        taken.push(Math.atan2(q[1] - p[1], q[0] - p[0]));
      }
      taken.sort((x, y) => x - y);
      const gaps = taken.map((x, j) => {
        const y = j + 1 < taken.length ? taken[j + 1] : taken[0] + 2 * Math.PI;
        return { mid: (x + y) / 2, w: y - x };
      }).sort((x, y) => y.w - x.w);
      // A bus with both a station and demand needs two directions that are
      // each clear, not the widest and then whatever is left: taken in turn,
      // the city's demand landed in the wedge between its line and its name.
      if (gaps[0].w / (want + 1) >= 0.7) {
        const a0 = gaps[0].mid - gaps[0].w / 2;
        for (let j = 1; j <= want; j++) dirs.push(a0 + gaps[0].w * j / (want + 1));
      } else {
        for (let j = 0; j < want; j++) dirs.push(gaps[Math.min(j, gaps.length - 1)].mid);
      }
      dirs = dirs.map(a => [p[0] + Math.cos(a) * R, p[1] + Math.sin(a) * R, Math.cos(a), Math.sin(a)]);
    } else {
      const sp = [[-3.0, 1.7], [3.0, -1.7]];
      dirs = sp.map(q => {
        const c = pxy(p, q[0], q[1], 0), L = Math.hypot(c[0] - p[0], c[1] - p[1]) || 1;
        return [c[0], c[1], (c[0] - p[0]) / L, (c[1] - p[1]) / L];
      });
    }
    let slot = 0;
    const next = () => dirs[Math.min(slot++, dirs.length - 1)];
    t.gen.forEach(g => {
      const d = next();
      e.gen.push({ g: g, cx: d[0], cy: d[1], ux: d[2], uy: d[3] });
    });
    if (t.load > 0.01) {
      const d = next(), mw = t.load * S.load;
      e.load = { cx: d[0], cy: d[1], ux: d[2], uy: d[3], mw: mw,
        scale: TOY ? Math.max(0.8, Math.min(1.5, 0.55 + Math.sqrt(mw) * 0.07)) : 0.75 };
    }
  }
}

// Everything that stands at one substation, drawn together so that the whole
// place can be sorted back to front as one object.
function site3(s, inf) {
  const a = gScr(s.x, s.y), r = yr(s), e = PLAN[s.i] || { gen: [], load: null };
  s.ty = a[1];
  // Zoomed in on the full line, two hundred substations are drawn and about
  // forty are on the canvas. Everything standing on one is a dozen polygons,
  // so skipping the ones nobody can see takes a drag from 22 ms a frame to 3.
  if (a[0] < -160 || a[0] > cam.w + 160 || a[1] < -260 || a[1] > cam.h + 200) return;
  const off = inf ? 0 : Math.abs(s.p - pmid) / half;
  const notable = TOY || off > 0.22 || s.gen.length > 0;
  const detail = TOY || PU > 5.5;
  ctx.globalAlpha = notable ? 1 : 0.8;
  shadow3(a, r * 1.05);
  let pc = M.pad;
  if (!inf && shv('price')) {
    pc = priceColor(s.p, pmid, half);
    if (TOY) pc = mix(rgbOf(M.pad), rgbOf(pc), 0.42);
  }
  const u = yard3(a, r, pc, detail);
  if (!notable) { ctx.globalAlpha = 1; }
  // Two hundred power stations the size of a postage stamp are two hundred
  // smudges. Until the reader has zoomed in far enough for one to read as a
  // power station, the fuel says itself in a ring round the pad instead.
  if (!inf && shv('sym') && !detail && s.gen.length) {
    ctx.lineWidth = 2; ctx.globalAlpha = 0.9;
    ctx.strokeStyle = FUEL[NET.gens[s.gen[0]].fuel].c;
    ctx.beginPath(); ctx.ellipse(a[0], a[1], r * PU * 1.5, r * PU * 1.5 * KY, 0, 0, 7);
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  if (!inf && shv('sym') && detail) {
    const gt = pxy(a, 0.66 * u, 0, GANT * u);
    for (const q of e.gen) {                           // the station, on a spur
      ctx.beginPath(); ctx.moveTo(gt[0], gt[1]);
      ctx.lineTo(q.cx, q.cy - PU * 0.9 * KZ);
      ctx.lineWidth = 1.4; ctx.strokeStyle = FUEL[NET.gens[q.g].fuel].c; ctx.stroke();
      shadow3([q.cx, q.cy], 1.1);
      plant3([q.cx, q.cy], NET.gens[q.g].fuel);
    }
    if (e.load) {                                      // the town the power goes to
      const L = e.load;
      ctx.beginPath(); ctx.moveTo(gt[0], gt[1]);
      ctx.lineTo(L.cx - L.ux * PU * 1.2, L.cy - L.uy * PU * 1.2);
      ctx.lineWidth = 1.6; ctx.strokeStyle = css('--ink'); ctx.globalAlpha = 0.65;
      ctx.stroke(); ctx.globalAlpha = 1;
      const hx = L.cx - L.ux * PU * 1.4, hy = L.cy - L.uy * PU * 1.4, h = Math.max(5, PU * 0.5);
      ctx.beginPath();                                 // an arrow leaving the bus
      ctx.moveTo(hx + L.ux * h, hy + L.uy * h);
      ctx.lineTo(hx - L.uy * h * 0.52, hy + L.ux * h * 0.52);
      ctx.lineTo(hx + L.uy * h * 0.52, hy - L.ux * h * 0.52);
      ctx.closePath(); ctx.fillStyle = css('--ink'); ctx.fill();
      shadow3([L.cx, L.cy], 1.4 * L.scale);
      town3([L.cx, L.cy], L.mw, L.scale);
    }
  }
  ctx.globalAlpha = 1;
  // the price, as a height
  s.ty = a[1] - GANT * u * PU * KZ;
  if (!inf && shv('price')) {
    // Two hundred columns at the same height is a thicket, and most of this
    // state does pay the same. Let the ones that do fade back, so the few
    // that do not are the thing the eye lands on.
    ctx.globalAlpha = TOY ? 1 : 0.58 + 0.42 * Math.min(1, off * 1.6);
    const zt = column3(a, s.p, S.lamFree, TOY ? COLW : COLW * 1.05);
    ctx.globalAlpha = 1;
    s.ty = Math.min(s.ty, a[1] - zt * PU * KZ);
    s.tz = zt;
  } else s.tz = 0;
  if (!TOY && !inf && off > 0.22) {                    // a price worth a look
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = s.p > pmid ? css('--dear') : css('--cheap');
    const q = [pxy(a, -r, -r, 0), pxy(a, r, -r, 0), pxy(a, r, r, 0), pxy(a, -r, r, 0)];
    ctx.beginPath();
    q.forEach((t, i) => i ? ctx.lineTo(t[0], t[1]) : ctx.moveTo(t[0], t[1]));
    ctx.closePath(); ctx.stroke();
  }
}

function draw() {
  PU = propUnit();
  ctx.clearRect(0, 0, cam.w, cam.h);
  ctx.fillStyle = css('--land'); ctx.fillRect(0, 0, cam.w, cam.h);
  const inf = !!S.infeasible;
  terrain();
  placeProps();

  // branches, strung between the two gantries
  for (const k of S.F.live) {
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    if (a.sub === b.sub) continue;                  // a transformer inside one yard
    const pq = brEnds(k), p = pq[0], q = pq[1];
    const l = inf ? 0 : loading(S, k);
    const bind = !inf && S.binding.indexOf(k) >= 0;
    const big = a.kv >= 300;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.lineWidth = TOY ? (bind ? 5 : 3) : (big ? 2.2 : 1) * (bind ? 2.4 : 1);
    ctx.strokeStyle = bind ? css('--bad') : shv('nums') ? loadColor(l) : css('--mute');
    // 295 lines at one weight is a hairball. The 345 kV backbone carries the
    // shape of the state; the 138 kV mesh is texture behind it, until one of
    // its lines starts to matter, and then loading brings it forward.
    ctx.globalAlpha = TOY ? 1 : bind ? 1 : (big ? 0.5 + 0.5 * l : 0.16 + 0.64 * l * l);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (bind) {                                     // a full line gets a halo
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
      ctx.lineWidth = 9; ctx.strokeStyle = css('--bad'); ctx.globalAlpha = 0.17;
      ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  // branches that are out
  for (let k = 0; k < NET.br.length; k++) {
    if (S.F.live.indexOf(k) >= 0) continue;
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    if (a.sub === b.sub) continue;
    const pq = brEnds(k), p = pq[0], q = pq[1];
    ctx.save(); ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.lineWidth = 1.4; ctx.strokeStyle = css('--mute'); ctx.globalAlpha = .5; ctx.stroke();
    ctx.restore();
  }

  // the substations, the far ones first, each with everything standing on it
  SITE.slice().sort((p, q) => (-q.x * sY + q.y * cY) - (-p.x * sY + p.y * cY))
    .forEach(s => site3(s, inf));

  if (PR && !TOY) {
    const t = SITE[SITE_OF_BUS[PR.bus]], p = gScr(t.x, t.y);
    ctx.beginPath(); ctx.ellipse(p[0], p[1], 13, 13 * KY, 0, 0, 7);
    ctx.lineWidth = 2.5; ctx.strokeStyle = css('--acc'); ctx.stroke();
  }

  // A full line is the point of the page, and this one is 3 km long on a 250 km
  // map. Mark it at a size that does not depend on the zoom.
  if (!inf && !TOY) for (const k of S.binding) {
    const pq = brEnds(k), p = pq[0], q = pq[1];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    ctx.beginPath(); ctx.arc(mx, my, 13, 0, 7);
    ctx.lineWidth = 3; ctx.strokeStyle = css('--bad'); ctx.stroke();
    ctx.beginPath(); ctx.arc(mx, my, 13, 0, 7);
    ctx.fillStyle = css('--bad'); ctx.globalAlpha = .13; ctx.fill(); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(mx - 4.5, my); ctx.lineTo(mx + 4.5, my);
    ctx.lineWidth = 3; ctx.stroke();
  }

  // names, only where asked for
  const show = [];
  if (hov && hov.t === 'site') show.push(hov.i);
  if (sel && sel.t === 'site' && show.indexOf(sel.i) < 0) show.push(sel.i);
  if (hov && hov.t === 'br') { show.push(SITE_OF_BUS[NET.br[hov.i][0]]); show.push(SITE_OF_BUS[NET.br[hov.i][1]]); }
  if (sel && sel.t === 'br') { show.push(SITE_OF_BUS[NET.br[sel.i][0]]); show.push(SITE_OF_BUS[NET.br[sel.i][1]]); }
  if (!inf) for (const k of S.binding) { show.push(SITE_OF_BUS[NET.br[k][0]]); show.push(SITE_OF_BUS[NET.br[k][1]]); }
  if (TOY) { toyLabels(inf); return; }
  ctx.font = '600 12px "Barlow Semi Condensed", sans-serif';
  ctx.textAlign = 'center';
  const placed = [];
  const lab = [...new Set(show)].map(i => ({ i: i, p: [gScr(SITE[i].x, SITE[i].y)[0], SITE[i].ty] }));
  lab.sort((a, b) => a.p[1] - b.p[1]);
  for (const L of lab) {
    const s = SITE[L.i];
    const txt = inf ? s.n : s.n + '  $' + s.p.toFixed(2);
    const w = ctx.measureText(txt).width;
    let y = L.p[1] - 13;
    // step this one clear of any label already down near the same spot
    for (let guard = 0; guard < 9; guard++) {
      const clash = placed.some(q => Math.abs(q.y - y) < 15 && Math.abs(q.x - L.p[0]) < (q.w + w) / 2 + 6);
      if (!clash) break;
      y -= 16;
    }
    placed.push({ x: L.p[0], y: y, w: w });
    ctx.fillStyle = css('--bg'); ctx.globalAlpha = .88;
    ctx.fillRect(L.p[0] - w / 2 - 4, y - 11, w + 8, 16);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = css('--line'); ctx.lineWidth = 1;
    ctx.strokeRect(L.p[0] - w / 2 - 4, y - 11, w + 8, 16);
    ctx.fillStyle = css('--ink'); ctx.fillText(txt, L.p[0], y + 1);
  }
  // the selected branch
  if (sel && sel.t === 'br') {
    const pq = brEnds(sel.i), p = pq[0], q = pq[1];
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.lineWidth = 3; ctx.strokeStyle = css('--acc'); ctx.stroke();
  }
}

// On three or six buses everything fits on the map: every line says what it is
// carrying and which way, every bus says what power costs there. That is the
// whole reason the lesson starts here instead of on 500 buses.
function toyLabels(inf) {
  let k;
  // A phone has no room for a sentence beside every symbol.
  const tight = cam.w < 560;
  ctx.textAlign = 'center';
  // Everything on a toy map is a label, and they collide. Keep what has been
  // placed and step the next one clear of it.
  const put = [];
  function boxAt(txt, x, y, font, ink, edge, bold) {
    ctx.font = font;
    const w = ctx.measureText(txt).width;
    // A label hangs off its symbol, so on a narrow map it can hang off the
    // canvas with it. Keep it on screen; near its symbol is near enough.
    x = Math.max(w / 2 + 7, Math.min(cam.w - w / 2 - 7, x));
    for (let g = 0; g < 10; g++) {
      if (!put.some(q => Math.abs(q.y - y) < 19 && Math.abs(q.x - x) < (q.w + w) / 2 + 5)) break;
      y += 19;
    }
    put.push({ x: x, y: y, w: w });
    ctx.fillStyle = css('--bg'); ctx.globalAlpha = .92;
    ctx.fillRect(x - w / 2 - 5, y - 9, w + 10, 18); ctx.globalAlpha = 1;
    if (edge) {
      ctx.strokeStyle = edge; ctx.lineWidth = bold ? 1.6 : 1;
      ctx.strokeRect(x - w / 2 - 5, y - 9, w + 10, 18);
    }
    ctx.fillStyle = ink; ctx.fillText(txt, x, y + 5);
    return y;
  }
  // A drawn shape is not a label, so boxAt knew nothing about it and wrote
  // over the city's own yard and over its arrow. Anything with a position on
  // the diagram claims its space here first, and the labels route around all
  // of it, not just around each other.
  function hold(x, y, w, h) {
    for (let v = -h / 2; v <= h / 2; v += 16) put.push({ x: x, y: y + v, w: w });
  }

  // Everything standing on the ground claims its space before a word is
  // written, the substations included: the price column is the tallest thing
  // on the map and a caption through the middle of it reads as nonsense.
  for (const t of SITE) {
    const p = gScr(t.x, t.y), e = PLAN[t.i] || { gen: [], load: null };
    hold(p[0], (p[1] + 30 + t.ty) / 2, 2.6 * PU, Math.max(20, p[1] - t.ty - 30));
    for (const q of e.gen) hold(q.cx, q.cy - PU * 0.8, 3.4 * PU, 2.6 * PU);
    if (e.load) hold(e.load.cx, e.load.cy - PU * 0.7 * e.load.scale,
      4.0 * PU * e.load.scale, 2.6 * PU * e.load.scale);
  }

  for (k = 0; k < NET.br.length; k++) {
    if (S.F.live.indexOf(k) < 0) continue;
    const pq = brEnds(k), p = pq[0], q = pq[1];
    const f = inf ? 0 : S.flow[k];
    const bind = !inf && S.binding.indexOf(k) >= 0;
    let mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    // nudge the label clear of the wire, on its perpendicular
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
    mx += -dy / L * 13; my += dx / L * 13;
    if (!shv('nums')) continue;                     // a wire, and nothing said about it
    // an arrowhead pointing the way the power is actually going
    const s2 = f >= 0 ? 1 : -1, ax = dx / L * s2, ay = dy / L * s2;
    const hx = (p[0] + q[0]) / 2, hy = (p[1] + q[1]) / 2;
    ctx.beginPath();
    ctx.moveTo(hx + ax * 8, hy + ay * 8);
    ctx.lineTo(hx - ax * 4 - ay * 5, hy - ay * 4 + ax * 5);
    ctx.lineTo(hx - ax * 4 + ay * 5, hy - ay * 4 - ax * 5);
    ctx.closePath();
    ctx.fillStyle = bind ? css('--bad') : css('--bg'); ctx.fill();
    ctx.lineWidth = 1.4; ctx.strokeStyle = bind ? css('--bad') : css('--mute'); ctx.stroke();
    boxAt(Math.abs(f).toFixed(0) + ' of ' + S.rate[k].toFixed(0) + ' MW', mx, my,
      (bind ? '700 ' : '600 ') + '13px "Barlow Semi Condensed", sans-serif',
      bind ? css('--bad') : css('--ink'), bind ? css('--bad') : css('--line'), bind);
    // While a probe is up, what matters is what moved. A full line that does
    // not move is the whole reason the price went where it went.
    if (PR && !PR.S2.infeasible) {
      const dv = Math.abs(PR.S2.flow[k]) - Math.abs(f);
      boxAt(Math.abs(dv) < 0.05 ? 'unchanged' : dMW(dv) + ' MW', mx, my + 19,
        '700 11px "Barlow Semi Condensed", sans-serif',
        Math.abs(dv) < 0.05 ? css('--mute') : css('--acc'),
        Math.abs(dv) < 0.05 ? css('--line') : css('--acc'), true);
    }
  }

  for (const t of SITE) {
    const p = gScr(t.x, t.y), e = PLAN[t.i] || { gen: [], load: null };
    boxAt(t.n, p[0], t.ty - 28, '700 15px "Barlow Semi Condensed", sans-serif', css('--ink'));
    if (inf) continue;
    // The price labels the top of its own column, because the column is the
    // price: put the figure anywhere else and the height is decoration.
    if (shv('price')) {
      boxAt('$' + t.p.toFixed(0), p[0], t.ty - 6,
        '700 16px "Barlow Semi Condensed", sans-serif', css('--ink'),
        Math.abs(t.p - S.lamFree) < 0.005 ? css('--line') : css('--dear'), true);
    }
    if (!shv('sym')) continue;

    for (const q of e.gen) {
      const G = NET.gens[q.g], c = FUEL[G.fuel].c;
      const mw = S.pg[q.g].toFixed(0), cap = S.cap[q.g].toFixed(0);
      const ask = '$' + (G.blk.length ? G.blk[0][1] : 0);
      const txt = shv('nums')
        ? (tight ? G.type + ' ' + mw + '/' + cap + ' MW'
          : G.type + ', ' + mw + ' of ' + cap + ' MW at ' + ask)
        : shv('ask')
          ? G.type + ', asks ' + ask
          : G.type;
      const ly = boxAt(txt, q.cx, q.cy + PU * 1.1 + 14,
        '600 12px "Barlow Semi Condensed", sans-serif', c);
      if (PR && !PR.S2.infeasible) {
        const dv = PR.S2.pg[q.g] - S.pg[q.g];
        if (Math.abs(dv) > 0.005)
          boxAt('output ' + dMW(dv) + ' MW', q.cx, ly + 19,
            '700 12px "Barlow Semi Condensed", sans-serif', css('--acc'), css('--acc'), true);
      }
    }
    if (e.load) {
      const L = e.load;
      boxAt(shv('nums') ? 'using ' + L.mw.toFixed(0) + ' MW'
        : shv('ask') ? 'needs ' + L.mw.toFixed(0) + ' MW' : 'demand',
        L.cx, L.cy + PU * 1.1 * L.scale + 14,
        '600 12px "Barlow Semi Condensed", sans-serif', css('--ink'));
    }
  }
  if (PR) {
    const t = SITE[SITE_OF_BUS[PR.bus]], p = gScr(t.x, t.y);
    boxAt('one more MW wanted here', p[0], p[1] + 22,
      '700 13px "Barlow Semi Condensed", sans-serif', css('--acc'), css('--acc'), true);
  }
}

// ------------------------------------------------------------ hit testing --
// A substation is no longer a disc on the ground: it is a pad with a column
// standing on it, and the column is the tallest and most obvious thing there,
// so pointing at one has to count as pointing at the substation. Measure to
// the whole upright, not to its foot.
function siteNear(sx, sy) {
  let best = null, bd = 16;
  for (const s of SITE) {
    const p = gScr(s.x, s.y);
    const top = s.ty === undefined ? p[1] : s.ty;
    const y = Math.max(top, Math.min(p[1], sy));
    const d = Math.hypot(p[0] - sx, y - sy);
    if (d < bd) { bd = d; best = s.i; }
  }
  return best === null ? null : { t: 'site', i: best, d: bd };
}
function brNear(sx, sy) {
  let best = null, bd = 7;
  for (const k of S.F.live) {
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    if (a.sub === b.sub) continue;
    const pq = brEnds(k), p = pq[0], q = pq[1];
    const dx = q[0] - p[0], dy = q[1] - p[1], L = dx * dx + dy * dy;
    if (!L) continue;
    let t = ((sx - p[0]) * dx + (sy - p[1]) * dy) / L;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(p[0] + t * dx - sx, p[1] + t * dy - sy);
    if (d < bd) { bd = d; best = k; }
  }
  return best === null ? null : { t: 'br', i: best, d: bd };
}
// Nearest wins, not sites first. The congested line joins two neighbouring
// substations, so its whole length sits inside a site's grab radius: a
// site-first test would make it unclickable, which is the one thing step 5
// asks the reader to do. A site still wins when the pointer is on its disc.
function hit(x, y) {
  const a = siteNear(x, y), b = brNear(x, y);
  if (!a) return b;
  if (!b) return a;
  return (a.d <= 7 || a.d <= b.d) ? a : b;
}

// ------------------------------------------------------------ hover card --
function hcard(h, sx, sy) {
  const el = $('hcard');
  if (!h || S.infeasible) { el.hidden = true; return; }
  let html = '';
  if (h.t === 'site') {
    const s = SITE[h.i];
    const ps = s.bus.map(b => S.lmp[b]);
    const lo = Math.min(...ps), hi = Math.max(...ps);
    let mw = 0; for (const g of s.gen) mw += S.pg[g];
    html = '<b>' + s.n + '</b>'
      + (shv('price') ? row('Price', '$' + s.p.toFixed(2) + '/MWh') : '')
      + (hi - lo > 0.5 ? row('across its buses', '$' + lo.toFixed(2) + ' to $' + hi.toFixed(2)) : '')
      + (S.lamFree === undefined || !shv('price') ? ''
        : row('of which congestion', Math.abs(s.p - S.lamFree) < 0.005 ? 'none'
          : signed(s.p - S.lamFree)))
      + (TOY ? '' : row('Compared with the system', (s.p >= S.lambda ? '+' : '') + (s.p - S.lambda).toFixed(2)))
      + (s.load > 0 && shv('ask') ? row('Demand', s.load.toFixed(0) + ' MW') : '')
      + (s.gen.length && shv('nums')
        ? row('Generating', mw.toFixed(0) + ' of ' + s.cap.toFixed(0) + ' MW') : '')
      + (s.gen.length && shv('sym')
        ? row('Fuel', [...new Set(s.gen.map(g => FUEL[NET.gens[g].fuel].n))].join(', ')) : '');
  } else {
    const k = h.i, a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    const l = loading(S, k);
    html = '<b>' + SITE[a.sub].n + ' to ' + SITE[b.sub].n + '</b>'
      + row('Voltage', a.kv + ' kV')
      + (shv('nums') ? row('Carrying', Math.abs(S.flow[k]).toFixed(0) + ' of '
        + S.rate[k].toFixed(0) + ' MW') + row('Full', (l * 100).toFixed(0) + '%') : '')
      + (S.mu[k] ? row('Worth per extra MW', '$' + S.mu[k].toFixed(2) + '/MWh') : '');
  }
  el.innerHTML = html;
  el.hidden = false;
  const r = el.getBoundingClientRect();
  el.style.left = Math.min(cam.w - r.width - 8, sx + 14) + 'px';
  el.style.top = Math.max(4, Math.min(cam.h - r.height - 8, sy - r.height - 10)) + 'px';
}
const row = (k, v) => '<div><span>' + k + '</span><i>' + v + '</i></div>';

// ------------------------------------------------- one more megawatt --
// The centre of the page. Every other panel states what a price is; this one
// asks the model and shows its working. Press it and the page solves the same
// hour again with one extra megawatt of demand at one bus, then prints what
// each unit had to do about it, what the full line could not do about it, and
// what the hour cost before and after. The difference and the price sit next
// to each other because they are the same number, which is the definition and
// not a coincidence: tests/toy.js checks it on all three small networks.
const brName = k => SITE[NET.buses[NET.br[k][0]].sub].n
  + ' to ' + SITE[NET.buses[NET.br[k][1]].sub].n;
const signed = v => (v < 0 ? '-$' : '+$') + Math.abs(v).toFixed(2);
// Round first, then decide how many places to print. Testing v % 1 on the
// raw number called 0.9999999 a fraction and wrote "+1.0" beside a "+1".
const dMW = v => {
  const r = Math.round(v * 10) / 10;
  return (r > 0 ? '+' : '') + (Math.abs(r - Math.round(r)) > 1e-9 ? r.toFixed(1) : r.toFixed(0));
};

function probePanel(sh) {
  $('probeSec').hidden = !sh.probe;
  if (!sh.probe) return;
  const el = $('probe');
  if (S.infeasible) { el.innerHTML = '<p class="phint">No dispatch to add to.</p>'; return; }
  if (!PR) {
    let h = '<p class="phint">Add one megawatt of demand at one bus, and watch what the whole '
      + 'system has to do about it.</p>';
    if (TOY) {
      h += '<div class="pbtns">' + SITE.map(t => '<button type="button" data-b="'
        + probeBusOf(t.i) + '">+1 MW at ' + t.n + '</button>').join('') + '</div>';
    } else if (sel && sel.t === 'site') {
      h += '<div class="pbtns"><button type="button" data-b="' + probeBusOf(sel.i)
        + '">+1 MW at ' + SITE[sel.i].n + '</button></div>';
    } else {
      h += '<p class="phint">Pick a substation on the map first.</p>';
    }
    el.innerHTML = h;
    el.querySelectorAll('button[data-b]').forEach(b =>
      b.onclick = () => { probeAt(+b.dataset.b); refresh(); });
    return;
  }
  const A = S, B = PR.S2, bn = NET.buses[PR.bus].n;
  if (B.infeasible) {
    el.innerHTML = '<p class="phint">One more megawatt at <b>' + bn + '</b> has no answer at all: '
      + 'there is nothing left anywhere that could serve it. That is what an infinite price means.'
      + '</p><button type="button" class="pback">Take it back</button>';
  } else {
    // the units that moved, the biggest mover first
    const gm = [];
    for (let i = 0; i < NET.gens.length; i++) {
      const dv = B.pg[i] - A.pg[i];
      if (Math.abs(dv) > 0.005) gm.push({ i: i, d: dv });
    }
    gm.sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    let rows = '';
    for (const g of gm.slice(0, 6)) {
      const G = NET.gens[g.i];
      rows += '<i>' + (TOY ? G.type : FUEL[G.fuel].n + ', ' + SITE[NET.buses[G.bus].sub].n) + '</i>'
        + '<span>' + A.pg[g.i].toFixed(0) + ' &rarr; ' + B.pg[g.i].toFixed(0) + '</span>'
        + '<em class="' + (g.d > 0 ? 'up' : 'dn') + '">' + dMW(g.d) + '</em>';
    }
    if (!gm.length) rows += '<i>Nothing moved</i><span></span><em class="no">--</em>';
    // and the line that would not let them. This row is the lesson: a full
    // line carries exactly what it carried, so the cheap unit behind it is
    // not available however much is wanted.
    for (const k of A.binding.slice(0, 3)) {
      rows += '<i>' + brName(k) + '</i><span>' + Math.abs(A.flow[k]).toFixed(0) + ' &rarr; '
        + Math.abs(B.flow[k]).toFixed(0) + '</span><em class="no">still full</em>';
    }
    const dc = B.varcost - A.varcost, lmp = A.lmp[PR.bus];
    const agree = Math.abs(dc - lmp) < 0.015;
    el.innerHTML = '<p class="phint">One more megawatt at <b>' + bn + '</b>:</p>'
      + '<div class="ptab">' + rows + '</div>'
      + '<div class="ptab psum"><i>Cost of running the fleet</i><span>$' + fmt(A.varcost)
      + ' &rarr; $' + fmt(B.varcost) + '</span><em class="' + (dc < 0 ? 'dn' : 'up') + '">'
      + signed(dc) + '</em></div>'
      + '<div class="pmatch"><b>' + signed(dc).replace('+', '') + ' = $' + lmp.toFixed(2) + '</b>'
      + '<small>' + (agree
        ? 'The hour got ' + signed(dc).replace('+$', '$') + ' dearer and the price at ' + bn
          + ' is $' + lmp.toFixed(2) + '. The same number, every time, because that is what a '
          + 'price here means: what one more megawatt at this bus costs the whole system.'
        : 'These differ by ' + signed(dc - lmp) + ', which happens when one more megawatt is '
          + 'enough to run a unit past the end of a cost block. A price is the slope at a point, '
          + 'and a whole megawatt is not quite a point.') + '</small></div>'
      + '<button type="button" class="pback">Take it back</button>';
  }
  el.querySelector('.pback').onclick = () => { PR = null; refresh(); };
}

// ------------------------------------------------- energy and congestion --
// Every price on the page splits in two, and the split is against the price
// that would hold if no line were ever full, which the solver already has:
// its first pass carries no line rows at all. Splitting against the reference
// bus instead is the textbook habit and it is useless here, because the
// reference is an arbitrary choice and on two buses it reports minus thirty
// dollars of congestion at a coalfield where nothing is congested.
function splitPanel(sh) {
  $('splitSec').hidden = !sh.split;
  if (!sh.split) return;
  const el = $('split');
  if (S.infeasible || S.lamFree === undefined) { el.innerHTML = ''; return; }
  const list = TOY ? SITE.slice()
    : (sel && sel.t === 'site' ? [SITE[sel.i]] : []);
  if (!list.length) { el.innerHTML = '<p class="phint">Pick a substation on the map.</p>'; return; }
  let h = '<div class="spl"><span class="hd">Bus</span><span class="hd">Energy</span>'
    + '<span class="hd">Congestion</span><span class="hd">Price</span>';
  for (const t of list) {
    const cg = t.p - S.lamFree;
    h += '<i>' + t.n + '</i><span>$' + S.lamFree.toFixed(2) + '</span>'
      + '<span' + (Math.abs(cg) > 0.005 ? ' class="cg"' : '') + '>'
      + (Math.abs(cg) < 0.005 ? '--' : signed(cg)) + '</span>'
      + '<b>$' + t.p.toFixed(2) + '</b>';
  }
  h += '</div><p class="phint" style="margin:8px 0 0">Energy is what a megawatt would cost '
    + 'anywhere if no line were full. Everything above it is the grid getting in the way.</p>';
  el.innerHTML = h;
}

// ----------------------------------------------------------- the guess --
// The one place on the page that asks before it tells. A reader who has just
// learned the two-bus answer will say fifty, and being wrong is what makes
// the triangle stick; being told is not.
function quizHTML(q) {
  let h = '<div class="quiz"><p>' + q.q + '</p><div class="qb">';
  q.opts.forEach((o, i) => {
    const cls = quizPick === null ? ''
      : o.ok ? ' class="ok"' : quizPick === i ? ' class="no"' : '';
    h += '<button type="button" data-q="' + i + '"' + cls + '>' + o.t + '</button>';
  });
  h += '</div>';
  if (quizPick !== null) h += '<div class="qv">'
    + (q.opts[quizPick].ok ? '<b>Yes.</b> ' : '<b>Not that one.</b> ') + q.after + '</div>';
  return h + '</div>';
}

// ----------------------------------------------------------- side panels --
function panels() {
  const shp = STEPS[cur].show || SHOW_ALL;
  probePanel(shp); splitPanel(shp);
  // the stack: what is running, cheapest fuel first
  const st = $('stack');
  if (S.infeasible) { st.innerHTML = noAnswer(); }
  else {
    let h = '';
    for (const f of FUEL_ORDER) {
      const e = S.byFuel[f];
      if (!e || !e.cap) continue;
      const pct = e.cap > 0 ? e.mw / e.cap * 100 : 0;
      let mc = 0;
      NET.gens.forEach((g, i) => { if (g.fuel === f && S.pg[i] > g.pmin + 1e-6) mc = Math.max(mc, S.mc[i]); });
      h += '<div class="srow"><i>' + FUEL[f].n + '</i>'
        + '<div class="sbar"><span style="width:' + pct.toFixed(1) + '%;background:' + FUEL[f].c + '"></span></div>'
        + '<b>' + e.mw.toFixed(0) + ' MW</b></div>';
    }
    // With nothing full there is one price and one unit setting it. Once a
    // line binds there is no single price, and naming lambda here would be
    // wrong: on the six-bus grid lambda is $86 while the marginal unit
    // charges $50. Report the unit's own cost either way.
    const marg = margFuel();
    h += '<div class="setby">' + (S.binding.length ? 'Dearest unit running: ' : 'Setting the price: ')
      + '<b>' + (marg ? FUEL[marg.f].n + ', at $' + marg.c.toFixed(2) + ' per MWh'
        : 'nothing, every unit is at a limit') + '</b></div>';
    st.innerHTML = h;
  }
  // the money
  const m = $('money');
  if (S.infeasible) m.innerHTML = '';
  else m.innerHTML =
    '<i>Demand pays</i><b>$' + fmt(S.payLoad) + '</b>'
    + '<i>Generators receive</i><b>$' + fmt(S.payGen) + '</b>'
    + '<i class="tot">Left over, from congestion</i><b class="tot">$' + fmt(S.rent) + '</b>'
    + '<i>Cost of running the fleet</i><b>$' + fmt(S.cost) + '</b>';
  // the selected thing
  const d = $('det');
  if (!sel || S.infeasible) { d.innerHTML = ''; }
  else if (sel.t === 'br') {
    const k = sel.i, a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    const out = userOut.indexOf(k) >= 0;
    const l = out ? 0 : loading(S, k);
    d.innerHTML = '<h3>' + SITE[a.sub].n + ' to ' + SITE[b.sub].n + '</h3><div class="kv">'
      + kv('Voltage', a.kv + ' kV')
      + (out ? kv('Status', 'out of service')
        : kv('Carrying', Math.abs(S.flow[k]).toFixed(0) + ' of ' + S.rate[k].toFixed(0) + ' MW ('
          + (l * 100).toFixed(0) + '%)'))
      + (S.mu[k] ? kv('An extra MW would save', '$' + S.mu[k].toFixed(2) + '/MWh') : '')
      + (S.rate[k] !== NET.br[k][3] ? kv('Built up from', NET.br[k][3].toFixed(0) + ' MW') : '')
      + '</div>'
      + '<button type="button" data-act="' + (out ? 'in' : 'out') + '">'
      + (out ? 'Put this line back in service' : 'Take this line out of service') + '</button>'
      + (out ? '' : '<button type="button" data-act="wide">Make this line 25% bigger</button>')
      + (S.rate[k] !== NET.br[k][3] ? '<button type="button" data-act="orig">Back to its real rating</button>' : '');
    d.querySelectorAll('button').forEach(btn => btn.onclick = () => lineAct(k, btn.dataset.act));
  } else {
    const s = SITE[sel.i];
    let mw = 0, cap = 0;
    for (const g of s.gen) { mw += S.pg[g]; cap += S.cap[g]; }
    d.innerHTML = '<h3>' + s.n + '</h3><div class="kv">'
      + kv('Price here', '$' + s.p.toFixed(2) + '/MWh')
      + (S.lamFree === undefined ? ''
        : kv('Energy', '$' + S.lamFree.toFixed(2) + '/MWh')
          + kv('Congestion', Math.abs(s.p - S.lamFree) < 0.005 ? 'none'
            : signed(s.p - S.lamFree) + '/MWh'))
      + (TOY ? '' : kv('The system price', '$' + S.lambda.toFixed(2) + '/MWh')
        + kv('Difference', (s.p >= S.lambda ? '+$' : '-$') + Math.abs(s.p - S.lambda).toFixed(2)))
      + (s.load ? kv('Demand', s.load.toFixed(0) + ' MW, costing $' + fmt(s.load * s.p)) : '')
      + (s.gen.length ? kv('Generating', mw.toFixed(0) + ' of ' + cap.toFixed(0) + ' MW') : '')
      + (s.gen.length ? kv('Earning', '$' + fmt(mw * s.p)) : '')
      + '</div>';
  }
  // the header
  $('hLam').textContent = S.infeasible ? 'none' : '$' + S.lambda.toFixed(2);
  const sp = S.infeasible ? 0 : Math.max(...S.lmp) - Math.min(...S.lmp);
  $('hSpread').textContent = S.infeasible ? '--' : '$' + sp.toFixed(2);
  $('hRent').textContent = S.infeasible ? '--' : '$' + fmt(S.rent) + '/h';
  $('hBind').textContent = S.infeasible ? '--' : S.binding.length;
  legend();
}
// The solver's own words are "no feasible dispatch", which tells a reader
// nothing. There are two ways to get here and they want different advice.
function noAnswer() {
  const floor = S.infeasible === 'minimum generation exceeds demand';
  return '<p class="warn">' + (floor
    ? '<b>Demand is below what the fleet can turn down to.</b> Every unit that is on has a minimum '
      + 'it must produce, and together those minimums now exceed demand. A real operator would be '
      + 'shutting units down. Turn demand up.'
    : '<b>There is not enough generation to meet demand.</b> Every remaining unit at full output '
      + 'still falls short. A real operator would be shedding load by now. Turn demand down, or the '
      + 'weather up.') + '</p>';
}
const kv = (a, b) => '<i>' + a + '</i><span>' + b + '</span>';
const fmt = v => Math.round(v).toLocaleString('en-US');
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);
function margFuel() {
  let best = null, bc = -1;
  NET.gens.forEach((g, i) => {
    if (S.pg[i] > g.pmin + 1e-6 && S.pg[i] < S.cap[i] - 1e-6 && S.mc[i] > bc) { bc = S.mc[i]; best = g.fuel; }
  });
  return best === null ? null : { f: best, c: bc };
}
const HINT_MOVE = '<span class="g-fine">Drag to pan, right drag to turn the ground, '
  + 'scroll to zoom. Point at a substation or a line to name it.</span>'
  + '<span class="g-coarse">Drag to pan, pinch to zoom. Tap a substation or a line to '
  + 'name it.</span>';
function legend() {
  // On a small network the symbols hanging off each bus are the point, so the
  // hint has to say what they mean. On 500 buses there are no symbols to read.
  // Before the lesson has got to prices there is no ramp to draw, and every
  // branch below would still write a price into the title, so leave early.
  const showRamp = shv('price');
  // Step one is two named circles and a wire. A legend explaining symbols it
  // has not drawn yet is the same running-ahead the staging is here to stop.
  $('legend').hidden = TOY && !showRamp && !shv('sym');
  $('ramp').hidden = !showRamp; $('legTick').hidden = !showRamp;
  $('legHint').innerHTML = (showRamp
    ? (TILT > 0.2
      ? 'A substation stands as tall as a megawatt costs there, grey for the '
        + 'energy and red for congestion on top. '
      : 'Seen from straight down, the price is in the colour alone. Tilt the '
        + 'ground and each substation stands as tall as its price. ')
    : '')
    + (TOY && shv('sym')
      ? 'A power station on a spur makes power. An arrow leaving a yard is demand. ' : '')
    + HINT_MOVE;
  if (!showRamp) { $('legTitle').textContent = 'What you are looking at'; return; }
  if (S.infeasible) {
    $('legTitle').textContent = 'No price';
    $('ramp').style.background = css('--soft');
    $('legTick').innerHTML = '<span>demand cannot be met</span>';
    return;
  }
  const spread = Math.max(...S.lmp) - Math.min(...S.lmp);
  // Below a cent apart there is nothing to grade, and half is floored at $1 so
  // the solve never divides by zero: printing that floor would invent a range.
  if (spread < 0.01) {
    $('legTitle').textContent = 'One price everywhere';
    $('ramp').style.background = priceColor(pmid, pmid, half);
    $('legTick').innerHTML = '<span>$' + S.lambda.toFixed(2) + ' per MWh, at every substation</span>';
    return;
  }
  const lo = pmid - half, hi = pmid + half;
  const stops = [];
  for (let i = 0; i <= 8; i++) {
    const v = lo + (hi - lo) * i / 8;
    stops.push(priceColor(v, pmid, half) + ' ' + (i / 8 * 100) + '%');
  }
  $('legTitle').textContent = 'Price, dollars per megawatt hour';
  $('ramp').style.background = 'linear-gradient(90deg,' + stops.join(',') + ')';
  $('legTick').innerHTML = '<span>$' + lo.toFixed(0) + '</span><span>$' + pmid.toFixed(TOY ? 0 : 2)
    + '</span><span>$' + hi.toFixed(0) + '</span>';
}
function lineAct(k, act) {
  if (act === 'out') { if (userOut.indexOf(k) < 0) userOut.push(k); }
  else if (act === 'in') { userOut = userOut.filter(v => v !== k); }
  else if (act === 'wide') { userRate[k] = (S.rate[k] || NET.br[k][3]) * 1.25; }
  else if (act === 'orig') { delete userRate[k]; }
  rebuild({ load: S.load, ren: S.ren });
  refresh();
}

// ----------------------------------------------------------- the lesson --
// Each step rebuilds the model from its own config, so its words may assume
// only what that config produces. done() is what lights the Next button.
const BASE = newSim({ net: NET_SC });
const K0 = BASE.binding.length ? BASE.binding[0] : 0;      // the line that fills first
const SITE_A = NET_SC.buses[NET_SC.br[K0][0]].sub, SITE_B = NET_SC.buses[NET_SC.br[K0][1]].sub;
const NAME_A = NET_SC.subs[SITE_A].n, NAME_B = NET_SC.subs[SITE_B].n;

// Each step says what it shows. The page starts nearly bare and grows: four
// header numbers, two sliders and two panels on screen at step 1 is more than
// anyone can read, and none of them mean anything yet.
const SHOW_ALL = { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1,
  probe: 1, split: 1, sym: 1, ask: 1, nums: 1, price: 1 };
// A two-bus diagram carried eleven labels at once, which is a lot of diagram
// for two buses. So the drawing is staged the same way the panels already
// were: `sym` puts the one-line symbols on, `ask` lets them say what they
// charge, `nums` adds the megawatts, `price` colours the discs and fills in
// the dollars. The opening steps turn them on one at a time. On 500 buses
// there is no staging to do and everything is on.
const FULLTOY = { sym: 1, ask: 1, nums: 1, price: 1 };
const toyShow = extra => Object.assign({}, FULLTOY, extra);
const shv = k => {
  if (!TOY) return true;
  const sh = STEPS[cur] ? (STEPS[cur].show || SHOW_ALL) : SHOW_ALL;
  return !!sh[k];
};
function det(q, a) { return '<details><summary>' + q + '</summary>' + a + '</details>'; }

// Each step says which network it runs on and what it shows. The lesson walks
// three buses, then six, then five hundred: the small ones exist because the
// real case can show congestion but cannot teach it, and the idea that power
// takes every path at once needs a network you can follow with a pencil.
const STEPS = [
  // ---- two buses ----------------------------------------------------------
  // The first three steps draw the same two buses three times, adding one
  // kind of information each time. Everything used to arrive at once, which
  // put eleven labels on a two-bus diagram before the reader had been told
  // what any of the symbols meant.
  {
    t: 'Two places and a wire', set: { net: NET_2, load: 0.40 },
    show: {},
    body: '<p>A coalfield, a city 90 km away, and one line between them. That is the whole grid '
      + 'for the next few minutes.</p>'
      + '<p>Each of the two places is a <b>substation</b>: a fenced yard with transformers in '
      + 'it and a busbar on a gantry, which is where the line lands. The ground is tilted so '
      + 'that later on each one can stand as tall as a megawatt costs there.</p>'
      + det('Is this a real place?',
        '<p>No. The hills under these first three networks are invented, and they are here only '
        + 'so that a coalfield in the uplands and a city on the plain look like what they are. '
        + 'Nothing about the terrain enters the model: the line is 90 km long whatever the ground '
        + 'does between its ends.</p>'
        + '<p>The last network on this page is different. It sits on real South Carolina, and its '
        + 'ground is a real height map of the state.</p>')
      + '<p>Drawn this way it is still a <b>one-line diagram</b>, which is how power engineers '
      + 'draw a network: one line for a three-phase circuit, and no attempt at a map.</p>'
      + det('Why only one line for a three-phase circuit?',
        '<p>Because in a balanced three-phase system the three phases carry the same thing a '
        + 'third of a cycle apart, so drawing all three tells you nothing the first one did not. '
        + 'One line stands for the set. Everything on this page is computed per phase and '
        + 'reported for the whole circuit, which is the usual convention.</p>'),
    task: '<span class="g-fine">Point at</span><span class="g-coarse">Tap</span> the line between '
      + 'them. It is the only way power can get from one place to the other.',
    done: () => seenBr.size >= 1
  },
  {
    t: 'What stands at each place', set: { net: NET_2, load: 0.40 },
    show: { sym: 1 },
    body: '<p>Now what each yard is connected to. A power station on a short spur <b>generates</b>. '
      + 'An arrow leaving the yard, pointing at a town, is <b>demand</b>: power taken away and '
      + 'used. Those two, and the lines between substations, are the whole vocabulary.</p>'
      + '<p>So the coalfield makes power and uses none. The city does both: it has a gas plant of '
      + 'its own, and it is where all the demand is.</p>',
    task: 'Find the two generators and the one demand. Two of the three are at the city.',
    done: () => seenSites.size >= 2
  },
  {
    t: 'What they charge', set: { net: NET_2, load: 0.40 },
    show: { sym: 1, ask: 1 },
    body: '<p>Each plant will sell a megawatt hour at a price. The coalfield asks $20. The gas '
      + 'plant in the city asks $50. Tonight the city needs 48 megawatts.</p>'
      + '<p>Before you go on, say who should run.</p>',
    quiz: {
      q: 'Either plant could make all 48 MW on its own. Coal asks $20, gas asks $50. Which runs?',
      opts: [
        { t: 'Coal, all 48 of it', ok: 1 },
        { t: 'Gas, because it is in the city where the demand is' },
        { t: 'Half each, so both get a turn' },
        { t: 'Whichever one is asked first' }
      ],
      after: 'Coal. Cheapest first, then the next cheapest, until demand is met. That ordering '
        + 'is the <b>merit order</b>, and it is very nearly the whole of how a grid is '
        + 'dispatched. Where a plant sits does not come into it yet. That is the next few steps.'
    },
    task: 'Answer, then go on and find out what the two of them get paid.',
    done: () => quizPick !== null
  },
  {
    t: 'What a megawatt costs tonight', set: { net: NET_2, load: 0.40 },
    show: toyShow({ spread: 1, dem: 1 }),
    body: '<p>Coal makes all 48 MW and the gas plant stays off, as you said it would.</p>'
      + '<p>Everyone running is paid what the <b>last</b> megawatt cost, so tonight the price is '
      + '$20, at both ends of the line. Not the average of the two plants, and not what each '
      + 'plant asked for. One number, set by the dearest unit that had to run.</p>'
      + '<p>That is the column now standing on each substation: its height is the price there. '
      + 'The two are the same height, because tonight the two prices are the same.</p>'
      + det('Why pay the cheap plant more than it costs?',
        '<p>Because paying each generator its own running cost does not work. A plant would then '
        + 'never earn back what it cost to build, and nobody would build one. The gap between '
        + 'what a cheap plant is paid and what it spends on fuel is not a windfall, it is the '
        + 'only thing paying for the plant.</p>'
        + '<p>It also settles how to bid. If the price everyone gets is set by somebody else, '
        + 'your best move is to offer your real cost: bid above it and you are passed over in '
        + 'hours you would have been glad to run, bid below it and you are made to run in hours '
        + 'that lose you money. That is why an operator who knows nobody\'s costs can still get '
        + 'the cheapest plants to run.</p>'),
    task: 'Drag demand up until the two ends of the line stop agreeing on the price. Then notice '
      + 'that the coalfield still has well over 100 MW it has not sold.',
    done: () => !S.infeasible && S.binding.length > 0
  },
  {
    t: 'The wire is the reason', set: { net: NET_2, load: 1.0 },
    show: toyShow({ spread: 1, rent: 1, bind: 1, money: 1, dem: 1, split: 1 }),
    body: '<p>At 120 MW the line tops out at 60, so the coalfield can deliver only 60 however '
      + 'cheap it is and however much it has left, and the city\'s gas plant has to make the '
      + 'other 60.</p>'
      + '<p>Two prices now: $20 behind the line, $50 in front of it, and the two columns are no '
      + 'longer the same height. A price belongs to a place, which is what the <b>L</b> in LMP '
      + 'is for. The city pays what its own dearest plant charges. Hold on to that number.</p>'
      + '<p>The red part of the city\'s column is the congestion: the $30 that is there only '
      + 'because the line is full. Grey underneath is what the energy itself costs.</p>'
      + det('The money no longer adds up, and that is correct',
        '<p>The city pays 120 x $50 = $6,000. The generators are paid the price where they stand, '
        + '60 x $20 plus 60 x $50 = $4,200. The $1,800 between them is the <b>congestion rent</b>, '
        + 'and it belongs to whoever owns the full line, not to anyone who ran a plant. It is also '
        + 'exactly what the line is worth, $30 a megawatt hour, times the 60 MW it carries.</p>'),
    task: 'Drag demand to 100% and read the price at each end of the line.',
    done: () => S.load >= 0.99 && !S.infeasible && S.binding.length > 0
  },
  {
    t: 'Make the model prove it', set: { net: NET_2, load: 1.0 },
    show: toyShow({ spread: 1, bind: 1, money: 1, probe: 1, split: 1 }),
    body: '<p>So far this page has told you the prices. Now make it show its working.</p>'
      + '<p>A price at a bus is defined as one thing: what it costs the whole system to serve '
      + '<b>one more megawatt there</b>. The panel below adds one and solves the hour again from '
      + 'scratch.</p>'
      + det('Why the two ends answer differently',
        '<p>One more megawatt at the coalfield is easy. Coal makes one more and the load is '
        + 'standing next to it, so nothing has to cross anything. $20.</p>'
        + '<p>One more megawatt in the city is not. Coal is 30 dollars cheaper and has 140 MW '
        + 'spare, but every megawatt it sends has to cross a line already at 60 of 60. So coal '
        + 'cannot help at any price, gas makes it instead, and the city pays $50. The line is '
        + 'not a detail of the delivery. It is what sets the number.</p>'),
    task: 'Press both buttons, one after the other. Watch which plant moves, watch the full '
      + 'line fail to move, and watch the change in cost land on the price.',
    done: () => probed
  },
  // ---- three buses --------------------------------------------------------
  {
    t: 'Power takes both paths', set: { net: NET_3, load: 0.70 },
    show: toyShow({ spread: 1 }),
    body: '<p>The gas plant is not really in the city. It is 80 km away, with its own line, and '
      + 'that changes everything: there are now two routes from the coalfield to the city.</p>'
      + '<p>Demand is back down and nothing is full. The coalfield makes 84 MW, but the direct '
      + 'line carries only 56. The other 28 go the long way round, through the gas plant.</p>'
      + det('Nothing chose that split',
        '<p>Current divides between parallel paths by their reactance, and the way round is two '
        + 'lines instead of one, so it offers twice the opposition and takes half as much: two '
        + 'thirds go direct, one third goes round. You cannot steer it.</p>'
        + '<p>This is the idea the rest of the page rests on. Because power uses every path, a '
        + 'line can fill with electricity nobody sent along it, and holding one line back changes '
        + 'what every generator can sell, including ones nowhere near it.</p>'),
    task: 'Read the megawatts on all three lines. Two thirds one way, one third the other.',
    done: () => seenBr.size >= 2
  },
  {
    t: 'What will the city pay?', set: { net: NET_3, load: 1.0 },
    show: toyShow({ spread: 1, rent: 1, bind: 1, money: 1, dem: 1, probe: 1, split: 1 }),
    body: '<p>Demand is back at 120 MW. Compare it with the two-bus grid three steps ago: the '
      + 'coalfield is held to 60, the gas plant makes 60, the full line carries 60. '
      + '<b>Exactly the same dispatch.</b></p>'
      + '<p>Before you look at the city, commit to an answer.</p>',
    quiz: {
      q: 'Coal charges $20 and gas charges $50. The dispatch is identical to the two-bus case. '
        + 'What does the city pay?',
      opts: [
        { t: '$20, what the cheapest plant charges' },
        { t: '$50, what the dearest plant charges' },
        { t: '$80, more than either of them charges', ok: 1 },
        { t: 'Somewhere in between, about $35' }
      ],
      after: 'The city pays <b>$80</b>, which is more than any generator on this system charges '
        + 'and more than any of them is paid. Nothing about the dispatch changed from the two-bus '
        + 'case. The only thing that changed is that the power now has somewhere else to go.'
    },
    after: det('Where the $80 comes from',
      '<p>Ask what one more megawatt in the city costs. You cannot just turn the gas plant up, '
      + 'because a third of its output also lands on the line that is full. The only way to get '
      + 'one more megawatt there without overloading anything is to add 2 MW of gas and take '
      + 'away 1 MW of coal, which cancels on the full line and nets one megawatt delivered. '
      + 'That costs 2 x $50 minus $20, which is $80.</p>'
      + '<p>The congestion rent has gone from $1,800 to $5,400 for the same reason: the line is '
      + 'worth $90 a megawatt hour now instead of $30. Press the button and watch it happen.</p>'),
    task: 'Answer, then press +1 MW at the City. Watch the coalfield turn <b>down</b> while '
      + 'demand goes up.',
    done: () => quizPick !== null && probed
  },
  // ---- six buses ----------------------------------------------------------
  {
    t: 'The same thing, bigger', set: { net: NET_6, load: 1.0 },
    show: toyShow({ spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, split: 1 }),
    body: '<p>The same triangle, with a wind farm, a second town and a junction hung off it. The '
      + 'coalfield line still fills, and so does one more, which is the next step.</p>'
      + '<p>Look at the junction. Nothing is generated there and nothing is consumed there, and it '
      + 'still has a price of its own, between the others. A price is a property of a place on the '
      + 'network, not of anything standing on it.</p>',
    task: 'Point at the junction, then read its row in the panel: a little energy, a little '
      + 'congestion.',
    done: () => seenSites.size >= 1 && [...seenSites].some(i => SITE[i].n === 'Junction')
  },
  {
    t: 'Free power that cannot get out', set: { net: NET_6, load: 1.0 },
    show: toyShow({ spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1 }),
    body: '<p>The wind farm costs nothing to run and it is worth nothing: $0 a megawatt hour. Its '
      + 'line out is full, so an extra megawatt of wind has nowhere to go.</p>'
      + '<p>Turn the wind down. Once the line is no longer full the wind farm is paid the same as '
      + 'the junction next door, and the free power suddenly has a value again.</p>',
    task: 'Drag the wind down to 50% and watch the wind farm stop being worthless.',
    done: () => seenRen
  },
  {
    t: 'Build a bigger line', set: { net: NET_6, load: 1.0 },
    help: 'Show me the line',
    show: toyShow({ spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1, split: 1 }),
    body: '<p>Select the full coalfield line and make it bigger. The city falls from $86 to about '
      + '$27, which is what you would hope for.</p>'
      + '<p>Now look at the town. It went up, from $38 to about $73, because a different line is '
      + 'full now and the town is behind it. One fix, one winner, one loser.</p>',
    task: 'Widen the full line and watch where the next bottleneck turns up.',
    done: () => Object.keys(userRate).length > 0 && S.binding.length > 0 && S.binding.indexOf(0) < 0
  },
  // ---- five hundred buses -------------------------------------------------
  {
    t: 'Now the real thing', set: { net: NET_SC, load: 0.70 },
    show: { lam: 1, stack: 1, dem: 1 },
    body: '<p>South Carolina: 500 buses, 208 substations, 597 lines, 56 generating units. A '
      + 'synthetic grid, built to look like a real one, and solved the same way as the triangle '
      + 'was. The ground is real: the Blue Ridge in the northwest corner, the coastal plain in '
      + 'the southeast.</p>'
      + '<p>Demand is low and nothing is full, so once again there is one price for the whole '
      + 'state.</p>',
    task: '<span class="g-fine">Point at</span><span class="g-coarse">Tap</span> two substations '
      + 'far apart. Same number.',
    done: () => seenSites.size >= 2
  },
  {
    t: 'One line, five hundred prices', set: { net: NET_SC, load: 1.0 },
    help: 'Show me the line',
    show: { lam: 1, spread: 1, bind: 1, stack: 1, dem: 1, probe: 1, split: 1 },
    body: '<p>At full demand one 138 kV line near Rock Hill fills up, and that is enough to give '
      + 'every bus in the state its own price, from $4.54 to $39.24.</p>'
      + '<p>It is the triangle again, and the probe still works: pick a substation and ask what '
      + 'one more megawatt there would cost. The answer is still the price, to the penny, on a '
      + 'network nobody could do by hand.</p>',
    task: 'Select ' + NAME_A + ' and ask for one more megawatt. Then do the same at ' + NAME_B
      + ', at the other end of the full line.',
    done: () => probed && seenSites.has(SITE_A) && seenSites.has(SITE_B)
  },
  {
    t: 'The cheap plant that has to stop', set: { net: NET_SC, load: 1.0 },
    help: 'Show me the line',
    show: { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1 },
    body: '<p>Look at the stack. Coal is flat out and nuclear, less than half the price, is not: '
      + 'the nuclear units are behind the full line. Exactly what happened to the coalfield.</p>'
      + '<p>Demand pays $184,004 an hour and generators receive $172,004. The $11,999 between them '
      + 'is the congestion rent, and it still equals the full line\'s value times what it '
      + 'carries.</p>',
    task: '<span class="g-fine">Click</span><span class="g-coarse">Tap</span> the ringed red line '
      + 'and read what one more megawatt of room would be worth.',
    done: () => sel && sel.t === 'br' && S.binding.indexOf(sel.i) >= 0
  },
  {
    t: 'What the price is for', set: { net: NET_SC, load: 1.0 },
    help: 'Show me the line',
    show: { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, probe: 1, split: 1 },
    body: '<p>A price that changes with place is the only number in the system that points at '
      + 'a map.</p>'
      + '<p>Where it is high, a megawatt is worth more than it costs to make almost anywhere '
      + 'else, so that is where a new plant or a battery earns the most. Where two ends of a line '
      + 'differ by $35, that gap times the megawatts is what a bigger line would earn in every '
      + 'hour it is full.</p>'
      + det('So who decides to build it?',
        '<p>Nobody, directly. The gap is published, every hour, at every bus, and anyone may act '
        + 'on it: a developer siting a plant, a utility proposing a line, a data centre choosing '
        + 'a county. That is the whole argument for pricing electricity by location rather than '
        + 'averaging it away. An average price is a number about last year. These are a map of '
        + 'where the grid is short, now, and this page has been computing it since step two.</p>')
      + det('Who collects the congestion rent?',
        '<p>Not the generators, and not the operator. It is paid out to whoever holds the '
        + 'financial transmission rights over that path, which are sold at auction beforehand. '
        + 'Holding one is how a generator stuck behind a constraint protects itself: it is paid '
        + 'the low price at its own bus, and the right pays it the difference up to the price '
        + 'where its customers are.</p>'
        + '<p>Which is why the rent is worth measuring. It is the market putting a number on a '
        + 'piece of steel that has not been built yet.</p>'),
    task: 'Ask for one more megawatt at the dearest substation, then at the cheapest. The gap '
      + 'between those two answers is what the grid is costing, in dollars, this hour.',
    done: () => probed
  },
  {
    t: 'Your turn', set: { net: NET_SC, load: 1.0 },
    help: 'Show me the line', show: SHOW_ALL,
    body: '<p>Everything is switched on. Change the demand, change the weather, take lines out of '
      + 'service by selecting them, build the full one bigger, and ask any substation what one '
      + 'more megawatt would cost.</p>'
      + '<p>Widening the full line works once. Then the bottleneck jumps to another line out of '
      + 'the same substation and stops moving, however much you spend, which is the same thing '
      + 'the six-bus grid did and is most of why planning a grid is hard.</p>',
    task: 'Nothing to finish. Try to find a change that makes the spread larger instead of '
      + 'smaller.',
    done: () => true
  }
];

function goStep(i) {
  cur = Math.max(0, Math.min(STEPS.length - 1, i));
  const st = STEPS[cur];
  sel = null; hov = null;
  seenSites = new Set(); seenBr = new Set(); seenLoad = { lo: false, hi: false };
  seenRen = false; everBound = false; probed = false; quizPick = null;
  userRate = {}; userOut = []; PR = null;
  rebuild(st.set);
  fit(); touched = false;
  try { localStorage.setItem('gridtown-carolina-step', cur); } catch (e) {}
  render();
}
function render() {
  const st = STEPS[cur];
  const sh = st.show || SHOW_ALL;
  $('lesson').innerHTML =
    '<div class="step">Step ' + (cur + 1) + ' of ' + STEPS.length + '</div>'
    + '<h2>' + st.t + '</h2>' + st.body
    + (st.quiz ? quizHTML(st.quiz) : '')
    + (st.after && quizPick !== null ? st.after : '')
    + '<div class="task"><b>Try this</b>' + st.task + '</div>'
    + '<div class="nav">'
    + (cur > 0 ? '<button type="button" id="prevB">Back</button>' : '')
    + (st.help && !S.infeasible && S.binding.length ? '<button type="button" id="helpB">' + st.help + '</button>' : '')
    + '<button type="button" id="nextB" class="next">'
    + (cur === STEPS.length - 1 ? 'Start again' : 'Next') + '</button></div>'
    + (sh.dem || sh.wx ? '<div class="ctrls">'
      + (sh.dem ? '<div class="ctrl"><label for="dem">Demand</label><output id="demO"></output>'
        + '<input id="dem" type="range" min="40" max="112" step="1">'
        + '<small>' + (TOY ? 'As a share of this grid\'s own demand'
          : 'As a share of the case\'s own peak, 7,751 MW') + '</small></div>' : '')
      + (sh.wx ? '<div class="ctrl"><label for="wx">Hydro and solar available</label>'
        + '<output id="wxO"></output><input id="wx" type="range" min="50" max="100" step="5">'
        + '<small>Hydro and solar cost nothing, so they always run first. At full demand there is '
        + 'no answer below about 80%.</small></div>' : '')
      + '</div>' : '');
  // show only the readouts this step has earned
  for (const k of ['lam', 'spread', 'rent', 'bind'])
    $('h' + k[0].toUpperCase() + k.slice(1)).parentNode.hidden = !sh[k];
  $('stackSec').hidden = !sh.stack;
  $('moneySec').hidden = !sh.money;
  $('sideBot').hidden = !sh.stack && !sh.money;
  if ($('dem')) $('dem').value = Math.round(S.load * 100);
  if ($('wx')) $('wx').value = Math.round(S.ren * 100);
  if ($('dem')) $('dem').oninput = e => {
    S.load = +e.target.value / 100;
    if (S.load <= 0.5) seenLoad.lo = true;
    if (S.load >= 0.95) seenLoad.hi = true;
    resolve(); refresh();
  };
  if ($('wx')) $('wx').oninput = e => {
    S.ren = +e.target.value / 100;
    if (S.ren <= 0.6) seenRen = true;
    resolve(); refresh();
  };
  $('lesson').querySelectorAll('button[data-q]').forEach(b =>
    b.onclick = () => { if (quizPick === null) { quizPick = +b.dataset.q; render(); } });
  if (cur > 0) $('prevB').onclick = () => goStep(cur - 1);
  if ($('helpB')) $('helpB').onclick = () => showLine(S.binding[0]);
  $('nextB').onclick = () => goStep(cur === STEPS.length - 1 ? 0 : cur + 1);
  refresh();
}
function refresh() {
  if ($('demO')) $('demO').textContent = Math.round(S.load * 100) + '%  (' + fmt(S.total) + ' MW)';
  if ($('wxO')) $('wxO').textContent = Math.round(S.ren * 100) + '%';
  panels();
  const n = $('nextB');
  if (n) n.classList.toggle('ready', !!STEPS[cur].done());
  draw();
}

// ------------------------------------------------------------- the mouse --
// A right drag turns the ground and tilts it; a left drag still pans. The
// view is worth turning because the price columns stand in front of one
// another from some angles and not from others, and on the real case the
// reader has to be able to look behind the tall one.
let drag = null, moved = 0;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y,
    yaw: YAW, tilt: TILT, turn: e.button === 2 || e.shiftKey };
  moved = 0;
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  if (drag) {
    moved = Math.max(moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y));
    if (moved > 4) touched = true;
    if (drag.turn) {
      setView(drag.yaw + (e.clientX - drag.x) * 0.006,
        drag.tilt + (e.clientY - drag.y) * 0.005);
      draw(); return;
    }
    const d = panBy(e.clientX - drag.x, e.clientY - drag.y);
    cam.x = drag.cx - d[0]; cam.y = drag.cy - d[1];
    draw(); return;
  }
  const h = hit(sx, sy);
  const same = h && hov && h.t === hov.t && h.i === hov.i;
  hov = h;
  if (h && h.t === 'site') seenSites.add(h.i);
  if (h && h.t === 'br') seenBr.add(h.i);
  hcard(h, sx, sy);
  if (!same) refresh(); else draw();
});
cv.addEventListener('pointerup', e => {
  const r = cv.getBoundingClientRect();
  if (drag && moved <= 4) {
    sel = hit(e.clientX - r.left, e.clientY - r.top);
    if (sel && sel.t === 'site') seenSites.add(sel.i);
    if (sel && sel.t === 'br') seenBr.add(sel.i);
    refresh();
  }
  drag = null;
});
cv.addEventListener('pointerleave', () => { hov = null; $('hcard').hidden = true; draw(); });
cv.addEventListener('wheel', e => {
  e.preventDefault();
  const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  const w = toWorld(sx, sy);
  cam.s *= Math.exp(-e.deltaY * 0.0014);
  cam.s = Math.max(0.6, Math.min(60, cam.s));
  touched = true;
  const w2 = toWorld(sx, sy);
  cam.x += w[0] - w2[0]; cam.y += w[1] - w2[1];
  draw();
}, { passive: false });

// ------------------------------------------------------------------ boot --
$('zIn').onclick = () => { cam.s = Math.min(60, cam.s * 1.3); touched = true; draw(); };
$('zOut').onclick = () => { cam.s = Math.max(0.6, cam.s / 1.3); touched = true; draw(); };
$('zFit').onclick = () => { fit(); touched = false; draw(); };
// Flat is not a lesser view, it is the one for reading the network: five
// hundred buses seen from an angle hide behind each other. So the reader gets
// the switch, and the page starts angled because the height is the subject.
function tiltBtn() {
  $('z3d').textContent = TILT > 0.2 ? '\u25A6' : '\u25C6';
  $('z3d').setAttribute('aria-label', TILT > 0.2 ? 'Look straight down' : 'Tilt the ground');
}
$('z3d').onclick = () => {
  if (TILT > 0.2) setView(0, 0); else setView(0, 0.85);
  tiltBtn(); fit(); touched = false; draw();
};
tiltBtn();
$('resetBtn').onclick = () => goStep(cur);
$('aboutBtn').onclick = () => $('about').showModal();
$('aboutClose').onclick = () => $('about').close();
$('ver').textContent = VERSION;
$('helloGo').onclick = () => { $('hello').close(); try { localStorage.setItem('gridtown-carolina-hello', '1'); } catch (e) {} };

addEventListener('resize', () => { resize(); if (!touched) fit(); draw(); });
new MutationObserver(() => { cmap = {}; shc = {}; TLUT = null; M = materials(); refresh(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

resize(); fit();
let start = 0;
try { start = +localStorage.getItem('gridtown-carolina-step') || 0; } catch (e) {}
goStep(start);
try { if (!localStorage.getItem('gridtown-carolina-hello')) $('hello').showModal(); } catch (e) { $('hello').showModal(); }
