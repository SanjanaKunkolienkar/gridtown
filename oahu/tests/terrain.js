// Does the shipped heightfield agree with the rest of the model?
// Prints numbers to read: no runner, no pass or fail.
const fs = require('fs');
const dir = __dirname + '/../';
const src = ['data.js', 'terrain.js'].map(f => fs.readFileSync(dir + f, 'utf8').replace(/^const /gm, 'var ')).join('\n');
eval(src);

const raw = Buffer.from(TERRAIN.d, 'base64');
const { nx, ny, x0, y0, dx, dy, step } = TERRAIN;
const hAt = k => raw[k] ? (raw[k] - 1) * step : 0;
let land = 0, hi = 0;
for (let k = 0; k < raw.length; k++) { if (raw[k]) { land++; hi = Math.max(hi, hAt(k)); } }
console.log(`grid ${nx} x ${ny}, ${(dx * 2 ** .5 * 1000).toFixed(0)} m a cell, ${raw.length} bytes`);
console.log(`land ${land} cells (${(100 * land / raw.length).toFixed(1)}%), highest ${hi} m (Kaala is 1220)`);

// world space is ui.js toT(e, n); invert it to index the grid
const cellOf = (e, n) => {
  const x = (e - n) / 2, y = (-e - n) / 2;
  const i = Math.round((x - x0) / dx), j = Math.round((y - y0) / dy);
  return (i < 0 || j < 0 || i >= nx || j >= ny) ? -1 : j * nx + i;
};
const seen = new Map();
BUSES.forEach(b => { if (!seen.has(b.n)) seen.set(b.n, b); });
const wet = [];
for (const [n, b] of seen) { const k = cellOf(b.e, b.nn); if (k < 0 || !raw[k]) wet.push(n); }
console.log(`${seen.size} substations, ${wet.length} in water: ${wet.join(', ') || 'none'}`);

// the harbour the tool carves in by hand should be where the lesson's corridor runs
const ph = cellOf((-157.968 + 157.97) * 103.6, (21.355 - 21.47) * 110.9);
console.log(`middle of Pearl Harbour is ${raw[ph] ? 'LAND (carve missed)' : 'water'}`);
