// ===== Grid model: DC power flow, island balance, thermal protection =====
// Data: Texas A&M synthetic Hawaii 37-bus case (Oahu). BUSES and BR come from data.js.
const BASE = 100, TAU = 11;
const NB = BUSES.length;
const LINES = BR.map(([a, b, x, rate], i) => {
  const xf = BUSES[a].n === BUSES[b].n;
  return { a, b, x, rate, xf, n: xf ? `${BUSES[a].n} transformer` : `${BUSES[a].n}–${BUSES[b].n}` };
});
// number circuits that share the same two ends
LINES.forEach((l, i) => {
  const sib = LINES.filter(m => (m.a === l.a && m.b === l.b) || (m.a === l.b && m.b === l.a));
  l.nc = sib.length; l.ci = sib.indexOf(l);
  if (l.nc > 1) l.n += ` #${l.ci + 1}`;
  l.kv = Math.min(BUSES[l.a].kv, BUSES[l.b].kv);
  l.tau = TAU * (.8 + ((i * 7919) % 13) / 30); // some spans heat faster than others
});
const TOTAL = BUSES.reduce((s, b) => s + b.load, 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function newSim(cfg) {
  const S = {
    t: 0, cfg, events: [], nEv: 0, lastEv: -99, opT: 0, nIsl: 1, sched: (cfg.sched || []).map(e => ({ ...e })),
    bus: BUSES.map(() => ({ dead: 0, served: 1, short: 0 })),
    line: LINES.map(() => ({ on: 1, heat: 0, flow: 0, why: '', tt: -1 })),
  };
  dispatch(S); network(S);
  S.line.forEach((s, i) => { const L = Math.abs(s.flow) / LINES[i].rate; s.heat = L * L; });
  S.base = S.line.map(s => s.flow);
  return S;
}
// Base dispatch from the case; extra demand goes to dispatchable plants in proportion to their spare room.
function dispatch(S) {
  const lam = S.cfg.load;
  const extra = TOTAL * (lam - 1);
  const head = BUSES.map(b => Math.max(0, b.pmax - b.gen)), H = head.reduce((s, v) => s + v, 0);
  S.gset = BUSES.map((b, i) => b.gen + head[i] / H * extra);
  S.ren = BUSES.map(b => b.ren);
}
const demand = (S, i) => BUSES[i].load * S.cfg.load;

function islandOf(S) {
  const p = BUSES.map((_, i) => i), f = i => p[i] === i ? i : (p[i] = f(p[i]));
  LINES.forEach((l, i) => { if (S.line[i].on) p[f(l.a)] = f(l.b); });
  const m = new Map();
  BUSES.forEach((_, i) => { const r = f(i); if (!m.has(r)) m.set(r, []); m.get(r).push(i); });
  return [...m.values()].map(buses => ({ buses, set: new Set(buses) }));
}

// Solve B·theta = P on one island. P in MW by bus. Returns theta (rad) by bus.
function angles(S, buses, P, skip = -1) {
  const n = buses.length, th = new Array(NB).fill(0);
  if (n < 2) return th;
  const loc = new Map(buses.map((b, i) => [b, i])), m = n - 1;
  const A = Array.from({ length: m }, () => new Float64Array(m + 1));
  LINES.forEach((l, i) => {
    if (i === skip || !S.line[i].on || !loc.has(l.a) || !loc.has(l.b)) return;
    const u = loc.get(l.a) - 1, v = loc.get(l.b) - 1, y = 1 / l.x;
    if (u >= 0) A[u][u] += y; if (v >= 0) A[v][v] += y;
    if (u >= 0 && v >= 0) { A[u][v] -= y; A[v][u] -= y; }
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

// Balance each island, then solve its power flow.
function network(S, quiet) {
  const P = new Array(NB).fill(0), th = new Array(NB).fill(0), G = new Array(NB).fill(0);
  S.isl = islandOf(S);
  for (const I of S.isl) {
    const live = I.buses.filter(b => !S.bus[b].dead);
    let load = 0, ren = 0, gen = 0, cap = 0;
    for (const b of live) { load += demand(S, b) * S.bus[b].served; ren += S.ren[b]; gen += S.gset[b]; cap += BUSES[b].pmax; }
    I.load = load;
    if (!live.length) continue;
    if (cap < 1) {
      // No power plant left in this piece of the grid
      for (const b of live) S.bus[b].dead = 1;
      if (!quiet && load > .5) logEv(S, 'dark', `${names(live, S)} ${live.length > 1 ? 'are' : 'is'} cut off from every power plant that can follow demand. ${fmtMW(load)} goes dark.`, { bus: live[0] });
      continue;
    }
    const g = live.map(b => S.gset[b]), r = live.map(b => S.ren[b]);
    let need = load - ren - gen;
    if (need > 0) {
      const head = live.map(b => Math.max(0, BUSES[b].pmax - S.gset[b])), Hh = head.reduce((s, v) => s + v, 0);
      if (Hh >= need) live.forEach((b, k) => g[k] += head[k] / Hh * need);
      else {
        live.forEach((b, k) => g[k] += head[k]);
        const short = need - Hh, frac = short / load;
        for (const b of live) S.bus[b].served *= (1 - frac);
        if (!quiet && short > .5) logEv(S, 'shed', `Not enough generation inside the ${names(live, S)} island. ${fmtMW(short)} of customers are cut off.`, { bus: live[0] });
      }
    } else if (need < 0) {
      const tot = g.reduce((s, v) => s + v, 0), cut = Math.min(-need, tot);
      if (tot > 0) live.forEach((b, k) => g[k] -= g[k] / tot * cut);
      const left = -need - cut;
      if (left > 0) { const rt = r.reduce((s, v) => s + v, 0); live.forEach((b, k) => r[k] -= r[k] / rt * left); }
    }
    live.forEach((b, k) => { G[b] = g[k] + r[k]; P[b] = G[b] - demand(S, b) * S.bus[b].served; });
    const t = angles(S, live, P);
    for (const b of live) th[b] = t[b];
  }
  S.P = P; S.G = G; S.th = th;
  LINES.forEach((l, i) => { S.line[i].flow = S.line[i].on && !S.bus[l.a].dead ? (th[l.a] - th[l.b]) / l.x * BASE : 0; });
}
const names = (bs, S) => { const u = [...new Set(bs.map(b => BUSES[b].n))]; return u.length > 3 ? `${u.slice(0, 3).join(', ')} and ${u.length - 3} more` : u.join(', '); };
const fmtMW = v => `${Math.round(v).toLocaleString('en-US')} MW`;

function logEv(S, cat, text, ref) { S.events.push({ t: S.t, cat, text, ref }); S.nEv++; S.lastEv = S.t; }
function tripLine(S, i, why, cat = 'trip') {
  const s = S.line[i]; if (!s.on) return;
  s.before = S.line.map(x => x.flow); s.lost = s.flow;
  s.on = 0; s.why = why; s.tt = S.t; s.heat = 0; s.flow = 0;
  logEv(S, cat, `${LINES[i].n} ${LINES[i].xf ? '' : 'line '}${why}.`, { line: i });
  const k = islandOf(S).filter(I => I.buses.some(b => !S.bus[b].dead)).length;
  if (k > S.nIsl) logEv(S, 'island', `The grid has split into ${k} islands. Each one must now balance its own supply and demand.`, { line: i });
  S.nIsl = k;
  network(S);
}

function step(S, dt) {
  S.t += dt;
  for (const e of S.sched) if (!e.done && S.t >= e.t) { e.done = 1; tripLine(S, e.line, e.why || 'tripped', 'start'); }
  // thermal: each line heats toward (loading)^2 and trips when it reaches 1. One trip per step.
  let h = -1, hv = 1;
  LINES.forEach((l, i) => {
    const s = S.line[i]; if (!s.on) return;
    const L = Math.abs(s.flow) / l.rate;
    s.heat += (L * L - s.heat) * dt / l.tau;
    if (s.heat >= hv) { hv = s.heat; h = i; }
  });
  if (h >= 0) tripLine(S, h, LINES[h].xf ? 'overheated and its protection tripped it' : 'overheated, sagged into a tree and tripped');
  if (S.cfg.op) operator(S, dt);
}

// Flow change on line k per MW injected at bus u and withdrawn at bus d.
function ptdf(S, I, k, u, d) {
  const P = new Array(NB).fill(0); P[u] += 1; P[d] -= 1;
  const th = angles(S, I.buses.filter(b => !S.bus[b].dead), P), l = LINES[k];
  return (th[l.a] - th[l.b]) / l.x * BASE;
}
// Operator: every few seconds, try every move (shift output between two plants, or cut some
// customers on purpose), re-solve the flows for each, and make the one that leaves the worst line lowest.
function trial(S) {
  const P = new Array(NB).fill(0);
  for (const I of islandOf(S)) {
    const live = I.buses.filter(b => !S.bus[b].dead); if (!live.length) continue;
    for (const b of live) P[b] = S.G[b] - demand(S, b) * S.bus[b].served;
    const th = angles(S, live, P);
    I.th = th;
  }
  let worst = 0;
  for (const I of islandOf(S)) {
    const live = I.buses.filter(b => !S.bus[b].dead); if (!live.length) continue;
    const th = angles(S, live, live.reduce((p, b) => (p[b] = S.G[b] - demand(S, b) * S.bus[b].served, p), new Array(NB).fill(0)));
    LINES.forEach((l, i) => { if (S.line[i].on && I.set.has(l.a)) worst = Math.max(worst, Math.abs((th[l.a] - th[l.b]) / l.x * BASE) / l.rate); });
  }
  return worst;
}
function operator(S, dt) {
  S.opT += dt;
  if (S.opT < 3) return;
  let w = -1, wl = 1;
  LINES.forEach((l, i) => { const s = S.line[i]; if (s.on) { const L = Math.abs(s.flow) / l.rate; if (L > wl) { wl = L; w = i; } } });
  if (w < 0) return;
  S.opT = 0;
  const I = islandOf(S).find(I => I.set.has(LINES[w].a)), live = I.buses.filter(b => !S.bus[b].dead);
  const plants = live.filter(b => BUSES[b].pmax > 0);
  const G0 = S.G.slice(), sv0 = S.bus.map(b => b.served);
  const restore = () => { S.G = G0.slice(); S.bus.forEach((b, i) => b.served = sv0[i]); };
  let best = null;
  const steps = [20, 40, 80, 120, 160];
  for (const u of plants) for (const d of plants) {
    if (u === d) continue;
    for (const mw of steps) {
      if (G0[u] + mw > BUSES[u].pmax || S.gset[d] < mw) continue;
      S.G[u] += mw; S.G[d] -= mw;
      const v = trial(S); restore();
      if (!best || v < best.v - 1e-6) best = { v, u, d, mw, kind: 'shift' };
    }
  }
  if (!best || best.v > .98) {
    for (const b of live) for (const d of plants) for (const f of [.1, .2, .35]) {
      const mw = demand(S, b) * S.bus[b].served * f; if (mw < 2 || S.gset[d] < mw) continue;
      S.bus[b].served *= 1 - f; S.G[d] -= mw;
      const v = trial(S) + f * .05; restore();
      if (!best || v < best.v - 1e-6) best = { v, b, d, mw, f, kind: 'shed' };
    }
  }
  if (!best || best.v >= wl) return;
  if (best.kind === 'shift') {
    S.gset[best.u] += best.mw; S.gset[best.d] -= best.mw;
    logEv(S, 'op', `Operator raised ${BUSES[best.u].n} and lowered ${BUSES[best.d].n} by ${fmtMW(best.mw)} to unload ${LINES[w].n} (${Math.round(wl * 100)}%).`, { line: w });
  } else {
    S.bus[best.b].served *= 1 - best.f; S.gset[best.d] -= best.mw;
    logEv(S, 'op', `Operator cut ${fmtMW(best.mw)} of customers at ${BUSES[best.b].n} on purpose to unload ${LINES[w].n} (${Math.round(wl * 100)}%).`, { bus: best.b });
  }
  network(S);
}

// Static N-1: for each branch out (same injections), the worst loading on any other branch.
function nMinus1(S) {
  const out = [];
  LINES.forEach((l, k) => {
    if (!S.line[k].on) return;
    S.line[k].on = 0;
    const I = islandOf(S).find(I => I.set.has(l.a));
    const split = !I.set.has(l.b);
    let worst = 0, wi = -1;
    if (!split) {
      const th = angles(S, I.buses.filter(b => !S.bus[b].dead), S.P);
      LINES.forEach((m, j) => {
        if (j === k || !S.line[j].on || !I.set.has(m.a)) return;
        const L = Math.abs((th[m.a] - th[m.b]) / m.x * BASE) / m.rate;
        if (L > worst) { worst = L; wi = j; }
      });
    }
    S.line[k].on = 1;
    out.push({ k, split, worst, wi });
  });
  return out;
}
// Full flows with branch k out (same injections), or null if that splits the grid.
function contFlows(S, k) {
  const l = LINES[k]; S.line[k].on = 0;
  const I = islandOf(S).find(I => I.set.has(l.a)), split = !I.set.has(l.b);
  let f = null;
  if (!split) {
    const th = angles(S, I.buses.filter(b => !S.bus[b].dead), S.P);
    f = LINES.map((m, i) => i === k || !S.line[i].on ? 0 : I.set.has(m.a) ? (th[m.a] - th[m.b]) / m.x * BASE : S.line[i].flow);
  }
  S.line[k].on = 1;
  return f;
}
// Where does the flow of branch k go if it opens? Top movers.
function outage(S, k, n = 4) {
  const l = LINES[k]; S.line[k].on = 0;
  const I = islandOf(S).find(I => I.set.has(l.a)), split = !I.set.has(l.b);
  let top = [];
  if (!split) {
    const th = angles(S, I.buses.filter(b => !S.bus[b].dead), S.P);
    top = LINES.map((m, i) => ({ i, from: S.line[i].flow, to: (th[m.a] - th[m.b]) / m.x * BASE }))
      .filter(t => t.i !== k && S.line[t.i].on && I.set.has(LINES[t.i].a))
      .sort((p, q) => (Math.abs(q.to) - Math.abs(q.from)) - (Math.abs(p.to) - Math.abs(p.from))).slice(0, n);
  }
  S.line[k].on = 1;
  return { split, top };
}
const served = S => BUSES.reduce((s, b, i) => s + (S.bus[i].dead ? 0 : demand(S, i) * S.bus[i].served), 0);
