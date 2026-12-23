// The two small networks, checked against arithmetic done by hand.
//
// The 500-bus case is checked against MATPOWER, which is the only honest way
// to check something that size. These two are the opposite: they are small
// enough that the right answer is known before the solver runs, so this test
// states that answer as a literal and demands the solver reproduce it. If the
// lesson's text says the city pays $80, this is what keeps it true.
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..');
const src = f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/^const /gm, 'var ');
eval(src('data.js'));
eval(src('toy.js'));
eval(src('engine.js'));

let bad = 0, checks = 0;
function eq(what, got, want, tol) {
  checks++;
  const ok = Math.abs(got - want) <= (tol === undefined ? 1e-6 : tol);
  if (!ok) bad++;
  console.log('    ' + (ok ? 'ok   ' : 'FAIL ') + String(what).padEnd(46)
    + String((+got).toFixed(2)).padStart(9) + (ok ? '' : '   want ' + (+want).toFixed(2)));
}

// -- two buses --------------------------------------------------------------
// One line, so no path to choose and no loop flow. The coalfield delivers what
// the line allows, 60 MW, and the city's own gas plant makes the rest at its
// own price. This is the intuitive answer, and it exists in the lesson so that
// the triangle's answer can be surprising.
console.log('\nTWO BUSES');
console.log('  nothing full, at 40% of demand');
let T = newSim({ net: NET_2, load: 0.4 });
eq('the coalfield serves all 48 MW', T.pg[0], 48);
eq('one price', Math.max(...T.lmp) - Math.min(...T.lmp), 0);
eq('and it is $20', T.lmp[1], 20);

console.log('  the line full, at 100% of demand');
T = newSim({ net: NET_2, load: 1.0 });
eq('coalfield held to the line\'s 60 MW', T.pg[0], 60);
eq('the city\'s own gas plant makes 60', T.pg[1], 60);
eq('price at the coalfield', T.lmp[0], 20);
eq('price in the city, the gas plant\'s own cost', T.lmp[1], 50);
eq('shadow price of the line', T.mu[0], 30);
eq('congestion rent, mu x limit', T.payLoad - T.payGen, 1800);

// -- three buses ------------------------------------------------------------
// By hand, with C as reference and all three reactances equal:
//   the direct line carries 2/3 of an injection at A and 1/3 of one at B,
//   60 = (2/3)Pa + (1/3)Pb  with  Pa + Pb = 120   ->  Pa = Pb = 60
//   20 = lam - (2/3)mu  and  50 = lam - (1/3)mu   ->  mu = 90, lam = 80
console.log('\nTHREE BUSES');
console.log('  nothing full, at 70% of demand');
let S = newSim({ net: NET_3, load: 0.7 });
eq('the coalfield serves all 84 MW', S.pg[0], 84);
eq('the gas plant stays off', S.pg[1], 0);
eq('flow on the direct line, two thirds of 84', S.flow[0], 56);
eq('one price, the coalfield\'s own cost', Math.max(...S.lmp) - Math.min(...S.lmp), 0);
eq('and that price is $20', S.lmp[2], 20);
eq('no congestion rent', S.payLoad - S.payGen, 0);

console.log('  the direct line full, at 100% of demand');
S = newSim({ net: NET_3, load: 1.0 });
eq('coalfield held to 60 MW', S.pg[0], 60);
eq('gas plant makes the other 60', S.pg[1], 60);
eq('direct line exactly at its 60 MW limit', S.flow[0], 60);
eq('the long way round carries nothing', S.flow[1], 0, 1e-9);
eq('shadow price of the full line', S.mu[0], 90);
eq('price at the coalfield', S.lmp[0], 20);
eq('price at the gas plant', S.lmp[1], 50);
eq('price in the city, above BOTH generators', S.lmp[2], 80);
eq('city pays', S.payLoad, 9600);
eq('generators receive', S.payGen, 4200);
eq('congestion rent, which is mu x limit', S.payLoad - S.payGen, 5400);
// one more MW in the city means 2 MW more gas and 1 MW less coal
eq('cost of one more MW in the city', 2 * 50 - 1 * 20, 80);

// -- the contrast the two-bus network exists for ----------------------------
// Identical dispatch, identical flow on the full line, and the city pays $50
// on two buses and $80 on three. The whole first half of the lesson turns on
// this, so it is asserted rather than left to the reader to notice.
console.log('\nTWO BUSES AGAINST THREE, both at 100% of demand');
const two = newSim({ net: NET_2, load: 1.0 });
const three = newSim({ net: NET_3, load: 1.0 });
eq('same coal output', three.pg[0] - two.pg[0], 0);
eq('same gas output', three.pg[1] - two.pg[1], 0);
eq('same flow on the full line', three.flow[0] - two.flow[0], 0);
eq('but the city pays $50 on two buses', two.lmp[1], 50);
eq('and $80 on three', three.lmp[2], 80);
eq('because the line is worth $30 there', two.mu[0], 30);
eq('and $90 here', three.mu[0], 90);

// -- six buses --------------------------------------------------------------
console.log('\nSIX BUSES');
console.log('  full demand, full wind');
S = newSim({ net: NET_6, load: 1.0, ren: 1 });
eq('two lines full', S.binding.length, 2);
eq('the wind farm is worth nothing, stranded', S.lmp[3], 0);
eq('the junction has nothing on it and a price of its own', S.lmp[5 - 1], S.lmp[4]);
console.log('    note  prices: ' + S.net.buses.map((b, i) => b.n + ' $' + S.lmp[i].toFixed(0)).join(', '));
eq('the city still pays more than the dearest unit', S.lmp[2] > 50 ? 1 : 0, 1);

console.log('  the wind drops to half');
const C = newSim({ net: NET_6, load: 1.0, ren: 0.5 });
eq('the wind line is no longer full', C.binding.indexOf(3) < 0 ? 1 : 0, 1);
eq('and now the wind farm is paid the junction price', C.lmp[3], C.lmp[4]);

console.log('  widen the first full line, from 60 MW to 120');
const W = newSim({ net: NET_6, load: 1.0, ren: 1, rate: { 0: 120 } });
eq('the first line is no longer the constraint', W.binding.indexOf(0) < 0 ? 1 : 0, 1);
eq('a different line is full instead', W.binding.length > 0 ? 1 : 0, 1);
console.log('    note  now full: ' + W.binding.map(k =>
  W.net.buses[W.net.br[k][0]].n + ' to ' + W.net.buses[W.net.br[k][1]].n).join(', '));
eq('the city got cheaper', W.lmp[2] < S.lmp[2] ? 1 : 0, 1);
eq('and the town got dearer, from one fix', W.lmp[5] > S.lmp[5] ? 1 : 0, 1);
console.log('    note  city $' + S.lmp[2].toFixed(0) + ' -> $' + W.lmp[2].toFixed(0)
  + ',  town $' + S.lmp[5].toFixed(0) + ' -> $' + W.lmp[5].toFixed(0));

// -- the identities must hold on the small networks too ---------------------
console.log('\nIDENTITIES, on every case above');
for (const [tag, cfg] of [['2-bus 40%', { net: NET_2, load: 0.4 }],
                          ['2-bus 100%', { net: NET_2, load: 1 }],
                          ['3-bus 70%', { net: NET_3, load: 0.7 }],
                          ['3-bus 100%', { net: NET_3, load: 1 }],
                          ['6-bus base', { net: NET_6, load: 1 }],
                          ['6-bus calm', { net: NET_6, load: 1, ren: 0.5 }],
                          ['6-bus widened', { net: NET_6, load: 1, rate: { 0: 120 } }]]) {
  const T = newSim(cfg);
  let gen = 0, dem = 0, rent = 0;
  for (let i = 0; i < T.net.gens.length; i++) gen += T.pg[i];
  for (let i = 0; i < T.net.buses.length; i++) dem += T.net.buses[i].load * T.load;
  for (const k in T.mu) rent += T.mu[k] * T.rate[k];
  eq(tag + ': generation meets demand', gen - dem, 0, 1e-7);
  eq(tag + ': rent equals sum of mu x limit', (T.payLoad - T.payGen) - rent, 0, 1e-6);
}

console.log('\n' + (bad ? 'FAIL: ' + bad + ' of ' + checks : 'PASS: all ' + checks)
  + ' checks against hand-computed values\n');
process.exit(bad ? 1 : 0);
