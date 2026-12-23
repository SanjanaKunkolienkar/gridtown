// Does the engine hold together across everything the lesson can ask of it?
//
//   node carolina/tests/sweep.js
//
// No pass/fail on the numbers themselves: read them against the lesson. What
// IS checked, on every single case, is that the answer is internally sound --
// supply meets demand, no unit is outside its limits, no line is over its
// rating, every binding line sits exactly on it, and the money closes.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const /gm, 'var ');
eval(src('data.js'));
eval(src('engine.js'));

let checks = 0, bad = 0;
function audit(tag, S) {
  const fail = m => { console.log('      FAIL %s: %s', tag, m); bad++; };
  checks++;
  if (S.infeasible) return;
  const g = S.pg.reduce((a, v) => a + v, 0);
  if (Math.abs(g - S.total) > 1e-5) fail('mismatch ' + (g - S.total).toExponential(2) + ' MW');
  for (let i = 0; i < GENS.length; i++)
    if (S.pg[i] < GENS[i].pmin - 1e-6 || S.pg[i] > S.cap[i] + 1e-6)
      fail('unit ' + i + ' at ' + S.pg[i].toFixed(2) + ' outside [' + GENS[i].pmin + ', ' + S.cap[i].toFixed(2) + ']');
  for (const k of S.F.live) {
    if (!(S.rate[k] > 0)) continue;
    if (Math.abs(S.flow[k]) > S.rate[k] * 1.0001 + 1e-4)
      fail('branch ' + k + ' at ' + (loading(S, k) * 100).toFixed(1) + '%');
  }
  for (const k of S.binding)
    if (Math.abs(loading(S, k) - 1) > 1e-4)
      fail('binding branch ' + k + ' at ' + (loading(S, k) * 100).toFixed(3) + '%');
  let rent = 0;
  for (const k of S.binding) rent += Math.abs(S.mu[k]) * S.rate[k];
  if (Math.abs(S.rent - rent) > 1.0) fail('rent gap $' + (S.rent - rent).toFixed(2));
  if (!(S.lambda >= -1e6 && S.lambda <= 1e6)) fail('lambda ' + S.lambda);
}
const row = (label, S) => {
  if (S.infeasible) { console.log('  %s  %s', label, S.infeasible); return; }
  const sp = Math.max(...S.lmp) - Math.min(...S.lmp);
  const neg = [...S.lmp].filter(v => v < 0).length;
  console.log('  %s %s MW  $%s  spread $%s  binding %s  neg %s  rent $%s/h',
    label, S.total.toFixed(0).padStart(6), S.lambda.toFixed(2).padStart(6),
    sp.toFixed(2).padStart(7), String(S.binding.length).padStart(2),
    String(neg).padStart(3), S.rent.toFixed(0).padStart(6));
};

console.log('1. demand, from the fleet floor to the capacity ceiling');
for (const L of [0.40, 0.50, 0.60, 0.70, 0.80, 0.90, 1.00, 1.05, 1.10, 1.14]) {
  const S = newSim({ load: L }); audit('load ' + L, S);
  row('x' + L.toFixed(2), S);
}

console.log('\n2. the weather: hydro and solar capacity scaled');
for (const R of [0.0, 0.25, 0.5, 0.75, 1.0]) {
  const S = newSim({ load: 1, ren: R }); audit('ren ' + R, S);
  row('ren ' + R.toFixed(2).padStart(4), S);
}

console.log('\n3. single outages: the 12 branches that matter most');
const base = newSim({});
const rank = base.F.live.slice().sort((a, b) => loading(base, b) - loading(base, a)).slice(0, 12);
for (const k of rank) {
  const S = newSim({ out: [k] }); audit('out ' + k, S);
  const nm = BUSES[BR[k][0]].n + ' to ' + BUSES[BR[k][1]].n;
  if (S.infeasible) { console.log('  %s  %s', nm.padEnd(34), S.infeasible); continue; }
  const sp = Math.max(...S.lmp) - Math.min(...S.lmp);
  console.log('  %s base %s%%  ->  spread $%s  binding %d',
    nm.padEnd(34), (loading(base, k) * 100).toFixed(0).padStart(3), sp.toFixed(2).padStart(7), S.binding.length);
}

console.log('\n4. building the congested line out');
const k0 = base.binding[0];
console.log('  %s is rated %s MW and full', BUSES[BR[k0][0]].n + ' to ' + BUSES[BR[k0][1]].n, base.rate[k0]);
for (const m of [1.0, 1.1, 1.25, 1.5, 2.0]) {
  const r = {}; r[k0] = BR[k0][3] * m;
  const S = newSim({ rate: r }); audit('rate x' + m, S);
  const sp = Math.max(...S.lmp) - Math.min(...S.lmp);
  console.log('  rating x%s = %s MW   spread $%s   cost $%s/h   rent $%s/h',
    m.toFixed(2), (BR[k0][3] * m).toFixed(0).padStart(4), sp.toFixed(2).padStart(7),
    S.cost.toFixed(0), S.rent.toFixed(0));
}

console.log('\n5. timing');
let t = Date.now(); for (let i = 0; i < 20; i++) newSim({ load: 0.9 + i * 0.01 });
console.log('  %s ms per solve including a fresh factorisation', ((Date.now() - t) / 20).toFixed(1));
const S1 = newSim({});
t = Date.now(); for (let i = 0; i < 50; i++) { S1.load = 0.9 + i * 0.004; solve(S1); }
console.log('  %s ms per solve reusing the factorisation (what a slider drag costs)',
  ((Date.now() - t) / 50).toFixed(2));

console.log('\n%d cases audited, %d problems', checks, bad);
process.exit(bad ? 1 : 0);
