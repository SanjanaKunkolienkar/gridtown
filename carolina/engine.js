// Carolina: a DC optimal power flow and the prices that fall out of it.
// Pure model code. No DOM, no imports: the tests in tests/ eval this file.
//
// WHAT THIS SOLVES. Pick the cheapest way to meet demand, subject to each
// unit's limits and each line's rating, with power flows following the DC
// approximation. The answer carries two kinds of price:
//
//   lambda   what one more megawatt of demand costs the system, anywhere
//   mu_k     what one more megawatt of room on line k would save
//
// and the price at bus i is  LMP_i = lambda - sum_k mu_k * PTDF_i,k.
// With nothing congested every mu is zero and every bus sees lambda: one
// price. One binding line is enough to give all 500 buses a different one.
//
// HOW IT IS KEPT SMALL. Writing the whole thing as one linear program over
// 500 voltage angles would be a few thousand constraints. Instead the network
// is eliminated first: the susceptance matrix is factorised once, flows come
// from a back substitution, and only the lines that actually overload get a
// row in the program. That leaves a program of about 90 columns and usually
// two rows, which solves in well under a millisecond.

// THREE NETWORKS, ONE SOLVER. The lesson opens on a three-bus triangle you can
// work out with a pencil, grows it to six, and ends on the 500-bus case. They
// go through this same code, which is the point: the hand answer and the
// solver's answer are the same number.
var DEG = Math.PI / 180;
var BUSES, BR, GENS, SUBS, NB, NL, NG, REFBUS, CURNET = null;
function useNet(net) {
  if (net === CURNET) return net;
  CURNET = net;
  SUBS = net.subs; BUSES = net.buses; BR = net.br; GENS = net.gens;
  NB = BUSES.length; NL = BR.length; NG = GENS.length;
  REFBUS = 0;
  for (var i = 0; i < NB; i++) if (BUSES[i].ref) { REFBUS = i; break; }
  return net;
}

// ---------------------------------------------------------------- network --
// Dense LU of the susceptance matrix with the reference row and column
// struck out. 499 x 499: about 2 MB and 40 ms, done once per topology.
function factor(out) {
  var n = NB - 1, map = new Int32Array(NB), k = 0, i, j;
  for (i = 0; i < NB; i++) map[i] = (i === REFBUS) ? -1 : k++;
  var A = new Float64Array(n * n);
  var live = [];
  for (k = 0; k < NL; k++) {
    if (out && out.indexOf(k) >= 0) continue;
    var a = BR[k][0], b = BR[k][1], x = BR[k][2];
    if (a === b || !x) continue;
    live.push(k);
    var g = 1 / x, ia = map[a], ib = map[b];
    if (ia >= 0) A[ia * n + ia] += g;
    if (ib >= 0) A[ib * n + ib] += g;
    if (ia >= 0 && ib >= 0) { A[ia * n + ib] -= g; A[ib * n + ia] -= g; }
  }
  var piv = new Int32Array(n);
  for (k = 0; k < n; k++) {
    var p = k, big = Math.abs(A[k * n + k]);
    for (i = k + 1; i < n; i++) {
      var v = Math.abs(A[i * n + k]);
      if (v > big) { big = v; p = i; }
    }
    piv[k] = p;
    if (p !== k) for (j = 0; j < n; j++) {
      var t = A[k * n + j]; A[k * n + j] = A[p * n + j]; A[p * n + j] = t;
    }
    var d = A[k * n + k];
    if (Math.abs(d) < 1e-12) { A[k * n + k] = d = 1e-12; }
    for (i = k + 1; i < n; i++) {
      var m = A[i * n + k] / d;
      if (!m) continue;
      A[i * n + k] = m;
      for (j = k + 1; j < n; j++) A[i * n + j] -= m * A[k * n + j];
    }
  }
  return { n: n, map: map, A: A, piv: piv, live: live, out: (out || []).slice() };
}

// Solve B theta = p for one right-hand side. p is indexed by bus; the entry
// at the reference bus is ignored and theta there comes back as zero.
function solveB(F, p) {
  var n = F.n, A = F.A, map = F.map, i, j, k;
  var y = new Float64Array(n);
  for (i = 0; i < NB; i++) if (map[i] >= 0) y[map[i]] = p[i];
  for (k = 0; k < n; k++) {
    var pk = F.piv[k];
    if (pk !== k) { var t = y[k]; y[k] = y[pk]; y[pk] = t; }
    for (i = k + 1; i < n; i++) y[i] -= A[i * n + k] * y[k];
  }
  for (k = n - 1; k >= 0; k--) {
    var s = y[k];
    for (j = k + 1; j < n; j++) s -= A[k * n + j] * y[j];
    y[k] = s / A[k * n + k];
  }
  var th = new Float64Array(NB);
  for (i = 0; i < NB; i++) th[i] = map[i] >= 0 ? y[map[i]] : 0;
  return th;
}

// Branch flows in MW for an injection vector in MW.
function branchFlows(F, inj) {
  var p = new Float64Array(NB), i;
  for (i = 0; i < NB; i++) p[i] = inj[i] / 100;
  var th = solveB(F, p), f = new Float64Array(NL);
  for (var q = 0; q < F.live.length; q++) {
    var k = F.live[q];
    f[k] = (th[BR[k][0]] - th[BR[k][1]]) / BR[k][2] * 100;
  }
  return f;
}

// One row of the PTDF matrix: how a megawatt injected at each bus, and taken
// out at the reference, changes the flow on branch k. One back substitution.
function ptdfRow(F, k) {
  var e = new Float64Array(NB);
  e[BR[k][0]] = 1; e[BR[k][1]] = -1;
  var v = solveB(F, e), row = new Float64Array(NB), x = BR[k][2];
  for (var i = 0; i < NB; i++) row[i] = v[i] / x;
  return row;
}

// ------------------------------------------------------------ cost blocks --
// Each unit is a must-run floor at Pmin plus a few blocks of increasing
// price. Because the blocks of one unit get dearer as they go, the program
// never wants a later block before an earlier one, so they need no ordering
// constraint: they behave like separate little generators at the same bus.
function blocks(S) {
  var B = [], i, j;
  for (i = 0; i < NG; i++) {
    var g = GENS[i], avail = S.cap[i];
    var floor = Math.min(g.pmin, avail), room = Math.max(0, avail - floor);
    for (j = 0; j < g.blk.length && room > 1e-9; j++) {
      var w = Math.min(g.blk[j][0], room);
      B.push({ g: i, bus: g.bus, w: w, c: g.blk[j][1] });
      room -= w;
    }
  }
  return B;
}

// ------------------------------------------------------------------- LP ----
// Bounded-variable revised simplex on a handful of rows. Columns are cost
// blocks plus one slack per congested line; the basis is never bigger than
// the number of rows, which is one plus the number of lines that bind.
// Returns the block levels and the dual price of every row.
function lp(cost, up, rows, rhs) {
  var n = cost.length, m = rows.length, i, j, k, it;
  // artificial start: one per row, so the first basis is the identity
  var N = n + m;
  var A = [];                                     // m x N, dense but tiny
  for (i = 0; i < m; i++) {
    var r = new Float64Array(N);
    for (j = 0; j < n; j++) r[j] = rows[i][j];
    A.push(r);
  }
  var b = rhs.slice();
  var lo = new Float64Array(N), hi = new Float64Array(N);
  for (j = 0; j < n; j++) { hi[j] = up[j]; }
  var basis = new Int32Array(m);
  // start every structural column at its lower bound and let artificials
  // carry the residual, with a sign that keeps them non-negative
  var at = new Int8Array(N);                      // 0 at lower, 1 at upper
  for (i = 0; i < m; i++) {
    var s = b[i];
    A[i][n + i] = s >= 0 ? 1 : -1;
    hi[n + i] = Math.abs(s) + 1e9;
    basis[i] = n + i;
  }
  var Binv = [];
  for (i = 0; i < m; i++) {
    var e = new Float64Array(m); e[i] = A[i][n + i]; Binv.push(e);
  }
  // Binv starts diagonal with those signs, so invert the diagonal
  for (i = 0; i < m; i++) Binv[i][i] = 1 / A[i][n + i];

  function xb() {                                 // basic values
    var rr = new Float64Array(m);
    for (i = 0; i < m; i++) {
      var s2 = b[i];
      for (j = 0; j < N; j++) {
        if (at[j] && hi[j] < 1e8) s2 -= A[i][j] * hi[j];
      }
      rr[i] = s2;
    }
    var v = new Float64Array(m);
    for (i = 0; i < m; i++) { var t = 0; for (k = 0; k < m; k++) t += Binv[i][k] * rr[k]; v[i] = t; }
    return v;
  }
  function run(c) {
    for (it = 0; it < 4000; it++) {
      var cb = new Float64Array(m);
      for (i = 0; i < m; i++) cb[i] = c[basis[i]];
      var y = new Float64Array(m);                // duals
      for (k = 0; k < m; k++) { var t = 0; for (i = 0; i < m; i++) t += cb[i] * Binv[i][k]; y[k] = t; }
      var ent = -1, dir = 0, best = 1e-9;
      for (j = 0; j < N; j++) {
        var inB = false;
        for (i = 0; i < m; i++) if (basis[i] === j) { inB = true; break; }
        if (inB) continue;
        var d = c[j];
        for (i = 0; i < m; i++) d -= y[i] * A[i][j];
        if (!at[j] && d < -best) { best = -d; ent = j; dir = 1; }
        else if (at[j] && d > best) { best = d; ent = j; dir = -1; }
      }
      if (ent < 0) return y;
      var col = new Float64Array(m);
      for (i = 0; i < m; i++) { var t2 = 0; for (k = 0; k < m; k++) t2 += Binv[i][k] * A[k][ent]; col[i] = t2; }
      var v = xb();
      var lim = (hi[ent] < 1e8 ? hi[ent] : 1e12), leave = -1, lv = 0;
      for (i = 0; i < m; i++) {
        var a2 = dir * col[i];
        if (a2 > 1e-10) {
          var ub = v[i] / a2;                      // basic falls to its lower bound 0
          if (ub < lim) { lim = ub; leave = i; lv = 0; }
        } else if (a2 < -1e-10) {
          var cap = hi[basis[i]];
          if (cap < 1e8) {
            var ub2 = (cap - v[i]) / (-a2);
            if (ub2 < lim) { lim = ub2; leave = i; lv = 1; }
          }
        }
      }
      if (leave < 0) { at[ent] = dir > 0 ? 1 : 0; continue; }   // bound flip
      // pivot
      var pivv = col[leave];
      for (k = 0; k < m; k++) Binv[leave][k] /= pivv;
      for (i = 0; i < m; i++) {
        if (i === leave) continue;
        var f2 = col[i];
        if (!f2) continue;
        for (k = 0; k < m; k++) Binv[i][k] -= f2 * Binv[leave][k];
      }
      at[basis[leave]] = lv;
      basis[leave] = ent;
      at[ent] = 0;
    }
    return null;
  }
  var c1 = new Float64Array(N);
  for (j = n; j < N; j++) c1[j] = 1;               // phase 1: drive out artificials
  if (!run(c1)) return null;
  var v1 = xb(), inf = 0;
  for (i = 0; i < m; i++) if (basis[i] >= n) inf += Math.abs(v1[i]);
  if (inf > 1e-5) return null;                     // infeasible
  for (j = n; j < N; j++) { hi[j] = 0; at[j] = 0; } // pin artificials at zero
  var c2 = new Float64Array(N);
  for (j = 0; j < n; j++) c2[j] = cost[j];
  var y2 = run(c2);
  if (!y2) return null;
  var val = xb(), x = new Float64Array(n);
  for (j = 0; j < n; j++) x[j] = at[j] ? hi[j] : 0;
  for (i = 0; i < m; i++) if (basis[i] < n) x[basis[i]] = val[i];
  return { x: x, y: y2 };
}

// ------------------------------------------------------------------ solve --
// Lazy constraints: dispatch on price alone, see what overloads, give those
// lines a row, repeat. Two or three passes is normal.
function solve(S) {
  var i, k, q;
  useNet(S.net);                     // S may have been built on another network
  // S.dload is a per-bus megawatt delta on top of the case's own load. It
  // exists for one question, which is the whole definition of a price here:
  // what does it cost to serve one more megawatt at this bus? Absent, it
  // changes nothing, so every existing case solves exactly as before.
  var load = new Float64Array(NB), total = 0;
  for (i = 0; i < NB; i++) {
    load[i] = BUSES[i].load * S.load + (S.dload ? (S.dload[i] || 0) : 0);
    total += load[i];
  }
  var BK = blocks(S);
  var n = BK.length;
  var cost = new Float64Array(n), up = new Float64Array(n);
  for (i = 0; i < n; i++) { cost[i] = BK[i].c; up[i] = BK[i].w; }

  // must-run floor, fixed before the program sees anything
  var base = new Float64Array(NB), floorMW = 0;
  for (i = 0; i < NG; i++) {
    var f = Math.min(GENS[i].pmin, S.cap[i]);
    base[GENS[i].bus] += f; floorMW += f;
  }
  var need = total - floorMW;
  S.infeasible = null;
  if (need < -1e-6) { S.infeasible = 'minimum generation exceeds demand'; }

  var con = [], rowsP = [], sign = [], res = null;
  for (var pass = 0; pass < 12; pass++) {
    var rows = [new Float64Array(n)], rhs = [need];
    for (i = 0; i < n; i++) rows[0][i] = 1;
    for (q = 0; q < con.length; q++) {
      var row = new Float64Array(n), sg = sign[q], P = rowsP[q];
      for (i = 0; i < n; i++) row[i] = sg * P[BK[i].bus];
      // constant part: the must-run floor and the load
      var c0 = 0;
      for (i = 0; i < NB; i++) c0 += P[i] * (base[i] - load[i]);
      rows.push(row);
      rhs.push(S.rate[con[q]] - sg * c0);
    }
    // slack columns so each line row is an inequality
    var nn = n + con.length;
    var cost2 = new Float64Array(nn), up2 = new Float64Array(nn);
    cost2.set(cost); up2.set(up);
    var rows2 = [];
    for (q = 0; q < rows.length; q++) {
      var r2 = new Float64Array(nn); r2.set(rows[q]); rows2.push(r2);
    }
    for (q = 0; q < con.length; q++) { rows2[q + 1][n + q] = 1; up2[n + q] = 1e9; }
    res = lp(cost2, up2, rows2, rhs);
    if (!res) { S.infeasible = S.infeasible || 'no feasible dispatch'; return S; }
    // Pass 0 carries no line rows, so its balance dual is the price that would
    // hold if the wires were infinite. That is the honest split of an LMP into
    // energy and congestion: a reference bus gives a split too, but it is an
    // arbitrary one, and on two buses it puts minus thirty dollars of
    // congestion at the coalfield, which teaches nobody anything.
    if (pass === 0) S.lamFree = res.y[0];

    var inj = new Float64Array(NB);
    for (i = 0; i < NB; i++) inj[i] = base[i] - load[i];
    for (i = 0; i < n; i++) inj[BK[i].bus] += res.x[i];
    var fl = branchFlows(S.F, inj);
    var added = 0;
    for (q = 0; q < S.F.live.length; q++) {
      k = S.F.live[q];
      var r = S.rate[k];
      if (!(r > 0)) continue;
      var over = Math.abs(fl[k]) - r;
      if (over < 1e-4) continue;
      var sg2 = fl[k] > 0 ? 1 : -1, seen = false;
      for (i = 0; i < con.length; i++) if (con[i] === k && sign[i] === sg2) seen = true;
      if (seen) continue;
      con.push(k); sign.push(sg2); rowsP.push(ptdfRow(S.F, k)); added++;
    }
    if (!added) { S.flow = fl; S.inj = inj; break; }
  }

  // --------------- unpack: dispatch, prices, money ---------------
  var pg = new Float64Array(NG), mcost = new Float64Array(NG);
  for (i = 0; i < NG; i++) {
    pg[i] = Math.min(GENS[i].pmin, S.cap[i]);
    mcost[i] = GENS[i].blk.length ? GENS[i].blk[0][1] : 0;
  }
  for (i = 0; i < n; i++) {
    if (res.x[i] > 1e-7) { pg[BK[i].g] += res.x[i]; mcost[BK[i].g] = BK[i].c; }
  }
  S.pg = pg; S.mc = mcost;
  // Duals. A line row was written in the direction the flow was going, so its
  // dual comes back as a magnitude; which way it pushes prices is carried by
  // that direction. Keep the two apart: S.mu is the magnitude, the same thing
  // MATPOWER reports, and the signed version is what the price formula wants.
  S.lambda = res.y[0];
  S.mu = {}; S.binding = [];
  var muS = new Float64Array(con.length);
  for (q = 0; q < con.length; q++) {
    var muP = -res.y[q + 1];                    // >= 0 on a binding row
    if (muP < 1e-6) continue;
    muS[q] = muP * sign[q];
    S.mu[con[q]] = (S.mu[con[q]] || 0) + muP;
    if (S.binding.indexOf(con[q]) < 0) S.binding.push(con[q]);
  }
  var lmp = new Float64Array(NB);
  for (i = 0; i < NB; i++) lmp[i] = S.lambda;
  for (q = 0; q < con.length; q++) {
    if (!muS[q]) continue;
    var P2 = rowsP[q];
    for (i = 0; i < NB; i++) lmp[i] -= muS[q] * P2[i];
  }
  S.lmp = lmp;

  var cost$ = 0, varc = 0;
  for (i = 0; i < NG; i++) cost$ += GENS[i].run * (pg[i] > 1e-9 ? 1 : 0);
  for (i = 0; i < n; i++) varc += res.x[i] * BK[i].c;
  S.cost = cost$ + varc;
  // What it costs to make the power, with the standing cost of simply being
  // switched on left out. One more megawatt moves this and not that, so this
  // is the number a probe has to difference if it is to land on the price.
  S.varcost = varc;
  var payL = 0, payG = 0;
  for (i = 0; i < NB; i++) payL += lmp[i] * load[i];
  for (i = 0; i < NG; i++) payG += lmp[GENS[i].bus] * pg[i];
  S.payLoad = payL; S.payGen = payG; S.rent = payL - payG;
  S.total = total;
  S.byFuel = {};
  for (i = 0; i < NG; i++) {
    var ff = GENS[i].fuel, e2 = S.byFuel[ff] || (S.byFuel[ff] = { mw: 0, cap: 0, n: 0 });
    e2.mw += pg[i]; e2.cap += S.cap[i]; e2.n++;
  }
  return S;
}

// ------------------------------------------------------------------- API ---
// cfg: {load, ren, out:[branch], rate:{branch:MW}}
//   load   multiplier on every bus load           (1 = the case as shipped)
//   dload  {bus: MW} added on top of that          (the one-more-megawatt probe)
//   ren   multiplier on hydro and solar capacity  (the weather)
//   out   branches switched out of service
//   rate  overrides for individual branch ratings (building a line)
function newSim(cfg) {
  cfg = cfg || {};
  var net = useNet(cfg.net || NET_SC);
  var S = {
    net: net,
    load: cfg.load === undefined ? 1 : cfg.load,
    ren: cfg.ren === undefined ? 1 : cfg.ren,
    out: (cfg.out || []).slice(),
    dload: cfg.dload || null,
    rate: new Float64Array(NL)
  };
  for (var k = 0; k < NL; k++) S.rate[k] = BR[k][3];
  if (cfg.rate) for (var key in cfg.rate) S.rate[key | 0] = cfg.rate[key];
  S.cap = new Float64Array(NG);
  for (var i = 0; i < NG; i++) {
    var g = GENS[i], w = (g.fuel === 'hydro' || g.fuel === 'solar' || g.fuel === 'wind');
    S.cap[i] = w ? g.pmax * S.ren : g.pmax;
  }
  S.F = factor(S.out);
  return solve(S);
}

function loading(S, k) {
  var r = S.rate[k];
  return r > 0 ? Math.abs(S.flow[k]) / r : 0;
}
