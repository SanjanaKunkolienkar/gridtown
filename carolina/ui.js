// Carolina: the map, the panels and the lesson. Everything that touches the
// DOM lives here; engine.js knows nothing about any of it.
const VERSION = '3.2';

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
const cam = { x: 0, y: 0, s: 3, w: 0, h: 0, ox: 0, oy: 0 };
const YAW = Math.PI / 4, TILT = 0.52, EXAG = 22;
const cYaw = Math.cos(YAW), sYaw = Math.sin(YAW);
const LIFT = 0.1;                       // a site stands this far proud of the ground
let D3 = false;
function iso(wx, wy, z) {
  const dx = wx - cam.x, dy = cam.y - wy;
  const u = dx * cYaw - dy * sYaw, v = dx * sYaw + dy * cYaw;
  return [cam.w / 2 + u * cam.s + cam.ox,
    cam.h / 2 + v * cam.s * TILT - z * cam.s * EXAG + cam.oy];
}
function toScr(wx, wy) {
  if (D3) return iso(wx, wy, gz(wx, wy) + LIFT);
  return [(wx - cam.x) * cam.s + cam.w / 2, (cam.y - wy) * cam.s + cam.h / 2];
}
// The inverse of the ground plane at z = 0. Good enough for panning and for
// zooming at the pointer; nothing needs to invert the height.
function toWorld(sx, sy) {
  if (!D3) return [(sx - cam.w / 2) / cam.s + cam.x, cam.y - (sy - cam.h / 2) / cam.s];
  const u = (sx - cam.w / 2 - cam.ox) / cam.s;
  const v = (sy - cam.h / 2 - cam.oy) / (cam.s * TILT);
  return [cam.x + u * cYaw + v * sYaw, cam.y - (v * cYaw - u * sYaw)];
}
// A drag is a screen delta, so it needs the same inverse without the origin.
function panBy(ddx, ddy) {
  if (!D3) return [ddx / cam.s, -ddy / cam.s];
  const u = ddx / cam.s, v = ddy / (cam.s * TILT);
  return [u * cYaw + v * sYaw, -(v * cYaw - u * sYaw)];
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
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const s of SITE) {
    x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x);
    y0 = Math.min(y0, s.y); y1 = Math.max(y1, s.y);
  }
  cam.x = (x0 + x1) / 2; cam.y = (y0 + y1) / 2;
  cam.ox = cam.oy = 0;
  if (D3) return fit3();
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
// Framing a diorama is not framing a rectangle: the plinth projects to a
// diamond and the hills push its top edge up by an amount that depends on the
// scale being solved for. So measure the projection at a trial scale, take the
// ratio, then recentre with a screen offset, which is what ox and oy are for.
// Two things to frame, and not the same one. The mesh has to fit top to
// bottom, because that is where the hills and the plinth are. The content has
// to fit side to side. They differ because the network runs down the
// diamond's diagonal: the diamond's left and right corners then hold nothing
// but plinth, and framing the whole of it left the two buses spanning 530 px
// of a 1060 px canvas with scenery either side. So the corners are allowed to
// run off the edges, and the scale is whichever of the two rules binds first.
function fit3() {
  const T = TG, mx = Math.min(76, cam.w * 0.07), my = Math.min(30, cam.h * 0.035);
  const mesh = [], con = [];
  const X = i => T.x0 + i * TCELL, Y = j => T.y0 + j * TCELL;
  for (let j = 0; j < T.ny; j += Math.max(1, (T.ny - 1) >> 3)) {
    for (let i = 0; i < T.nx; i += Math.max(1, (T.nx - 1) >> 3)) {
      mesh.push([X(i), Y(j), T.h[j * T.nx + i]]);
      mesh.push([X(i), Y(j), T.lo - TDEEP]);
    }
  }
  // A prop's own footprint, not just the spot it stands on. Framing the spots
  // put half the coal plant off the left edge of a phone, because the hall
  // reaches 5 km west of the point the label hangs from.
  const near = (x, y, rx, ry, z) => {
    const g = gz(x, y);
    con.push([x - rx, y - ry, g], [x + rx, y + ry, g],
      [x - rx, y + ry, g + z], [x + rx, y - ry, g + z]);
  };
  for (const t of SITE) {
    con.push([t.x, t.y, gz(t.x, t.y) + LIFT]);
    const n = t.gen.length;
    t.gen.forEach((g, j) => {
      const q = genSpot(t, j, n);
      near(q[0], q[1], 6, 4, 10.5 * VK);                      // hall and stack
    });
    if (t.load > 0.01) {
      const q = townSpot(t);
      near(q[0], q[1], 9, 9, 2 * VK);                         // the whole town
    }
  }
  const box = list => {
    let ax = 1e9, bx = -1e9, ay = 1e9, by = -1e9;
    for (const q of list) {
      const r = iso(q[0], q[1], q[2]);
      ax = Math.min(ax, r[0]); bx = Math.max(bx, r[0]);
      ay = Math.min(ay, r[1]); by = Math.max(by, r[1]);
    }
    return [ax, bx, ay, by];
  };
  cam.s = 1; cam.ox = cam.oy = 0;
  const m0 = box(mesh), c0 = box(con.length ? con : mesh);
  // iso() adds the canvas centre, so the spans are what matter, not the values
  cam.s = Math.max(0.2, Math.min(60,
    Math.min((cam.w - 2 * mx) / Math.max(c0[1] - c0[0], 1e-6),
      (cam.h - 2 * my) / Math.max(m0[3] - m0[2], 1e-6))));
  const m1 = box(mesh), c1 = box(con.length ? con : mesh);
  cam.ox = cam.w / 2 - (c1[0] + c1[1]) / 2;           // content, left to right
  cam.oy = cam.h / 2 - (m1[2] + m1[3]) / 2;           // the model, top to bottom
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
  D3 = !!net.terrain;
  TG = null;
  if (D3) buildTerrain(net);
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

// ------------------------------------------------------------ the ground --
// Invented, and it says so. No network on this page has a geography, and
// nothing here is read by the model: what sets a price is reactance and a
// line's rating, not where a hill is. It is a diorama for a lesson that talks
// about a coalfield and a city, built the way `oahu/` builds its island, by
// hand rather than by sharing code, because the two pages share none.
// km: a cell, the margin, the plinth. The margin is what the props need and no
// more, 15 km out from the bus plus the hall itself: the diamond's own corners
// are no longer framed, so paying for them in ground was paying twice.
const TCELL = 1.6, TPAD = 21, TDEEP = 0.22;
let TG = null;
function hNoise(x, y) {
  return Math.sin(x * 0.047 + 0.7) * Math.cos(y * 0.039 - 1.3)
    + Math.sin(x * 0.101 - 2.1) * Math.cos(y * 0.086 + 0.4) * 0.45
    + Math.sin((x + y) * 0.030 + 2.6) * 0.5
    + Math.sin((x - y) * 0.071 - 0.9) * 0.3;
}
const hRaw = (x, y) => Math.max(0.03, hNoise(x, y) * 0.34 + 0.40);
function buildTerrain(net) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const t of net.subs) {
    x0 = Math.min(x0, t.x); x1 = Math.max(x1, t.x);
    y0 = Math.min(y0, t.y); y1 = Math.max(y1, t.y);
  }
  x0 -= TPAD; x1 += TPAD; y0 -= TPAD; y1 += TPAD;
  const nx = Math.round((x1 - x0) / TCELL) + 1, ny = Math.round((y1 - y0) / TCELL) + 1;
  const h = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) h[j * nx + i] = hRaw(x0 + i * TCELL, y0 + j * TCELL);
  }
  // A substation is built on ground somebody levelled, and a plant standing on
  // a 1 in 2 slope looks like a mistake. Ease each site's own patch flat.
  for (const t of net.subs) {
    const z = hRaw(t.x, t.y), r = 13;
    const ia = Math.max(0, Math.floor((t.x - r - x0) / TCELL));
    const ib = Math.min(nx - 1, Math.ceil((t.x + r - x0) / TCELL));
    const ja = Math.max(0, Math.floor((t.y - r - y0) / TCELL));
    const jb = Math.min(ny - 1, Math.ceil((t.y + r - y0) / TCELL));
    for (let j = ja; j <= jb; j++) {
      for (let i = ia; i <= ib; i++) {
        const d = Math.hypot(x0 + i * TCELL - t.x, y0 + j * TCELL - t.y);
        if (d >= r) continue;
        const w = 0.5 * (1 + Math.cos(Math.PI * d / r));
        const k = j * nx + i;
        h[k] = h[k] * (1 - w) + z * w;
      }
    }
  }
  // Light a 2 km cell by its own gradient and the slopes come out as speckle,
  // because the sampling noise is as big as the landform. Blur the normals,
  // not the geometry: the mesh keeps h, the shading reads hs.
  let hs = h;
  for (let pass = 0; pass < 2; pass++) {
    const o = hs, n = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        let t = 0, c = 0;
        for (let b = -1; b <= 1; b++) {
          for (let a = -1; a <= 1; a++) {
            const u = i + a, v = j + b;
            if (u < 0 || v < 0 || u >= nx || v >= ny) continue;
            t += o[v * nx + u]; c++;
          }
        }
        n[j * nx + i] = t / c;
      }
    }
    hs = n;
  }
  let lo = 1e9, hi = -1e9;
  for (let k = 0; k < h.length; k++) { lo = Math.min(lo, h[k]); hi = Math.max(hi, h[k]); }
  TG = { x0: x0, y0: y0, nx: nx, ny: ny, h: h, hs: hs, lo: lo, hi: hi };
}
function gz(x, y) {
  if (!TG) return 0;
  const u = (x - TG.x0) / TCELL, v = (y - TG.y0) / TCELL;
  const i = Math.max(0, Math.min(TG.nx - 2, Math.floor(u)));
  const j = Math.max(0, Math.min(TG.ny - 2, Math.floor(v)));
  const fu = Math.max(0, Math.min(1, u - i)), fv = Math.max(0, Math.min(1, v - j));
  const H = TG.h, n = TG.nx;
  return (H[j * n + i] * (1 - fu) + H[j * n + i + 1] * fu) * (1 - fv)
    + (H[(j + 1) * n + i] * (1 - fu) + H[(j + 1) * n + i + 1] * fu) * fv;
}
// One colour, lit. Bands of colour by height came first and were a mistake
// here: oahu can afford them because a 327 m cell makes a contour read as
// landform, but at this size the band edges came out as sawtooth terraces
// louder than the hills they were drawn on. So the relief is carried by the
// light alone, like a clay model, with height folded into the same ramp
// rather than given edges of its own. Precomputed: one lookup per cell.
const LAND_L = '#c3cdb6', LAND_D = '#2d3f3c';
// Nine steps of light terraced a smooth landscape into contour stripes, which
// is the same mistake as the colour bands wearing a different hat. The run of
// equal cells still merges, so the only cost of a finer ramp is a few more
// runs a row.
const LITE = 28;
function shade(hex, k) {
  const v = parseInt(hex.slice(1), 16);
  const f = c => Math.max(0, Math.min(255,
    Math.round(k > 1 ? c + (255 - c) * (k - 1) : c * k)));
  return 'rgb(' + f(v >> 16) + ',' + f((v >> 8) & 255) + ',' + f(v & 255) + ')';
}
let TCOL = null, TCOLDark = null;
function tcols() {
  const d = dark();
  if (d ? TCOLDark : TCOL) return d ? TCOLDark : TCOL;
  const out = [];
  for (let q = 0; q < LITE; q++) {
    out[q] = shade(d ? LAND_D : LAND_L, 0.76 + q / (LITE - 1) * 0.42);
  }
  if (d) TCOLDark = out; else TCOL = out;
  return out;
}
function fillP(pts, col) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = col; ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 0.7; ctx.stroke();   // hairline seams
}
// ------------------------------------------------------------ what stands --
// Boxes on the ground, the way oahu draws its props: only the two side faces
// turned toward the camera, each lit by a fixed sun, and a lid. Heights are
// written in VK, which is a plan kilometre's worth of screen height, because
// z goes through the same EXAG the terrain needs and a house given a real
// kilometre would stand taller than the mountain.
const VK = 1 / EXAG;
// Nearer means larger v, and v rises with x and FALLS with y, so the camera
// sits off toward +x and -y: the faces it can see are the one at max x and
// the one at MIN y. Oahu's y runs the other way, and taking its two lines
// unchanged drew the back of every box and gave both visible faces the same
// shade, so the props came out as flat grey wedges. The sun's y term flips
// with the axis for the same reason.
const faceY3 = (y, d) => [y, -1];
const faceX3 = (x, w) => [x + w, 1];
const lightOf3 = (nx, ny) => 0.66 + 0.3 * Math.max(0, -0.55 * nx - 0.83 * ny);
function box3(x, y, w, d, h, c, z) {
  const fy = faceY3(y, d), fx = faceX3(x, w);
  fillP([iso(x, fy[0], z), iso(x + w, fy[0], z),
    iso(x + w, fy[0], z + h), iso(x, fy[0], z + h)], shade(c, lightOf3(0, fy[1])));
  fillP([iso(fx[0], y, z), iso(fx[0], y + d, z),
    iso(fx[0], y + d, z + h), iso(fx[0], y, z + h)], shade(c, lightOf3(fx[1], 0)));
  fillP([iso(x, y, z + h), iso(x + w, y, z + h),
    iso(x + w, y + d, z + h), iso(x, y + d, z + h)], shade(c, 1.07));
}
const CBODY = () => dark() ? '#53606a' : '#ddd7c9';
const CROOF = () => dark() ? '#8a5048' : '#b4705c';   // terracotta: it reads as a house
function house3(x, y, k) {
  const w = 3.0 * k, d = 3.0 * k, h = 1.9 * k * VK, r = 1.3 * k * VK, z = gz(x, y);
  const c = CBODY(), rf = CROOF();
  box3(x, y, w, d, h, c, z);
  const yf = y - 0.25, yb = y + d + 0.25;            // front is the smaller y
  const mid = y + d / 2;
  fillP([iso(x - .2, yb, z + h), iso(x + w + .2, yb, z + h),
    iso(x + w + .2, mid, z + h + r), iso(x - .2, mid, z + h + r)], shade(rf, 0.8));
  const fx = faceX3(x, w);
  fillP([iso(fx[0], y, z + h), iso(fx[0], y + d, z + h),
    iso(fx[0], mid, z + h + r)], shade(c, lightOf3(fx[1], 0) - 0.06));
  fillP([iso(x - .2, yf, z + h), iso(x + w + .2, yf, z + h),
    iso(x + w + .2, mid, z + h + r), iso(x - .2, mid, z + h + r)], rf);
}
// A station: a hall, and whatever stands on top of it says which fuel it is.
function plant3(x, y, fuel) {
  const z = gz(x, y), c = CBODY(), accent = FUEL[fuel] ? FUEL[fuel].c : c;
  if (fuel === 'wind') {
    for (let i = 0; i < 3; i++) {
      const tx = x + (i - 1) * 5.2, ty = y - (i - 1) * 1.4, g = gz(tx, ty), hh = 7.4 * VK;
      box3(tx, ty, 0.75, 0.75, hh, c, g);
      const o = iso(tx + 0.37, ty + 0.37, g + hh);
      ctx.strokeStyle = shade(accent, 0.9); ctx.lineWidth = 1.7; ctx.lineCap = 'round';
      for (let b = 0; b < 3; b++) {
        const a = -Math.PI / 2 + b * 2 * Math.PI / 3;
        ctx.beginPath(); ctx.moveTo(o[0], o[1]);
        ctx.lineTo(o[0] + Math.cos(a) * 9, o[1] + Math.sin(a) * 9); ctx.stroke();
      }
      ctx.lineCap = 'butt';
    }
    return;
  }
  // Centred on the spot, so the spot is also where a label can hang from.
  const hx = x - 4.5, hy = y - 3;
  box3(hx, hy, 9, 6, 2.5 * VK, c, z);                  // the hall
  const stacks = fuel === 'coal' ? [[0.9, 0.7], [3.4, 0.7]] : [[1.2, 0.8]];
  for (const q of stacks) {
    const sx = hx + q[0], sy = hy + q[1], hh = 7.6 * VK;
    box3(sx, sy, 1.25, 1.25, hh, c, z + 2.5 * VK);
    box3(sx - 0.15, sy - 0.15, 1.55, 1.55, 0.8 * VK, accent, z + 2.5 * VK + hh - 0.8 * VK);
  }
  if (fuel !== 'coal') box3(hx + 6.2, hy + 3.6, 2.4, 2.4, 3.4 * VK, c, z);
}
// Where a thing stands, in the projection rather than in the world, so that
// plants sit behind their substation and the town in front of it whatever
// direction the network happens to run.
function offProj(t, U, V) {
  return [t.x + U * cYaw + V * sYaw, t.y + U * sYaw - V * cYaw];
}
// Plants stand behind their substation and the town in front of it, far
// enough out that neither crowds the price disc or the name above it.
const genSpot = (t, j, n) => offProj(t, (j - (n - 1) / 2) * 19, -21);
const townSpot = t => offProj(t, 0, 23);
function props() {
  const list = [];
  for (const t of SITE) {
    const n = t.gen.length;
    t.gen.forEach((g, j) => {
      const q = genSpot(t, j, n), f = NET.gens[g].fuel;
      list.push({ d: q[0] - q[1], go: () => plant3(q[0], q[1], f) });
    });
    if (t.load > 0.01) {
      const c = townSpot(t);
      const k = Math.max(3, Math.min(10, Math.round(t.load * S.load / 16)));
      for (let i = 0; i < k; i++) {
        const a = i * 2.39996, r = 1.6 + 3.6 * Math.sqrt(i);   // a steady scatter
        const hx = c[0] + Math.cos(a) * r, hy = c[1] + Math.sin(a) * r;
        const k = 0.82 + 0.36 * ((i * 0.6180339) % 1);         // not all one size
        list.push({ d: hx - hy, go: () => house3(hx, hy, k) });
      }
    }
  }
  list.sort((a, b) => a.d - b.d);                      // back to front
  for (const q of list) q.go();
}

// A span is a straight line only on a flat map. Over terrain it hangs between
// two towers and is held clear of the ground beneath it, the same rule oahu
// uses, so a conductor never dives into a hillside.
const TOWER = 0.34, CLEAR = 0.19;
function spanPts(a, b) {
  if (!D3) return [toScr(a.x, a.y), toScr(b.x, b.y)];
  const za = gz(a.x, a.y) + TOWER, zb = gz(b.x, b.y) + TOWER, out = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    out.push(iso(x, y, Math.max(za + (zb - za) * t, gz(x, y) + CLEAR)));
  }
  return out;
}
function pathOf(pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
}
function pylons(a, b) {
  const za = gz(a.x, a.y) + TOWER, zb = gz(b.x, b.y) + TOWER;
  const km = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.round(km / 15));
  ctx.strokeStyle = css('--mute'); ctx.lineWidth = 1.7; ctx.globalAlpha = 0.8;
  for (let i = 1; i < n; i++) {
    const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    const g = gz(x, y), z = Math.max(za + (zb - za) * t, g + CLEAR);
    const f = iso(x, y, g), h = iso(x, y, z);
    ctx.beginPath(); ctx.moveTo(f[0], f[1]); ctx.lineTo(h[0], h[1]); ctx.stroke();
    ctx.beginPath();                                 // a crossarm, so it reads
    ctx.moveTo(h[0] - 7, h[1] + 4); ctx.lineTo(h[0] + 7, h[1] + 4); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function ground() {
  const T = TG, nx = T.nx, ny = T.ny, H = T.h, HS = T.hs, col = tcols();
  const span = Math.max(1e-6, T.hi - T.lo);
  const Lx = -0.41, Ly = 0.62, Lz = 0.67;
  const X = i => T.x0 + i * TCELL, Y = j => T.y0 + j * TCELL;
  // Back to front. v rises with x and falls with y, so near is low j, high i.
  for (let j = ny - 2; j >= 0; j--) {
    let ra = -1, rb = -1, key = -1;
    const flush = () => {
      if (ra < 0) return;
      const pts = [];
      for (let t = ra; t <= rb + 1; t++) pts.push(iso(X(t), Y(j), H[j * nx + t]));
      for (let t = rb + 1; t >= ra; t--) pts.push(iso(X(t), Y(j + 1), H[(j + 1) * nx + t]));
      fillP(pts, col[key]);
      ra = -1;
    };
    for (let i = 0; i < nx - 1; i++) {
      const k = j * nx + i;
      const s00 = HS[k], s10 = HS[k + 1], s01 = HS[k + nx], s11 = HS[k + nx + 1];
      // Light the relief that is drawn, not the relief that is modelled. The
      // ground falls 0.9 km over 100, so its true normals are all but flat
      // and the hills came out unshaded; EXAG is what the eye is being shown.
      const gx = EXAG * (s10 + s11 - s00 - s01) / (2 * TCELL);
      const gy = EXAG * (s01 + s11 - s00 - s10) / (2 * TCELL);
      const m = Math.sqrt(gx * gx + gy * gy + 1);
      const lit = (-gx * Lx - gy * Ly + Lz) / m;
      const mean = (H[k] + H[k + 1] + H[k + nx] + H[k + nx + 1]) / 4;
      const t = lit * 0.84 + (mean - T.lo) / span * 0.16;
      const c = Math.max(0, Math.min(LITE - 1, Math.round(t * (LITE - 1))));
      if (c !== key) { flush(); key = c; ra = i; }
      rb = i;
    }
    flush();
  }
  // The plinth. Two of its four walls face the camera: the low-y edge and the
  // high-x edge. Without them the mesh looks like a torn sheet.
  const wall = shade(dark() ? '#1b2628' : '#b3b3a4', 1);
  const wall2 = shade(dark() ? '#141d1f' : '#a3a396', 1);
  const base = T.lo - TDEEP;
  for (let i = 0; i < nx - 1; i++) {
    fillP([iso(X(i), Y(0), H[i]), iso(X(i + 1), Y(0), H[i + 1]),
      iso(X(i + 1), Y(0), base), iso(X(i), Y(0), base)], wall);
  }
  for (let j = 0; j < ny - 1; j++) {
    const i = nx - 1;
    fillP([iso(X(i), Y(j), H[j * nx + i]), iso(X(i), Y(j + 1), H[(j + 1) * nx + i]),
      iso(X(i), Y(j + 1), base), iso(X(i), Y(j), base)], wall2);
  }
}

// --------------------------------------------------- pictures of a place --
// Only the small networks use these. A circle on a stub says "a generator is
// here", which is correct and tells a reader nothing about the place; the
// lesson talks about a coalfield, a wind farm and a city as places, so the
// diagram should look like it is talking about the same things. They are
// drawn at a fixed size in screen pixels, like every other toy label.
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

function rebuild(cfg) {
  const c = Object.assign({ load: 1, ren: 1, net: NET_SC }, cfg || {});
  c.out = userOut.slice();
  c.rate = Object.assign({}, userRate);
  if (c.net !== NET) setNet(c.net);
  S = newSim(c);
  after();
}
function resolve() {                // same topology, cheap: reuse the factors
  S.cap = new Float64Array(NET.gens.length);
  for (let i = 0; i < NET.gens.length; i++) {
    const g = NET.gens[i], w = g.fuel === 'hydro' || g.fuel === 'solar' || g.fuel === 'wind';
    S.cap[i] = w ? g.pmax * S.ren : g.pmax;
  }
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
  if (D3) { ground(); props(); }
  const inf = !!S.infeasible;

  // branches
  for (const k of S.F.live) {
    const a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
    if (a.sub === b.sub) continue;                  // a transformer inside one yard
    const pts = spanPts(a, b), p = pts[0], q = pts[pts.length - 1];
    const l = inf ? 0 : loading(S, k);
    const bind = !inf && S.binding.indexOf(k) >= 0;
    const big = a.kv >= 300;
    if (D3) pylons(a, b);
    pathOf(pts);
    ctx.lineWidth = TOY ? (bind ? 7 : 4) : (big ? 2.2 : 1) * (bind ? 2.4 : 1);
    ctx.strokeStyle = bind ? css('--bad') : loadColor(l);
    // 295 lines at one weight is a hairball. The 345 kV backbone carries the
    // shape of the state; the 138 kV mesh is texture behind it, until one of
    // its lines starts to matter, and then loading brings it forward.
    ctx.globalAlpha = TOY ? 1 : bind ? 1 : (big ? 0.5 + 0.5 * l : 0.16 + 0.64 * l * l);
    ctx.stroke();
    ctx.globalAlpha = 1;
    if (bind) {                                     // a full line gets a halo
      pathOf(pts);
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
    ctx.fillStyle = inf ? css('--soft') : priceColor(s.p, pmid, half);
    ctx.globalAlpha = notable ? 1 : 0.72;
    ctx.fill();
    ctx.globalAlpha = 1;
    if (TOY) { ctx.lineWidth = 2; ctx.strokeStyle = css('--ink'); ctx.globalAlpha = .35; ctx.stroke(); ctx.globalAlpha = 1; }
    else if (off > 0.22) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = s.p > pmid ? css('--dear') : css('--cheap');
      ctx.stroke();
    }
    if (s.gen.length) {                              // a ring means it makes power
      let mw = 0; for (const g of s.gen) mw += inf ? 0 : S.pg[g];
      if (mw > 1) {
        ctx.beginPath(); ctx.arc(p[0], p[1], r + 2.6, 0, 7);
        ctx.lineWidth = 2;
        ctx.strokeStyle = FUEL[NET.gens[s.gen[0]].fuel] ? FUEL[NET.gens[s.gen[0]].fuel].c : css('--teal');
        ctx.globalAlpha = .9; ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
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

    // In the diorama the plant and the town are real things standing on the
    // ground, so a label belongs under whichever one it describes. There is
    // no stub to hang it from and no symbol to draw: the building is the
    // symbol. On a flat network the stub and the glyph are still the only
    // way to say what is here.
    const ng = t.gen.length;
    t.gen.forEach((g, j) => {
      if (D3) {
        const q = genSpot(t, j, ng), r = iso(q[0], q[1], gz(q[0], q[1]));
        e.gen.push({ g: g, ux: 0, uy: 1, cx: r[0], cy: r[1] + 2 });
        hold(r[0], r[1] - 16, 48, 44);
        return;
      }
      const a = nextDir(), ux = Math.cos(a), uy = Math.sin(a);
      e.gen.push({ g: g, ux: ux, uy: uy, cx: p[0] + ux * 48, cy: p[1] + uy * 48 });
      hold(p[0] + ux * 48, p[1] + uy * 48, 34, 12);
    });
    if (t.load > 0.01) {
      const mw = t.load * S.load;
      if (D3) {
        const q = townSpot(t), r = iso(q[0], q[1], gz(q[0], q[1]));
        e.load = { ux: 0, uy: 1, mw: mw, u: 0, tx: r[0], ty: r[1], sx: r[0], gy: r[1] + 8 };
        hold(r[0], r[1] - 8, 62, 36);
        continue;
      }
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
    ctx.font = '700 17px "Barlow Semi Condensed", sans-serif';
    ctx.fillStyle = css('--ink');
    ctx.fillText('$' + t.p.toFixed(0), p[0], p[1] + 6);

    for (const q of e.gen) {
      const G = NET.gens[q.g], c = FUEL[G.fuel].c, cx = q.cx, cy = q.cy;
      if (!D3) {
        ctx.strokeStyle = c; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p[0] + q.ux * 17, p[1] + q.uy * 17);
        ctx.lineTo(cx - q.ux * 15, cy - q.uy * 15);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, 15, 0, 7);
        ctx.fillStyle = css('--bg'); ctx.fill();
        ctx.lineWidth = 2.2; ctx.stroke();
        fuelGlyph(G.fuel, cx, cy, c);               // what kind of plant it is
      }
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
      boxAt(tight ? G.type + ' ' + mw + '/' + cap + ' MW'
        : G.type + ', ' + mw + ' of ' + cap + ' MW at ' + ask,
        lx, cy + 30, '600 12px "Barlow Semi Condensed", sans-serif', c);
    }

    if (e.load) {
      const L = e.load, tx = L.tx, ty = L.ty;
      if (!D3) {
        ctx.strokeStyle = css('--ink'); ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p[0] + L.ux * 17, p[1] + L.uy * 17);
        ctx.lineTo(tx - L.ux * 12, ty - L.uy * 12);
        ctx.stroke();
        ctx.beginPath();                            // an arrow leaving the bus
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - L.ux * 13 - L.uy * 6.5, ty - L.uy * 13 + L.ux * 6.5);
        ctx.lineTo(tx - L.ux * 13 + L.uy * 6.5, ty - L.uy * 13 - L.ux * 6.5);
        ctx.closePath();
        ctx.fillStyle = css('--ink'); ctx.fill();
        skyline(L.sx, L.gy, L.u, css('--ink'));     // pointing into a town
      }
      boxAt('using ' + L.mw.toFixed(0) + ' MW', L.sx, L.gy + 18,
        '600 12px "Barlow Semi Condensed", sans-serif', css('--ink'));
    }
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
      + row('Price', '$' + s.p.toFixed(2) + '/MWh')
      + (hi - lo > 0.5 ? row('across its buses', '$' + lo.toFixed(2) + ' to $' + hi.toFixed(2)) : '')
      + (TOY ? '' : row('Compared with the system', (s.p >= S.lambda ? '+' : '') + (s.p - S.lambda).toFixed(2)))
      + (s.load > 0 ? row('Demand', s.load.toFixed(0) + ' MW') : '')
      + (s.gen.length ? row('Generating', mw.toFixed(0) + ' of ' + s.cap.toFixed(0) + ' MW') : '')
      + (s.gen.length ? row('Fuel', [...new Set(s.gen.map(g => FUEL[NET.gens[g].fuel].n))].join(', ')) : '');
  } else {
    const k = h.i, a = NET.buses[NET.br[k][0]], b = NET.buses[NET.br[k][1]];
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
  $('legHint').innerHTML = (D3
    ? 'The buildings are the power stations, the houses are the demand. '
    : TOY
      ? 'A circle on a stub is a power station. An arrow leaving a bus is demand. '
      : 'A coloured ring means a power station. ') + HINT_MOVE;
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
const SHOW_ALL = { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1 };
function det(q, a) { return '<details><summary>' + q + '</summary>' + a + '</details>'; }

// Each step says which network it runs on and what it shows. The lesson walks
// three buses, then six, then five hundred: the small ones exist because the
// real case can show congestion but cannot teach it, and the idea that power
// takes every path at once needs a network you can follow with a pencil.
const STEPS = [
  // ---- two buses ----------------------------------------------------------
  {
    t: 'One line, one price', set: { net: NET_2, load: 0.40 },
    show: { spread: 1 },
    body: '<p>A coalfield that will sell power for $20 a megawatt hour, a city that needs 48 of '
      + 'them tonight, and one line between. The city has a gas plant of its own, but it charges '
      + '$50, so it stays off.</p>'
      + '<p>Everybody pays $20: what the last megawatt cost to make.</p>'
      + det('Why the last one, and not the average?',
        '<p>A price answers one question: what would one more megawatt cost? That is whatever the '
        + 'next generator in line charges. Everyone is paid it, including plants that cost less, '
        + 'which is how they earn back what they cost to build. A system that paid each generator '
        + 'its own running cost would never get anything built.</p>'),
    task: '<span class="g-fine">Point at</span><span class="g-coarse">Tap</span> the coalfield and '
      + 'then the city. Same price at both.',
    done: () => seenSites.size >= 2
  },
  {
    t: 'The line fills', set: { net: NET_2, load: 1.0 },
    show: { spread: 1, rent: 1, bind: 1, money: 1, dem: 1 },
    body: '<p>Turn demand up to 120 MW. The line tops out at 60, so the coalfield can deliver only '
      + '60 however cheap it is, and the city\'s gas plant has to make the other 60.</p>'
      + '<p>Two prices now: $20 behind the line, $50 in front of it. The city pays what its own '
      + 'dearest plant charges. Hold on to that number.</p>'
      + det('The money no longer adds up, and that is correct',
        '<p>The city pays 120 x $50 = $6,000. The generators are paid the price where they stand, '
        + '60 x $20 plus 60 x $50 = $4,200. The $1,800 between them is the <b>congestion rent</b>, '
        + 'and it belongs to whoever owns the full line, not to anyone who ran a plant. It is also '
        + 'exactly what the line is worth, $30 a megawatt hour, times the 60 MW it carries.</p>'),
    task: 'Drag demand to 100% and read the price at each end of the line.',
    done: () => S.load >= 0.99 && !S.infeasible && S.binding.length > 0
  },
  // ---- three buses --------------------------------------------------------
  {
    t: 'Power takes both paths', set: { net: NET_3, load: 0.70 },
    show: { spread: 1 },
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
    t: 'The same dispatch, a different price', set: { net: NET_3, load: 1.0 },
    show: { spread: 1, rent: 1, bind: 1, money: 1, dem: 1 },
    body: '<p>Turn demand back up to 120 MW. Compare it with two steps ago: the coalfield is held '
      + 'to 60, the gas plant makes 60, the full line carries 60. <b>Exactly the same dispatch.</b></p>'
      + '<p>And the city pays $80, not $50. More than either generator on the system charges. The '
      + 'only thing that changed is that the power now has somewhere else to go.</p>'
      + det('Where the $80 comes from',
        '<p>Ask what one more megawatt in the city costs. You cannot just turn the gas plant up, '
        + 'because a third of its output also lands on the line that is full. The only way to get '
        + 'one more megawatt there without overloading anything is to add 2 MW of gas and take '
        + 'away 1 MW of coal, which cancels on the full line and nets one megawatt delivered. '
        + 'That costs 2 x $50 minus $20, which is $80.</p>'
        + '<p>The congestion rent has gone from $1,800 to $5,400 for the same reason: the line is '
        + 'worth $90 a megawatt hour now instead of $30.</p>'),
    task: 'Drag demand to 100%, then point at all three buses.',
    done: () => S.load >= 0.99 && seenSites.size >= 3
  },
  // ---- six buses ----------------------------------------------------------
  {
    t: 'The same thing, bigger', set: { net: NET_6, load: 1.0 },
    show: { spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1 },
    body: '<p>The same triangle, with a wind farm, a second town and a junction hung off it. The '
      + 'coalfield line still fills, and so does one more, which is the next step.</p>'
      + '<p>Look at the junction. Nothing is generated there and nothing is consumed there, and it '
      + 'still has a price of its own, between the others. A price is a property of a place on the '
      + 'network, not of anything standing on it.</p>',
    task: 'Point at the junction.',
    done: () => seenSites.size >= 1 && [...seenSites].some(i => SITE[i].n === 'Junction')
  },
  {
    t: 'Free power that cannot get out', set: { net: NET_6, load: 1.0 },
    show: { spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1 },
    body: '<p>The wind farm costs nothing to run and it is worth nothing: $0 a megawatt hour. Its '
      + 'line out is full, so an extra megawatt of wind has nowhere to go.</p>'
      + '<p>Turn the wind down. Once the line is no longer full the wind farm is paid the same as '
      + 'the junction next door, and the free power suddenly has a value again.</p>',
    task: 'Drag the wind down to 50% and watch the wind farm stop being worthless.',
    done: () => seenRen
  },
  {
    t: 'Build a bigger line', set: { net: NET_6, load: 1.0 },
    help: 'Show me the line', show: { spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1, wx: 1 },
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
    help: 'Show me the line', show: { lam: 1, spread: 1, bind: 1, stack: 1, dem: 1 },
    body: '<p>At full demand one 138 kV line near Rock Hill fills up, and that is enough to give '
      + 'every bus in the state its own price, from $4.54 to $39.24.</p>'
      + '<p>It is the triangle again. The only difference is that you cannot count the paths any '
      + 'more.</p>',
    task: 'Find the cheapest and the dearest substation. They are ' + NAME_A + ' and ' + NAME_B
      + ', at the two ends of the full line.',
    done: () => seenSites.has(SITE_A) && seenSites.has(SITE_B)
  },
  {
    t: 'The cheap plant that has to stop', set: { net: NET_SC, load: 1.0 },
    help: 'Show me the line', show: { lam: 1, spread: 1, rent: 1, bind: 1, stack: 1, money: 1, dem: 1 },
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
    t: 'Your turn', set: { net: NET_SC, load: 1.0 },
    help: 'Show me the line', show: SHOW_ALL,
    body: '<p>Everything is switched on. Change the demand, change the weather, take lines out of '
      + 'service by selecting them, and build the full one bigger.</p>'
      + '<p>Widening it works once. Then the bottleneck jumps to another line out of the same '
      + 'substation and stops moving, however much you spend, which is the same thing the six-bus '
      + 'grid did and is most of why planning a grid is hard.</p>',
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
  seenRen = false; everBound = false;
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
new MutationObserver(() => { cmap = {}; TCOL = TCOLDark = null; refresh(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

resize(); fit();
let start = 0;
try { start = +localStorage.getItem('gridtown-carolina-step') || 0; } catch (e) {}
goStep(start);
try { if (!localStorage.getItem('gridtown-carolina-hello')) $('hello').showModal(); } catch (e) { $('hello').showModal(); }
