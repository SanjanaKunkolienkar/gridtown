// ===== The case viewer =====
//
// lesson.js and lesson-sc.js are nine scripted steps each, and every number
// in them was measured on their own case. A case the reader has just opened
// has no such numbers, so this is not a lesson. It is three steps of free
// play over whatever was loaded, and a panel saying what the file did and did
// not state.
//
// What the shared controls in ui.js need is LESSON: the localStorage
// namespace, the two substations the redispatch slider moves output between,
// and the branch the trip button opens. On a known case those are written
// down. Here they are found in the case: the two largest dispatchable plants,
// and the branch whose loss leaves another branch worst off.

// Why the ground could not be fetched, in the reader's terms.
//
// A page served inside a sandboxed frame, which is what a published copy of
// this page is, may not fetch from another host at all: the browser refuses
// before a request goes out, and the refusal is indistinguishable from being
// offline. Reporting "failed to fetch" to someone whose network is fine
// helps nobody, so the cases are named apart. Only a copy opened from disk,
// or served from somewhere without that sandbox, can fetch ground.
function groundBlame(e) {
  const m = String(e && e.message || '');
  if (navigator.onLine === false) return 'this browser is offline';
  if (/spans too much/.test(m)) return m;
  if (/HTTP \d/.test(m)) return 'the tile server answered ' + m;
  if (location.protocol !== 'file:')
    return 'this copy of the page is hosted, and a hosted page is not allowed to fetch from '
         + 'another site. Open oahu/open.html from disk to get real ground';
  return 'the tiles could not be reached (' + (m || 'no detail') + ')';
}

// ---- the picker ---------------------------------------------------------
// Built here rather than in body.html, because body.html is shared byte for
// byte with the two lesson pages and neither of them has a file to open.
function openUI() {
  const d = document.createElement('dialog');
  d.id = 'openCase';
  d.innerHTML = `<h2>Open a power system case</h2>
    <p>Choose a PowerWorld auxiliary file. It is read in this page and nothing
    about it is uploaded.</p>
    <p><input type="file" id="caseFile" accept=".aux,.AUX,.txt"></p>
    <p><label><input type="checkbox" id="caseTerr" checked> Fetch real ground for it</label></p>
    <p id="caseErr" class="note" hidden></p>
    <p class="note">The case has to carry latitude and longitude, which an
    export from PowerWorld does. The common IEEE test cases carry no
    coordinates and cannot be placed on a map.</p>
    <p class="note">Ground comes from open elevation tiles and is the only
    thing this page fetches. Turn it off and the network stands on flat
    ground, with nothing leaving your machine.</p>
    <p class="note" id="caseHosted" hidden>This copy of the page is hosted, and a
    hosted page is not allowed to fetch from another site, so the ground here will
    be flat whatever the box says. Open <code>oahu/open.html</code> from disk to
    get real ground.</p>
    <menu><button id="caseCancel" value="cancel">Cancel</button></menu>`;
  document.body.appendChild(d);

  const err = t => { const e = d.querySelector('#caseErr'); e.textContent = t; e.hidden = !t; };
  // Say this before the reader waits on it, where it can be known in advance.
  // A file:// page can fetch; a hosted one may be sandboxed, and a sandboxed
  // frame refuses silently, so waiting would teach the reader nothing.
  if (location.protocol !== 'file:') d.querySelector('#caseHosted').hidden = false;
  d.querySelector('#caseCancel').onclick = () => d.close();
  d.querySelector('#caseFile').onchange = ev => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    err('Reading ' + f.name + '...');
    const r = new FileReader();
    r.onerror = () => err('That file could not be read.');
    r.onload = async () => {
      let c;
      try { c = caseFromAux(r.result); }
      catch (e) { err(e.message); ev.target.value = ''; return; }
      c.name = f.name;
      try { sessionStorage.setItem(CASEKEY, JSON.stringify(c)); }
      catch (e) { err('That case is too large to hand to the page (' + f.name + ').'); return; }
      // Ground is fetched now, not on the reload, because TG in ui.js decodes
      // TERRAIN once at load: the height map has to be in hand before the
      // page starts. A failure here is not fatal; the page falls back to flat
      // ground, which is worth saying rather than silently shipping.
      try { sessionStorage.removeItem(TERRKEY); } catch (e) {}
      if (d.querySelector('#caseTerr').checked) {
        try {
          err('Read ' + c.meta.buses + ' buses. Fetching ground...');
          const t = await fetchTerrain(c.BUSES, c.meta,
            (k, n) => err('Read ' + c.meta.buses + ' buses. Fetching ground, tile ' + k + ' of ' + n + '...'));
          sessionStorage.setItem(TERRKEY, JSON.stringify(t));
        } catch (e) {
          err('Could not fetch the ground: ' + groundBlame(e) + '. Opening on flat ground.');
          await new Promise(go => setTimeout(go, 3200));
        }
      }
      // Everything downstream reads the case once, when the page loads, so
      // the new one arrives on a reload. See the note in data-open.js.
      try { localStorage.removeItem('gridtown-open-step'); } catch (e) {}
      location.reload();
    };
    r.readAsText(f);
  };
  return d;
}
const OPENDLG = openUI();
const openCase = () => { OPENDLG.querySelector('#caseErr').hidden = true; OPENDLG.showModal(); };
// wire() in ui.js binds the control ids the two lessons use, and openBtn is
// not one of them. Delegating from the document binds it once, through every
// rebuild of the lesson body.
document.addEventListener('click', e => {
  if (e.target && e.target.id === 'openBtn') openCase();
});

// ---- what the shared controls point at ----------------------------------
// The two ends of the redispatch slider: the plant with the most room to move
// and the one with the next most, at different substations, because moving
// output from a site to itself does nothing.
const plants = BUSES.map((b, i) => [b.n, b.pmax - b.gen, i])
  .filter(p => p[1] > 1)
  .sort((a, b) => b[1] - a[1]);
const site2 = plants.filter((p, k) => plants.findIndex(q => q[0] === p[0]) === k);
const FROM = site2.length > 1 ? site2[1][0] : (site2[0] ? site2[0][0] : BUSES[0].n);
const TO = site2.length > 1 ? site2[0][0] : BUSES[0].n;

// The branch the step 3 button opens: the one whose outage leaves some other
// branch the most overloaded. nMinus1 is the same scan the lesson pages use,
// and on 597 branches it is about four seconds, so it runs once, lazily, and
// only when the button is pressed.
let WORST = null;
function worstOutage() {
  if (WORST !== null) return WORST;
  const r = nMinus1(newSim({ load: 1 }));
  const hit = r.filter(x => x.ok && !x.split && x.worst > 1).sort((a, b) => b.worst - a.worst);
  // Nothing is over its rating on an N-1: open the busiest branch instead, so
  // the button always does something a reader can watch.
  WORST = hit.length ? hit[0].k
        : LINES.map((l, i) => [S.line[i].mva / LINES[i].rate, i]).sort((a, b) => b[0] - a[0])[0][1];
  return WORST;
}

const LESSON = { key: 'open', from: FROM, to: TO, trip: () => worstOutage() };
// No pair of parallel circuits is singled out, because nothing here asks for one.
const PARA = [];

// ---- what the file said, and what it did not ----------------------------
// Every line of this is a way the picture can mislead, so it is on the page
// and not in a comment. A reader who does not know that the fuel is missing
// will read six grey sheds as a statement about the fleet.
function caseNotes() {
  const m = CASEMETA;
  if (!m) return '<p>No case is open.</p>';
  const out = [];
  if (m.unitsNoFuel) out.push(`${m.unitsNoFuel} generating units state no fuel type, so their
    plants are drawn without one. PowerWorld writes "UN" when the field was never filled in.`);
  if (!m.renewable) out.push(`No unit is marked wind or solar, so every machine here is treated
    as dispatchable and the redispatch control will offer output that a real wind farm could not
    give.`);
  if (m.norate) out.push(`${m.norate} branches carry no MVA rating. Their own solved flow plus a
    quarter stands in, so their color is this page's guess and not the case's.`);
  if (m.taps) out.push(`${m.taps} transformers have an off-nominal tap or a phase shift. The
    engine models neither, so those are solved as though the ratio were one.`);
  if (m.slackGuessed) out.push(`The case marks no slack bus. The largest machine, at ${m.slack},
    is carrying the losses instead.`);
  if (m.unitsOpen) out.push(`${m.unitsOpen} units are out of service in the case and are left out,
    so they count toward neither output nor headroom.`);
  if (TERRAIN.flat) out.push(`The ground is flat. Real ground was not fetched, either because it
    was turned off at the picker or because the tiles could not be reached.`);
  else out.push(`The ground is real, from ${TERRAIN.src.tiles} open elevation tiles at zoom
    ${TERRAIN.src.z}, about ${TERRAIN.src.cellM} m a cell, rising to ${TERRAIN.src.maxH} m.
    Relief is exaggerated ${TERRAIN.exag} times, as a physical terrain model is. It is scenery:
    no line is any longer for the hills between its ends.`);
  return out.map(t => `<li>${t}</li>`).join('');
}

const STEPS = [
  { t: 'The case you opened', set: { load: 1 },
    body: () => {
      const m = CASEMETA;
      if (!m) return `<p>This page reads a PowerWorld auxiliary file and runs the same AC power
        flow, the same conductor heating and the same renderer that the Oahu and South Carolina
        lessons run on.</p>
        <p>Nothing is open yet.</p>
        <p><button id="openBtn" class="prim">Open a case</button></p>`;
      return `<p><b>${CASENAME}</b>: ${m.buses} buses at ${m.substations} substations,
        ${m.branches} branches, ${fmt(m.load)} MW of demand across about ${m.span.toFixed(0)} km.
        The slack bus is ${m.slack}.</p>
        <p>The solve, the heating and the map are the same code the two built-in locations use.
        What is different is that nothing here has been checked by hand, so the page says below
        what the file left out.</p>
        <details><summary>What this file did not state</summary><ul>${caseNotes()}</ul></details>
        <p><button id="openBtn">Open a different case</button></p>`;
    },
    task: 'Click any power line on the map.', done: () => sel && sel.line != null,
    ok: () => 'The panel below now shows that line: what it carries, its limit, and where its flow would go if it tripped.' },

  { t: 'Turn the demand up', set: { load: 1 },
    body: () => `<p>Every load in the case moves together with this slider. Watch the branch
      colors: teal is quiet, red is at the limit. A line over its limit heats up, and at enough
      heat it trips.</p>
      <div class="row"><label for="dem">Demand</label><output id="demV"></output>
        <input id="dem" type="range" min="70" max="130" cur="1"></div>
      <p class="note">The case's own operating point is 100%. How far it can go before something
      gives way is a property of the case, not of this page.</p>`,
    task: 'Move the demand slider.', done: () => S.cfg.load !== 1,
    ok: () => `Now at ${Math.round(S.cfg.load * 100)}% of the case's own demand, with the busiest branch at ${Math.round(100 * Math.max(...LINES.map((l, i) => S.line[i].mva / l.rate)))}% of its rating.` },

  { t: 'Break something', set: { load: 1 },
    body: () => `<p>Right-click any line on the map to trip it, or select one and use the panel.
      Right-click an open line to close it again, and Ctrl+Z puts the grid back.</p>
      <p>The button below opens the branch whose loss leaves some other branch worst off. Finding
      it means solving the case once per branch, so the first press takes a moment.</p>
      <div class="btns"><button class="go" id="tripPC" type="button">Open the worst single outage</button></div>
      <p class="note">What follows is the model: the flow redistributes, conductors heat at a rate
      set by how far over the limit they are, and anything that cannot be solved sheds load.</p>`,
    task: 'Trip a line and watch what happens.', done: () => S.line.some(l => !l.on),
    ok: () => `${S.line.filter(l => !l.on).length} branches are out and ${Math.round(100 * served(S) / TOTAL)}% of demand is still served. The event log records each step in order.` },
];
