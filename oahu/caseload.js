// Read a PowerWorld AUX export into the shape the engine wants, in the
// browser, with no server and no build step. This is the JavaScript side of
// tools/prep_pw.py plus tools/mkdata.py, which together write data.js.
//
// The two committed cases go through the Python path, because that path also
// carries editorial decisions that cannot be read out of a file: which units
// on Oahu are wind or solar, and what each thermal plant burns. This file
// makes no such decision. It reads what the case states and reports what the
// case does not state, so a reader knows which parts of the picture are the
// case's and which are missing.
//
// It holds no DOM, so tests/caseload.js can run it under Node the way the
// other tests run engine.js: no import, no export, no require, and every name
// a top-level function or const.

// ---- AUX reader ---------------------------------------------------------
// An AUX is a sequence of blocks: an object name, its field names in
// parentheses, then one whitespace-separated row per record inside braces.
// Quoted fields may contain spaces. A row too long for one line wraps onto
// the next, and SUBDATA sections are nested payloads this reader skips.
function auxTokens(line) {
  const out = [];
  let i = 0;
  while (i < line.length) {
    if (/\s/.test(line[i])) { i++; continue; }
    if (line[i] === '"') {
      const j = line.indexOf('"', i + 1);
      if (j < 0) { out.push(line.slice(i + 1)); break; }
      out.push(line.slice(i + 1, j)); i = j + 1;
    } else {
      let j = i;
      while (j < line.length && !/\s/.test(line[j])) j++;
      out.push(line.slice(i, j)); i = j;
    }
  }
  return out;
}

// PowerWorld writes two dialects and both are still in circulation. The
// newer one names the object outside the parentheses, "Bus (Number, Name) {";
// the older one wraps it, "DATA (Substation, [SubNum, SubName]) {". The
// Hawaii export is the first and the ACTIVSg500 coordinate file is the
// second. Field names differ between them too, so the few this reader wants
// are aliased onto one spelling.
// The table is per object, because the same spelling means different things
// in different blocks: BusNum is the bus itself under Bus and the bus a
// machine stands on under Gen. A field not named here is left alone, so the
// newer dialect, which already uses these spellings, passes through.
const AUX_ALIAS = {
  Substation: { SubNum: 'Number', SubName: 'Name' },
  Bus: { BusNum: 'Number', BusName: 'Name', BusKVVolt: 'NomkV',
         BusNomVolt: 'NomkV', BusSlack: 'Slack', BusPUVolt: 'Vpu',
         BusAngle: 'Vangle', BusSubNum: 'SubNumber' },
  Gen: { GenID: 'ID', GenStatus: 'Status', GenMWSetPoint: 'MWSetPoint',
         GenMWMax: 'MWMax', GenMWMin: 'MWMin', GenMvrSetPoint: 'MvarSetPoint',
         GenMVRMax: 'MvarMax', GenMVRMin: 'MvarMin',
         GenFuelType: 'FuelTypeCode', GenUnitType: 'UnitTypeCode' },
  Load: { LoadID: 'ID', LoadStatus: 'Status', LoadSMW: 'SMW', LoadSMVR: 'SMvar' },
  Shunt: { ShuntID: 'ID', SSStatus: 'Status', SSNMVR: 'MvarNom', SSNMW: 'MWNom' },
  Branch: { BusNum: 'BusNumFrom', 'BusNum:1': 'BusNumTo', LineCircuit: 'Circuit',
            LineStatus: 'Status', LineAMVA: 'LimitMVAA',
            LineR: 'R', LineX: 'X', LineC: 'B',
            // the transformer block of the same dialect, on its own MVA base
            'LineR:1': 'Rxfbase', 'LineX:1': 'Xxfbase', 'LineC:1': 'Bxfbase',
            'XfrmerMagnetizingB:1': 'Bmagxfbase', XFFixedTap: 'TapFixedFrom',
            'XFFixedTap:1': 'TapFixedTo' },
};

function readAux(txt) {
  const blocks = {};
  // "DATA (Name, [f, f])" or "Name (f, f)", each followed by a brace
  const re = /(?:DATA\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*,\s*\[([^\]]*)\]\s*\)|([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\))\s*\{/g;
  let m;
  while ((m = re.exec(txt))) {
    const name = m[1] || m[3];
    if (name === 'DATA' || !name) continue;
    const raw = (m[1] !== undefined ? m[2] : m[4]);
    const al = AUX_ALIAS[name] || {};
    const fields = raw.replace(/\n/g, '').split(',').map(s => s.trim()).filter(Boolean)
      .map(f => al[f] || f);
    // walk to the matching brace, so a nested block does not end this one
    const start = m.index + m[0].length;
    let j = start, depth = 1;
    while (j < txt.length && depth) {
      if (txt[j] === '{') depth++;
      else if (txt[j] === '}') depth--;
      j++;
    }
    const body = txt.slice(start, j - 1).replace(/<SUBDATA[\s\S]*?<\/SUBDATA>/g, '');
    const rows = [];
    for (let line of body.split('\n')) {
      line = line.trim();
      if (!line || line.startsWith('//')) continue;
      const t = auxTokens(line);
      // a row shorter than the field list, following one that is also short,
      // is the rest of that row rather than a row of its own
      if (t.length < fields.length && rows.length && rows[rows.length - 1].length < fields.length)
        rows[rows.length - 1].push(...t);
      else rows.push(t);
    }
    const into = blocks[name] || (blocks[name] = []);
    for (const r of rows) {
      if (r.length < fields.length) continue;
      const o = {};
      for (let k = 0; k < fields.length; k++) o[fields[k]] = r[k];
      into.push(o);
    }
    re.lastIndex = j;
  }
  return blocks;
}

// ---- what the case says a unit burns -------------------------------------
// PowerWorld's FuelTypeCode, reduced to the handful of strings the renderer
// colours and names. Anything else, including the "UN" that the Hawaii case
// carries on all 45 of its units, comes back empty and the site is drawn
// without a fuel.
// The newer dialect writes a three-letter code and the older one writes the
// word: "COL" against "Coal", "WAT" against "Hydro", "PV (Photovoltaic)"
// against "SUN". Exact codes are tried first, then a keyword, because a
// short code like NG would match inside too many words.
const AUX_FUEL = { COL: 'coal', NG: 'ng', NUC: 'nuclear', NUK: 'nuclear',
                   OIL: 'oil', GAS: 'ng', WAT: 'hydro', WND: 'wind',
                   SUN: 'solar', SOL: 'solar', BIO: 'bio', GEO: 'geo',
                   WT: 'wind', PV: 'solar', HY: 'hydro', NB: 'nuclear',
                   ST: '', GT: '', CT: '', CC: '' };
const AUX_WORD = [['NUCLEAR', 'nuclear'], ['COAL', 'coal'], ['LIGNITE', 'coal'],
                  ['NATURAL GAS', 'ng'], ['HYDRO', 'hydro'], ['WATER', 'hydro'],
                  ['SOLAR', 'solar'], ['PHOTOVOLTAIC', 'solar'], ['WIND', 'wind'],
                  ['BIOMASS', 'bio'], ['GEOTHERMAL', 'geo'], ['OIL', 'oil'],
                  ['DIESEL', 'oil'], ['PETROL', 'oil'], ['GAS', 'ng']];
// "ST (Steam Turbine)" and "Natural Gas" both arrive here; the code in front
// of a parenthesis is tried as a code, the whole string as a phrase.
function auxFuel(s) {
  const t = String(s || '').trim().toUpperCase();
  if (!t || t === 'UN' || t === 'UNKNOWN') return '';
  const code = t.split('(')[0].trim();
  if (AUX_FUEL[code] !== undefined) return AUX_FUEL[code];
  for (const [w, f] of AUX_WORD) if (t.indexOf(w) >= 0) return f;
  return '';
}
// Which of those the reader must not expect to dispatch. Wind, solar and
// run-of-river output is the weather's, so it is held at the case's own value
// and kept out of the headroom the redispatch control offers.
const AUX_RENEW = { wind: 'wind', solar: 'solar' };
const num = (v, d) => { const x = parseFloat(v); return isFinite(x) ? x : (d || 0); };
const closed = v => String(v || '').trim().toLowerCase() === 'closed';

// ---- AUX to the engine's case -------------------------------------------
// Returns { BUSES, BR, REF, meta }. meta carries what the case did not say,
// because every one of those is a way the picture can mislead and the page
// has to be able to state them.
function caseFromAux(txt) {
  const b = readAux(txt);
  if (!b.Bus || !b.Bus.length) throw new Error('No Bus block in this file. A PowerWorld AUX saved with File > Save Case As should have one.');
  if (!b.Branch || !b.Branch.length) throw new Error('No Branch block in this file, so there is no network to draw.');

  const bus = b.Bus.slice().sort((p, q) => num(p.Number) - num(q.Number));
  const N = bus.length, ix = {};
  bus.forEach((r, i) => { ix[num(r.Number)] = i; });

  const vm = bus.map(r => num(r.Vpu, 1));
  const ang = bus.map(r => num(r.Vangle));
  const kv = bus.map(r => num(r.NomkV, 1));

  // Substation name and position. A case may give coordinates on the
  // substation, on the bus, or on neither; the last has no map and is
  // refused here rather than drawn at an invented place.
  const sub = {};
  for (const r of (b.Substation || [])) sub[num(r.Number)] = r;
  // Match on position where the bus does not name its substation. The older
  // dialect writes no SubNumber at all, so without this every one of
  // ACTIVSg500's 500 buses becomes a town of its own instead of 208.
  const key = (x, y) => x.toFixed(5) + ',' + y.toFixed(5);
  const byPos = {};
  for (const r of (b.Substation || [])) {
    const x = parseFloat(r.Longitude), y = parseFloat(r.Latitude);
    if (isFinite(x) && isFinite(y)) byPos[key(x, y)] = r;
  }
  const subOf = i => {
    const r = bus[i];
    if (r.SubNumber !== undefined && sub[num(r.SubNumber)]) return sub[num(r.SubNumber)];
    for (const f of ['', ':1']) {
      const x = parseFloat(r['Longitude' + f]), y = parseFloat(r['Latitude' + f]);
      if (isFinite(x) && isFinite(y) && byPos[key(x, y)]) return byPos[key(x, y)];
    }
    return undefined;
  };
  // A case may put the position on the substation, on the bus, or under the
  // indexed spelling the older dialect uses when the bare field is blank.
  const at2 = (o, f) => {
    if (!o) return NaN;
    for (const k of [f, f + ':1']) if (isFinite(parseFloat(o[k]))) return parseFloat(o[k]);
    return NaN;
  };
  const lonlat = bus.map((r, i) => {
    for (const o of [subOf(i), r]) {
      const x = at2(o, 'Longitude'), y = at2(o, 'Latitude');
      if (isFinite(x) && isFinite(y) && (x || y)) return [x, y];
    }
    return null;
  });
  const nocoord = lonlat.filter(p => !p).length;
  if (nocoord) throw new Error(nocoord + ' of ' + N + ' buses carry no latitude and longitude, so this case cannot be put on a map. Cases exported with substation coordinates work; the common IEEE test cases do not carry any.');

  // Loads, generators and shunts, counting only what is in service.
  const load = new Array(N).fill(0), qld = new Array(N).fill(0);
  const pg = new Array(N).fill(0), qg = new Array(N).fill(0);
  const pmax = new Array(N).fill(0), rencap = new Array(N).fill(0);
  const qmin = new Array(N).fill(0), qmax = new Array(N).fill(0), shunt = new Array(N).fill(0);
  const isgen = new Array(N).fill(false);
  const fuelAt = new Array(N).fill(''), renkAt = new Array(N).fill('');

  for (const r of (b.Load || [])) {
    if (!closed(r.Status)) continue;
    const i = ix[num(r.BusNum)];
    if (i === undefined) continue;
    load[i] += num(r.SMW);
    // The engine already subtracts a bus's reactive load, as BUSES[i].qld,
    // and reads 0 where it is absent. Hawaii carries none, so data.js has no
    // such field; ACTIVSg500 carries 1,334 MVAr of it against 830 MVAr of
    // capacitors, and leaving it out drives that case to 1.42 pu.
    qld[i] += num(r.SMvar);
  }
  let unitsOpen = 0, unitsNoFuel = 0;
  for (const r of (b.Gen || [])) {
    const i = ix[num(r.BusNum)];
    if (i === undefined) continue;
    if (!closed(r.Status)) { unitsOpen++; continue; }
    isgen[i] = true;
    pg[i] += num(r.MWSetPoint); qg[i] += num(r.MvarSetPoint);
    qmin[i] += num(r.MvarMin); qmax[i] += num(r.MvarMax);
    const f = auxFuel(r.FuelTypeCode) || auxFuel(r.UnitTypeCode) || '';
    if (!f) unitsNoFuel++;
    if (f && !fuelAt[i]) fuelAt[i] = f;
    if (AUX_RENEW[f]) { renkAt[i] = f; rencap[i] += num(r.MWMax); }
    else pmax[i] += num(r.MWMax);
  }
  for (const r of (b.Shunt || [])) {
    if (!closed(r.Status)) continue;
    const i = ix[num(r.BusNum)];
    if (i !== undefined) shunt[i] += num(r.MvarNom);
  }

  // Bus type. A bus with a live machine holds its voltage; one bus is the
  // slack. A case with no slack marked gets the largest machine, because the
  // solver needs somewhere to put the losses.
  const bt = bus.map((r, i) => (isgen[i] ? 1 : 0));
  let slack = bus.findIndex(r => String(r.Slack || '').trim().toUpperCase() === 'YES');
  let slackGuessed = false;
  if (slack < 0) {
    slack = pmax.indexOf(Math.max(...pmax));
    slackGuessed = pmax[slack] > 0;
    if (!slackGuessed) throw new Error('This case marks no slack bus and carries no generator, so there is nothing to balance it.');
  }
  bt[slack] = 2;

  // Branches. Lines carry R, X and B on the 100 MVA system base.
  // Transformers carry them on their own MVA base, so only the ratio
  // converts, the nominal kV on each side matching the bus.
  const br = [];
  let taps = 0, norate = 0;
  for (const r of (b.Branch || [])) {
    if (!closed(r.Status)) continue;
    const a = ix[num(r.BusNumFrom)], z = ix[num(r.BusNumTo)];
    if (a === undefined || z === undefined || a === z) continue;
    let rr, xx, bb;
    if (r.R !== undefined) { rr = num(r.R); xx = num(r.X); bb = num(r.B); }
    else {
      const base = num(r.XFMVABase, 100), k = 100 / (base || 100);
      rr = num(r.Rxfbase) * k; xx = num(r.Xxfbase) * k;
      bb = (num(r.Bxfbase) + num(r.Bmagxfbase)) / k;
      // The engine models neither an off-nominal tap nor a phase shift, so a
      // transformer that has one is solved as if it did not. Counted, and
      // reported, because it moves the answer.
      if (Math.abs(num(r.Tapxfbase, 1) - 1) > 1e-6 || Math.abs(num(r.Phase)) > 1e-6
          || Math.abs(num(r.TapFixedFrom, 1) - 1) > 1e-6
          || Math.abs(num(r.TapFixedTo, 1) - 1) > 1e-6) taps++;
    }
    if (!(Math.abs(xx) > 1e-9)) continue;          // a zero-impedance tie is not a branch here
    let rate = Math.round(num(r.LimitMVAA));
    br.push({ a, b: z, r: rr, x: xx, bc: bb, rate, ckt: String(r.Circuit || '1') });
  }
  if (!br.length) throw new Error('Every branch in this case is out of service or has zero impedance.');

  // Order by endpoint pair, the way the committed cases are ordered, so that
  // a branch index means the same thing on a reload of the same file.
  br.sort((p, q) => (Math.min(p.a, p.b) - Math.min(q.a, q.b))
                 || (Math.max(p.a, p.b) - Math.max(q.a, q.b))
                 || (p.ckt < q.ckt ? -1 : p.ckt > q.ckt ? 1 : 0));

  // The case's own solved state, for the reference panel and for a check
  // that the engine lands back on it. Sending-end flow: series current plus
  // half the line charging, times the sending voltage, on a 100 MVA base.
  const vr = vm.map((v, i) => v * Math.cos(ang[i] * Math.PI / 180));
  const vi = vm.map((v, i) => v * Math.sin(ang[i] * Math.PI / 180));
  const flow = e => {
    const dr = vr[e.a] - vr[e.b], di = vi[e.a] - vi[e.b];
    const d = e.r * e.r + e.x * e.x;
    let cr = (dr * e.r + di * e.x) / d, ci = (di * e.r - dr * e.x) / d;
    cr += -vi[e.a] * e.bc / 2; ci += vr[e.a] * e.bc / 2;    // j*V*B/2
    return [(vr[e.a] * cr + vi[e.a] * ci) * 100, (vi[e.a] * cr - vr[e.a] * ci) * 100];
  };
  const ac = br.map(flow);

  // A branch with no rating cannot be coloured by loading, and dividing by it
  // would be a division by zero. Its own solved flow with a quarter of
  // headroom stands in, and meta says how many, because that figure is this
  // reader's and not the case's.
  for (let k = 0; k < br.length; k++) {
    if (br[k].rate > 0) continue;
    norate++;
    const s = Math.hypot(ac[k][0], ac[k][1]);
    br[k].rate = Math.max(10, Math.round(s * 1.25));
  }

  // Geography. The origin and the kilometres per degree come from the case's
  // own extent, so any footprint lands in the same world units the renderer
  // uses. A degree of latitude is 110.9 km; a degree of longitude shrinks
  // with the cosine of the latitude.
  const lons = lonlat.map(p => p[0]), lats = lonlat.map(p => p[1]);
  const lat0 = (Math.min(...lats) + Math.max(...lats)) / 2;
  const lon0 = (Math.min(...lons) + Math.max(...lons)) / 2;
  const kmLat = 110.9, kmLon = 111.32 * Math.cos(lat0 * Math.PI / 180);
  const toKm = p => [(p[0] - lon0) * kmLon, (p[1] - lat0) * kmLat];
  const span = Math.max(
    (Math.max(...lons) - Math.min(...lons)) * kmLon,
    (Math.max(...lats) - Math.min(...lats)) * kmLat);

  // Every bus of a substation shares one coordinate, so a transformer between
  // two voltage levels would have no length and draw as a dot. Ring them
  // around the real centre, highest voltage first. ui.js takes the ring back
  // out for the map and keeps it for the transformer slots, so the size only
  // has to be small against the case: 0.45 km on Oahu, 2.0 km on a state.
  const SPREAD = Math.min(2.5, Math.max(0.3, span / 110));
  const at = {};
  bus.forEach((r, i) => {
    const s = subOf(i);
    const k = s ? 's' + num(s.Number) : 'b' + i;
    (at[k] || (at[k] = [])).push(i);
  });
  const pos = new Array(N);
  for (const s of Object.keys(at)) {
    const idx = at[s].slice().sort((p, q) => kv[q] - kv[p]);
    const c = toKm(lonlat[idx[0]]);
    idx.forEach((i, k) => {
      if (idx.length === 1) { pos[i] = c; return; }
      const a = 2 * Math.PI * k / idx.length + Math.PI / 4;
      pos[i] = [c[0] + SPREAD * Math.cos(a), c[1] + SPREAD * Math.sin(a)];
    });
  }

  // A place is named by its substation where the case names one, because the
  // map draws one yard per substation. Bus names carry a voltage level more
  // often than not, and two of them at one site read as two towns.
  const r2 = v => Math.round(v * 100) / 100;
  const r1 = v => Math.round(v * 10) / 10;
  const BUSES = bus.map((r, i) => {
    const s = subOf(i);
    const nm = (s && String(s.Name || '').trim()) || String(r.Name || '').trim() || ('Bus ' + r.Number);
    const ren = Math.min(rencap[i], Math.max(0, pg[i]));
    return { n: nm, kv: r1(kv[i]), e: r2(pos[i][0]), nn: r2(pos[i][1]),
             load: r1(load[i]), qld: r1(qld[i]), gen: r1(pg[i] - ren), pmax: r1(pmax[i]),
             ren: r1(ren), renCap: r1(rencap[i]), qg: r1(qg[i]), sh: r1(shunt[i]),
             vs: Math.round(vm[i] * 1e4) / 1e4, qmin: r1(qmin[i]), qmax: r1(qmax[i]),
             bt: bt[i], fuel: fuelAt[i], rk: renkAt[i] };
  });

  const r6 = v => Math.round(v * 1e6) / 1e6;
  const BR = br.map(e => [e.a, e.b, r6(e.r), r6(e.x), r6(e.bc), e.rate]);
  const REF = { vm: vm.map(v => Math.round(v * 1e6) / 1e6),
                ang: ang.map(v => Math.round(v * 1e4) / 1e4),
                p: ac.map(f => r2(f[0])), q: ac.map(f => r2(f[1])) };

  const subs = new Set(bus.map((r, i) => {
    const s = subOf(i);
    return s ? 's' + num(s.Number) : 'b' + i;
  }));
  const meta = {
    buses: N, branches: BR.length, substations: subs.size,
    load: r1(BUSES.reduce((t, x) => t + x.load, 0)),
    qload: r1(BUSES.reduce((t, x) => t + x.qld, 0)),
    gen: r1(BUSES.reduce((t, x) => t + x.gen + x.ren, 0)),
    pmax: r1(pmax.reduce((t, x) => t + x, 0)),
    span: r1(span), lon0: r6(lon0), lat0: r6(lat0), kmLon: r6(kmLon), kmLat,
    slack: BUSES[slack].n, slackGuessed,
    // every way this reading is thinner than the file, for the page to say
    unitsOpen, unitsNoFuel, taps, norate,
    renewable: BUSES.filter(x => x.rk).length,
  };
  return { BUSES, BR, REF, meta };
}
