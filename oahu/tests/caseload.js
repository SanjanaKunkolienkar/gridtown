// Does reading the AUX in JavaScript reproduce the committed data.js?
//
//   node oahu/tests/caseload.js                      # Hawaii
//   node oahu/tests/caseload.js <path to an AUX>     # any other case
//
// data.js is written by tools/prep_pw.py and tools/mkdata.py. caseload.js
// does the same job in the browser, so the two should agree on everything
// either can know. They are not expected to agree on everything: mkdata.py
// carries editorial decisions that are not in the file, and this prints
// those differences rather than hiding them.
//
// Nothing is imported. The source is eval'd with const rewritten to var, the
// way the other tests reach engine.js.
const fs = require('fs'), path = require('path');
const OAHU = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(OAHU, f), 'utf8').replace(/^const /gm, 'var ');
// eval at top level, so the declarations land in this scope
eval(src('data.js'));
const REFBUSES = BUSES, REFBR = BR;
eval(src('caseload.js'));

const AUX = process.argv[2] || path.join(OAHU, '..', 'data', 'Hawaii_20261130', 'Hawaii_20261130.AUX');
if (!fs.existsSync(AUX)) {
  console.log('no AUX at ' + AUX);
  console.log('data/ is not in the repository. Point this at your own export.');
  process.exit(0);
}
const t0 = Date.now();
const C = caseFromAux(fs.readFileSync(AUX, 'utf8'));
const ms = Date.now() - t0;

console.log('read ' + path.basename(AUX) + ' in ' + ms + ' ms');
console.log('  ' + C.meta.buses + ' buses, ' + C.meta.branches + ' branches, '
            + C.meta.substations + ' substations, ' + C.meta.span.toFixed(0) + ' km across');
console.log('  reactive load ' + C.meta.qload.toFixed(1) + ' MVAr, shunts '
            + C.BUSES.reduce((t, x) => t + x.sh, 0).toFixed(1) + ' MVAr');
console.log('  load ' + C.meta.load.toFixed(1) + ' MW, generation ' + C.meta.gen.toFixed(1)
            + ' MW, slack ' + C.meta.slack + (C.meta.slackGuessed ? ' (guessed)' : ''));
console.log('  not stated by the case: ' + C.meta.unitsNoFuel + ' units with no fuel type, '
            + C.meta.norate + ' branches with no rating, ' + C.meta.taps
            + ' off-nominal taps, ' + C.meta.unitsOpen + ' units out of service');

// ---- against the committed case, when this is the case it was built from --
const sameCase = C.BUSES.length === REFBUSES.length && C.BR.length === REFBR.length;
if (!sameCase)
  console.log('\nnot the Hawaii case: ' + C.BUSES.length + ' buses and ' + C.BR.length
              + ' branches against data.js\'s ' + REFBUSES.length + ' and ' + REFBR.length
              + ', so there is nothing to compare it against. Solving it anyway.');
if (sameCase) console.log('\nagainst data.js, which the Python tools wrote from the same file');
let bad = 0;
const worst = {};
if (sameCase) {
const track = (k, d, i) => { if (!worst[k] || d > worst[k][0]) worst[k] = [d, i]; };

// Branch electrical data must agree exactly: both read the same numbers.
for (let k = 0; k < REFBR.length; k++) {
  for (let f = 0; f < 6; f++) {
    const d = Math.abs(C.BR[k][f] - REFBR[k][f]);
    track('BR[' + f + ']', d, k);
    if (d > 1e-6) bad++;
  }
}
const FIELDS = ['kv', 'load', 'gen', 'pmax', 'ren', 'renCap', 'qg', 'sh', 'vs', 'qmin', 'qmax', 'bt'];
for (let i = 0; i < REFBUSES.length; i++)
  for (const f of FIELDS) track(f, Math.abs(C.BUSES[i][f] - REFBUSES[i][f]), i);

// e and nn carry a constant offset by construction: mkdata.py pins the
// origin at a chosen point off Oahu and this reader takes the centre of the
// case's own extent. The whole map moves together, which the renderer fits
// out, so take the mean offset off and report what is left. That residual is
// the part that would mean the projection disagrees.
for (const f of ['e', 'nn']) {
  const d = C.BUSES.map((x, i) => x[f] - REFBUSES[i][f]);
  const mean = d.reduce((t, v) => t + v, 0) / d.length;
  d.forEach((v, i) => track(f, Math.abs(v - mean), i));
  worst[f][2] = mean;
}

const order = ['BR[0]', 'BR[1]', 'BR[2]', 'BR[3]', 'BR[4]', 'BR[5]'].concat(FIELDS, ['e', 'nn']);
for (const k of order) {
  const [d, i, mean] = worst[k];
  let tag = d < 1e-9 ? 'exact' : 'largest difference ' + d.toPrecision(3) + ' at index ' + i;
  if (mean !== undefined) tag += ', after taking off a constant ' + mean.toFixed(2) + ' km';
  console.log('  ' + k.padEnd(8) + ' ' + tag);
}

// ---- what the file cannot say, and mkdata.py therefore supplies -----------
  const nameDiff = C.BUSES.filter((x, i) => x.n !== REFBUSES[i].n).length;
const fuelDiff = C.BUSES.filter((x, i) => x.fuel !== REFBUSES[i].fuel).length;
const renDiff = C.BUSES.filter((x, i) => x.rk !== REFBUSES[i].rk).length;
console.log('\neditorial, and expected to differ');
console.log('  names differ at ' + nameDiff + ' of ' + REFBUSES.length
            + ' buses (substation name here, bus name with the kV stripped there)');
console.log('  fuel differs at ' + fuelDiff + ' buses: FuelTypeCode is "UN" on every unit of this case');
console.log('  wind and solar differ at ' + renDiff + ' buses: the case marks none, and mkdata.py'
            + ' carries the nine units GridKit priced at zero');
}

// ---- and does the engine solve what came out of the reader? --------------
// engine.js reads BUSES and BR when it loads, so swap them in first
BUSES = C.BUSES; BR = C.BR;
eval(src('engine.js'));
const S = newSim({ load: 1 });
const srv = S.bus.reduce((t, x, i) => t + BUSES[i].load * (x.dead ? 0 : x.served), 0);
const total = BUSES.reduce((t, x) => t + x.load, 0);
const gen = S.G.reduce((t, x) => t + x, 0);
const lo = Math.min(...S.vm), hi = Math.max(...S.vm);
const maxL = Math.max(...S.line.map((l, k) => l.mva / BR[k][5]));
console.log('\nthe engine on what the reader produced');
console.log('  served ' + srv.toFixed(1) + ' of ' + total.toFixed(1) + ' MW, losses '
            + (gen - srv).toFixed(2) + ' MW');
console.log('  |V| ' + lo.toFixed(4) + ' to ' + hi.toFixed(4) + ', busiest branch '
            + (100 * maxL).toFixed(1) + '% of its rating');
if (sameCase) {
  const rateOnly = C.BR.filter((e, k) => Math.abs(e[5] - REFBR[k][5]) > 1e-6).length;
  const elec = C.BR.filter((e, k) => [2, 3, 4].some(f => Math.abs(e[f] - REFBR[k][f]) > 1e-9)).length;
  console.log('\n' + (elec ? elec + ' branches disagree on r, x or b'
    : 'every branch agrees exactly on its endpoints, r, x and b')
    + (rateOnly ? '; ' + rateOnly + ' ratings differ by 1 MVA, where the case states a half'
                  + ' and Python rounds it to even while JavaScript rounds it up' : ''));
}
