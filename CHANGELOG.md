# Changelog

What has changed in GridTown, newest first. Dates are the day the work landed.
Each entry says what changed and, where it is not obvious, why.

## Oahu 1.8.1

### The automatic operator could not raise Waipahu

**The operator's headroom test measured a plant's total output against its
dispatchable limit.** `S.G` carries a bus's renewable output as well as its
dispatchable set point, and the candidate filter in `operator()` compared
`S.G[u] + mw` against `BUSES[u].pmax` while the move it then committed was to
`S.gset[u]`. Waipahu is the one site with both, so it read as 468.2 MW against a
456.6 MW limit, 11.6 MW over, when its real headroom was 49.5 MW. Waipahu was
therefore excluded from every automatic redispatch as a plant to raise, which is
a third of the fleet's spare capacity.

The test now reads `S.gset[u]`, the same quantity the commit writes, as the rest
of the engine already does.

No observable behaviour changes. Every single-line outage was run with the
operator on at 100, 102, 104, 106, 108 and 110% demand, 534 scenarios, and the
operator's chosen action is identical in all of them: the move the lesson is
built on shifts generation *from* Waipahu to Kalaeloa, so the defect never
touched it. `acref.js` and `cascade.js` print the same numbers as before, and
the calibration in `CLAUDE.md` stands unchanged.

## Carolina 6.0

### Sixteen steps became eleven, and four networks became three

The lesson had grown faster than the subject. It walked two buses, then three,
then six, then South Carolina, in sixteen steps, and a reader had to learn a new
picture four times to be told three ideas.

**The six-bus network is out of the lesson.** Its three steps taught a junction
with no plant and no load still has a price, a free generator is worth nothing
when it is stranded, and widening one line moves the bottleneck somewhere else.
The first is a footnote, the second is the triangle's own lesson with $0 in place
of $20, and the third the real case demonstrates better, with real numbers, in
the last step. A fourth picture to re-orient to cost more than it taught.
`NET_6` is still in `toy.js` and `tests/toy.js` still checks it: 20-odd
hand-derived numbers are a cheap second opinion on the solver.

Three more steps went by merging:

- "Two places and a wire" and "What stands at each place" were the same two buses
  at the same demand, drawn twice. One step now, with the symbols on from the
  start.
- "Now the real thing" ended with a weak task (point at two substations, same
  number). It now ends by asking the reader to drag demand up themselves and
  watch one price become five hundred, which is what the next step used to open
  with.
- "The cheap plant that has to stop" was the coalfield again, at scale, a third
  time. It is a fold inside "One line, five hundred prices" now, along with the
  congestion rent arithmetic it carried.

The last step says what widening the full line actually does, with the measured
figures rather than a hope: the spread falls from $34.70 to $28.32 and then stops
dead, however many times you widen it, because a different line out of the same
substation binds instead.

Eleven steps, about fifteen minutes. `seenRen`, `seenLoad` and `everBound` went
with the steps that used them. Saved progress restarts once, because the stored
step number no longer means what it meant.

## Carolina 5.1

### The grid stands on real ground

The ground was a plain tilted plane. It is now shaded relief.

Under the 500-bus case it is real South Carolina: `carolina/terrain.js`, a 161 x 149
height grid at about 2 km a cell, sea level to the Blue Ridge at 1,840 m, built by
`carolina/tools/mkterrain.py` from public AWS Terrain Tiles with stdlib Python, the
same way `oahu/terrain.js` is built. The mountains are where the mountains are, and
the coastal plain is flat because it is flat. `prep_sc.py` now writes a `geo` block
into `data.js` giving the projection it used, and the terrain tool reads it back, so
the heightfield and the network cannot drift apart.

Under the two-, three- and six-bus networks the ground is invented, generated once per
network from value noise, and pulled up under a coalfield or a wind farm and down under
a town, so that a reader sees coal in the uplands and a city on the plain.

None of it enters the model. A line is as long as the case says it is whatever the hills
do between its ends. Step 1 carries a fold that says so and the About box repeats it.

Everything standing on the ground now stands on the ground: the substation yards, the
power stations, the towns, the price columns, the conductors and both hit tests all go
through one `gScr`. A thing drawn at one height and clicked at another is a thing that
does not work.

A price column still measures the price and nothing else, but its foot is now on the
terrain. That lift is small where it matters: across the middle half of the case the
substations sit between 130 and 256 m, about 2 to 5 px, against 39 px for the tallest
column.

### Making it legible, and making it cheap

Three things were wrong with the first version of this and all three are worth recording.

The light was honest and therefore useless. The Piedmont rises about 50 m across a 2 km
cell, a slope of one in forty, and lit at the true slope it is a flat green sheet. The
normals now use their own exaggeration, 21 against the geometry's 6, which is what every
shaded relief map does.

The invented hills were too long. With the shortest octave at 6 km but most of the
amplitude at 78 km, the 130 km the canvas actually shows held about one and a half
wavelengths, so the ground read as fog. The octaves are now 44, 19, 8.5 and 3.8 km, and
the last three are folded about their middle so they crease into ridges rather than
rounding into blobs.

The colour was too loud. The only saturated colours on this page mean a price, and the
first palette put a hypsometric map underneath them. The nine bands now barely differ
and the shape comes from the light.

It also cost 26 ms a frame, which is not a draggable map. Every colour the land can be is
one of nine bands at one of 24 light levels, so all 216 are worked out once and the inner
loop indexes them with two integers rather than building a colour string and calling
`toFixed` on a float. Runs of same-coloured cells go into one path and are filled together.
Full state is now 9.9 ms, the six-bus network 6.7 ms, zoomed in on the congested line
2.5 ms.

The page is 253 KB, up from 208 KB; the height map is 45 KB of that.

## Carolina 5.0

### The ground is tilted, and the third axis is the price
The map was flat and every substation was a circle. A circle is a bus: it says
a wire ends here and nothing else, and the colour inside it was the only thing
on the whole canvas carrying a price.

The ground is now tilted away from the reader and each substation **stands as
tall as a megawatt costs there**. The column is cut in two at `S.lamFree`, the
price that would hold if no line were ever full: grey up to there is what the
energy itself costs, red above it is what congestion adds on top. Where a bus
is cheaper than that, congestion is paying it back, and the column stops short
with the level it did not reach drawn above it in a dashed outline. On the
500-bus case that turns the map into a price surface over the state: a plateau
of near-equal prices with a spike at one end of the full line and a hollow at
the other.

This is the test an earlier isometric view failed. That one carried invented
hills, and nothing in it moved when the reader did anything, on a page whose
whole subject is what moves. A height that is a number moves whenever the
number does.

### A substation is drawn as a substation
A graded pad with two transformers on it, bushings, a busbar up on a gantry and
the take-off structures the conductors land on. The conductors are strung
between the gantries, and the hit test looks at that height too, so the reader
clicks where the wire is. Below about 5.5 pixels to the prop unit the gear is
left off and the pad is drawn alone, because two hundred substations' worth of
busbar at four pixels is two hundred smudges.

### Power stations and towns, the way Oahu draws them
A power station on a short spur, built from its fuel: a shed and two stacks for
coal, a hall and stacks for gas, a containment dome and a cooling tower for
nuclear, a dam across a reservoir for hydro, four turbines for wind, rows of
panels for solar. Demand is still an arrow leaving the yard, but it points into
a town of houses and lit towers whose size follows the megawatts. Where there
is no room for a recognisable power station the fuel says itself in a coloured
ring round the pad instead, which is what the old marker did.

### Turning it, and flattening it
Right drag turns the ground and tilts it; left drag still pans. A fourth button
by the zoom controls switches between the angled view and straight down, and
flat is not a lesser view: five hundred buses seen from an angle stand in front
of one another, and the reader should be able to look at the network without
the heights.

Yaw starts at nothing on purpose, twice over. The two-bus network is drawn
straight across because on two buses there is nothing a direction could mean,
and a yaw would put the diagonal straight back; and South Carolina is a real
shape, which a turned camera would quietly misreport.

### Smaller things
- `fit()` runs three times instead of once. A bus is no longer a dot: a power
  station and a town hang off it sideways with a caption each and a column
  stands above it, and how much room all that needs depends on the scale the
  fit is trying to work out. It also only reserves the sky on steps that draw
  a column, and recentres when the width is what bound the scale.
- Substations outside the canvas are skipped. Zoomed in on the full line, two
  hundred are drawn and about forty are visible; culling the rest took a drag
  from 22 ms a frame to 2.
- Steps 1, 2, 4 and 5 say what the drawing now shows: a substation, a power
  station on a spur, and the column as the price.
- `fuelGlyph` and `skyline`, the flat symbols, are gone.

## Carolina 4.1

### The two-bus diagram arrives one piece at a time
Version 4.0 drew eleven text labels on a picture of two circles: both names,
both prices, two generator captions carrying output and capacity and asking
price, the line's megawatts against its rating, the demand, and three more
again while a probe was up. Every one correct, all of them at once, and none
of the symbols explained before they turned up.

`show` now stages the canvas as well as the panels. Four keys: `sym` for the
one-line symbols, `ask` for what a plant charges, `nums` for the megawatts and
the loading colour, `price` for the disc colours and the legend ramp. The
lesson opens by turning them on one at a time.

- **Step 1, two places and a wire.** Two named circles and one grey line, no
  panels, no header numbers. What a one-line diagram is, and why it is one
  line for a three-phase circuit.
- **Step 2, what stands at each place.** The symbols appear and are named: a
  circle on a stub is a generator, an arrow leaving a bus is demand.
- **Step 3, what they charge.** Prices on the plants, megawatts on the demand,
  and a question before the answer: either plant could serve all 48 MW, so
  which runs? That is the merit order, and the reader predicts it.
- **Step 4** is the old opening step, which no longer has to introduce the
  places because three steps just did.

Two labels, then five, then five, then eight. Sixteen steps in all.

### Things that were leaking ahead of the lesson
All three were true, and all three were noise at the point they appeared.

- The legend explained the generator and demand symbols on a step that had not
  drawn any.
- Its title read "one price everywhere" three steps before prices existed.
- A line was coloured by how loaded it was before loading had been mentioned.

## Carolina 4.0

### A lesson the reader does, instead of one they watch
Eight of the eleven steps asked the reader to point at something and read a
number. The definition an LMP rests on, *what it costs the system to serve one
more megawatt here*, was stated three times and demonstrated none: the page
told you the triangle's city pays $80 and asked you to believe it. The toy
networks exist so that answer can be checked with a pencil, and then nothing
let anyone check it.

**The probe.** Press a button and the page adds exactly one megawatt of demand
at one bus and solves the hour again from scratch, beside the original. It
prints which units moved, which full line did not, and what the fleet cost
before and after. That difference **is** the price at that bus, to the penny.
On the triangle it shows the thing the step has always claimed and never
shown: the coalfield turns **down** by 1 while gas turns up by 2, the full
line carries exactly what it carried, and the hour costs $80 more.

- It works on the 500-bus case too, and agrees to $0.00000 at every bus
  sampled. The rule does not get smaller as the network gets bigger.
- `tests/toy.js` grew from 58 checks to 86, asserting the probe against the
  same hand-derived numbers the lesson quotes.

### Every price splits into energy and congestion
Against `S.lamFree`, the price that would hold if no line were ever full,
which the solver already computes as its first pass. On all three small
networks the energy part is $20, so the city's $80 reads as $20 of energy and
$60 of the grid getting in the way. Not split against the reference bus: that
is an arbitrary choice and on two buses it reports minus thirty dollars of
congestion at a coalfield where nothing is congested.

### One step asks before it tells
Having just learned that the two-bus city pays $50, the reader is made to
commit to an answer for the triangle before it is revealed. Nearly everyone
says $50. Being wrong is what makes the step land; being told was not working.

### Two new steps, at the two ends
A first step on why electricity is priced at all: it cannot be stored, supply
has to match demand every second, somebody must choose who runs, and paying
everyone the price of the last megawatt is what makes bidding your real cost
the best move. A last step on what a locational price is **for**: it is the
only number in the system that points at a map, and the gap across a full line
is what a bigger line would earn in every hour it is full.

### The 3D diorama is gone
Terrain, power stations, houses, pylons, the second camera, `fit3`: about 420
lines and 19 KB. Not because it looked wrong. Because nothing in it moved when
the reader did anything, on a page whose entire subject is what moves. The
canvas now spends its ink on quantities that change: while a probe is up, each
generator that moved carries a delta and the line that could not carries
`unchanged`.

- `NET_2` goes back to two buses on a straight horizontal line. It had been
  pushed onto `y = x` so that its span would project horizontally at a 45
  degree yaw, and there is no longer a yaw.

### Also
- `engine.js` gains `S.dload` (a per-bus megawatt delta), `S.varcost` (block
  cost without the standing term, which is what a probe must difference) and
  `S.lamFree`. All three are inert unless used; `opfref.js` and `sweep.js` are
  unchanged and still pass.
- A `<b>` anywhere in a step's task text had been rendering as a second
  uppercase orange "TRY THIS" chip. `.task b` is now scoped to the chip.

## Carolina 3.2

### The diorama was mostly scenery
The two buses spanned 530 px of a 1060 px canvas and the rest was empty
ground. The network has to run along the diamond's diagonal for its line to
come out horizontal, and the diamond's left and right corners sit on that
same diagonal holding nothing but plinth, so framing the whole of it paid for
them twice over.

`fit3` now frames **two** boxes: the mesh top to bottom, because the hills
and the plinth are what make it a model, and the content side to side, with
the corners allowed to run off the edges. The same picture is 747 px across,
and the frame costs 2.7 ms instead of 3.8.

- The content box takes each prop's **footprint**, not the spot it stands on.
  Framing the spots put half the coal plant off the left edge of a phone.
- `TPAD` drops from 28 km to 21, which is what the props need and no more.
- One label box a plant, not two stacked: what it makes and what it charges
  are one fact about one thing, and two boxes with a gap took half again the
  height to say it. On a phone the price still comes off the diagram.

Two routes were tried and rejected before this one. Framing the content alone
and letting the ground run off every edge made the terrain a flat green field
with the relief off-screen. Rebuilding the heightfield in the rotated frame,
so the slab could be tight across the line and deep along the view, was the
most efficient of the three and read as a flat curtain: the diamond, it turns
out, is what carries the depth.

## Carolina 3.1

### Houses at the load, a power station at the generator
The diorama had a landscape and nothing on it. Each generator bus now has a
station standing behind it, a hall with chimneys, or three rotors for wind,
and each load bus a scatter of houses in front. They are the one-line symbols
made literal, so the circle on a stub and the arrow into a skyline are not
drawn in 3D at all: the building is the symbol, and every label hangs off the
building it describes.

The house count follows the load actually served, so the town grows as the
demand slider moves: three houses at 40%, seven at 100%. Unplanned, and kept,
because it ties the slider to the picture.

- **Boxes are Oahu's, with one axis the other way round.** Carolina's `iso`
  subtracts the world y, so nearer is smaller y and the camera sits off toward
  +x and -y. Taking Oahu's face test unchanged drew the back of every box and
  put both visible faces on the same side of the sun's formula, so the props
  came out as flat grey wedges. One sign in the face test, one in the light.
- Heights go in `VK`, a plan kilometre's worth of screen height, because z
  runs through the terrain's exaggeration and a house given a real kilometre
  would outgrow the mountain.
- Props sort back to front on `x - y`, between the ground and the conductors.
  About 2.9 ms a frame, down from 3.4: the props cost nothing and the earlier
  figure was measured before the ground was tuned.

## Carolina 3.0

### The two-bus network is a 3D diorama
Flat hills behind a flat map were a half-measure. The two-bus network is now a
tilted landscape on a plinth, built the way `oahu/` builds its island though
sharing none of its code: a heightfield, flat shading from a blurred gradient,
rows painted back to front, the coalfield and the city standing on the ground,
and the line flying between them on pylons and held clear of the hills.

Still invented, still read by nothing. The ground gets no scale, no legend and
no meaningful colour, because decoration on a price map makes a claim and this
one would be false.

- **Two cameras, one `toScr`.** A `terrain` network switches a flag and the
  same call projects through a yaw and a tilt and lifts the point onto the
  ground. Branches, hit testing and the labels hanging off a bus work in
  screen space and did not change.
- **The two-bus buses moved onto `y = x`.** At a 45 degree yaw a span along
  the x axis projects back to a diagonal, which is the thing straightening the
  line had just fixed. Only `y = x` comes out horizontal.
- Framing needed `cam.ox` / `cam.oy`: the plinth projects to a diamond and the
  hills push its top edge up by an amount that depends on the scale being
  solved for, so the fit measures, takes the ratio and then recentres.

### Two things that had to be got wrong first
- **Shading lit the wrong surface.** The ground falls under a kilometre over a
  hundred, so its true normals are flat and the hills came out unshaded. The
  gradient is multiplied by the exaggeration, which is the surface actually
  being drawn.
- **Quantising terraced it.** Colour bands by height came out as sawtooth
  contours louder than the hills; nine steps of light did the same thing again.
  It is now one colour and twenty-eight steps. About 3.4 ms a frame.

## Carolina 2.4

### Hills behind the two-bus diagram
Scenery, not data, and only on `NET_2` for now: a network opts in with
`terrain`. Unlike Oahu's heightfield, which is measured and is the subject of
that lesson, these hills are invented and nothing on the page reads them. They
stay pale, low and behind everything, because decoration on a price map makes
a claim and this one would be false: what sets a price here is reactance and a
line's rating, not where a hill is.

The city now stands on the ground line rather than floating.

- The hills are computed from the world x, so they pan and zoom with the
  diagram instead of sliding about underneath it.
- Every shape in the landscape fills from its own crest to the bottom of the
  canvas, so the first attempt made the lower half of the picture a single
  grey slab, heavier than anything the lesson was about. The whole band is
  faded back into the page with a gradient of the background colour.

## Carolina 2.3

### The two-bus line ran at an angle for no reason
`NET_2` began as two corners of the triangle, so it inherited a diagonal.
There is one line and nothing for a direction to mean, so it now runs straight
across.

### Pictures of places
The diagrams named a coalfield, a wind farm and a city and drew three
identical circles. Now the generator circle holds a picture of the plant, a
shed with two stacks for coal, a flame for gas, a turbine for wind, and the
demand arrow points into a skyline sized by the load.

There is still **no terrain**, deliberately. These networks are invented and
have no geography, and hills would suggest that distance sets the price when
on this page reactance and line limits do.

### Labels stopped being written over the drawing
`boxAt()` stepped each label clear of other labels, but knew nothing about the
shapes, so the city's own captions were written across its disc and its arrow.
Shapes now claim their space first, which needed the site loop split into a
pass that works out where everything goes and a pass that draws: a label
placed before the next bus's arrow exists cannot step clear of it. Only solid
shapes are held, not the thin stubs, because a label carrying its own
background can cross a 2 px line and holding those pushed the city's plant
captions down past its town.

## Carolina 2.2

### You could not tell a generator from a load
Every bus on the small diagrams was the same circle with a price in it. The
only thing that varied was colour, and colour means price, so the diagram could
not say where power was made and where it went. What stood at a bus was a line
of small grey text underneath. On two buses, where the city is both a plant and
a load, both facts sat in the same stack of captions under one identical
circle, and a reader could not answer the only question that network asks.

- A generator now **hangs off its bus on a stub**, drawn as a circle with the
  sine wave that means an AC source, in its fuel's colour. Demand is **an arrow
  leaving the bus**. These are the symbols any one-line diagram uses, so they
  are worth meeting here.
- The junction in the six-bus network now visibly has **nothing on it**, which
  is what that step's text asks the reader to notice.
- Symbols go in the widest angular gap between the lines landing at the bus and
  the name above it. A bus with both a plant and a load shares out one wide gap
  rather than taking the widest and then the next, which had put the city's
  load arrow in the wedge between its line and its name.
- The legend says what the two symbols mean, and says the old thing again on
  the real case, where there are none.

### Things that broke once the symbols existed
- The toy fit's margin was **40 kilometres**, but symbols hang off a bus in
  pixels. Around a 40 km network that left the diagram small in the middle of
  an empty canvas and still clipped the labels. Toy networks now get a margin
  in pixels.
- No label may leave the canvas. Below 560 px the wording shortens, the "sells
  at $x/MWh" row comes off, and a wide, short network sits higher so its lowest
  load arrow clears the legend.

## Carolina 2.1

### A two-bus network in front of the triangle
The triangle was doing two jobs at once: teaching that a full line splits the
price, and teaching that power takes every path. Separating them turns out to
matter, because the second one is only surprising if you have already seen the
first.

- **Two buses, one line, no path to choose.** A coalfield at $20, a city with
  its own gas plant at $50, and a 60 MW line. At 120 MW of demand the coalfield
  sells 60, the gas plant makes 60, and the city pays **$50**: what its own
  dearest plant charges. That is the answer anyone would guess, which is the
  point of having it.
- The triangle then gives **$80** for the same question, and the reason is now
  isolated. At 100% demand the two networks produce the **identical dispatch**,
  coal 60 and gas 60 with the full line at 60 MW. Nothing about the generation
  changed. The only difference is that the power has a second route, and the
  price goes from $50 to $80 and the line's worth from $30 to $90.
- The lesson says exactly that, and `tests/toy.js` asserts it, so the two
  networks' numbers cannot drift apart.

Still eleven steps: the triangle's old "the line fills" and "three prices"
steps merge, since the two-bus step now carries the first of them.

### Also
- Labels on the small diagrams were spaced 15 px apart while being 18 px tall,
  so stacked captions overlapped by three pixels.
- `tests/toy.js` is now 58 checks, up from 38.

## Carolina 2.0.1

- `ARCHITECTURE.md` now covers `carolina/` as well as `oahu/`, and is retitled
  for both. Book one is `oahu/` in parts 1 to 9, unchanged. Book two is
  `carolina/` in parts 10 to 17: what it is and why it starts on three buses,
  the market ideas worked through on the triangle by hand, every file, where
  the three networks came from, the linear program and the sign error that hid
  inside it, the renderer's two modes, the three tests, and the rules that are
  easy to break. The glossary moves to part 18 and gains the market words.
- Book two deliberately does not restate the physics. It leans on 2.3, which
  already explains the current divider, because that section *is* the three-bus
  triangle.
- Removed a dead `const REF = null` from `data.js` and the code in
  `prep_sc.py` that wrote it. It was carried over from Oahu's pattern, where
  `data.js` holds the case's own solved state; here the reference answer lives
  in `tests/ref.json` and the test reads it from there, so it was shipping an
  unused line into the page.

## Carolina 2.0

The lesson no longer opens on 500 buses. It starts on three, grows to six, and
reaches South Carolina at step 8 of 11.

### Why
A 500-bus case can show congestion but it cannot teach it. With 597 branches a
reader has to take the solver's word for where the power went, and the idea the
whole subject rests on, that power takes every path at once and so holding one
line back changes the price at buses that are not on it, needs a network small
enough to follow with a pencil.

### Three buses
- A triangle: a coalfield at $20, a gas plant at $50, a city wanting 120 MW,
  and three lines of equal reactance, so an injection at the coalfield splits
  two thirds down the direct line and one third the long way round.
- Hold the direct line to 60 MW and **every number is a whole one**. Both units
  make 60. The line's shadow price is $90. The prices are $20, $50 and $80.
- **The city pays $80 when the dearest generator on the system charges $50**,
  and the reason is one line of arithmetic: to serve one more megawatt there you
  must burn 2 MW more gas and 1 MW less coal, which is 2 x $50 minus $20.
- Congestion rent is $5,400, which is the line's own value times what it
  carries, and the page shows the identity closing.

### Six buses
- The same triangle with a wind farm, a junction and a second town, so the
  reader meets the first network again inside the second.
- The junction has nothing generated or consumed at it and still has a price of
  its own, $26. A price belongs to a place on the network, not to anything
  standing on it.
- The wind farm is free to run and worth $0, because the line out of it is full.
  Turn the wind down and it is paid the junction price again.
- Widening the full line makes the city cheaper, $86 to $27, and the town
  dearer, $38 to $73, because a different line is full now. One fix, one winner,
  one loser. The 500-bus case does the same thing at step 11, where it cannot be
  traced.

### How it is built
- `carolina/toy.js` holds both small networks in the same shape as `data.js`.
- `useNet(net)` rebinds the engine's network. `BUSES`, `BR`, `GENS` and the rest
  are module-level variables rather than constants read at load; `newSim` takes
  `cfg.net` and stores it on the sim, and `solve` re-selects it, so a sim built
  on one network cannot be re-solved against another's globals. `data.js` now
  emits one `NET_SC` object instead of four loose globals.
- `carolina/tests/toy.js` states the hand-derived answers as literals and
  demands the solver reproduce them: 38 checks, all passing. It is the opposite
  of `opfref.js`, which checks the big case against MATPOWER because that is the
  only honest way to check something that size.
- The renderer gains a toy mode. On three or six buses everything fits, so every
  line carries its megawatts and a direction arrow, every bus shows its price,
  and what stands at each bus is written underneath. All of it goes through one
  placement routine that steps each label clear of the ones already down.

### Two things that were wrong
- **The colour scale centred on lambda, which is the price at the reference
  bus.** On the triangle that is the dearest bus, so the city read as neutral
  and nothing was above the system price. Toys now centre on the middle of their
  own range. The toy steps also drop the system price from the header, because
  it is reference-dependent and that is not an undergraduate's problem.
- **"Setting the price" named lambda rather than the marginal unit's cost.** On
  the six-bus grid that printed "Gas, at $86.00" for a unit that charges $50. It
  now reports the unit's own cost, and says "dearest unit running" rather than
  "setting the price" whenever a line is binding, because then there is no
  single price to set.

## Carolina 1.1

The first build showed everything at once. Step 1 put four header numbers, two
sliders, a dispatch stack and a money panel on screen before any of them meant
anything, over a map of 208 identical dots and 295 identical lines. Reported as
overwhelming, and it was.

### The page now starts nearly bare and grows
- Each step declares what it shows. Step 1 is the system price, the map and two
  sentences. The dispatch stack arrives at step 2 with the demand slider, the
  count of full lines at step 3, the price spread at step 4, the money panel and
  the congestion rent at step 6, the weather at step 7.
- An element with its own `display` rule ignores the `hidden` attribute, because
  the browser's `[hidden]{display:none}` loses on specificity. Every panel being
  revealed had one, so none of them actually hid until `[hidden]` was given
  `!important`.

### The map was a hairball
- 345 kV is the backbone and now carries the weight of the drawing; the 138 kV
  mesh sits behind it at low opacity and comes forward as it loads. A line that
  is full is still drawn at full strength whatever its voltage, which matters
  because the congested one is 138 kV.
- Substation markers are sized by how much happens there, so the 70 sites under
  10 MW stay small, and only a site that generates or sits away from the system
  price gets an outline. Outlining all 208 doubled the weight of the map for no
  information.

### Less to read
- Every step is two or three short sentences. What was cut is folded into a
  `<details>` on the step that wanted it, so the depth is there for a reader who
  asks and absent for one who does not.

### Two things that were wrong rather than merely busy
- **The legend invented a price range when there was none.** The colour scale is
  floored at a dollar so the solve never divides by zero, and step 1 printed that
  floor as if it were real: a blue-to-red ramp from $5 to $7 across a state where
  every bus paid $5.87. It now says "one price everywhere" and goes flat.
- **The no-solution state said "no feasible dispatch".** That is the solver
  talking. It now says which of the two things happened, not enough generation or
  demand below what the fleet can turn down to, and what to change. The weather
  slider starts at 50% rather than 0%, because below that almost none of its
  travel had an answer.

## Carolina 1.0

A third explainer, `carolina/`, on locational marginal prices and congestion. It is a
different subject from the other two: `oahu/` and `town/` are about what breaks,
this one is about what things cost. No code is shared with either.

### What it is
- A seven-step lesson on why a megawatt costs a different amount in different places,
  run on **ACTIVSg500**, a synthetic 500-bus grid on real South Carolina coordinates:
  208 substations, 597 branches, 56 units with fuel types and cost curves, 7,751 MW of
  load. Published CC BY 4.0 and nobody's real network.
- **A DC optimal power flow solved in the browser**, as a linear program, every time a
  slider moves. Written from scratch in `engine.js`: a dense LU of the susceptance
  matrix, one PTDF row at a time by back-substitution, and a bounded-variable revised
  simplex. Line limits are added lazily, so a typical case takes one or two passes.
  About 29 ms with a fresh factorisation, 5.5 ms reusing one.
- Simplex rather than an interior-point method on purpose. The problem is degenerate,
  and an interior-point solver returns the centre of the optimal face, which is not a
  price anyone would be paid.

### Checked against MATPOWER
- `carolina/tests/opfref.js` compares the engine against MATPOWER 7.1 `rundcopf` on the
  same case and prints PASS or FAIL. Bus prices agree to 3e-5 $/MWh, branch flows to
  1e-4 MW, shadow prices to 3e-5, production cost to $0.37 in $70,793.
- It is deliberately in four parts, because a degenerate LP has more than one optimal
  dispatch and a naive comparison would fail on a tie that is not a disagreement. The
  network, the prices and the identities are checked exactly; the dispatch only in
  aggregate, with ties shown as ties.
- `carolina/tests/sweep.js` audits 32 cases across demand, weather, outages and line
  ratings for balance, unit bounds, no line over its rating, binding lines at exactly
  100%, and the congestion rent identity. 0 problems.

### A sign error the base case could not see
- The dual extraction applied the constraint's orientation twice, once when negating the
  simplex multiplier and again in the price formula, so the two cancelled. Every
  constraint binds in the positive direction at the base case, so it matched MATPOWER
  exactly and looked right. The moment anything was out of service or a line was
  widened, **congestion rent came out negative**, once at -$15,202/h.
- `S.mu` is now a magnitude, matching MATPOWER's convention, and the signed value is
  kept separately for the price formula. The rent identity is checked on every case in
  `sweep.js`, which is what would have caught it.

### Things the page had to get right to be usable
- **Canvas colours have to be resolved through a probe element.** Reading a custom
  property gives back its raw token, and a canvas cannot parse `light-dark(#a,#b)`:
  the assignment is silently ignored and each stroke keeps the colour before it. The
  whole map rendered in one hue until this was fixed.
- **The congested line is about 3 km long on a 250 km map**, and two steps ask the
  reader to find it and click it. It now carries a ring drawn at a fixed size in screen
  pixels, and those steps have a Show me the line button.
- `hit()` picks the nearest thing rather than substations before lines, which is what
  `oahu/` does. Both ends of the congested line are substations, so a site-first test
  put the one line that matters permanently out of reach.
- The side panel is flex rather than grid: as a grid, the scrolling lesson squeezed the
  bottom track and the money panel rendered outside its own box.

### Known gaps
- No unit commitment, so nothing is ever switched off and coal and gas never fall below
  their minimum output however cheap demand gets. Step 2 and the About box both say so.
- `S.cost` includes each unit's standing cost, so at low demand it is larger than
  everything demand pays. True of real markets, and the About box explains it, but it
  is the one number on the page that needs a paragraph.
- The cost curves are linearised at five points. That moves a price by at most $0.016
  against the original quadratics; three points would move it $0.26.
- `ARCHITECTURE.md` covers `oahu/` only and does not mention `carolina/`.

## 1.8

### Demand on the free-play step stops at 106%
- **The demand slider in step 9 ran to 125%, and the step's own suggestions sent the
  reader to 110%.** Nothing above 106% has an answer. The step 8 exercise, shifting up
  to 65 MW from Waipahu to Kalaeloa, saves the grid at 100% through 106% demand and at
  no demand above that: Kalaeloa has 47 MW of spare capacity at 106% and 43 at 107%,
  and by then the shift the corridor needs is larger than the plant can make. Measured
  at every whole per cent from 100 to 112.
- The slider now runs 80 to 106%, so every demand a reader can set is one where the
  thing the lesson just taught still works.
- The step's suggestions changed with it. "Find the demand at which the grid overloads
  with nothing out at all" was never reachable: max base loading is 0.80 at 100% and
  still 0.99 at 124%, so the grid does not overload with nothing out at any demand the
  slider ever offered. It is replaced with the N-1 count at 106%, which is 9 against 2
  at 100%.
- No model code changed. `acref.js`, both `cascade.js` scans and `terrain.js` give the
  same numbers as 1.7.

### A plain-English page on what the file types are
- **`docs/00-file-types.md`** explains `.html`, `.js` and `.sh` using this
  repository's own files, for a reader who has never programmed. The rest of `docs/`
  assumes a developer; this one does not. Linked from `README.md` and the `docs/`
  index, and summarised in the project report.
- Two leftovers from the December docs pass fixed in `docs/README.md`: a sentence
  that still read "via ORNL's a PowerWorld AUX export" after the source changed, and
  a scope note still claiming bus coordinates are a hand-written table. They have
  been the case's own latitudes and longitudes since 1.7.

## 1.7

### The case now comes from PowerWorld, not GridKit
- **`oahu/tools/prep_pw.py` reads a PowerWorld AUX export of the Hawaii case and writes
  the same `tools/case.json` that `prep.py` wrote from ORNL/GridKit.** Nothing downstream
  changed: `mkdata.py`, `data.js`, the engine and the tests are the same files. `prep.py`
  stays, as a cross-check. Export the AUX from PowerWorld with File > Save Case As; the
  free educational edition handles a case this size.
- The two sources agree **exactly** on every field: load, generation, reactive output,
  the shunt, bus voltages and angles, renewable capacity, bus names, branch endpoints,
  and r, x, b and rating on all 89 branches. Two things differ, and both are GridKit
  losing information it was never given.
- **Six generators are out of service in the case** and GridKit's device list carries no
  status, so `prep.py` counted their 681.8 MW as available headroom. Kalaeloa looked like
  it had 340 MW of spare capacity and has 75; the fleet looked like 870 MW and has 188.
  Dispatch is identical either way, so the power flow does not move, but every redispatch
  answer did. This is what forced the lesson change below.
- **Five buses are PV in the case and were being read as PQ**: Aloha, Ewa Beach, Kahuku,
  Waianae and Cogen. `prep.py` infers a PV bus from sitting at exactly 1.0 pu, and those
  five sit at their var limit instead. Feeding the true types lets the engine's own
  Q-limit loop find the limit, which costs 8 Newton iterations instead of 5 and lands in
  the same place.
- The AUX lists lines and transformers in two blocks with different field names, and in a
  different order from GridKit. `prep_pw.py` sorts to GridKit's order, because the lesson
  and the tests address branches by index and line 55 has to stay Pearl City–Waipahu #1.
  All 12 transformers are at nominal tap with no phase shift; the script raises rather
  than quietly mismodelling if that ever stops being true.
- Fuel type is **not in the case**. `FuelTypeCode` is "UN" on all 45 units and no fuel
  string appears anywhere in the `.pwb`, so SimAuto would return "UN" too. The six fuels
  stay hand-written in `mkdata.py`, now labelled as the editorial guess they are. What the
  case does settle is renewable against synchronous: the PSCAD model shipped alongside it
  puts REGCA/REECA/REPCA inverter models on exactly the nine units the pipeline calls
  renewable.

### Substations are where the case says they are
- **The 37 hand-estimated coordinates are gone**, replaced by the case's own substation
  latitude and longitude. The guesses were a median of 2.7 km out, a mean of 3.2, and
  9.0 km at Wahiawa, which is 27 terrain cells.
- Every bus of a substation shares one coordinate, so the transformer between two voltage
  levels would have had zero length and drawn as a dot. A substation's buses now sit on a
  450 m circle around its real centre, highest voltage first, and the centre itself is
  exactly where the case puts it.
- **Pearl Harbour had to be retraced.** The hand-drawn polygon in `mkterrain.py` reached
  about 1.2 km too far west and swallowed the real Ewa Beach substation, which the terrain
  test caught at once. The coordinate is data and the polygon is an approximation, so the
  polygon moved. Land is 15,444 cells now against 15,406, and all 31 substations are dry.

### Steps 6, 7 and 8 run at 102% demand, not 110%
- With the real headroom there is nothing to redispatch at 110%: Kalaeloa has 29 MW of
  room left once the extra demand is covered, and **no shift at any value saves the grid**.
  The lesson's central exercise simply stopped working.
- At 102% it works again, and better. One outage still cascades to 16 branches and 947 MW
  of 1,159 lost. Anything from about **15 MW up** stops it, against the old 70 to 105 MW
  window with a hole in the middle of it at 110 MW. The slider now stops at 65 MW, which is
  every megawatt Kalaeloa has spare, so the dial runs out for a reason a reader can see in
  the plant list. The automatic operator picks 40 MW and agrees with the reader, which at
  110% it no longer did: it shed load instead.
- The timing changed and the text says so. The three surviving circuits sit at 101%, not
  105%, and 1% over a limit takes **34 seconds** to overheat rather than 18. Step 7 now
  warns that nothing at all happens for the first half minute. The cascade's last event is
  at t = 84 s and step 7's `done()` fires at t = 90 s, so it is still about a minute and a
  half to watch.
- A grid cascading from one outage at 2% over its planning peak is a sharper lesson than
  one at 10% over, not a weaker one.

## 1.6

### Map
- **The loading legend now shows the colour it is labelling.** The coloured bar was
  pinned to 160px inside a box the title makes 236px wide, while the row of ticks
  under it stretched the full box and spread itself evenly. So the ticks drifted
  right of the colour they named: the 125% label ended up 58px past the end of the
  bar with nothing under it at all, and the red that means a line is well over its
  limit sat under the mark reading 100%. Reading the legend told you there was no
  colour for an overload. The bar is the width of the ticks now, and both the
  gradient's stops and the ticks are placed at their own share of the scale, which
  is not an even one: 60% of the limit is 48% of the way along, 85% is 68%, the
  limit itself is 80%. Checked against the colours the map actually draws, at every
  stop, to within one part in 255.
- The top of the scale reads **125+**, not 125. The colour stops changing at 125%,
  but a cascade takes branches to 230%, and a scale ending in a bare 125 says that
  nothing exists above it. The ticks dropped their % signs so the two at the crowded
  right-hand end would fit; the title carries the sign for all of them.

## 1.5

### Map
- **A figure on a name now means the place makes power, wherever it does.** Only
  the six dispatchable plants carried one, so Haleiwa sat on the map with 118 MW of
  wind and no figure at all while Cogen showed one for 13 MW: it read as arbitrary,
  because from the map there was no way to tell which rule was being applied. All
  ten generating sites have one now. The colour says which kind it is: the line
  colours for a plant, where warm means nothing left to give, and green for wind and
  solar, whose output is the weather's and not yours to turn up.

### Repository
- **`ARCHITECTURE.md`**, a full account of `oahu/` written for someone who has
  never programmed: the power system ideas it rests on, every file, where the grid
  and the island data came from, how the AC solve works, how the picture is drawn,
  the lesson and the page, what the tests prove, and the rules that are easy to
  break. The code's own comments say why a given line is the way it is, but there
  was nowhere that said what the whole thing is or how the pieces fit, so anyone new
  had to read 110 KB of JavaScript to find out. Its numbers are measured, not
  recalled, so they go stale if a change moves them.

## 1.4

### Doing things
- **The model just runs now.** Run/Pause, Step to next event and Speed are gone,
  and the bar under the map holds Undo and Reset step. Step to next event ran until
  the next event and stopped, which in a model where almost every second is
  uneventful mostly meant stopping the clock; Pause and Speed were two more controls
  to work out before any power systems could be learned. The clock runs in real
  time, the whole time.
- Step 7 now says how long its cascade takes, about a minute and a half, and that it
  goes quiet in the middle. With no speed control a reader needs to know the pause is
  the model thinking and not the page hanging.
- Undo no longer pauses the model, because nothing could start it again.

### Page
- The tour said the lesson was ten steps. It has been nine since the quiz went.

## 1.3

### Doing things
- **Put a line back in service.** There was no way to close a breaker again: a line
  you tripped stayed tripped until you pressed Undo or reset the step. A line that
  is out now carries the button, and right-clicking it on the map does the same, so
  the gesture works both ways. The line comes back **cold**, so closing it onto an
  overload that is still there just heats it up and trips it straight back out.
  A close is also an attempt at restoration: every bus the line can reach is offered
  its customers back, and the model decides whether the grid can actually hold them.
  After the step 7 cascade it usually cannot, and the log says so.

### Map
- **Point at a substation to see what it is**: voltage in per unit, demand, fuel and
  plant output against capacity, spare, wind and solar, reactive output against the
  machines' var limits, power factor, and how many branches land there. The name
  alone says where you are; this says what is there, without having to click. It is
  a strict subset of the Selected panel and reads the same numbers.
- **No name is on the map until it is asked for.** 1.2 still pinned the places each
  step's text mentioned, which left a handful standing over the island at all times.
  Every step that sends the reader somewhere already has a button that goes there,
  so the pins are gone and the map is clean.
- Copy that says to point at something now says to tap on a touch screen, through
  the same spans the gesture hints use. The hover card is off there entirely.
- The legend said "line loading, and plant output" when a plant's figure is only on
  screen while its name is.

### Known gaps
- **Live conductors are drawn across blacked-out ground with no depth cue.** After
  the step 7 cascade the whole east is dark and carries no power at all, while the
  west is lit and flowing; but the west's conductors project across the top of the
  east, so the picture reads as power flowing into dark houses. The model is right
  and was checked across the whole cascade: no site is ever drawn dark while its own
  branches carry power. It is the drawing that misleads.

## 1.2

### Map
- **A substation is named only when you point at it.** Thirty-one names buried the
  power lines, which are the thing being taught, and thinning them by screen room
  still left about a dozen standing over the island at the fitted view. The map now
  starts with no names but the handful a step's own text sends you to find. Point at
  a substation and it names itself, point at a line and both of its ends do, and
  whatever is selected keeps its name so the map and the side panel agree. A plant's
  output figure rides on its name, so it comes and goes with it. There is no hover on
  a touch screen; there a name comes from tapping.

### Lesson
- **Step 8 says what changing generation means.** It asked the reader to shift
  output from one plant to another, and nothing before it had said that a plant runs
  at a set point somebody picks, that the set points have to add up to demand at
  every instant because a grid stores nothing, or that this is why the slider has to
  move two plants at once. Without that the step was a dial with no meaning behind
  it. It now says all three, and names the move: redispatch. A line under the slider
  prints both plants and their total, so the second half of the move is not hidden.
- **The step 8 takeaway no longer ends on a term it does not explain.** It closed
  with "(security-constrained dispatch)" in brackets. It now says what control rooms
  actually do, which is work the redispatch out in advance and run that way all day,
  then names it, and says that it costs money: the cheapest set of plants to run is
  hardly ever the safe set.
- Step 1 pins the four places its own text names, now that names are not on the map
  by default, and says in a note how to see the rest.

## 1.1

### Page
- **A new reader is met by one card, not a tour.** It says what the page is, that
  it is nine steps and about fifteen minutes, and what they will actually do,
  with **Start the lesson** and **Show me the controls first**. Opening with six
  stops on how to tilt the island put mechanics before motivation, and left
  three calls to action on screen at once: the tour's Next, the step's task and
  the lesson's Next. The tour is unchanged and still a click away, from the card
  or from How to use.
- **Next is quiet until the step's task is done.** It was the darkest thing on
  screen while the task sat in a dashed outline beside it, so the loudest
  control advanced past the work. Now the task is loudest until it is finished,
  and then Next lights up.
- The tour's first stop no longer repeats what the welcome and step 1 both say;
  it is about reading the map.

## 1.0

What the page reports as its version, in the About box. The dated sections below
are how it got there. `VERSION` lives in `oahu/ui.js`; bump it with anything a
reader would notice, and add the entry here. This file is for whoever works on
the page; the page itself carries a version number and no change log.

### Page
- **The About box opens as one line and a version**, with the case notes, the
  omissions and the island each behind a summary. It had grown to a long scroll
  of everything anyone might want to know, which meant nobody read the first
  paragraph.
- **Took the change log back out of the page.** A reader of a lesson does not
  want the page's release notes; a version number is enough to say which build
  they are looking at. The log stays here, where whoever works on it will look.

### Doing things
- **Pinned both logs to the bottom of the side panel.** Step 7 tells you to follow
  the cascade in the event log, and at 1440x900 the log started 183 px below the
  bottom of the window, behind 545 px of panel scroll: it was never on screen
  while the thing it narrates was happening. The panel is now two parts, a
  scrolling one for the lesson and the line details and a pinned one, up to 52%
  tall, for the logs. It takes no room at all until there is something in it.
  Below 900px the panel sits under the map and the page scrolls as one, so there
  is nothing to pin against; a phone still cannot show the island and the log at
  the same time.
- **A record of what you did**, in the side panel above the event log. The event
  log is the model's: it is wiped whenever the sim is rebuilt, which a demand
  change does, and in the step 7 cascade your one trip is three lines among
  twenty-three. This keeps your own moves, numbered, newest first, until you
  leave the step. Trips, the shift and demand sliders, the operator switch, the
  N-1 runs and the step 8 replay buttons all land in it; the scheduled outage in
  step 8 does not, because you did not do it. Dragging a slider coalesces into
  one entry, and only with the newest, so a trip in between breaks the run in
  two. A move you undo is struck through rather than removed: that you tried it
  is part of the record. Clear empties it by hand.

### Lesson
- **Dropped the quiz.** All four correct answers were the second option, and in
  three of the four that option was also the longest. A reader who has sat a
  standardized test could score full marks without reading a question, so the
  step measured nothing. The lesson is nine steps now and ends on
  "Explore on your own". A saved position on the old step 10 lands there.
- **Dropped the per-line arithmetic from the side panel.** Every line you clicked
  printed its own |V|, angle, `V1 V2 sin0 / X` against actual, and R, X and R/X.
  Step 2 teaches that equation with a widget built for it; repeating the algebra
  on each selection was the densest thing in the panel and taught nobody
  anything. What a line carries, how close it is to its limit, how hot it is and
  where its flow would go if it tripped all stay.

### Known gaps
These came out of reading the lesson as an ECE undergraduate would. None is fixed.
- Per unit is never introduced, so `|V| 1.0000` and "within about 3% of 1.0" are
  1.0 of nothing, and `P = V1 V2 sin0 / X` yields megawatts from two voltages and
  a reactance without the base ever being named.
- Step 2 drops R with no comment. One clause would do it: on transmission lines
  X is several times R, so R sets the losses but barely moves the flow split.
- The panel's "78 MW and 5 MVAr, so 78 MVA in all" does not add up unless you
  already know it is the magnitude of P + jQ, which the page never writes.
- The lesson's only failure mode is thermal, but step 7's event log sheds load
  for falling voltage and can collapse an island. That arrives unannounced.
- 31 substations against a 37-bus case: a substation can hold several buses at
  different voltages, and nothing says so.

## 2026-12-18

### Model
- **Replaced the DC power flow with a full AC solve** (Newton-Raphson, polar) on
  the Texas A&M Hawaii 37-bus case via ORNL/GridKit. Buses are PQ, PV or slack,
  PV buses hold voltage until their vars run out, and each island picks its own
  slack to carry its losses. The solve lands on the case's own solved state:
  |V| within 5e-5 pu, branch P within 0.06 MW, losses 18.38 MW against 18.39.
  Branch loading is apparent power against the case's MVA rating, not real power.
  A failure to converge is voltage collapse, not a bug: the island sheds 8% and
  retries up to six times, then goes dark.

### Map
- **Put the grid on the real island.** A 221 x 145 height grid of Oahu, about
  330 m a cell, one byte each, base64 in the page: 43 KB of the build. Built from
  AWS Terrain Tiles by `tools/mkterrain.py`. Pearl Harbour is carved in by hand,
  because the tiles flatten sheltered water to a few metres above sea level and
  no threshold can separate it from the plain around it.
- **Made the island read as terrain.** Three separate defects: at true scale the
  island is 50 wide to 1 tall and reads as a pancake, so relief is exaggerated
  2.4 times as on any relief model; lighting a 330 m DEM cell by cell put speckle
  over every slope, so the shading normals are blurred while the mesh is not; and
  a plain mean planed the crests off, so each cell now leans part way toward its
  tallest pixel and Kaala is 23 m short instead of 45.
- **Put the towers back under their own wires.** `iso()` adds the ground under
  whatever is being drawn, and the tower closure was handing it heights that
  already included the ground, so it counted twice and every tower on high land
  floated a hillside above its conductor, shadow left behind on the ridge. Their
  feet also now go on the ground rather than on the span's clearance height,
  which had 23 of 103 towers hanging over gullies.
- **Stopped tripped lines from looking like they carry power.** The canvas keeps
  `lineDashOffset` between strokes, so a dead branch inherited the offset of
  whichever live branch was drawn before it and appeared to crawl.
- **Put each plant's output on the map**, as a share of its limit, riding on the
  end of its own name label in the colors the lines use. A separate floating tag
  was tried first and was wrong twice over: label thinning left percentages
  belonging to nothing, and forcing six through produced overlaps.
- **Made rotating the map work without a modifier key**, and showed the pan and
  rotate gestures where they are needed.

### Doing things
- **Undo the last thing you did**, and Ctrl+Z. It keeps whole snapshots of the
  sim, not a list of things to put back, because a trip starts a cascade: one
  press after the step 7 cascade returns all 16 branches, the 23 events and the
  load that was shed.
- **Right-click a line to trip it**, the same call the panel's button makes. It
  fires only if the pointer moved 4 px or less, which keeps it clear of
  right-drag-to-rotate.
- **Show how much room each plant has left**, as a table of the six dispatchable
  plants against their limits. Headroom is measured against the dispatch set
  point, not total output, or a plant with wind on the same bus reads over its
  limit.
- **Say when the line trips.**

### Page
- **Added a tour of the controls**: six stops on how to drive the page, as
  distinct from the lesson, which is about power systems. It opens once.
- **Quietened the page around the map, then the map itself.** Twelve buttons
  stood on the island at full contrast while the power lines, the actual subject,
  were the faintest thing on screen. The controls are translucent until hover or
  focus, orange now means only that the model is stopped, two spin buttons are
  gone, and site labels thin by screen-space halo and importance so crowded names
  drop and zooming brings them back.
- **Stopped the divider widget reading P as part of X.** "X = 1.50 MW" was the
  reactance ratio and the power run together.

## 2026-12-17

- First version: the Oahu cascade lesson and the fictional town explainer, two
  browser-only explainers with no package.json, no bundler and no dependencies,
  each building into one self-contained `index.html`.
