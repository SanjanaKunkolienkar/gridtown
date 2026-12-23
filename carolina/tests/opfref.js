// Does the engine's DC optimal power flow reproduce MATPOWER's?
//
//   node carolina/tests/opfref.js
//
// tools/mkref.m writes ref.json from MATPOWER 7.1's rundcopf on this case
// with the same piecewise-linear cost curves, so both are solving the
// identical problem. This is the carolina analogue of oahu/tests/acref.js.
//
// The test is in three parts on purpose. The NETWORK is checked by feeding
// MATPOWER's own dispatch through this engine's flow solver, which isolates
// the DC model from the optimiser. The PRICES are checked directly, because
// they are unique here. The DISPATCH is checked only in aggregate, because
// it is not: Beech Island has four identical gas units, so any split between
// them costs the same. MIPS is an interior-point method and returns the
// centre of that tie; a simplex returns a corner of it. Both are optimal, and
// no amount of care will make them agree unit by unit.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const /gm, 'var ');
// eval here, in this scope: inside a helper the names would not escape it
eval(src('data.js'));
eval(src('engine.js'));
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'ref.json'), 'utf8'));

const t0 = Date.now();
const S = newSim({});
const ms = Date.now() - t0;
let pass = true;
const fx = (n, w) => String(n).padEnd(w);

function cmp(name, got, want, tol, unit) {
  let worst = 0, at = -1;
  for (let i = 0; i < want.length; i++) {
    const d = Math.abs(got[i] - want[i]);
    if (d > worst) { worst = d; at = i; }
  }
  const ok = worst <= tol;
  if (!ok) pass = false;
  console.log('    %s %s worst %s %s at index %d   (tol %s)',
    ok ? 'ok  ' : 'FAIL', fx(name, 20), worst.toExponential(2), fx(unit, 6), at, tol);
}

console.log('ACTIVSg500 DC optimal power flow, engine against MATPOWER 7.1');
console.log('  %d buses, %d branches, %d units, %d cost blocks, solved in %d ms',
  BUSES.length, BR.length, GENS.length, GENS.reduce((a, g) => a + g.blk.length, 0), ms);

// ---- 1. the network, driven by MATPOWER's own dispatch --------------------
console.log('\n  1. DC network, given MATPOWER\'s dispatch');
const inj = new Float64Array(BUSES.length);
for (let i = 0; i < BUSES.length; i++) inj[i] -= BUSES[i].load;
for (let i = 0; i < GENS.length; i++) inj[GENS[i].bus] += ref.pg[i];
// ref.json rounds to 6 decimals, so 1e-4 MW is as tight as it can be read
cmp('branch flow', branchFlows(S.F, inj), ref.flow, 1e-4, 'MW');

// ---- 2. the prices, which are unique --------------------------------------
console.log('\n  2. prices');
console.log('    lambda $%s/MWh, %d binding: %s', S.lambda.toFixed(4), S.binding.length,
  S.binding.map(k => BUSES[BR[k][0]].n + ' to ' + BUSES[BR[k][1]].n
    + ' at $' + S.mu[k].toFixed(2) + '/MWh').join('; '));
cmp('bus prices (LMP)', S.lmp, ref.lam, 2e-3, '$/MWh');
cmp('line shadow price', BR.map((_, k) => S.mu[k] || 0), ref.mu, 2e-3, '$/MWh');
console.log('    %s production cost $%s/h against $%s/h, gap $%s',
  Math.abs(S.cost - ref.cost) < 0.5 ? 'ok  ' : 'FAIL',
  S.cost.toFixed(2), ref.cost.toFixed(2), (S.cost - ref.cost).toFixed(4));
if (Math.abs(S.cost - ref.cost) >= 0.5) pass = false;

// ---- 3. the dispatch, in aggregate ----------------------------------------
console.log('\n  3. dispatch');
const fuels = [...new Set(GENS.map(g => g.fuel))].sort();
let worstFuel = 0;
for (const f of fuels) {
  let mine = 0, theirs = 0;
  GENS.forEach((g, i) => { if (g.fuel === f) { mine += S.pg[i]; theirs += ref.pg[i]; } });
  worstFuel = Math.max(worstFuel, Math.abs(mine - theirs));
  console.log('    %s %s MW against %s MW', fx(f, 9), mine.toFixed(2).padStart(8), theirs.toFixed(2).padStart(8));
}
console.log('    %s per-fuel total, worst gap %s MW (tol 0.05)',
  worstFuel < 0.05 ? 'ok  ' : 'FAIL', worstFuel.toExponential(2));
if (worstFuel >= 0.05) pass = false;

const TIE = 0.1;   // MW: below this is solver tolerance, not a different answer
const moved = [];
GENS.forEach((g, i) => { if (Math.abs(S.pg[i] - ref.pg[i]) > TIE) moved.push(i); });
const tiePrices = new Set(moved.map(i => S.mc[i] ? S.mc[i].toFixed(6) : GENS[i].blk[0][1].toFixed(6)));
console.log('    %d units split differently; they share %d marginal price%s %s',
  moved.length, tiePrices.size, tiePrices.size === 1 ? '' : 's', [...tiePrices].join(', '));
console.log('    %s a split among equal-priced units is a tie, not a disagreement',
  tiePrices.size === 1 ? 'ok  ' : 'FAIL');
if (tiePrices.size !== 1) pass = false;

let bad = 0;
GENS.forEach((g, i) => { if (S.pg[i] < g.pmin - 1e-6 || S.pg[i] > S.cap[i] + 1e-6) bad++; });
console.log('    %s every unit inside its own limits (%d violations)', bad ? 'FAIL' : 'ok  ', bad);
if (bad) pass = false;

// ---- 4. identities needing no reference -----------------------------------
console.log('\n  4. identities');
const sumG = S.pg.reduce((a, v) => a + v, 0);
console.log('    %s generation %s MW meets demand %s MW, mismatch %s',
  Math.abs(sumG - S.total) < 1e-6 ? 'ok  ' : 'FAIL',
  sumG.toFixed(3), S.total.toFixed(3), (sumG - S.total).toExponential(2));
if (Math.abs(sumG - S.total) >= 1e-6) pass = false;
let rent = 0;
for (const k of S.binding) rent += Math.abs(S.mu[k]) * S.rate[k];
console.log('    load pays $%s/h, generation gets $%s/h, congestion rent $%s/h',
  S.payLoad.toFixed(0), S.payGen.toFixed(0), S.rent.toFixed(0));
console.log('    %s rent equals the sum of mu x limit, gap $%s/h',
  Math.abs(S.rent - rent) < 0.5 ? 'ok  ' : 'FAIL', (S.rent - rent).toFixed(4));
if (Math.abs(S.rent - rent) >= 0.5) pass = false;
for (const k of S.binding) {
  const l = loading(S, k);
  console.log('    %s the binding line sits at %s%% of its rating',
    Math.abs(l - 1) < 1e-4 ? 'ok  ' : 'FAIL', (l * 100).toFixed(3));
  if (Math.abs(l - 1) >= 1e-4) pass = false;
}
const spread = Math.max(...S.lmp) - Math.min(...S.lmp);
console.log('    price spread $%s/MWh over %d buses, %d distinct prices',
  spread.toFixed(2), BUSES.length, new Set([...S.lmp].map(v => v.toFixed(2))).size);

console.log('\n%s', pass ? 'PASS' : 'FAIL');
process.exit(pass ? 0 : 1);
