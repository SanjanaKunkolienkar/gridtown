// Carolina: the map, the panels and the lesson. Everything that touches the
// DOM lives here; engine.js knows nothing about any of it.
const VERSION = '4.1';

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
// Two cameras. The real case and the bare toys are a flat map seen from above,
// which is the whole of `toScr`. A network that sets `terrain` is drawn as a
// tilted diorama instead, and then the same call projects through a yaw and a
// tilt and lifts the point onto the ground. Everything downstream, the lines,
// the hit testing, the labels hanging off a bus, goes on working in screen
// coordinates without knowing which camera it is looking through.
// A pan and a scale over kilometres, and that is the whole camera. There was
// an isometric one here as well, with an invented heightfield, power stations
// and houses standing on it. It went because none of it moved when the reader
// did anything: a diorama is a picture of a place, and this page is about a
// quantity. What the canvas owes the lesson is every number that changes.
const cam = { x: 0, y: 0, s: 3, w: 0, h: 0 };
function toScr(wx, wy) {
  return [(wx - cam.x) * cam.s + cam.w / 2, (cam.y - wy) * cam.s + cam.h / 2];
}
function toWorld(sx, sy) {
  return [(sx - cam.w / 2) / cam.s + cam.x, cam.y - (sy - cam.h / 2) / cam.s];
}
// A drag is a screen delta, so it needs the same inverse without the origin.
function panBy(ddx, ddy) { return [ddx / cam.s, -ddy / cam.s]; }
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
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const s of SITE) {
    x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x);
    y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
  }
  cam.x = (x0 + x1) / 2; cam.y = (y0 + y1) / 2;
  if (TOY) {
    // A toy bus carries a plant symbol, a load arrow and their labels, and all
    // of those hang off it in pixels rather than in kilometres, so the margin
    // has to be in pixels too. A margin of 40 km around a 40 km network leaves
    // the diagram small in the middle of an empty canvas and still clips them.
    const m = Math.min(130, cam.w * 0.22, cam.h * 0.2);
    cam.s = Math.min((cam.w - 2 * m) / Math.max(x1 - x0, 1),
      (cam.h - 2 * m) / Math.max(y1 - y0, 1));
    // A wide, short network on a phone is limited by the width, so it sits in
    // a band across the middle with empty canvas above and the legend below,
    // and the load arrow under the lowest bus lands behind the legend. Give
    // back some of the unused height by sitting the diagram higher.
    if (cam.w < 560) {
      const slack = cam.h - 2 * m - (y1 - y0) * cam.s;
      if (slack > 80) cam.y -= Math.min(50, slack / 2) / cam.s;
    }
  } else {
    cam.s = Math.min(cam.w / (x1 - x0 + 40), cam.h / (y1 - y0 + 40));
  }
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

function fuelGlyph(f, cx, cy, c) {
  ctx.save();
  ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  if (f === 'wind') {                                     // a turbine
    ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(cx, cy - 1.5); ctx.lineTo(cx, cy + 8.5); ctx.stroke();
    for (let j = 0; j < 3; j++) {
      const a = -Math.PI / 2 + j * 2 * Math.PI / 3;
      ctx.beginPath(); ctx.moveTo(cx, cy - 1.5);
      ctx.lineTo(cx + Math.cos(a) * 8, cy - 1.5 + Math.sin(a) * 8); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(cx, cy - 1.5, 2.1, 0, 7); ctx.fill();
  } else if (f === 'solar') {                             // a sun
    ctx.beginPath(); ctx.arc(cx, cy, 3.3, 0, 7); ctx.fill();
    ctx.lineWidth = 1.4;
    for (let j = 0; j < 8; j++) {
      const a = j * Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 5.4, cy + Math.sin(a) * 5.4);
      ctx.lineTo(cx + Math.cos(a) * 7.6, cy + Math.sin(a) * 7.6); ctx.stroke();
    }
  } else if (f === 'hydro') {                             // water
    ctx.lineWidth = 1.5;
    for (let r = -3.5; r <= 3.5; r += 3.5) {
      ctx.beginPath(); ctx.moveTo(cx - 7, cy + r);
      ctx.quadraticCurveTo(cx - 3.5, cy + r - 2.7, cx, cy + r);
      ctx.quadraticCurveTo(cx + 3.5, cy + r + 2.7, cx + 7, cy + r);
      ctx.stroke();
    }
  } else if (f === 'nuclear') {                           // orbits
    ctx.beginPath(); ctx.arc(cx, cy, 1.9, 0, 7); ctx.fill();
    ctx.lineWidth = 1.2;
    for (let j = 0; j < 3; j++) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(j * Math.PI / 3);
      ctx.beginPath(); ctx.ellipse(0, 0, 7.4, 2.7, 0, 0, 7); ctx.stroke(); ctx.restore();
    }
  } else if (f === 'ng') {                                // a flame
    ctx.beginPath();
    ctx.moveTo(cx + 0.2, cy + 8.2);
    ctx.quadraticCurveTo(cx - 7.2, cy + 2.6, cx - 2.8, cy - 3.6);
    ctx.quadraticCurveTo(cx - 1.8, cy - 8.0, cx + 1.0, cy - 9.2);
    ctx.quadraticCurveTo(cx + 0.1, cy - 4.0, cx + 3.5, cy - 5.5);
    ctx.quadraticCurveTo(cx + 7.0, cy + 0.5, cx + 0.2, cy + 8.2);
    ctx.fill();
  } else {                                   // a plant: a shed and two stacks
    ctx.fillRect(cx - 8.5, cy + 1.5, 17, 7.5);
    ctx.fillRect(cx - 6, cy - 8.5, 3.6, 10);
    ctx.fillRect(cx - 0.8, cy - 4.5, 3.4, 6);
    ctx.beginPath(); ctx.arc(cx - 2.6, cy - 11, 2.6, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 1.6, cy - 7.4, 1.9, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// A place that uses power, drawn where its arrow points. Bigger demand gets a
// bigger skyline, which is the only thing on the diagram sized by a number
// rather than fixed, and it is deliberately rough: it says "a town is here",
// not "this town is 1.5 times that one".
const SKYLINE = [[-2.9, 1.05, 1.45], [-1.7, 1.0, 2.35], [-0.6, 0.95, 1.75],
  [0.45, 1.15, 2.8], [1.7, 1.0, 1.3], [2.8, 0.9, 1.9]];
function skyline(cx, gy, u, c) {
  ctx.save();
  ctx.fillStyle = c;
  for (const b of SKYLINE) ctx.fillRect(cx + b[0] * u, gy - b[2] * u, b[1] * u, b[2] * u);
  ctx.fillStyle = css('--bg'); ctx.globalAlpha = 0.85;   // a few lit windows
  for (const b of SKYLINE) {
    for (let r = 0.45; r < b[2] - 0.25; r += 0.62) {
      ctx.fillRect(cx + (b[0] + 0.26) * u, gy - (r + 0.22) * u, 0.2 * u, 0.2 * u);
      if (b[1] > 1.0) ctx.fillRect(cx + (b[0] + 0.62) * u, gy - (r + 0.22) * u, 0.2 * u, 0.2 * u);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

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
}

// ------------------------------------------------------------------- draw --
function draw() {
  ctx.clearRect(0, 0, cam.w, cam.h);
  ctx.fillStyle = css('--land'); ctx.fillRect(0, 0, cam.w, cam.h);
  const inf = !!S.infeasible;

  // branches
  for (const k of S.F.live) {
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    if (a.sub === b.sub) continue;                  // a transformer inside one yard
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
    const l = inf ? 0 : loading(S, k);
    const bind = !inf && S.binding.indexOf(k) >= 0;
    const big = a.kv >= 300;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.lineWidth = TOY ? (bind ? 7 : 4) : (big ? 2.2 : 1) * (bind ? 2.4 : 1);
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
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
    ctx.save(); ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.lineWidth = 1.4; ctx.strokeStyle = css('--mute'); ctx.globalAlpha = .5; ctx.stroke();
    ctx.restore();
  }

  // substations
  for (const s of SITE) {
    const p = toScr(s.x, s.y);
    const off = inf ? 0 : Math.abs(s.p - pmid) / half;
    const notable = TOY || off > 0.22 || s.gen.length > 0;
    // Size says how much happens here, so the 70 substations under 10 MW stay
    // small. Only a place worth looking at gets an outline: giving all 208 one
    // doubles the weight of the map for no information.
    let r = TOY ? 17 : Math.max(2.2, Math.min(13, 1.8 + Math.sqrt(s.load + s.cap * 0.35) * 0.52));
    if (!notable) r = Math.min(r, 5.5);
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7);
    ctx.fillStyle = inf || !shv('price') ? css('--soft') : priceColor(s.p, pmid, half);
    ctx.globalAlpha = notable ? 1 : 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (TOY) { ctx.lineWidth = 2; ctx.strokeStyle = css('--ink'); ctx.globalAlpha = .35; ctx.stroke(); ctx.globalAlpha = 1; }
    else if (off > 0.22) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = s.p > pmid ? css('--dear') : css('--cheap');
      ctx.stroke();
    }
    if (s.gen.length && shv('sym')) {                // a ring means it makes power
      let mw = 0; for (const g of s.gen) mw += inf ? 0 : S.pg[g];
      if (mw > 1) {
        ctx.beginPath(); ctx.arc(p[0], p[1], r + 2.6, 0, 7);
        ctx.lineWidth = 2;
        ctx.strokeStyle = FUEL[NET.gens[s.gen[0]].fuel] ? FUEL[NET.gens[s.gen[0]].fuel].c : css('--teal');
        ctx.globalAlpha = .9; ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
  }

  if (PR && !TOY) {
    const t = SITE[SITE_OF_BUS[PR.bus]], p = toScr(t.x, t.y);
    ctx.beginPath(); ctx.arc(p[0], p[1], 11, 0, 7);
    ctx.lineWidth = 2.5; ctx.strokeStyle = css('--acc'); ctx.stroke();
  }

  // A full line is the point of the page, and this one is 3 km long on a 250 km
  // map. Mark it at a size that does not depend on the zoom.
  if (!inf && !TOY) for (const k of S.binding) {
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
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
  const lab = [...new Set(show)].map(i => ({ i: i, p: toScr(SITE[i].x, SITE[i].y) }));
  lab.sort((a, b) => a.p[1] - b.p[1]);
  for (const L of lab) {
    const s = SITE[L.i];
    const txt = inf ? s.n : s.n + '  $' + s.p.toFixed(2);
    const w = ctx.measureText(txt).width;
    let y = L.p[1] - 19;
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
    const a = NET.buses[NET.br[sel.i][0]], b = NET.buses[NET.br[sel.i][1]];
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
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
  // over the city's own disc and over its arrow. Anything with a position on
  // the diagram claims its space here first, and the labels route around all
  // of it, not just around each other.
  function hold(x, y, w, h) {
    for (let v = -h / 2; v <= h / 2; v += 16) put.push({ x: x, y: y + v, w: w });
  }

  for (k = 0; k < NET.br.length; k++) {
    if (S.F.live.indexOf(k) < 0) continue;
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
    const f = inf ? 0 : S.flow[k];
    const bind = !inf && S.binding.indexOf(k) >= 0;
    let mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    // nudge the label clear of the wire, on its perpendicular
    const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1;
    mx += -dy / L * 13; my += dx / L * 13;
    // an arrowhead pointing the way the power is actually going
    if (!shv('nums')) continue;                     // a wire, and nothing said about it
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
  // What stands at each bus is drawn the way a one-line diagram draws it: a
  // generator hangs off the bus on a stub, demand is an arrow leaving it. The
  // disc itself can only say what a megawatt costs here, because that is what
  // its colour means, so on its own it cannot tell you where the power is made
  // and where it goes. On two buses the city is both at once.
  // Two passes. The first works out where every symbol goes and lets each
  // claim its space; the second draws. One pass cannot work: a label placed
  // before the next bus's arrow exists has no way to step clear of it, and
  // that is how the city's own labels ended up written across its disc.
  const plan = [];
  for (const t of SITE) {
    const e = { t: t, p: toScr(t.x, t.y), gen: [], load: null };
    const p = e.p;
    boxAt(t.n, p[0], p[1] - 30, '700 15px "Barlow Semi Condensed", sans-serif', css('--ink'));
    plan.push(e);
    if (inf) continue;
    hold(p[0], p[1], 40, 18);                      // the price disc

    // Hang the symbols in the widest gaps between the things already leaving
    // this bus, so a stub never lies along a conductor or under the name.
    const taken = [-Math.PI / 2];                  // the name sits above
    for (k = 0; k < NET.br.length; k++) {
      if (S.F.live.indexOf(k) < 0) continue;
      const o = t.bus.indexOf(NET.br[k][0]) >= 0 ? NET.br[k][1]
        : t.bus.indexOf(NET.br[k][1]) >= 0 ? NET.br[k][0] : -1;
      if (o < 0) continue;
      const q = toScr(NET.buses[o].x, NET.buses[o].y);
      taken.push(Math.atan2(q[1] - p[1], q[0] - p[0]));
    }
    taken.sort((x, y) => x - y);
    const gaps = taken.map((x, j) => {
      const y = j + 1 < taken.length ? taken[j + 1] : taken[0] + 2 * Math.PI;
      return { mid: (x + y) / 2, w: y - x };
    }).sort((x, y) => y.w - x.w);
    // A bus with both a plant and demand needs two directions that are each
    // clear, not the widest one and then whatever is left: taking them in turn
    // put the city's load arrow in the wedge between its line and its name.
    // So share out one wide gap when it is wide enough, and only fall back to
    // separate gaps when it is not.
    const want = t.gen.length + (t.load > 0.01 ? 1 : 0);
    const dirs = [];
    if (want && gaps[0].w / (want + 1) >= 0.7) {
      const a0 = gaps[0].mid - gaps[0].w / 2;
      for (let j = 1; j <= want; j++) dirs.push(a0 + gaps[0].w * j / (want + 1));
    } else {
      for (let j = 0; j < want; j++) dirs.push(gaps[Math.min(j, gaps.length - 1)].mid);
    }
    let slot = 0;
    const nextDir = () => dirs.length ? dirs[Math.min(slot++, dirs.length - 1)] : -Math.PI / 2;

    if (!shv('sym')) continue;
    t.gen.forEach(g => {
      const a = nextDir(), ux = Math.cos(a), uy = Math.sin(a);
      e.gen.push({ g: g, ux: ux, uy: uy, cx: p[0] + ux * 48, cy: p[1] + uy * 48 });
      hold(p[0] + ux * 48, p[1] + uy * 48, 34, 12);
    });
    if (t.load > 0.01) {
      const mw = t.load * S.load;
      const a = nextDir(), ux = Math.cos(a), uy = Math.sin(a);
      const u = tight ? 5 : Math.max(5.5, Math.min(8, 4.4 + Math.sqrt(mw) * 0.33));
      const tx = p[0] + ux * 48, ty = p[1] + uy * 48;
      const sx = tx + ux * 28, gy = ty + uy * 28 + u * 1.6;
      e.load = { ux: ux, uy: uy, mw: mw, u: u, tx: tx, ty: ty, sx: sx, gy: gy };
      // Only solid shapes are held. A label crossing the thin stub is fine and
      // carries its own background; holding it pushed the city's plant labels
      // down past the town, leaving "using 120 MW" stranded below them.
      hold(sx, gy - u * 1.4, u * 7.2, u * 2.4);       // the town
    }
  }

  for (const e of plan) {
    if (inf) continue;
    const t = e.t, p = e.p;
    // the price goes inside the disc, which is already its own background
    if (shv('price')) {
      ctx.font = '700 17px "Barlow Semi Condensed", sans-serif';
      ctx.fillStyle = css('--ink');
      ctx.fillText('$' + t.p.toFixed(0), p[0], p[1] + 6);
    }

    for (const q of e.gen) {
      const G = NET.gens[q.g], c = FUEL[G.fuel].c, cx = q.cx, cy = q.cy;
      ctx.strokeStyle = c; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p[0] + q.ux * 17, p[1] + q.uy * 17);
      ctx.lineTo(cx - q.ux * 15, cy - q.uy * 15);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7);
      ctx.fillStyle = css('--bg'); ctx.fill();
      ctx.lineWidth = 2.2; ctx.stroke();
      fuelGlyph(G.fuel, cx, cy, c);                 // what kind of plant it is
      const mw = S.pg[q.g].toFixed(0), cap = S.cap[q.g].toFixed(0);
      const ask = '$' + (G.blk.length ? G.blk[0][1] : 0);
      // Shift the label along the stub as well as below it. A plant due right
      // of its bus had a label wide enough to reach back across the disc.
      const lx = cx + q.ux * 40;
      // One box, not two stacked. What a plant makes and what it charges are
      // one fact about one thing, and two boxes with a gap between them took
      // half again the height to say it. Six buses on a phone is still too
      // much, so there the price comes off the diagram: it is in the hover
      // card and in the panel.
      const txt = shv('nums')
        ? (tight ? G.type + ' ' + mw + '/' + cap + ' MW'
          : G.type + ', ' + mw + ' of ' + cap + ' MW at ' + ask)
        : shv('ask')
          ? G.type + ', asks ' + ask
          : G.type;
      const ly = boxAt(txt, lx, cy + 30, '600 12px "Barlow Semi Condensed", sans-serif', c);
      if (PR && !PR.S2.infeasible) {
        const dv = PR.S2.pg[q.g] - S.pg[q.g];
        if (Math.abs(dv) > 0.005)
          boxAt('output ' + dMW(dv) + ' MW', lx, ly + 19,
            '700 12px "Barlow Semi Condensed", sans-serif', css('--acc'), css('--acc'), true);
      }
    }

    if (e.load) {
      const L = e.load, tx = L.tx, ty = L.ty;
      ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p[0] + L.ux * 17, p[1] + L.uy * 17);
      ctx.lineTo(tx - L.ux * 12, ty - L.uy * 12);
      ctx.stroke();
      ctx.beginPath();                              // an arrow leaving the bus
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - L.ux * 13 - L.uy * 6.5, ty - L.uy * 13 + L.ux * 6.5);
      ctx.lineTo(tx - L.ux * 13 + L.uy * 6.5, ty - L.uy * 13 - L.ux * 6.5);
      ctx.closePath();
      ctx.fillStyle = css('--ink'); ctx.fill();
      skyline(L.sx, L.gy, L.u, css('--ink'));       // pointing into a town
      boxAt(shv('nums') ? 'using ' + L.mw.toFixed(0) + ' MW'
        : shv('ask') ? 'needs ' + L.mw.toFixed(0) + ' MW' : 'demand',
        L.sx, L.gy + 18, '600 12px "Barlow Semi Condensed", sans-serif', css('--ink'));
    }
  }
  if (PR) {
    const t = SITE[SITE_OF_BUS[PR.bus]], p = toScr(t.x, t.y);
    boxAt('one more MW wanted here', p[0], p[1] + 34,
      '700 13px "Barlow Semi Condensed", sans-serif', css('--acc'), css('--acc'), true);
  }
}

// ------------------------------------------------------------ hit testing --
function siteNear(sx, sy) {
  let best = null, bd = 16;
  for (const s of SITE) {
    const p = toScr(s.x, s.y), d = Math.hypot(p[0] - sx, p[1] - sy);
    if (d < bd) { bd = d; best = s.i; }
  }
  return best === null ? null : { t: 'site', i: best, d: bd };
}
function brNear(sx, sy) {
  let best = null, bd = 7;
  for (const k of S.F.live) {
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    if (a.sub === b.sub) continue;
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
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
const HINT_MOVE = '<span class="g-fine">Drag to pan, scroll to zoom. Point at a '
  + 'substation or a line to name it.</span><span class="g-coarse">Drag to pan, pinch to '
  + 'zoom. Tap a substation or a line to name it.</span>';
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
  $('legHint').innerHTML = (TOY
    ? (shv('sym') ? 'A circle on a stub is a power station. An arrow leaving a bus is '
      + 'demand. ' : '')
    : 'A coloured ring means a power station. ') + HINT_MOVE;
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
      + '<p>This is a <b>one-line diagram</b>, which is how power engineers actually draw a '
      + 'network. It throws away almost everything: no towers, no three phases, no map. What it '
      + 'keeps is what is joined to what.</p>'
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
    body: '<p>Now the symbols. A circle on a short stub is a <b>generator</b>. An arrow leaving a '
      + 'bus is <b>demand</b>, power being taken away and used.</p>'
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
      + '<p>Two prices now: $20 behind the line, $50 in front of it. A price belongs to a place, '
      + 'which is what the <b>L</b> in LMP is for. The city pays what its own dearest plant '
      + 'charges. Hold on to that number.</p>'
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
      + 'was.</p>'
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
let drag = null, moved = 0;
cv.addEventListener('pointerdown', e => {
  drag = { x: e.clientX, y: e.clientY, cx: cam.x, cy: cam.y }; moved = 0;
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  if (drag) {
    moved = Math.max(moved, Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y));
    const d = panBy(e.clientX - drag.x, e.clientY - drag.y);
    cam.x = drag.cx - d[0]; cam.y = drag.cy - d[1];
    if (moved > 4) touched = true;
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
$('resetBtn').onclick = () => goStep(cur);
$('aboutBtn').onclick = () => $('about').showModal();
$('aboutClose').onclick = () => $('about').close();
$('ver').textContent = VERSION;
$('helloGo').onclick = () => { $('hello').close(); try { localStorage.setItem('gridtown-carolina-hello', '1'); } catch (e) {} };

addEventListener('resize', () => { resize(); if (!touched) fit(); draw(); });
new MutationObserver(() => { cmap = {}; refresh(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

resize(); fit();
let start = 0;
try { start = +localStorage.getItem('gridtown-carolina-step') || 0; } catch (e) {}
goStep(start);
try { if (!localStorage.getItem('gridtown-carolina-hello')) $('hello').showModal(); } catch (e) { $('hello').showModal(); }
