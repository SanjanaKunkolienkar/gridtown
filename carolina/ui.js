// Carolina: the map, the panels and the lesson. Everything that touches the
// DOM lives here; engine.js knows nothing about any of it.
const VERSION = '1.0';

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
const cam = { x: 0, y: 0, s: 3, w: 0, h: 0 };
function toScr(wx, wy) {
  return [(wx - cam.x) * cam.s + cam.w / 2, (cam.y - wy) * cam.s + cam.h / 2];
}
function toWorld(sx, sy) {
  return [(sx - cam.w / 2) / cam.s + cam.x, cam.y - (sy - cam.h / 2) / cam.s];
}
// Frame a window about 70 km across on whatever is congested, so a reader who
// cannot find a 3 km line has a button rather than a hunt.
function showLine(k) {
  const a = BUSES[BR[k][0]], b = BUSES[BR[k][1]];
  cam.x = (a.x + b.x) / 2; cam.y = (a.y + b.y) / 2;
  cam.s = Math.max(1, Math.min(60, cam.w / 70));
  touched = true;
  draw();
}
function fit() {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const s of SUBS) {
    x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x);
    y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
  }
  cam.x = (x0 + x1) / 2; cam.y = (y0 + y1) / 2;
  cam.s = Math.min(cam.w / (x1 - x0 + 40), cam.h / (y1 - y0 + 40));
}
let touched = false;              // has the reader moved the view by hand?
function resize() {
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d);
  ctx.setTransform(d, 0, 0, d, 0, 0);
  cam.w = r.width; cam.h = r.height;
}

// ------------------------------------------------------------- structure --
// One marker per substation. 205 of the 208 carry less than a dollar of price
// difference between their own buses, so a substation can hold one colour
// without hiding anything; the three that do not say so on the hover card.
const SITE = SUBS.map((s, i) => ({ i: i, n: s.n, x: s.x, y: s.y, bus: [], load: 0, gen: [], cap: 0 }));
BUSES.forEach((b, i) => { SITE[b.sub].bus.push(i); SITE[b.sub].load += b.load; });
GENS.forEach((g, i) => { const s = SITE[BUSES[g.bus].sub]; s.gen.push(i); s.cap += g.pmax; });
const SITE_OF_BUS = BUSES.map(b => b.sub);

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

// ------------------------------------------------------------------ state --
let S = null, sel = null, hov = null, cur = 0;
let half = 1;                      // half-range of the price colour scale
let seenSites = new Set(), seenLoad = { lo: false, hi: false }, everBound = false;
let userRate = {}, userOut = [];

function rebuild(cfg) {
  const c = Object.assign({ load: 1, ren: 1 }, cfg || {});
  c.out = userOut.slice();
  c.rate = Object.assign({}, userRate);
  S = newSim(c);
  after();
}
function resolve() {                // same topology, cheap: reuse the factors
  S.cap = new Float64Array(GENS.length);
  for (let i = 0; i < GENS.length; i++) {
    const g = GENS[i], w = g.fuel === 'hydro' || g.fuel === 'solar' || g.fuel === 'wind';
    S.cap[i] = w ? g.pmax * S.ren : g.pmax;
  }
  solve(S);
  after();
}
function after() {
  half = 1;
  if (!S.infeasible && S.lmp) for (const v of S.lmp) half = Math.max(half, Math.abs(v - S.lambda));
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
    const a = BUSES[BR[k][0]], b = BUSES[BR[k][1]];
    if (a.sub === b.sub) continue;                  // a transformer inside one yard
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
    const l = inf ? 0 : loading(S, k);
    const bind = !inf && S.binding.indexOf(k) >= 0;
    const big = a.kv >= 300;
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.lineWidth = (big ? 2.2 : 1) * (bind ? 2.4 : 1);
    ctx.strokeStyle = bind ? css('--bad') : loadColor(l);
    // 295 lines at one weight is a hairball. The 345 kV backbone carries the
    // shape of the state; the 138 kV mesh is texture behind it, until one of
    // its lines starts to matter, and then loading brings it forward.
    ctx.globalAlpha = bind ? 1 : (big ? 0.5 + 0.5 * l : 0.16 + 0.64 * l * l);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (bind) {                                     // a full line gets a halo
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
      ctx.lineWidth = 9; ctx.strokeStyle = css('--bad'); ctx.globalAlpha = 0.17;
      ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  // branches that are out
  for (let k = 0; k < BR.length; k++) {
    if (S.F.live.indexOf(k) >= 0) continue;
    const a = BUSES[BR[k][0]], b = BUSES[BR[k][1]];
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
    const off = inf ? 0 : Math.abs(s.p - S.lambda) / half;
    const notable = off > 0.22 || s.gen.length > 0;
    // Size says how much happens here, so the 70 substations under 10 MW stay
    // small. Only a place worth looking at gets an outline: giving all 208 one
    // doubles the weight of the map for no information.
    let r = Math.max(2.2, Math.min(13, 1.8 + Math.sqrt(s.load + s.cap * 0.35) * 0.52));
    if (!notable) r = Math.min(r, 5.5);
    ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7);
    ctx.fillStyle = inf ? css('--soft') : priceColor(s.p, S.lambda, half);
    ctx.globalAlpha = notable ? 1 : 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (off > 0.22) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = s.p > S.lambda ? css('--dear') : css('--cheap');
      ctx.stroke();
    }
    if (s.gen.length) {                              // a ring means it makes power
      let mw = 0; for (const g of s.gen) mw += inf ? 0 : S.pg[g];
      if (mw > 1) {
        ctx.beginPath(); ctx.arc(p[0], p[1], r + 2.6, 0, 7);
        ctx.lineWidth = 2;
        ctx.strokeStyle = FUEL[GENS[s.gen[0]].fuel] ? FUEL[GENS[s.gen[0]].fuel].c : css('--teal');
        ctx.globalAlpha = .9; ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
  }

  // A full line is the point of the page, and this one is 3 km long on a 250 km
  // map. Mark it at a size that does not depend on the zoom.
  if (!inf) for (const k of S.binding) {
    const a = BUSES[BR[k][0]], b = BUSES[BR[k][1]];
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
  if (hov && hov.t === 'br') { show.push(SITE_OF_BUS[BR[hov.i][0]]); show.push(SITE_OF_BUS[BR[hov.i][1]]); }
  if (sel && sel.t === 'br') { show.push(SITE_OF_BUS[BR[sel.i][0]]); show.push(SITE_OF_BUS[BR[sel.i][1]]); }
  if (!inf) for (const k of S.binding) { show.push(SITE_OF_BUS[BR[k][0]]); show.push(SITE_OF_BUS[BR[k][1]]); }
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
    const a = BUSES[BR[sel.i][0]], b = BUSES[BR[sel.i][1]];
    const p = toScr(a.x, a.y), q = toScr(b.x, b.y);
    ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
    ctx.lineWidth = 3; ctx.strokeStyle = css('--acc'); ctx.stroke();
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
    const a = BUSES[BR[k][0]], b = BUSES[BR[k][1]];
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
      + row('Price', '$' + s.p.toFixed(2) + '/MWh')
      + (hi - lo > 0.5 ? row('across its buses', '$' + lo.toFixed(2) + ' to $' + hi.toFixed(2)) : '')
      + row('Compared with the system', (s.p >= S.lambda ? '+' : '') + (s.p - S.lambda).toFixed(2))
      + (s.load > 0 ? row('Demand', s.load.toFixed(0) + ' MW') : '')
      + (s.gen.length ? row('Generating', mw.toFixed(0) + ' of ' + s.cap.toFixed(0) + ' MW') : '')
      + (s.gen.length ? row('Fuel', [...new Set(s.gen.map(g => FUEL[GENS[g].fuel].n))].join(', ')) : '');
  } else {
    const k = h.i, a = BUSES[BR[k][0]], b = BUSES[BR[k][1]];
    const l = loading(S, k);
    html = '<b>' + SITE[a.sub].n + ' to ' + SITE[b.sub].n + '</b>'
      + row('Voltage', a.kv + ' kV')
      + row('Carrying', Math.abs(S.flow[k]).toFixed(0) + ' of ' + S.rate[k].toFixed(0) + ' MW')
      + row('Full', (l * 100).toFixed(0) + '%')
      + (S.mu[k] ? row('Worth per extra MW', '$' + S.mu[k].toFixed(2) + '/MWh') : '');
  }
  el.innerHTML = html;
  el.hidden = false;
  const r = el.getBoundingClientRect();
  el.style.left = Math.min(cam.w - r.width - 8, sx + 14) + 'px';
  el.style.top = Math.max(4, Math.min(cam.h - r.height - 8, sy - r.height - 10)) + 'px';
}
const row = (k, v) => '<div><span>' + k + '</span><i>' + v + '</i></div>';

// ----------------------------------------------------------- side panels --
function panels() {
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
      GENS.forEach((g, i) => { if (g.fuel === f && S.pg[i] > g.pmin + 1e-6) mc = Math.max(mc, S.mc[i]); });
      h += '<div class="srow"><i>' + FUEL[f].n + '</i>'
        + '<div class="sbar"><span style="width:' + pct.toFixed(1) + '%;background:' + FUEL[f].c + '"></span></div>'
        + '<b>' + e.mw.toFixed(0) + ' MW</b></div>';
    }
    const marg = margFuel();
    h += '<div class="setby">Setting the price: <b>'
      + (marg ? FUEL[marg].n + ', at $' + S.lambda.toFixed(2) + ' per MWh' : 'nothing, everything cheap is free')
      + '</b></div>';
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
    const k = sel.i, a = BUSES[BR[k][0]], b = BUSES[BR[k][1]];
    const out = userOut.indexOf(k) >= 0;
    const l = out ? 0 : loading(S, k);
    d.innerHTML = '<h3>' + SITE[a.sub].n + ' to ' + SITE[b.sub].n + '</h3><div class="kv">'
      + kv('Voltage', a.kv + ' kV')
      + (out ? kv('Status', 'out of service')
        : kv('Carrying', Math.abs(S.flow[k]).toFixed(0) + ' of ' + S.rate[k].toFixed(0) + ' MW ('
          + (l * 100).toFixed(0) + '%)'))
      + (S.mu[k] ? kv('An extra MW would save', '$' + S.mu[k].toFixed(2) + '/MWh') : '')
      + (S.rate[k] !== BR[k][3] ? kv('Built up from', BR[k][3].toFixed(0) + ' MW') : '')
      + '</div>'
      + '<button type="button" data-act="' + (out ? 'in' : 'out') + '">'
      + (out ? 'Put this line back in service' : 'Take this line out of service') + '</button>'
      + (out ? '' : '<button type="button" data-act="wide">Make this line 25% bigger</button>')
      + (S.rate[k] !== BR[k][3] ? '<button type="button" data-act="orig">Back to its real rating</button>' : '');
    d.querySelectorAll('button').forEach(btn => btn.onclick = () => lineAct(k, btn.dataset.act));
  } else {
    const s = SITE[sel.i];
    let mw = 0, cap = 0;
    for (const g of s.gen) { mw += S.pg[g]; cap += S.cap[g]; }
    d.innerHTML = '<h3>' + s.n + '</h3><div class="kv">'
      + kv('Price here', '$' + s.p.toFixed(2) + '/MWh')
      + kv('The system price', '$' + S.lambda.toFixed(2) + '/MWh')
      + kv('Difference', (s.p >= S.lambda ? '+$' : '-$') + Math.abs(s.p - S.lambda).toFixed(2))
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
  GENS.forEach((g, i) => {
    if (S.pg[i] > g.pmin + 1e-6 && S.pg[i] < S.cap[i] - 1e-6 && S.mc[i] > bc) { bc = S.mc[i]; best = g.fuel; }
  });
  return best;
}
function legend() {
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
    $('ramp').style.background = priceColor(S.lambda, S.lambda, half);
    $('legTick').innerHTML = '<span>$' + S.lambda.toFixed(2) + ' per MWh, at every substation</span>';
    return;
  }
  const lo = S.lambda - half, hi = S.lambda + half;
  const stops = [];
  for (let i = 0; i <= 8; i++) {
    const v = lo + (hi - lo) * i / 8;
    stops.push(priceColor(v, S.lambda, half) + ' ' + (i / 8 * 100) + '%');
  }
  $('legTitle').textContent = 'Price, dollars per megawatt hour';
  $('ramp').style.background = 'linear-gradient(90deg,' + stops.join(',') + ')';
  $('legTick').innerHTML = '<span>$' + lo.toFixed(0) + '</span><span>$' + S.lambda.toFixed(2)
    + '</span><span>$' + hi.toFixed(0) + '</span>';
}
function lineAct(k, act) {
  if (act === 'out') { if (userOut.indexOf(k) < 0) userOut.push(k); }
  else if (act === 'in') { userOut = userOut.filter(v => v !== k); }
  else if (act === 'wide') { userRate[k] = (S.rate[k] || BR[k][3]) * 1.25; }
  else if (act === 'orig') { delete userRate[k]; }
  rebuild({ load: S.load, ren: S.ren });
  refresh();
}

// ----------------------------------------------------------- the lesson --
// Each step rebuilds the model from its own config, so its words may assume
// only what that config produces. done() is what lights the Next button.
const BASE = newSim({});
const K0 = BASE.binding.length ? BASE.binding[0] : 0;      // the line that fills first
const SITE_A = SITE_OF_BUS[BR[K0][0]], SITE_B = SITE_OF_BUS[BR[K0][1]];
const NAME_A = SUBS[SITE_A].n, NAME_B = SUBS[SITE_B].n;

// Each step says what it shows. The page starts nearly bare and grows: four
// header numbers, two sliders and two panels on screen at step 1 is more than
// anyone can read, and none of them mean anything yet.
const STEPS = [
  {
    t: 'One price', set: { load: 0.70, ren: 1 },
    show: { lam: 1 },
    body: '<p>To meet demand you run the cheapest generators first. The last one you have to '
      + 'switch on sets the price for everybody.</p>'
      + '<p>Tonight demand is low, nothing on the grid is full, and the whole state pays one '
      + 'number.</p>'
      + det('Why the last one, and not the average?',
        '<p>Because the price answers one question: what would one more megawatt cost? That is '
        + 'whatever the next generator in line charges. Everyone is paid it, including the cheap '
        + 'plants, which is how they earn back what they cost to build.</p>'),
    task: '<span class="g-fine">Point at</span><span class="g-coarse">Tap</span> two substations '
      + 'far apart and read their prices. Same number.',
    done: () => seenSites.size >= 2
  },
  {
    t: 'The stack', set: { load: 0.70, ren: 1 },
    show: { lam: 1, stack: 1, dem: 1 },
    body: '<p><b>What is running</b> is below the map, cheapest fuel first.</p>'
      + '<p>Drag demand and watch it fill from the top. The price follows the dearest thing you '
      + 'had to switch on, and nothing else.</p>'
      + det('Why do coal and gas never reach zero?',
        '<p>Nothing is ever shut down here. A unit that is on has a minimum it must produce, so '
        + 'the bottom of the stack stays lit however cheap demand gets. Deciding what to switch '
        + 'off overnight is a harder problem, and this page does not solve it.</p>'),
    task: 'Take demand down near 40%, then up to 100%. Watch which fuel sets the price at each '
      + 'end.',
    done: () => seenLoad.lo && seenLoad.hi
  },
  {
    t: 'The wire runs out', set: { load: 0.80, ren: 1 },
    help: 'Show me', show: { lam: 1, bind: 1, stack: 1, dem: 1 },
    body: '<p>A line can only carry so much. Once one is full, the cheap generator behind it '
      + 'cannot sell any more, however cheap it is, and something dearer runs instead.</p>'
      + '<p>One line is full already, ringed in red. Push demand up.</p>',
    task: 'Raise demand to 100%.',
    done: () => S.load >= 0.99 && !S.infeasible && S.binding.length > 0
  },
  {
    t: 'A price for every place', set: { load: 1.0, ren: 1 },
    help: 'Take me there', show: { lam: 1, spread: 1, bind: 1, stack: 1, dem: 1 },
    body: '<p>One full line is enough to give all 500 buses a different price. Behind it, where '
      + 'power cannot get out, electricity is nearly free. In front of it, dear.</p>'
      + det('This is not two zones with a border',
        '<p>Every substation gets its own number, and distance from the full line in miles tells '
        + 'you very little. What matters is how much of your power has to cross it, which depends '
        + 'on the shape of the whole network.</p>'),
    task: 'Find the cheapest and the dearest substation. They are ' + NAME_A + ' and ' + NAME_B
      + ', and they are neighbours.',
    done: () => seenSites.has(SITE_A) && seenSites.has(SITE_B)
  },
  {
    t: 'The cheap plant that has to stop', set: { load: 1.0, ren: 1 },
    help: 'Show me the line', show: { lam: 1, spread: 1, bind: 1, stack: 1, dem: 1 },
    body: '<p>Look at the stack. Coal is flat out. Nuclear, less than half the price to run, is '
      + 'not.</p>'
      + '<p>The nuclear units sit behind the full line, so dearer coal makes up the difference. '
      + 'That is what congestion costs.</p>'
      + det('Nobody chose this',
        '<p>No operator decided to back down the cheap plant. The grid simply cannot carry any '
        + 'more of its output to where the demand is, and the optimisation finds the cheapest way '
        + 'to live with that. Congestion is not a fee anybody charges. It is cheap power that '
        + 'cannot get out.</p>'),
    task: '<span class="g-fine">Click</span><span class="g-coarse">Tap</span> the ringed red line '
      + 'and read what one more megawatt of room on it would be worth.',
    done: () => sel && sel.t === 'br' && S.binding.indexOf(sel.i) >= 0
  },
  {
    t: 'Who pays what', set: { load: 1.0, ren: 1 },
    show: { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1 },
    body: '<p>Buyers pay the price where they are. Sellers are paid the price where they are. '
      + 'Those are now different numbers, so demand pays more in total than generators '
      + 'receive.</p>'
      + '<p>The gap is in <b>Who pays what</b> below. Push demand up and watch it grow.</p>'
      + det('Where does that money go?',
        '<p>Not to anyone who ran a plant. It belongs to whoever owns the full line, and in a real '
        + 'market it is paid out to the people holding financial rights on it. It is the clearest '
        + 'signal in the system that a wire is too small.</p>'),
    task: 'Move demand between 90% and 110%.',
    done: () => S.load >= 1.05
  },
  {
    t: 'So build a bigger line', set: { load: 1.0, ren: 1 },
    help: 'Show me the line', show: { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1 },
    body: '<p>Select the full line and make it bigger. The spread falls.</p>'
      + '<p>Keep going. It stops helping almost at once, because the queue has moved: a different '
      + 'line out of the same substation is now the full one. That is why grid planning is '
      + 'hard.</p>'
      + det('One more lever: the weather',
        '<p>Hydro and solar cost nothing to run, so they always go first. When there is less of '
        + 'them, something dearer takes their place and the grid congests exactly as it does when '
        + 'demand rises. Low water does the same thing to prices as a hot afternoon.</p>'),
    task: 'Widen the full line until making it bigger stops helping.',
    done: () => Object.keys(userRate).length > 0 && S.binding.length > 0 && S.binding.indexOf(K0) < 0
  }
];
const SHOW_ALL = { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1 };
function det(q, a) { return '<details><summary>' + q + '</summary>' + a + '</details>'; }

function goStep(i) {
  cur = Math.max(0, Math.min(STEPS.length - 1, i));
  const st = STEPS[cur];
  sel = null; hov = null;
  seenSites = new Set(); seenLoad = { lo: false, hi: false }; everBound = false;
  userRate = {}; userOut = [];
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
    + '<div class="task"><b>Try this</b>' + st.task + '</div>'
    + '<div class="nav">'
    + (cur > 0 ? '<button type="button" id="prevB">Back</button>' : '')
    + (st.help && !S.infeasible && S.binding.length ? '<button type="button" id="helpB">' + st.help + '</button>' : '')
    + '<button type="button" id="nextB" class="next">'
    + (cur === STEPS.length - 1 ? 'Start again' : 'Next') + '</button></div>'
    + (sh.dem || sh.wx ? '<div class="ctrls">'
      + (sh.dem ? '<div class="ctrl"><label for="dem">Demand</label><output id="demO"></output>'
        + '<input id="dem" type="range" min="40" max="112" step="1">'
        + '<small>As a share of the case\'s own peak, 7,751 MW</small></div>' : '')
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
  if ($('wx')) $('wx').oninput = e => { S.ren = +e.target.value / 100; resolve(); refresh(); };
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
    cam.x = drag.cx - (e.clientX - drag.x) / cam.s;
    cam.y = drag.cy + (e.clientY - drag.y) / cam.s;
    if (moved > 4) touched = true;
    draw(); return;
  }
  const h = hit(sx, sy);
  const same = h && hov && h.t === hov.t && h.i === hov.i;
  hov = h;
  if (h && h.t === 'site') { seenSites.add(h.i); }
  hcard(h, sx, sy);
  if (!same) refresh(); else draw();
});
cv.addEventListener('pointerup', e => {
  const r = cv.getBoundingClientRect();
  if (drag && moved <= 4) {
    sel = hit(e.clientX - r.left, e.clientY - r.top);
    if (sel && sel.t === 'site') seenSites.add(sel.i);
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
