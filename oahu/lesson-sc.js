// ===== The lesson: South Carolina =====
// The same nine steps as lesson.js and the same engine and renderer under
// them, written about a different place. Every number quoted here was
// measured on this case; see CLAUDE.md for the list and re-check it after any
// engine change.
//
// The lesson runs at 95% of the case's own peak, because at 100% the
// published solved state already leaves one 138 kV circuit at 101.1% and it
// trips in the first second. 95% is the last whole percent at which nothing
// is near its limit, and the hot evening in step 6 takes it to 98%.

// What this lesson points the shared controls at.
const LESSON = { key: 'sc', from: 'York 2', to: 'Gaston 1', trip: () => TRIP };

// Two identical circuits between the same two substations, for steps 2 and 4.
const PARA = LINES.map((l, i) => l.n.startsWith('Mauldin–Simpsonville 2') ? i : -1).filter(i => i >= 0);
// The outage the cascade starts from. By name, because an index is data.
const TRIP = LINES.findIndex(l => l.n === 'Rock Hill 3–York 2');

const STEPS = [
  { t: 'Meet the grid', set: { load: .95 },
    body: () => `<p>This is South Carolina, with a synthetic model of its high-voltage grid built at Texas A&amp;M. It is not the real grid, and it is nobody's real grid, but it is built to behave like one: 208 substations, 597 branches (power lines plus transformers) and about ${fmt(TOTAL * .95)} MW of customer demand.</p>
      <p>The big machines sit at the ends of the state. Two nuclear stations, Seneca 3 in the northwest at 1,491 MW and York 2 on the North Carolina line at 1,205 MW, and a long row of hydro plants through the upstate. Demand is in the cities: Greenville, Columbia, Rock Hill. So power has to cross the state. The moving dashes show it doing that, and each line's color shows how close it is to its limit.</p>
      <p class="note">The map is not labelled, so the lines stay readable.<span class="g-fine"> Point at any substation to see what it is.</span><span class="g-coarse"> Tap any substation to see what it is.</span></p>`,
    task: 'Click any power line on the map.', done: () => sel && sel.line != null,
    ok: () => 'The panel below the lesson now shows that line: how much it carries, its limit, and where its flow would go if it tripped. Substations are clickable too.' },

  { t: 'Power splits like current', set: { load: .95 },
    body: () => `<p>If you know circuits, you already know most of this. Each substation is a node and KCL holds: power in equals power out. The real power a line carries is set by the voltage angle θ at its two ends:</p>
      <p class="eq">P = V₁V₂ sin(θ₁ − θ₂) ÷ X</p>
      <p>Every voltage here sits within about 4% of 1.0 and the angles are small, so sin θ ≈ θ and that is close to a current divider, with angle in place of voltage and reactance in place of resistance:</p>
      <p class="eq">flow ≈ (θ₁ − θ₂) ÷ X &nbsp; much like &nbsp; I = (V₁ − V₂) ÷ R</p>
      <p>So power doesn't pick a route. It splits over every parallel path, and paths with less reactance X carry more, like a current divider:</p>
      <svg id="div" role="img" aria-label="Two parallel paths sharing 100 MW"></svg>
      <div class="row"><label for="xr">Lower path reactance compared with the upper one</label><output id="xrV"></output><input id="xr" type="range" min="-2" max="2" cur=".25" value="1"></div>`,
    task: 'On the map, click one of the two Mauldin–Simpsonville 2 circuits running side by side.', help: ['Show me where', () => { focusLine(PARA[0], 1.6); }],
    done: () => sel && PARA.includes(sel.line),
    ok: () => `The two circuits are identical, so each carries the same share: ${fmt(Math.abs(S.line[PARA[0]].flow))} MW. Click the other one to check. Not every pair comes out even. Hodges and Ware Shoals are joined by two circuits as well, and because they are built differently they carry 127 MW and 67 MW: less reactance, more flow.` },

  { t: 'Every line has a limit', set: { load: .95 },
    body: () => `<p>Current heats a conductor. A hot line expands and sags, and if it sags into a tree it shorts out and its breakers open. What heats it is current, and current carries both the real power the customers use and the reactive power the grid needs to hold its voltage up. So a branch limit is in MVA, covering both, and the colors show how much of it is in use.</p>
      <p>Going past 100% doesn't trip a line at once. It heats up over time, faster when the overload is bigger. That delay is the operators' window to fix things.</p>`,
    task: 'Find the busiest branch in the state right now: look for the warmest color.', help: ['Show me the busiest', () => { sel = { line: busiest()[0] }; focusLine(sel.line, 1.2); }],
    done: () => sel && sel.line === busiest()[0],
    ok: () => { const [k, v] = busiest(); return `${LINES[k].n} is at ${pct(v)}. It is one of the two transformers that bring the York 2 nuclear plant's output down to the 138 kV network. Busy, but inside its limit.`; } },

  { t: 'Trip a line: the flow has to go somewhere', set: { load: .95 },
    body: () => `<p>When a line opens, its power doesn't disappear. KCL still has to hold at every substation, so the flow instantly spreads over the paths that are left. Paths running parallel to the lost line pick up the most.</p>`,
    task: 'Select a Mauldin–Simpsonville 2 circuit, press Trip this line, and watch the other one.', help: ['Select one for me', () => { sel = { line: PARA[0] }; focusLine(PARA[0], 1.6); }],
    done: () => S.events.some(e => e.cat === 'you'),
    ok: () => { const k = PARA.find(i => !S.line[i].on); if (k == null) return 'The other circuit picked up most of the lost flow.'; const o = PARA.find(i => i !== k); const b = S.line[k].before; return `The survivor went from ${fmt(Math.abs(b[o]))} MW to ${fmt(Math.abs(S.line[o].flow))} MW: ${pct(S.line[o].mva / LINES[o].rate)} of its ${fmt(LINES[o].rate)} MVA limit. It did not take all of it. About 37 MW went the long way round instead, because the twin is not the only path between those two substations. Close to the limit, but inside it, so nothing else happens. Press Undo to put the line back.`; } },

  { t: 'N-1: check every outage before it happens', set: { load: .95 },
    body: () => `<p>Operators don't wait for an outage to learn what it would do. Many times an hour they run a contingency analysis: take out each branch one at a time on paper, solve the flows, and check every other branch against its limit.</p>
      <p>A grid that stays within limits after losing any one element is called <b>N-1 secure</b>. This one is not, and most planning work is about closing that gap.</p>
      <div class="btns"><button class="go" id="n1Btn" type="button">Run the N-1 check</button></div><div id="n1Out"></div>`,
    task: 'Run the N-1 check on today\'s grid.', done: () => n1 && n1.load === .95,
    ok: () => n1Sum(n1, true) + ' Most of the outages that cut customers off are transformers feeding one town: losing the only link to a place takes that place out and nothing else. A branch left over its limit is the dangerous kind, because it leads somewhere.' },

  { t: 'A hot evening', set: { load: .98 },
    body: () => `<p>Now an evening heat wave pushes demand 3% higher, to ${fmt(TOTAL * .98)} MW. The plants cover it easily: the fleet is 8,754 MW and only ${fmt(TOTAL * .98)} MW is wanted. Nothing is overloaded, and the busiest branch is at ${pct(busiest()[1])}.</p>
      <p>Everything looks fine. Run the N-1 check again.</p>
      <div class="btns"><button class="go" id="n1Btn" type="button">Run the N-1 check</button></div><div id="n1Out"></div>`,
    task: 'Run the N-1 check at 98% demand.', done: () => n1 && n1.load === .98,
    ok: () => n1Sum(n1, true) + ' Three per cent more demand, half as many violations again. Click a row to preview that outage on the map.' },

  { t: 'Watch the cascade', set: { load: .98, view: ['Rock Hill 1', 'York 2'] },
    body: () => `<p>Here is what one of those violations looks like when it happens for real. Rock Hill is a city of 160 MW with the York 2 nuclear plant just north of it, and the two are joined by a handful of 138 kV circuits. Trip Rock Hill 3 to York 2 and one of the others, Rock Hill 1 to Fort Mill 1, jumps from 58% to 121%.</p>
      <p>Then watch it go, and follow along in the event log below. A 21% overload is nothing like the 1% a line can sit on for minutes: it overheats in ten seconds. Two more follow, and the whole thing is over in twenty.</p>
      <div class="btns"><button class="go" id="tripPC" type="button">Trip Rock Hill 3 to York 2</button></div>`,
    // Measured: Rock Hill 1-Fort Mill 1 trips at t = 10.0 s, York 2-Catawba at
    // 17.4, York 2-Clover at 21.5 and the grid splits. Four branches out,
    // 4,399 MW of 7,596 lost, 42.1% served, and 89 of the 187 towns go dark.
    task: 'Trip the line and follow the cascade to the end.',
    done: () => S.events.filter(e => e.cat === 'trip').length >= 2 && S.t - S.lastEv > 6 && !S.line.some((s, i) => s.on && s.mva / LINES[i].rate > 1),
    ok: () => { const lost = TOTAL * st.load - served(S), n = S.line.filter(s => !s.on).length; return `One outage became ${n}. Each failure forced the same power onto fewer paths, so the next one came sooner. When the last circuits out of York 2 went, the grid split in two and ${fmt(lost)} MW (${pct(lost / TOTAL / st.load)} of demand) lost power. Half the state, from one line.`; } },

  { t: 'Stop it in time', set: { load: .98, view: ['Rock Hill 1', 'York 2'], sched: [{ t: 2, line: TRIP, why: 'faulted and tripped' }] },
    body: () => `<p>After the first trip you have about ten seconds before the next line goes (several minutes in real life). That is the operator's window, and the only thing you can change inside it is the plants.</p>
      <p>Every plant runs at a set point somebody chooses, from zero up to its limit, and the set points have to add up to what customers are drawing that second, because a grid stores nothing. So you cannot just turn York 2 down. One plant comes down only if another goes up by the same amount, which is what the slider does, two at once. Operators call it redispatch.</p>
      <p>It helps because moving the source moves the flow: every angle across the state shifts with it, so step 2's divider comes out differently. York 2 is pushing its output straight down into the Rock Hill corridor that just lost a line. Gaston 1 is a gas plant on the other side of Columbia with ${fmt(539)} MW spare, and it reaches Rock Hill by a different route.</p>
      <div class="row"><label for="shift">Move output from York 2 to Gaston 1</label><output id="shiftV">0 MW</output><input id="shift" type="range" min="0" max="500" step="5" cur="25" value="0"></div>
      <p class="note" id="shiftNow"></p>
      <div class="btns"><button id="replay" type="button">Replay the outage</button><button id="opRun" type="button">Let the operator do it</button></div>
      <div id="gen"></div>`,
    // Measured: 205 MW is the smallest shift that holds, and everything from
    // there to Gaston 1's full 539 MW of headroom holds too.
    task: 'Once the circuit trips, drag the slider until Rock Hill 1 to Fort Mill 1 drops below 100%, before it overheats.',
    done: () => S.shift > 0 && !S.cfg.op && S.t > 30 && S.line.filter(s => !s.on).length <= 1 && served(S) > TOTAL * st.load * .995 && !S.line.some((s, i) => s.on && s.mva / LINES[i].rate > 1),
    ok: () => `You held it: one line out and every customer keeps power. It takes about 205 MW, and anything from there up works. Less than that is not half a cure: at 150 MW one line still goes and a tenth of the state is still off, because the voltage at Rock Hill is what gives way and a partial shift does not hold it up.</p><p>Notice what you just did. York 2 is nuclear and Gaston 1 burns gas, so you backed down the cheapest machine in the state and paid a gas plant to make the same megawatts. Real control rooms do not do this in the ten seconds after a trip either. They work out the redispatch in advance and run that way all day, so that losing any one line would hurt nothing. That is called security-constrained dispatch, and the difference in fuel is on everybody's bill.` },

  { t: 'Explore on your own', set: { load: .95 },
    body: () => `<p>Everything is unlocked. Change demand, trip any line, and switch the operator on or off.</p>
      <div class="row"><label for="dem">Demand</label><output id="demV"></output><input id="dem" type="range" min="80" max="99" cur=".95"></div>
      <label class="sw"><input id="opT" type="checkbox"> Operator steps in to relieve overloads</label>
      <div class="btns"><button class="go" id="n1Btn" type="button">Run the N-1 check</button></div><div id="n1Out"></div>
      <div id="gen"></div>
      <p class="note">Things to try: trip one of the two York 2 transformers and watch the other take 186% of its rating. Trip Seneca 3's transformer and watch a slower cascade in the northwest. Push demand to 99% and run the N-1 check. The dial stops at 99% because this case's own published state leaves a Rock Hill circuit at 101% at full demand, and it trips in the first second.</p>` },
];
