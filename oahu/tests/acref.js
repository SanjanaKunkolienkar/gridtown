// Does the Newton-Raphson solve reproduce the state the case was built from?
// The reference in data.js is GridKit's own solved voltage state, so a correct
// solver has to land on it exactly.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..');
eval(fs.readFileSync(path.join(dir, 'data.js'), 'utf8').replace(/^const /gm, 'var '));
eval(fs.readFileSync(path.join(dir, 'engine.js'), 'utf8').replace(/^const /gm, 'var '));

const S = newSim({ load: 1 });
// Solve with the case's own injections rather than the rebalanced ones.
const all = BUSES.map((_, i) => i);
const P = BUSES.map(b => b.gen + b.ren - b.load);
const Q = BUSES.map(b => b.bt >= 1 && b.pmax > 0 ? 0 : b.qg);
const r = acSolve(S, all, P, Q, null);

const D = 180 / Math.PI;
// The reference angles are measured from a different bus, so compare them only
// after taking out the constant offset.
const off = BUSES.reduce((s, _, i) => s + (r.th[i] * D - REF.ang[i]), 0) / NB;
let dv = 0, da = 0, dvb = -1, dab = -1;
BUSES.forEach((b, i) => {
  const ev = Math.abs(r.vm[i] - REF.vm[i]); if (ev > dv) { dv = ev; dvb = i; }
  const ea = Math.abs(r.th[i] * D - REF.ang[i] - off); if (ea > da) { da = ea; dab = i; }
});
let dp = 0, dq = 0, dpk = -1;
LINES.forEach((l, k) => {
  const f = branchFlow(r.vm, r.th, k);
  const ep = Math.abs(f.p - REF.p[k]); if (ep > dp) { dp = ep; dpk = k; }
  dq = Math.max(dq, Math.abs(f.q - REF.q[k]));
});
console.log(`converged ${r.ok ? 'yes' : 'NO'} in ${r.it} iterations, slack ${BUSES[r.slack].n}`);
console.log(`max |V| error   ${dv.toExponential(2)} pu   at ${dvb >= 0 ? BUSES[dvb].n : '-'}`);
console.log(`max angle error ${da.toExponential(2)} deg  at ${dab >= 0 ? BUSES[dab].n : '-'}`);
console.log(`max branch P error ${dp.toExponential(2)} MW at ${dpk >= 0 ? LINES[dpk].n : '-'}`);
console.log(`max branch Q error ${dq.toExponential(2)} MVAr`);
const sb = BUSES[r.slack];
console.log(`slack injection ${r.pslack.toFixed(2)} MW, case says ${(sb.gen + sb.ren - sb.load).toFixed(2)} MW`);
console.log(`angle reference offset ${off.toFixed(4)} deg`);

// and the sim as the lesson actually builds it
console.log(`\nnewSim at 100%: served ${served(S).toFixed(1)} MW of ${TOTAL.toFixed(1)}, losses ${S.loss.toFixed(2)} MW (case: 18.39)`);
console.log(`|V| range ${Math.min(...BUSES.map((_, i) => S.vm[i])).toFixed(4)} to ${Math.max(...BUSES.map((_, i) => S.vm[i])).toFixed(4)}`);
