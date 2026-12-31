// ===== Grid model: AC power flow, island balance, thermal protection =====
// Data: Texas A&M synthetic Hawaii 37-bus case (Oahu), via ORNL/GridKit.
// BUSES, BR and REF come from data.js.
//
// Newton-Raphson in polar form. Buses are PQ, PV (voltage held at BUSES[i].vs
// within the unit's Q limits) or slack. Every island picks its own slack, which
// absorbs that island's losses. The case has unity power factor loads, so the
// only reactive sources are the generators, the line charging and one shunt
// capacitor at Palm.
const BASE = 100, TAU = 11;
const NB = BUSES.length;
const LINES = BR.map(([a, b, r, x, bc, rate], i) => {
  const xf = BUSES[a].n === BUSES[b].n;
  return { a, b, r, x, bc, rate, xf, n: xf ? `${BUSES[a].n} transformer` : `${BUSES[a].n}–${BUSES[b].n}` };
});
// number circuits that share the same two ends
LINES.forEach((l, i) => {
  const sib = LINES.filter(m => (m.a === l.a && m.b === l.b) || (m.a === l.b && m.b === l.a));
  l.nc = sib.length; l.ci = sib.indexOf(l);
  if (l.nc > 1) l.n += ` #${l.ci + 1}`;
  l.kv = Math.min(BUSES[l.a].kv, BUSES[l.b].kv);
  l.tau = TAU * (.8 + ((i * 7919) % 13) / 30); // some spans heat faster than others
  const den = l.r * l.r + l.x * l.x;
  l.gs = l.r / den; l.bs = -l.x / den;         // series admittance
});
const TOTAL = BUSES.reduce((s, b) => s + b.load, 0);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const VMIN = 0.9, VMAX = 1.1;                   // the case's own voltage band

// ---- dense linear solve, partial pivoting. A is m rows of length m+1. ----
function solveLin(A, m) {
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const v = A[c][c];
    if (Math.abs(v) < 1e-12) return null;
    for (let r = c + 1; r < m; r++) {
      const k = A[r][c] / v;
      if (k) for (let j = c; j <= m; j++) A[r][j] -= k * A[c][j];
    }
  }
  const x = new Float64Array(m);
  for (let r = m - 1; r >= 0; r--) {
    let s = A[r][m];
    for (let j = r + 1; j < m; j++) s -= A[r][j] * x[j];
    if (Math.abs(A[r][r]) < 1e-12) return null;
    x[r] = s / A[r][r];
  }
  return x;
}

// ---- AC power flow on one island ----
// Psch, Qsch: scheduled injection in MW / MVAr by global bus index.
// warm: optional {vm, th} to start from. skip: a branch index to pretend is out.
// Returns {ok, vm, th, qg, slack, it}. vm and th are indexed by global bus.
function acSolve(S, buses, Psch, Qsch, warm, skip) {
  const n = buses.length;
  const vm = new Float64Array(NB), th = new Float64Array(NB), qg = new Float64Array(NB);
  for (const b of buses) {
    vm[b] = warm && warm.vm[b] > .2 ? warm.vm[b] : (BUSES[b].bt >= 1 ? BUSES[b].vs : 1);
    th[b] = warm ? warm.th[b] : 0;
  }
  // slack: the case's own if it is here and alive, else the biggest machine
  let sl = buses.find(b => BUSES[b].bt === 2);
  if (sl === undefined) {
    const cand = buses.filter(b => BUSES[b].pmax > 0);
    if (!cand.length) return { ok: 0, vm, th, qg, slack: -1, it: 0, dark: 1 };
    sl = cand.reduce((p, b) => BUSES[b].pmax > BUSES[p].pmax ? b : p);
  }
  if (n < 2) { vm[sl] = BUSES[sl].bt >= 1 ? BUSES[sl].vs : 1; return { ok: 1, vm, th, qg, slack: sl, it: 0 }; }

  const loc = new Map(buses.map((b, i) => [b, i]));
  const G = new Float64Array(n * n), B = new Float64Array(n * n);
  for (let i = 0; i < n; i++) B[i * n + i] += BUSES[buses[i]].sh / BASE;  // shunt capacitor
  for (let k = 0; k < LINES.length; k++) {
    const l = LINES[k];
    if (k === skip || !S.line[k].on || !loc.has(l.a) || !loc.has(l.b)) continue;
    const i = loc.get(l.a), j = loc.get(l.b);
    G[i * n + i] += l.gs; B[i * n + i] += l.bs + l.bc / 2;
    G[j * n + j] += l.gs; B[j * n + j] += l.bs + l.bc / 2;
    G[i * n + j] -= l.gs; B[i * n + j] -= l.bs;
    G[j * n + i] -= l.gs; B[j * n + i] -= l.bs;
  }
  // local working arrays
  const v = new Float64Array(n), a = new Float64Array(n);
  const ps = new Float64Array(n), qs = new Float64Array(n);
  const isPV = new Uint8Array(n), lim = new Float64Array(n);
  const sli = loc.get(sl);
  for (let i = 0; i < n; i++) {
    const b = buses[i];
    v[i] = vm[b]; a[i] = th[b];
    ps[i] = Psch[b] / BASE; qs[i] = Qsch[b] / BASE;
    isPV[i] = (b !== sl && BUSES[b].bt >= 1 && BUSES[b].pmax > 0) ? 1 : 0;
    if (isPV[i]) v[i] = BUSES[b].vs;
  }
  const P = new Float64Array(n), Q = new Float64Array(n);
  const calc = () => {
    for (let i = 0; i < n; i++) {
      let p = 0, q = 0;
      for (let k = 0; k < n; k++) {
        const g = G[i * n + k], b = B[i * n + k];
        if (!g && !b) continue;
        const d = a[i] - a[k], c = Math.cos(d), s = Math.sin(d);
        p += v[k] * (g * c + b * s);
        q += v[k] * (g * s - b * c);
      }
      P[i] = v[i] * p; Q[i] = v[i] * q;
    }
  };
  let ok = 0, it = 0;
  for (let outer = 0; outer < 8 && !ok; outer++) {
    for (let iter = 0; iter < 25; iter++) {
      it++;
      calc();
      // unknown ordering: angles of every non-slack bus, then |V| of every PQ bus
      const ia = new Int32Array(n).fill(-1), iv = new Int32Array(n).fill(-1);
      let m = 0;
      for (let i = 0; i < n; i++) if (i !== sli) ia[i] = m++;
      for (let i = 0; i < n; i++) if (i !== sli && !isPV[i]) iv[i] = m++;
      let worst = 0;
      const rhs = new Float64Array(m);
      for (let i = 0; i < n; i++) {
        if (ia[i] >= 0) { const d = ps[i] - P[i]; rhs[ia[i]] = d; worst = Math.max(worst, Math.abs(d)); }
        if (iv[i] >= 0) { const d = qs[i] - Q[i]; rhs[iv[i]] = d; worst = Math.max(worst, Math.abs(d)); }
      }
      if (worst < 1e-10) { ok = 1; break; }
      const A = Array.from({ length: m }, () => new Float64Array(m + 1));
      for (let i = 0; i < n; i++) {
        const rp = ia[i], rq = iv[i];
        if (rp < 0 && rq < 0) continue;
        for (let j = 0; j < n; j++) {
          const g = G[i * n + j], b = B[i * n + j];
          if (i !== j && !g && !b) continue;
          let H, Nn, M, L;
          if (i === j) {
            H = -Q[i] - B[i * n + i] * v[i] * v[i];
            Nn = P[i] + G[i * n + i] * v[i] * v[i];
            M = P[i] - G[i * n + i] * v[i] * v[i];
            L = Q[i] - B[i * n + i] * v[i] * v[i];
          } else {
            const d = a[i] - a[j], c = Math.cos(d), s = Math.sin(d), vv = v[i] * v[j];
            H = vv * (g * s - b * c);
            Nn = vv * (g * c + b * s);
            M = -Nn;
            L = H;
          }
          if (rp >= 0 && ia[j] >= 0) A[rp][ia[j]] += H;
          if (rp >= 0 && iv[j] >= 0) A[rp][iv[j]] += Nn;
          if (rq >= 0 && ia[j] >= 0) A[rq][ia[j]] += M;
          if (rq >= 0 && iv[j] >= 0) A[rq][iv[j]] += L;
        }
      }
      for (let r = 0; r < m; r++) A[r][m] = rhs[r];
      const dx = solveLin(A, m);
      if (!dx) break;
      let bad = 0;
      for (let i = 0; i < n; i++) {
        if (ia[i] >= 0) a[i] += dx[ia[i]];
        if (iv[i] >= 0) { v[i] *= 1 + dx[iv[i]]; if (!(v[i] > .25 && v[i] < 2.5)) bad = 1; }
      }
      if (bad) break;
    }
    if (!ok) break;
    // Q limits: a PV bus that asks its machine for more vars than it has
    // becomes a PQ bus held at the limit. Re-solve if anything switched.
    calc();
    let switched = 0;
    for (let i = 0; i < n; i++) {
      const b = buses[i];
      if (!isPV[i]) continue;
      const q = Q[i] * BASE - qs[i] * BASE;            // vars from the machine
      if (q > BUSES[b].qmax + 1e-6) { isPV[i] = 0; lim[i] = BUSES[b].qmax; qs[i] = (BUSES[b].qmax) / BASE; switched = 1; }
      else if (q < BUSES[b].qmin - 1e-6) { isPV[i] = 0; lim[i] = BUSES[b].qmin; qs[i] = (BUSES[b].qmin) / BASE; switched = 1; }
    }
    if (switched) ok = 0; else break;
  }
  for (let i = 0; i < n; i++) { vm[buses[i]] = v[i]; th[buses[i]] = a[i]; }
  if (ok) { calc(); for (let i = 0; i < n; i++) qg[buses[i]] = (Q[i] - qs[i]) * BASE + (isPV[i] ? 0 : lim[i]); }
  return { ok, vm, th, qg, slack: sl, it, pslack: ok ? P[sli] * BASE : 0 };
}

// Sending-end complex flow on branch k, series current plus half the charging.
function branchFlow(vm, th, k) {
  const l = LINES[k], va = vm[l.a], vb = vm[l.b];
  if (!(va > .2) || !(vb > .2)) return { p: 0, q: 0, s: 0 };
  const d = th[l.a] - th[l.b], c = Math.cos(d), s = Math.sin(d);
  const p = l.gs * va * va - va * vb * (l.gs * c + l.bs * s);
  const q = -(l.bs + l.bc / 2) * va * va - va * vb * (l.gs * s - l.bs * c);
  return { p: p * BASE, q: q * BASE, s: Math.hypot(p, q) * BASE };
}

function newSim(cfg) {
  const S = {
    t: 0, cfg, events: [], nEv: 0, lastEv: -99, opT: 0, nIsl: 1, lossFrac: .016,
    sched: (cfg.sched || []).map(e => ({ ...e })),
    bus: BUSES.map(() => ({ dead: 0, served: 1, short: 0 })),
    line: LINES.map(() => ({ on: 1, heat: 0, flow: 0, q: 0, mva: 0, why: '', tt: -1 })),
  };
  dispatch(S); network(S);
  S.line.forEach((s, i) => { const L = s.mva / LINES[i].rate; s.heat = L * L; });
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

// Scheduled injections for one island, given how much of each load is served.
function schedule(S, live, P, Q) {
  for (const b of live) {
    P[b] = S.G[b] - demand(S, b) * S.bus[b].served;
    Q[b] = BUSES[b].bt >= 1 && BUSES[b].pmax > 0 ? 0 : BUSES[b].qg;
  }
}

// Balance each island, then solve its power flow.
function network(S, quiet) {
  const P = new Array(NB).fill(0), Q = new Array(NB).fill(0), G = new Array(NB).fill(0);
  const vm = new Float64Array(NB), th = new Float64Array(NB), qg = new Float64Array(NB);
  S.isl = islandOf(S);
  S.G = G;
  let totLoss = 0, totLoad = 0;
  for (const I of S.isl) {
    const live = I.buses.filter(b => !S.bus[b].dead);
    let load = 0, ren = 0, gen = 0, cap = 0;
    for (const b of live) { load += demand(S, b) * S.bus[b].served; ren += S.ren[b]; gen += S.gset[b]; cap += BUSES[b].pmax; }
    I.load = load;
    if (!live.length) continue;
    if (cap < 1) {
      for (const b of live) S.bus[b].dead = 1;
      if (!quiet && load > .5) logEv(S, 'dark', `${names(live, S)} ${live.length > 1 ? 'are' : 'is'} cut off from every power plant that can follow demand. ${fmtMW(load)} goes dark.`, { bus: live[0] });
      continue;
    }
    // Generation has to cover losses as well as load, so aim a little high and
    // let the island's slack machine take up the remainder.
    const target = load * (1 + S.lossFrac);
    const g = live.map(b => S.gset[b]), r = live.map(b => S.ren[b]);
    let need = target - ren - gen;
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
      if (left > 0) { const rt = r.reduce((s, v) => s + v, 0); if (rt > 0) live.forEach((b, k) => r[k] -= r[k] / rt * left); }
    }
    live.forEach((b, k) => { G[b] = g[k] + r[k]; });
    schedule(S, live, P, Q);

    // Solve. If there is no solution the island is past the point where voltage
    // can hold: shed in steps and try again, the way under-voltage relays do.
    let res = acSolve(S, live, P, Q, S.vm ? { vm: S.vm, th: S.th } : null);
    let dropped = 0;
    for (let tryI = 0; tryI < 6 && !res.ok && !res.dark; tryI++) {
      const f = .08;
      for (const b of live) S.bus[b].served *= 1 - f;
      dropped += load * f * Math.pow(1 - f, tryI);
      schedule(S, live, P, Q);
      res = acSolve(S, live, P, Q, null);
    }
    if (!quiet && dropped > .5 && res.ok) {
      logEv(S, 'uvls', `Voltage in the ${names(live, S)} island was falling past the point where the flow equations still have a solution. ${fmtMW(dropped)} of customers were shed to pull it back.`, { bus: live[0] });
    }
    if (!res.ok) {
      for (const b of live) S.bus[b].dead = 1;
      if (!quiet && load > .5) logEv(S, 'collapse', `Voltage collapsed in the ${names(live, S)} island. ${fmtMW(load)} goes dark.`, { bus: live[0] });
      continue;
    }
    for (const b of live) { vm[b] = res.vm[b]; th[b] = res.th[b]; qg[b] = res.qg[b]; }
    // the slack machine ends up carrying the island's losses
    G[res.slack] += res.pslack - P[res.slack];
    I.slack = res.slack; I.it = res.it;
    let loss = 0;
    for (const b of live) loss += P[b];
    I.loss = loss + (res.pslack - P[res.slack]);
    totLoss += I.loss; totLoad += load;
  }
  S.P = P; S.Q = Q; S.vm = vm; S.th = th; S.qg = qg;
  if (totLoad > 1) S.lossFrac = clamp(totLoss / totLoad, 0, .25);
  S.loss = totLoss;
  LINES.forEach((l, i) => {
    const s = S.line[i];
    if (!s.on || S.bus[l.a].dead || S.bus[l.b].dead) { s.flow = 0; s.q = 0; s.mva = 0; return; }
    const f = branchFlow(vm, th, i);
    s.flow = f.p; s.q = f.q; s.mva = f.s;
  });
}
const names = (bs, S) => { const u = [...new Set(bs.map(b => BUSES[b].n))]; return u.length > 3 ? `${u.slice(0, 3).join(', ')} and ${u.length - 3} more` : u.join(', '); };
const fmtMW = v => `${Math.round(v).toLocaleString('en-US')} MW`;

function logEv(S, cat, text, ref) { S.events.push({ t: S.t, cat, text, ref }); S.nEv++; S.lastEv = S.t; }
function tripLine(S, i, why, cat = 'trip') {
  const s = S.line[i]; if (!s.on) return;
  s.before = S.line.map(x => x.flow); s.lost = s.flow;
  s.on = 0; s.why = why; s.tt = S.t; s.heat = 0; s.flow = 0; s.q = 0; s.mva = 0;
  logEv(S, cat, `${LINES[i].n} ${LINES[i].xf ? '' : 'line '}${why}.`, { line: i });
  const k = islandOf(S).filter(I => I.buses.some(b => !S.bus[b].dead)).length;
  if (k > S.nIsl) logEv(S, 'island', `The grid has split into ${k} islands. Each one must now balance its own supply and demand.`, { line: i });
  S.nIsl = k;
  network(S);
}

// The inverse of tripLine: close the breakers again. The line comes back cold, so
// if whatever overloaded it is still there it heats up and trips straight back out,
// which is what reclosing onto a standing overload does in real life too.
//
// Closing a breaker is also an attempt at restoration. Every bus the line can now
// reach is offered its customers back, and network() is left to decide whether the
// grid can actually hold them: if there is not enough generation behind the line it
// sheds them again, or kills the island again, and says so in the log. So putting
// one line back after a cascade is not a magic undo, and it reads like the real job.
function closeLine(S, i, why = 'was put back in service by you', cat = 'you') {
  const s = S.line[i]; if (s.on) return;
  s.on = 1; s.why = ''; s.tt = S.t; s.heat = 0; s.before = null; s.lost = 0;
  const l = LINES[i], isl = islandOf(S);
  for (const I of isl) if (I.set.has(l.a) || I.set.has(l.b)) for (const b of I.buses) { S.bus[b].dead = 0; S.bus[b].served = 1; }
  logEv(S, cat, `${LINES[i].n} ${LINES[i].xf ? '' : 'line '}${why}.`, { line: i });
  const k = isl.filter(I => I.buses.some(b => !S.bus[b].dead)).length;
  if (k < S.nIsl) logEv(S, 'join', k > 1 ? `Two islands are joined back together. The grid is in ${k} pieces.` : 'The grid is in one piece again.', { line: i });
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
    const L = s.mva / l.rate;
    s.heat += (L * L - s.heat) * dt / l.tau;
    if (s.heat >= hv) { hv = s.heat; h = i; }
  });
  if (h >= 0) tripLine(S, h, LINES[h].xf ? 'overheated and its protection tripped it' : 'overheated, sagged into a tree and tripped');
  if (S.cfg.op) operator(S, dt);
}

// Flow change on line k per MW injected at bus u and withdrawn at bus d, from
// the AC solution itself rather than a linear model of it.
function ptdf(S, I, k, u, d) {
  const live = I.buses.filter(b => !S.bus[b].dead);
  const P = S.P.slice(), Q = S.Q.slice();
  const h = 5;
  P[u] += h; P[d] -= h;
  const res = acSolve(S, live, P, Q, { vm: S.vm, th: S.th });
  if (!res.ok) return 0;
  return (branchFlow(res.vm, res.th, k).p - S.line[k].flow) / h;
}

// Worst loading anywhere, for a trial dispatch held in S.G and S.bus[].served.
function trial(S) {
  const P = new Array(NB).fill(0), Q = new Array(NB).fill(0);
  let worst = 0;
  for (const I of islandOf(S)) {
    const live = I.buses.filter(b => !S.bus[b].dead);
    if (!live.length) continue;
    schedule(S, live, P, Q);
    const res = acSolve(S, live, P, Q, { vm: S.vm, th: S.th });
    if (!res.ok) return 9;
    LINES.forEach((l, i) => {
      if (S.line[i].on && I.set.has(l.a)) worst = Math.max(worst, branchFlow(res.vm, res.th, i).s / l.rate);
    });
  }
  return worst;
}

// Operator: find the worst line, work out how each plant moves it, then test
// the most promising moves properly and take the best one.
function operator(S, dt) {
  S.opT += dt;
  if (S.opT < 3) return;
  let w = -1, wl = 1;
  LINES.forEach((l, i) => { const s = S.line[i]; if (s.on) { const L = s.mva / l.rate; if (L > wl) { wl = L; w = i; } } });
  if (w < 0) return;
  S.opT = 0;
  const I = islandOf(S).find(I => I.set.has(LINES[w].a)), live = I.buses.filter(b => !S.bus[b].dead);
  const plants = live.filter(b => BUSES[b].pmax > 0);
  if (plants.length < 2) return;
  const G0 = S.G.slice(), sv0 = S.bus.map(b => b.served);
  const restore = () => { S.G = G0.slice(); S.bus.forEach((b, i) => b.served = sv0[i]); };

  // sensitivity of the worst line to each plant, against the island slack
  const ref = I.slack !== undefined ? I.slack : plants[0];
  const sens = new Map();
  for (const u of plants) sens.set(u, u === ref ? 0 : ptdf(S, I, w, u, ref));
  const sgn = Math.sign(S.line[w].flow) || 1;
  const steps = [20, 40, 80, 120, 160];
  const cand = [];
  for (const u of plants) for (const d of plants) {
    if (u === d) continue;
    const gain = (sens.get(d) - sens.get(u)) * sgn;   // MW off the line per MW shifted
    if (gain <= 0) continue;
    for (const mw of steps) {
      if (S.gset[u] + mw > BUSES[u].pmax || S.gset[d] < mw) continue;
      cand.push({ u, d, mw, score: gain * mw });
    }
  }
  cand.sort((p, q) => q.score - p.score);
  let best = null;
  for (const c of cand.slice(0, 10)) {
    S.G[c.u] += c.mw; S.G[c.d] -= c.mw;
    const v = trial(S); restore();
    if (!best || v < best.v - 1e-6) best = { v, u: c.u, d: c.d, mw: c.mw, kind: 'shift' };
  }
  if (!best || best.v > .98) {
    for (const b of live) for (const d of plants) for (const f of [.1, .2, .35]) {
      const mw = demand(S, b) * S.bus[b].served * f;
      if (mw < 2 || S.gset[d] < mw) continue;
      S.bus[b].served *= 1 - f; S.G[d] -= mw;
      const v = trial(S) + f * .05; restore();
      if (!best || v < best.v - 1e-6) best = { v, b, d: d, mw, f, kind: 'shed' };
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
    let worst = 0, wi = -1, lowV = 1, lowB = -1, ok = 1;
    if (!split) {
      const live = I.buses.filter(b => !S.bus[b].dead);
      const res = acSolve(S, live, S.P, S.Q, { vm: S.vm, th: S.th });
      ok = res.ok;
      if (ok) {
        LINES.forEach((m, j) => {
          if (j === k || !S.line[j].on || !I.set.has(m.a)) return;
          const L = branchFlow(res.vm, res.th, j).s / m.rate;
          if (L > worst) { worst = L; wi = j; }
        });
        for (const b of live) if (res.vm[b] < lowV) { lowV = res.vm[b]; lowB = b; }
      }
    }
    S.line[k].on = 1;
    out.push({ k, split, worst, wi, ok, lowV, lowB });
  });
  return out;
}
// Full flows with branch k out (same injections), or null if that splits the grid.
function contFlows(S, k) {
  const l = LINES[k]; S.line[k].on = 0;
  const I = islandOf(S).find(I => I.set.has(l.a)), split = !I.set.has(l.b);
  let f = null;
  if (!split) {
    const res = acSolve(S, I.buses.filter(b => !S.bus[b].dead), S.P, S.Q, { vm: S.vm, th: S.th });
    if (res.ok) f = LINES.map((m, i) => i === k || !S.line[i].on ? { p: 0, s: 0 }
      : I.set.has(m.a) ? branchFlow(res.vm, res.th, i) : { p: S.line[i].flow, s: S.line[i].mva });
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
    const res = acSolve(S, I.buses.filter(b => !S.bus[b].dead), S.P, S.Q, { vm: S.vm, th: S.th });
    if (res.ok) {
      top = LINES.map((m, i) => {
        const f = branchFlow(res.vm, res.th, i);
        return { i, from: S.line[i].flow, to: f.p, fromS: S.line[i].mva, toS: f.s };
      })
        .filter(t => t.i !== k && S.line[t.i].on && I.set.has(LINES[t.i].a))
        .sort((p, q) => (q.toS - q.fromS) - (p.toS - p.fromS)).slice(0, n);
    }
  }
  S.line[k].on = 1;
  return { split, top };
}
const served = S => BUSES.reduce((s, b, i) => s + (S.bus[i].dead ? 0 : demand(S, i) * S.bus[i].served), 0);
