// Does the same engine solve a different location?
//
//   node oahu/tests/portable.js              the 500-bus South Carolina case
//   node oahu/tests/portable.js ../data.js   the 37-bus Hawaii case, as a control
//
// Nothing in engine.js names a place. This test loads a data file written by
// a different preparation script, from a different source format, on a
// different footprint, and runs the identical solver against that case's own
// solved state. It prints the same comparison acref.js prints, plus the wall
// time of one solve, which is what decides whether a case this size can drive
// a page at the display's refresh rate.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..');
const arg = process.argv[2] || path.join(__dirname, '../data-sc.js');
const dataFile = path.isAbsolute(arg) ? arg : path.join(__dirname, arg);

eval(fs.readFileSync(dataFile, 'utf8').replace(/^const /gm, 'var '));
eval(fs.readFileSync(path.join(dir, 'engine.js'), 'utf8').replace(/^const /gm, 'var '));

console.log(`case ${path.basename(dataFile)}: ${NB} buses, ${LINES.length} branches, ` +
  `${new Set(BUSES.map(b => b.n)).size} substations, ${TOTAL.toFixed(1)} MW of demand`);

// Solve with the case's own injections rather than the rebalanced ones.
const all = BUSES.map((_, i) => i);
const P = BUSES.map(b => b.gen + b.ren - b.load);
const Q = BUSES.map(b => (b.bt >= 1 && b.pmax > 0 ? 0 : b.qg) - (b.qld || 0));
const S = newSim({ load: 1 });
const t0 = Date.now();
const r = acSolve(S, all, P, Q, null);
const ms = Date.now() - t0;

const D = 180 / Math.PI;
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

console.log(`converged ${r.ok ? 'yes' : 'NO'} in ${r.it} iterations, slack ${BUSES[r.slack].n}, ${ms} ms`);
console.log(`max |V| error   ${dv.toExponential(2)} pu   at ${dvb >= 0 ? BUSES[dvb].n : '-'}`);
console.log(`max angle error ${da.toExponential(2)} deg  at ${dab >= 0 ? BUSES[dab].n : '-'}`);
console.log(`max branch P error ${dp.toExponential(2)} MW at ${dpk >= 0 ? LINES[dpk].n : '-'}`);
console.log(`max branch Q error ${dq.toExponential(2)} MVAr`);

// and the sim as a page would build it
const t1 = Date.now();
const S2 = newSim({ load: 1 });
console.log(`\nnewSim at 100%: served ${served(S2).toFixed(1)} MW of ${TOTAL.toFixed(1)}, ` +
  `losses ${S2.loss.toFixed(2)} MW, ${Date.now() - t1} ms`);
const live = BUSES.map((_, i) => i).filter(i => !S2.bus[i].dead);
console.log(`|V| range ${Math.min(...live.map(i => S2.vm[i])).toFixed(4)} to ` +
  `${Math.max(...live.map(i => S2.vm[i])).toFixed(4)}`);
let ml = 0, mk = -1;
LINES.forEach((l, k) => { const L = S2.line[k].mva / l.rate; if (L > ml) { ml = L; mk = k; } });
console.log(`max base loading ${ml.toFixed(3)} at ${mk >= 0 ? LINES[mk].n : '-'}`);
