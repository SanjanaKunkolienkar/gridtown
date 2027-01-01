// ===== The lesson: Oahu =====
// Nine steps, each with the sim configuration it runs on, its text, and a task
// with a predicate that says when the reader has done it. The renderer, the
// engine and this file are separate parts: build.sh picks which lesson goes
// into the page, so the same engine and the same renderer carry a second
// location with its own text. Everything here may use anything ui.js defines,
// because the parts are concatenated into one scope.
// What this lesson points the shared controls at. ui.js owns the redispatch
// slider, the trip button and the plant readout, but not which plants or
// which line they act on: those belong to the location, so they are named
// here. A plant is named by its substation, and the slider spreads the shift
// across that substation's machines, because a real plant is several.
const LESSON = { key: 'oahu', from: 'Waipahu', to: 'Kalaeloa', trip: () => PARA[0] };

// The group of circuits running side by side that steps 2 and 4 are about.
const PARA = LINES.map((l, i) => l.n.startsWith('Pearl City–Waipahu') ? i : -1).filter(i => i >= 0);

const STEPS = [
  { t: 'Meet the grid', set: { load: 1 },
    body: () => `<p>This is Oahu, with a synthetic model of its high-voltage grid built at Texas A&amp;M. It is not the real grid, but it is built to behave like one: 31 substations, 89 branches (power lines plus transformers) and about 1,140 MW of customer demand.</p>
      <p>The big power plants sit mostly in the west, at Kahe, Kalaeloa and Waipahu. Most customers live in the east, around Honolulu. So power has to cross the island. The moving dashes show it doing that, and each line's color shows how close it is to its limit.</p>
      <p class="note">The map is not labelled, so the lines stay readable.<span class="g-fine"> Point at any substation to see what it is.</span><span class="g-coarse"> Tap any substation to see what it is.</span></p>`,
    task: 'Click any power line on the map.', done: () => sel && sel.line != null,
    ok: () => 'The panel below the lesson now shows that line: how much it carries, its limit, and where its flow would go if it tripped. Substations are clickable too.' },
  { t: 'Power splits like current', set: { load: 1 },
    body: () => `<p>If you know circuits, you already know most of this. Each substation is a node and KCL holds: power in equals power out. The real power a line carries is set by the voltage angle θ at its two ends:</p>
      <p class="eq">P = V₁V₂ sin(θ₁ − θ₂) ÷ X</p>
      <p>Every voltage here sits within about 3% of 1.0 and the angles are small, so sin θ ≈ θ and that is close to a current divider, with angle in place of voltage and reactance in place of resistance:</p>
      <p class="eq">flow ≈ (θ₁ − θ₂) ÷ X &nbsp; much like &nbsp; I = (V₁ − V₂) ÷ R</p>
      <p>So power doesn't pick a route. It splits over every parallel path, and paths with less reactance X carry more, like a current divider:</p>
      <svg id="div" role="img" aria-label="Two parallel paths sharing 100 MW"></svg>
      <div class="row"><label for="xr">Lower path reactance compared with the upper one</label><output id="xrV"></output><input id="xr" type="range" min="-2" max="2" cur=".25" value="1"></div>`,
    task: 'On the map, click one of the four Pearl City–Waipahu circuits running side by side.', help: ['Show me where', () => { focusLine(PARA[0], 1.6); }],
    done: () => sel && PARA.includes(sel.line),
    ok: () => `The four circuits are identical, so each carries the same share: ${fmt(Math.abs(S.line[PARA[0]].flow))} MW. Click another of the four to check.` },
  { t: 'Every line has a limit', set: { load: 1 },
    body: () => `<p>Current heats a conductor. A hot line expands and sags, and if it sags into a tree it shorts out and its breakers open. What heats it is current, and current carries both the real power the customers use and the reactive power the grid needs to hold its voltage up. So a branch limit is in MVA, covering both, and the colors show how much of it is in use.</p>
      <p>Going past 100% doesn't trip a line at once. It heats up over time, faster when the overload is bigger. That delay is the operators' window to fix things.</p>`,
    task: 'Find the busiest branch on the island right now: look for the warmest color.', help: ['Show me the busiest', () => { sel = { line: busiest()[0] }; focusLine(sel.line, 1.2); }],
    done: () => sel && sel.line === busiest()[0],
    ok: () => { const [k, v] = busiest(); return `${LINES[k].n} is at ${pct(v)}. It is the only line out of Kahuku, carrying the wind farm's output. Busy, but inside its limit.`; } },
  { t: 'Trip a line: the flow has to go somewhere', set: { load: 1 },
    body: () => `<p>When a line opens, its power doesn't disappear. KCL still has to hold at every substation, so the flow instantly spreads over the paths that are left. Paths running parallel to the lost line pick up the most.</p>`,
    task: 'Select a Pearl City–Waipahu circuit, press Trip this line, and watch the other three.', help: ['Select one for me', () => { sel = { line: PARA[0] }; focusLine(PARA[0], 1.6); }],
    done: () => S.events.some(e => e.cat === 'you'),
    ok: () => { const k = PARA.find(i => !S.line[i].on); if (k == null) return 'Each of the others picked up part of the lost flow.'; const o = PARA.filter(i => i !== k)[0]; const b = S.line[k].before; return `Each of the other three went from ${fmt(Math.abs(b[o]))} MW to ${fmt(Math.abs(S.line[o].flow))} MW: ${pct(S.line[o].mva / LINES[o].rate)} of its 100 MVA limit. Close, but still inside it, so nothing else happens. Press Undo to put the line back.`; } },
  { t: 'N-1: check every outage before it happens', set: { load: 1 },
    body: () => `<p>Operators don't wait for an outage to learn what it would do. Many times an hour they run a contingency analysis: take out each branch one at a time on paper, solve the flows, and check every other branch against its limit.</p>
      <p>A grid that stays within limits after losing any one element is called <b>N-1 secure</b>.</p>
      <div class="btns"><button class="go" id="n1Btn" type="button">Run the N-1 check</button></div><div id="n1Out"></div>`,
    task: 'Run the N-1 check on today\'s grid.', done: () => n1 && n1.load === 1,
    ok: () => n1Sum(n1, true) },
  { t: 'A hot evening', set: { load: 1.02 },
    body: () => `<p>Now an evening heat wave pushes demand just 2% above this case's peak, to ${fmt(TOTAL * 1.02)} MW. The plants cover it and nothing is overloaded: the busiest branch is at ${pct(busiest()[1])}. Everything looks fine.</p><p>Run the N-1 check again.</p>
      <div class="btns"><button class="go" id="n1Btn" type="button">Run the N-1 check</button></div><div id="n1Out"></div>`,
    task: 'Run the N-1 check at 102% demand.', done: () => n1 && n1.load === 1.02,
    ok: () => n1Sum(n1, true) + ' Click a row to preview that outage on the map.' },
  { t: 'Watch the cascade', set: { load: 1.02, view: 'Aloha' },
    body: () => `<p>Here is what one of those violations looks like when it happens for real. Trip Pearl City–Waipahu #1: the other three jump to 101%, just over their limit, and start to heat.</p>
      <p>Then watch it go, and follow along in the event log below. Nothing happens at all for the first half minute: 1% over a limit takes that long to overheat a conductor. Once it starts it goes quickly, and the whole thing is over about fifty seconds in.</p>
      <div class="btns"><button class="go" id="tripPC" type="button">Trip Pearl City–Waipahu #1</button></div>`,
    // The cascade is over when it has gone quiet AND nothing is still over its
    // limit. It waits 34 s before the first trip, so a lull on its own is not
    // the end. Measured: first trip at t = 35.2 s, then 35.3, 35.4, 44.1,
    // 44.3, 44.4, 44.7, 45.2, 45.4, 47.8 and the last event at 48.2 s.
    // Twelve branches out, 503 MW of 1,159 lost, 56.6% served.
    task: 'Trip the line and follow the cascade to the end.', done: () => S.events.filter(e => e.cat === 'trip').length >= 6 && S.t - S.lastEv > 6 && !S.line.some((s, i) => s.on && s.mva / LINES[i].rate > 1),
    ok: () => { const lost = TOTAL * st.load - served(S), n = S.line.filter(s => !s.on).length; return `One outage became ${n}. Each failure forced the same power onto fewer paths, so the next one came sooner. When the last links into Honolulu went, ${fmt(lost)} MW (${pct(lost / TOTAL / st.load)} of demand) lost power: the east side had no plant left that could follow its demand.`; } },
  { t: 'Stop it in time', set: { load: 1.02, view: 'Aloha', sched: [{ t: 2, line: 55, why: 'faulted and tripped' }] },
    body: () => `<p>After the first trip the other circuits take about 34 seconds to overheat (several minutes in real life). That is the operator's window, and the only thing you can change inside it is the plants.</p>
      <p>Every plant runs at a set point somebody chooses, from zero up to its limit, and the set points have to add up to what customers are drawing that second, because a grid stores nothing. So you cannot just turn Waipahu down. One plant comes down only if another goes up by the same amount, which is what the slider does, two at once. Operators call it redispatch.</p>
      <p>It helps because moving the source moves the flow: every angle across the island shifts with it, so step 2's divider comes out differently. Waipahu sits west of the Pearl City corridor and pushes its output straight through it, while Kalaeloa reaches Honolulu over the 138 kV lines instead.</p>
      <div class="row"><label for="shift">Move output from Waipahu to Kalaeloa</label><output id="shiftV">0 MW</output><input id="shift" type="range" min="0" max="65" cur="5" value="0"></div>
      <p class="note" id="shiftNow"></p>
      <div class="btns"><button id="replay" type="button">Replay the outage</button><button id="opRun" type="button">Let the operator do it</button></div>
      <div id="gen"></div>`,
    task: 'Once the circuit trips, drag the slider until the other three drop below 100%, before they overheat.', done: () => S.shift > 0 && !S.cfg.op && S.t > 40 && S.line.filter(s => !s.on).length <= 2 && served(S) > TOTAL * st.load * .995 && !S.line.some((s, i) => s.on && s.mva / LINES[i].rate > 1),
    ok: () => `You held it: ${S.line.filter(s => !s.on).length === 1 ? 'one line out' : 'only a little damage'} and every customer keeps power. Anywhere from about 15 MW up works. The dial stops at 65 MW because that is every megawatt of spare capacity Kalaeloa has: you cannot move more power to a plant than it is able to make.</p><p>Real control rooms do not do this in the 18 seconds after a trip. They work out the redispatch in advance and run that way all day, so that losing any one line would hurt nothing. That is called security-constrained dispatch, and it is not free: the cheapest set of plants to run is hardly ever the set that is safe to run, and the difference is on everybody's bill.` },
  { t: 'Explore on your own', set: { load: 1 },
    body: () => `<p>Everything is unlocked. Change demand, trip any line, and switch the operator on or off.</p>
      <div class="row"><label for="dem">Demand</label><output id="demV"></output><input id="dem" type="range" min="80" max="105" cur="1"></div>
      <label class="sw"><input id="opT" type="checkbox"> Operator steps in to relieve overloads</label>
      <div class="btns"><button class="go" id="n1Btn" type="button">Run the N-1 check</button></div><div id="n1Out"></div>
      <div id="gen"></div>
      <p class="note">Things to try: find a single outage that splits the grid in two. Trip the Turtle transformer and see who it affects. Push demand to 106% and run the N-1 check: nine single outages leave something over its limit, against two at the demand today.</p>` },
];