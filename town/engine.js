// ===== Grid model: DC power flow, island frequency, protection =====
const F0 = 60, BASE = 100, DLOAD = 1.5, TAU = 20, ZONE3 = 1.8, UFT = 57.5, OFT = 61.5;
const UFLS = [[59.3, .05], [58.9, .10], [58.5, .10]];

const BUSES = [
  { s: 'Nuclear', n: 'Nuclear switchyard', x: 9.5, y: 4 },
  { s: 'North', n: 'North hub', x: 15, y: 4.5 },
  { s: 'Wind', n: 'Wind collector', x: 29, y: 8.5 },
  { s: 'Dam', n: 'Dam switchyard', x: 10.5, y: 15.5 },
  { s: 'Central', n: 'Central hub', x: 15.5, y: 14.5 },
  { s: 'East', n: 'East hub', x: 29.5, y: 12.5 },
  { s: 'Steam', n: 'Steam plant switchyard', x: 28, y: 22.5 },
  { s: 'South', n: 'South hub', x: 17.5, y: 24 },
  { s: 'Solar', n: 'Solar collector', x: 8.5, y: 23.5 },
  { s: 'Peakers', n: 'Peaker switchyard', x: 23.5, y: 23.5 },
  { s: 'Downtown', n: 'Downtown substation', x: 19, y: 12.8 },
  { s: 'Northside', n: 'Northside substation', x: 14.5, y: 9.5 },
  { s: 'Southside', n: 'Southside substation', x: 12.5, y: 21.8 },
  { s: 'Industrial', n: 'Industrial substation', x: 27, y: 19.5 },
  { s: 'Data center', n: 'Data center substation', x: 21.5, y: 6.5 },
  { s: 'Campus', n: 'Campus substation', x: 20, y: 20.5 },
];

// [from, to, rating MW]
const LINES = [
  [0, 1, 950], [0, 11, 950], [1, 14, 500], [14, 2, 600], [2, 5, 600], [1, 4, 475],
  [11, 4, 525], [11, 3, 200], [3, 12, 350], [3, 8, 400], [8, 7, 400], [12, 4, 200],
  [12, 7, 250], [4, 10, 450], [10, 14, 400], [10, 5, 275], [4, 15, 200], [15, 7, 300],
  [15, 13, 200], [5, 13, 325], [13, 6, 550], [6, 9, 300], [9, 7, 350], [5, 6, 350]
].map(([a, b, r]) => {
  const A = BUSES[a], B = BUSES[b], d = Math.hypot(A.x - B.x, A.y - B.y);
  return { a, b, rate: r, x: +(0.0016 * d).toFixed(4), n: A.s + '–' + B.s };
});

const GENS = [
  { n: 'Riverbend Nuclear 1', bus: 0, type: 'nuclear', pmax: 450, pmin: 0, H: 5, R: 0, tg: 1, agc: 0 },
  { n: 'Riverbend Nuclear 2', bus: 0, type: 'nuclear', pmax: 450, pmin: 0, H: 5, R: 0, tg: 1, agc: 0 },
  { n: 'Ridgeline Wind', bus: 2, type: 'wind', pmax: 700, H: 0 },
  { n: 'Lake Dam Hydro', bus: 3, type: 'hydro', pmax: 400, pmin: 40, H: 3, R: .05, tg: 4, agc: 1 },
  { n: 'Sunfield Solar', bus: 8, type: 'solar', pmax: 500, H: 0 },
  { n: 'Harbor Steam Plant', bus: 6, type: 'steam', pmax: 700, pmin: 150, H: 4.5, R: .05, tg: 4, agc: 1 },
  { n: 'Mesa Gas Peakers', bus: 9, type: 'peaker', pmax: 450, pmin: 40, H: 3, R: .05, tg: 1.5, agc: 1 },
  { n: 'Downtown Battery', bus: 10, type: 'battery', pmax: 300, H: 0 },
];
const LOADS = [
  { n: 'Northside homes', bus: 11, p: 330, kind: 'homes' },
  { n: 'Downtown', bus: 10, p: 480, kind: 'downtown' },
  { n: 'Southside homes', bus: 12, p: 330, kind: 'homes' },
  { n: 'Data center', bus: 14, p: 300, kind: 'data' },
  { n: 'Campus', bus: 15, p: 180, kind: 'campus' },
  { n: 'Industrial park', bus: 13, p: 420, kind: 'industry' },
];
const TOTAL = LOADS.reduce((s, l) => s + l.p, 0);
const isSync = g => g.type !== 'wind' && g.type !== 'solar' && g.type !== 'battery';
const mva = g => g.pmax / 0.9;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function newSim(cfg) {
  const S = {
    t: 0, nIsl: 1, cfg, events: [], hist: [], nEv: 0, lastEv: -99, opT: 0, ofT: 0, sched: (cfg.sched || []).map(e => ({ ...e })),
    bus: BUSES.map(() => ({ df: 0, dead: 0, uf: [0, 0, 0], th: 0 })),
    line: LINES.map(() => ({ on: 1, heat: 0, flow: 0, why: '' , tt: -1 })),
    gen: GENS.map(() => ({ on: 1, pm: 0, pset: 0, pe: 0, avail: 0, why: '' })),
    load: LOADS.map(() => ({ served: 1 })),
  };
  dispatch(S);
  network(S);
  S.line.forEach((s, i) => { const L = Math.abs(s.flow) / LINES[i].rate; s.heat = L * L; });
  S.base = S.line.map(s => s.flow);
  return S;
}

// Merit order with reserve: renewables first, nuclear base load, then steam, hydro and
// peakers, each kept below full output so governors have room to respond.
function dispatch(S) {
  const L = S.cfg.load * TOTAL, ren = S.cfg.ren * L, G = S.gen;
  let wind = Math.min(700, ren * .6), solar = Math.min(500, ren - wind);
  wind = Math.min(700, ren - solar);
  G[2].avail = G[2].pm = wind; G[4].avail = G[4].pm = solar;
  let rem = L - wind - solar;
  const nuc = clamp(rem - 250, 0, 900); rem -= nuc;
  const d = { 0: nuc / 2, 1: nuc / 2, 5: 150, 3: 50, 6: 50 };
  rem -= 250;
  for (const [i, cap] of [[5, 595], [3, 300], [6, 330]]) { const a = clamp(rem, 0, cap - d[i]); d[i] += a; rem -= a; }
  for (const i of [5, 3, 6]) { const a = clamp(rem, 0, GENS[i].pmax - d[i]); d[i] += a; rem -= a; }
  for (const i in d) { G[i].pm = G[i].pset = d[i]; }
  G[7].pm = 0;
  S.short = Math.max(0, rem);
}

const demand = (S, i) => S.cfg.load * LOADS[i].p;
const islandOf = S => {
  const p = BUSES.map((_, i) => i), f = i => p[i] === i ? i : (p[i] = f(p[i]));
  LINES.forEach((l, i) => { if (S.line[i].on) p[f(l.a)] = f(l.b); });
  const m = new Map();
  BUSES.forEach((_, i) => { const r = f(i); if (!m.has(r)) m.set(r, []); m.get(r).push(i); });
  return [...m.values()].map(buses => {
    const set = new Set(buses);
    return {
      buses, set,
      gens: GENS.map((g, i) => i).filter(i => set.has(GENS[i].bus) && S.gen[i].on),
      loads: LOADS.map((l, i) => i).filter(i => set.has(LOADS[i].bus)),
    };
  });
};

// Solve B·theta = P on one island (P in MW, indexed by bus). Returns theta (rad) by bus.
function angles(buses, P) {
  const n = buses.length, th = new Array(BUSES.length).fill(0);
  if (n < 2) return th;
  const loc = new Map(buses.map((b, i) => [b, i])), m = n - 1;
  const A = Array.from({ length: m }, () => new Float64Array(m + 1));
  LINES.forEach((l, i) => {
    if (!Sref.line[i].on || !loc.has(l.a) || !loc.has(l.b)) return;
    const a = loc.get(l.a) - 1, b = loc.get(l.b) - 1, y = 1 / l.x;
    if (a >= 0) A[a][a] += y; if (b >= 0) A[b][b] += y;
    if (a >= 0 && b >= 0) { A[a][b] -= y; A[b][a] -= y; }
  });
  for (let i = 1; i < n; i++) A[i - 1][m] = P[buses[i]] / BASE;
  for (let c = 0; c < m; c++) {
    let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const v = A[c][c]; if (Math.abs(v) < 1e-12) continue;
    for (let r = c + 1; r < m; r++) { const k = A[r][c] / v; if (k) for (let j = c; j <= m; j++) A[r][j] -= k * A[c][j]; }
  }
  const x = new Float64Array(m);
  for (let r = m - 1; r >= 0; r--) { let s = A[r][m]; for (let j = r + 1; j < m; j++) s -= A[r][j] * x[j]; x[r] = Math.abs(A[r][r]) < 1e-12 ? 0 : s / A[r][r]; }
  for (let i = 1; i < n; i++) th[buses[i]] = x[i - 1];
  return th;
}
let Sref = null;

// Electrical balance + DC power flow for every island. Inertia absorbs any mismatch.
function network(S) {
  Sref = S;
  const P = new Array(BUSES.length).fill(0), th = new Array(BUSES.length).fill(0);
  S.isl = islandOf(S);
  for (const I of S.isl) {
    const df = S.bus[I.buses[0]].df;
    let pg = 0, pl = 0, hs = 0;
    for (const i of I.gens) { pg += S.gen[i].pm; if (isSync(GENS[i])) hs += GENS[i].H * mva(GENS[i]); }
    for (const i of I.loads) pl += S.bus[LOADS[i].bus].dead ? 0 : demand(S, i) * S.load[i].served * (1 + DLOAD * df / F0);
    I.pg = pg; I.pl = pl; I.hs = hs; I.df = df;
    for (const i of I.gens) {
      const g = S.gen[i];
      g.pe = isSync(GENS[i]) && hs ? g.pm - GENS[i].H * mva(GENS[i]) / hs * (pg - pl) : g.pm;
      P[GENS[i].bus] += g.pe;
    }
    for (const i of I.loads) if (!S.bus[LOADS[i].bus].dead) P[LOADS[i].bus] -= demand(S, i) * S.load[i].served * (1 + DLOAD * df / F0);
    if (!hs) continue;
    const t = angles(I.buses, P);
    for (const b of I.buses) th[b] = t[b];
  }
  S.P = P;
  S.th = th;
  LINES.forEach((l, i) => { S.line[i].flow = S.line[i].on ? (th[l.a] - th[l.b]) / l.x * BASE : 0; });
}

function logEv(S, cat, text, ref) {
  S.events.push({ t: S.t, cat, text, ref });
  S.nEv++; S.lastEv = S.t;
}
function tripLine(S, i, why, cat = 'trip') {
  const s = S.line[i]; if (!s.on) return;
  s.on = 0; s.why = why; s.tt = S.t; s.heat = 0;
  logEv(S, cat, `${LINES[i].n} line ${why}.`, { line: i });
}
function tripGen(S, i, why, cat = 'gen') {
  const g = S.gen[i]; if (!g.on) return;
  g.on = 0; g.why = why; g.tt = S.t; g.pm = g.pe = 0;
  logEv(S, cat, `${GENS[i].n} ${why}.`, { gen: i });
}

function step(S, dt) {
  S.t += dt;
  for (const e of S.sched) if (!e.done && S.t >= e.t) {
    e.done = 1;
    if (e.line != null) tripLine(S, e.line, e.why || 'tripped', 'start');
    if (e.gen != null) tripGen(S, e.gen, e.why || 'tripped offline', 'start');
  }
  // --- dynamics per island
  for (const I of islandOf(S)) {
    const live = I.buses.some(b => !S.bus[b].dead);
    const sync = I.gens.filter(i => isSync(GENS[i]));
    if (!sync.length) {
      if (live) {
        const lost = I.loads.reduce((s, i) => s + demand(S, i) * S.load[i].served, 0);
        I.buses.forEach(b => S.bus[b].dead = 1);
        I.gens.forEach(i => { S.gen[i].on = 0; S.gen[i].pm = 0; S.gen[i].why = 'Shut down with its island'; });
        const who = I.loads.map(i => LOADS[i].n).join(', ');
        if (lost > 1) logEv(S, 'dark', `${who} lost every spinning generator nearby. ${Math.round(lost)} MW goes dark.`, { bus: I.buses[0] });
        else if (I.gens.length) logEv(S, 'dark', `${I.gens.map(i => GENS[i].n).join(', ')} was cut off with no spinning machine to follow and shut down.`, { gen: I.gens[0] });
      }
      continue;
    }
    let df = S.bus[I.buses[0]].df;
    const fpu = df / F0;
    let pg = 0, pl = 0, hs = 0;
    for (const i of I.gens) {
      const g = S.gen[i], G = GENS[i];
      if (isSync(G)) {
        if (G.agc) g.pset = clamp(g.pset - 6 * fpu * G.pmax * dt, G.pmin, G.pmax);
        const tgt = G.R ? clamp(g.pset - fpu / G.R * G.pmax, G.pmin, G.pmax) : g.pset;
        g.pm += (tgt - g.pm) * Math.min(1, dt / G.tg);
        hs += G.H * mva(G);
      } else if (G.type === 'battery') {
        let tgt = clamp(-fpu / .01 * G.pmax, -G.pmax, G.pmax);
        if (df < -0.2) tgt = G.pmax;
        g.pm += (tgt - g.pm) * Math.min(1, dt / .3);
      } else {
        g.pm = df > .5 ? g.avail * clamp(1 - (df - .5), 0, 1) : g.avail;
      }
      pg += g.pm;
    }
    for (const i of I.loads) pl += demand(S, i) * S.load[i].served * (1 + DLOAD * fpu);
    df += F0 / (2 * hs) * (pg - pl) * dt;
    for (const b of I.buses) S.bus[b].df = df;
  }
  network(S);
  // --- protection: thermal (slow) and zone 3 (fast)
  // one trip per step, worst first, so each trip reshapes the flows before the next
  let z = -1, zl = ZONE3, h = -1, hl = 1;
  LINES.forEach((l, i) => {
    const s = S.line[i]; if (!s.on) return;
    const L = Math.abs(s.flow) / l.rate;
    s.heat += (L * L - s.heat) * dt / TAU;
    if (L >= zl) { zl = L; z = i; }
    if (s.heat >= hl) { hl = s.heat; h = i; }
  });
  if (z >= 0) tripLine(S, z, `tripped at ${Math.round(zl * 100)}% load: a distance relay read the heavy flow as a fault`, 'relay');
  else if (h >= 0) tripLine(S, h, 'overheated, sagged into trees and tripped', 'trip');
  // --- frequency protection per island
  for (const I of islandOf(S)) {
    if (I.buses.every(b => S.bus[b].dead)) continue;
    const f = F0 + S.bus[I.buses[0]].df;
    UFLS.forEach(([ft, frac], k) => {
      if (f >= ft) return;
      let shed = 0;
      for (const b of I.buses) {
        if (S.bus[b].uf[k]) continue;
        S.bus[b].uf[k] = 1;
        for (const i of I.loads) if (LOADS[i].bus === b && S.load[i].served > 0) {
          const s = Math.min(frac, S.load[i].served); S.load[i].served -= s; shed += s * demand(S, i);
        }
      }
      if (shed > .5) logEv(S, 'shed', `Frequency fell below ${ft} Hz. Relays shed ${Math.round(shed)} MW of load (stage ${k + 1}).`, { bus: I.buses[0] });
    });
    if (f < UFT) I.gens.filter(i => isSync(GENS[i])).forEach(i => tripGen(S, i, `tripped to protect itself at ${f.toFixed(2)} Hz`));
    // over-speed: the largest unit trips first, smaller ones hold a little longer
    I.gens.filter(i => isSync(GENS[i])).sort((a, b) => S.gen[b].pm - S.gen[a].pm).forEach((i, r) => {
      const g = S.gen[i];
      g.of = f > OFT ? (g.of || 0) + dt : 0;
      if (g.of > .5 + r) { tripGen(S, i, `tripped on over-speed at ${f.toFixed(2)} Hz`); I.gens.forEach(j => S.gen[j].of = 0); }
    });
  }
  const after = islandOf(S).filter(I => I.buses.some(b => !S.bus[b].dead) && (I.gens.length || I.loads.length));
  if (after.length > S.nIsl) logEv(S, 'island', `The grid split into ${after.length} islands. Each now keeps its own frequency.`, {});
  S.nIsl = after.length;
  if (S.cfg.op) operator(S, dt);
  network(S);
}

// Flow change on line k per MW injected at bus u and withdrawn at bus d.
function ptdf(S, I, k, u, d) {
  Sref = S;
  const P = new Array(BUSES.length).fill(0); P[u] += 1; P[d] -= 1;
  const th = angles(I.buses, P), l = LINES[k];
  return (th[l.a] - th[l.b]) / l.x * BASE;
}

// Operator: after a short reaction delay, shift generation (or shed load) to unload the worst line.
function operator(S, dt) {
  S.opT += dt;
  if (S.opT < 4) return;
  let worst = -1, wl = 1;
  LINES.forEach((l, i) => { const s = S.line[i]; if (s.on) { const L = Math.abs(s.flow) / l.rate; if (L > wl) { wl = L; worst = i; } } });
  if (worst < 0) return;
  S.opT = 0;
  const I = islandOf(S).find(I => I.set.has(LINES[worst].a));
  const sg = Math.sign(S.line[worst].flow), need = Math.abs(S.line[worst].flow) - .92 * LINES[worst].rate;
  const ups = I.gens.filter(i => isSync(GENS[i]) && GENS[i].R && GENS[i].pmax - S.gen[i].pset > 5);
  const dns = I.gens.filter(i => (isSync(GENS[i]) ? S.gen[i].pset - (GENS[i].pmin || 0) : GENS[i].type !== 'battery' ? S.gen[i].avail : 0) > 5);
  let best = null;
  for (const u of ups) for (const d of dns) {
    if (u === d) continue;
    const e = -sg * ptdf(S, I, worst, GENS[u].bus, GENS[d].bus);
    if (e > .08 && (!best || e > best.e)) best = { u, d, e };
  }
  const name = LINES[worst].n;
  if (best) {
    const g = S.gen, room = Math.min(GENS[best.u].pmax - g[best.u].pset, isSync(GENS[best.d]) ? g[best.d].pset - (GENS[best.d].pmin || 0) : g[best.d].avail);
    const mw = Math.min(room, need / best.e);
    g[best.u].pset += mw;
    if (isSync(GENS[best.d])) g[best.d].pset -= mw; else g[best.d].avail -= mw;
    logEv(S, 'op', `Operator raised ${GENS[best.u].n} and lowered ${GENS[best.d].n} by ${Math.round(mw)} MW to unload ${name} (${Math.round(wl * 100)}%).`, { line: worst });
    if (mw >= need / best.e - 1) return;
  }
  // Shed load where it helps most
  let bl = null;
  for (const i of I.loads) {
    if (S.load[i].served <= .05 || S.bus[LOADS[i].bus].dead) continue;
    for (const d of I.gens.filter(j => isSync(GENS[j]))) {
      const e = -sg * ptdf(S, I, worst, LOADS[i].bus, GENS[d].bus);
      if (e > .08 && (!bl || e > bl.e)) bl = { i, d, e };
    }
  }
  if (bl) {
    const mw = Math.min(need / bl.e, demand(S, bl.i) * Math.min(.25, S.load[bl.i].served));
    S.load[bl.i].served -= mw / demand(S, bl.i);
    S.gen[bl.d].pset = Math.max(GENS[bl.d].pmin || 0, S.gen[bl.d].pset - mw);
    logEv(S, 'op', `Operator shed ${Math.round(mw)} MW at ${LOADS[bl.i].n} to unload ${name}.`, { line: worst });
  }
}

const mainIsland = S => islandOf(S).filter(I => I.buses.some(b => !S.bus[b].dead))
  .sort((a, b) => b.loads.reduce((s, i) => s + LOADS[i].p, 0) - a.loads.reduce((s, i) => s + LOADS[i].p, 0))[0];
const served = S => LOADS.reduce((s, l, i) => s + (S.bus[l.bus].dead ? 0 : demand(S, i) * S.load[i].served), 0);
