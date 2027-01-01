# Changelog

What has changed in GridTown, newest first. Dates are the day the work landed.
Each entry says what changed and, where it is not obvious, why.

## Oahu 2.4.0

South Carolina draws its power stations. `plant()` was a chain of tests on
Oahu substation names, so on a map of 208 South Carolina substations exactly
one generating site rendered, the single solar farm, through the generic
renewable branch. 3,555 MW of hydro at eleven sites, 2,696 MW of nuclear at
two, 1,286 MW of coal at six and 1,216 MW of gas at two stood on the map as
bare yards, and step 1 told the reader to look at a long row of hydro plants
through the upstate that was not drawn.

`plantGeneric()` builds a station from its fuel and its capacity: a
containment dome and a steaming cooling tower for nuclear, a dam wall with
its reservoir held at the crest for hydro, a hall with two tall stacks and a
coal pile for coal, a hall with three shorter stacks for gas. Size goes as
the square root of plant capacity, so 1,491 MW at Seneca 3 reads as larger
than 110 MW at Chappells 1.

Oahu is untouched, by construction and not by care. The fallback is reached
only when no name matched and the site has dispatchable capacity, and all six
Oahu sites with `pmax` above zero are named. Its four renewable sites carry
`renCap` with `pmax` at zero, so they cannot reach it either.

A station is one entry in `OBJ`, not one per part. Below `PROPMIN` the draw
loop magnifies each object about its own feet, so a station assembled from
four `add()` calls would have each part grow while the gaps between them
stayed put, and at the 3.4x South Carolina needs the parts would pile into
one another. Inside one closure every offset is under the same transform.

For the same reason the props carry Oahu's own world dimensions rather than
larger ones. Sized as though the closure were not already magnified, the dams
read as runways across the upstate.

Known gap: `solarBlock()` still uses one `add()` per row, so South Carolina's
one solar farm shows three overlapping slabs. Merging the rows into a single
object fixes it and moves Oahu's depth sort, so it is left alone.

Also in this version: `docs/10-extension-log.md`, a record of extension
directions tried and the measurements behind each verdict, starting with a
sensitivity map that was built, measured and dropped. A `sel` setter on the
`DEBUG` hook, because `sel` was getter-only and no browser test could pick
one circuit out of a group of parallel ones that overlap on screen.

## Oahu 2.3.2

`open.html` says why the ground is flat when it is. A copy of the page served
from anywhere other than disk may sit in a sandboxed frame, and such a frame
blocks a fetch to another host before the request leaves, silently. That
throws the same `TypeError` as having no network, so 2.3.1 reported "failed
to fetch" to a reader whose network was fine.

`groundBlame()` separates the cases: offline, a tile server that answered, a
case too large to cover, and a page that is hosted and therefore not allowed
to ask. The picker also says it up front, before the reader waits on a fetch
that cannot start, when the page was not opened from disk.

This is a limit of where the page is served, not of the page. A published
artifact of it will always draw flat ground, because no sandbox capability
grants outbound HTTP. The copy in the repository, opened from disk, fetches
ground as before: Oahu still comes back at z11 and 25 tiles with a 1,211 m
peak.

## Oahu 2.3.1

`open.html` stands on real ground. A case opened there was drawn on a flat
slab, on the reasoning that fetching elevation would make the page need a
network. That reasoning held for `index.html` and `index-sc.html`, whose
height maps are built before the page is, and it was wrong here: this page
already asks the reader for a file, and the ground is most of what makes the
map a place.

`terrainload.js` is `tools/mkterrain.py` in the browser. The same AWS Terrain
Tiles, the same terrarium encoding, the same cell averaging and ridge lean,
but `createImageBitmap` and a canvas decode the PNGs where the Python needs
`zlib`. It runs once, when the reader picks a case, and leaves the height map
in `sessionStorage` beside it, because `TG` in `ui.js` decodes `TERRAIN` at
load and a later swap would not reach it.

The zoom is chosen per case: the finest whose tile count is still inside 48,
which is z11 and 25 tiles for Oahu and z8 and 16 for ACTIVSg500. Against the
two committed height maps, built by hand from the same source, Oahu comes out
201 x 139 at 328 m a cell where the file has 221 x 145 at 327 m, and the
vertical exaggeration, derived from the span, lands on 6.01 for South
Carolina where the file asks for 6.

Turning it off at the picker, or having the tiles blocked, gives the flat slab
as before. Both were tested and both say on the page which ground is under the
network. `index.html` and `index-sc.html` still fetch nothing at all.

Two things the tiles cannot give. Sheltered water reads as low land, so a
harbour comes out filled in, which is why `mkterrain.py` carves Pearl Harbour
by hand; the About box says so. And the ground is scenery either way: no line
is any longer for the hills between its ends.

## Oahu 2.3.0

A third page, `open.html`, which reads a PowerWorld case the reader supplies
and runs the same model and the same map on it.

`index.html` and `index-sc.html` carry a case written ahead of time by the
Python tools in `tools/`. This one has no case of its own. It takes a
PowerWorld auxiliary file through a file picker, parses it in the page with
the new `caseload.js`, and reloads with that case in place. Nothing is
uploaded and the page still works with the network off.

`caseload.js` is the browser side of `tools/prep_pw.py` and `tools/mkdata.py`
together. It reads both dialects PowerWorld writes, the newer
`Bus (Number, Name)` form and the older `DATA (Bus, [Number, Name])` one,
which name nearly every field differently and split lines and transformers
into separate blocks. `tests/caseload.js` reads the Hawaii export and compares
what comes out against the committed `data.js`: every branch agrees exactly on
its endpoints and on r, x and b, the bus quantities agree exactly, and the
coordinates agree to 16 m once the two origins are lined up. The engine then
solves it to 0.9749-1.0034 pu and 18.39 MW of losses, which is what
`acref.js` reports.

It also reads the ACTIVSg500 auxiliary file, 500 buses at 208 substations over
599 branches, and solves it to that case's own 1.0162-1.0710 pu. That case
turned out to carry 1,334 MVAr of reactive load against 830 MVAr of
capacitors; leaving it out drove the solve to 1.42 pu. The engine already had
the field, as `BUSES[i].qld`, because Hawaii has none and it reads 0 there.
Worth knowing: the published `.aux` and the published `.m` of ACTIVSg500 are
different operating points, 5,002 MW against 7,751 MW.

There is no lesson on this page, because the numbers a lesson quotes have to
be measured on its case first. Three steps of free play instead, and a panel
saying what the file did not state: units with no fuel type, branches with no
rating, off-nominal taps the engine does not model, and a guessed slack. Each
of those is a way the picture can mislead, so it is on the page.

The ground is flat. The two built-in locations stand on real elevation data
fetched tile by tile before the page is built, and fetching it at run time
would make the page need a network.

`engine.js`, `ui.js`, `head.html` and `body.html` are the same bytes all three
pages use. No part of either lesson page changed, and every calibration is
where it was.

## Oahu 2.2.1

A branch carrying nothing is drawn grey and solid, not with the moving dashes.

The dashes are the one thing on this map that says power is moving, and a branch
into a town whose load has been shed away carries about zero. Those branches were
still drawn flowing, so after South Carolina's cascade a blacked-out town sat at
the end of a bright teal feeder, and the blackout did not read as one however
dark the town itself was. 140 of the live branches are under 1% of their rating
after that cascade, and all of them claimed to be delivering.

Solid grey is what a de-energized branch already means, and this is the same
state reached from the other side. A healthy grid shows few: 41 of South
Carolina's 597 and 2 of Oahu's 89, and those do carry nothing.

## Oahu 2.2.0

Load shedding now drops whole feeders, so towns go dark.

How much to shed and where to shed it are two questions, and the continuation
added in 2.1.0 answers only the first. It finds what an island can carry by
scaling every load in it alike, because a flat shape is what makes the walk easy
to follow. That shape was then reported as the answer to the second question,
which says something no grid does: that every town dropped the same fraction of
its customers and not one of them went off.

On Oahu it never showed, because its cascade kills islands and those go dark
whatever the shedding does. On South Carolina it made the map unreadable. All 187
towns sat at 56%, every one of the 593 live branches was under 60% of its rating,
and the picture was a network in perfect health feeding half-dark towns
everywhere. Three rounds of work on the drawing could not fix it, because the
drawing was faithful.

A feeder trips as a unit. The same shortfall is now taken as whole buses, weakest
first by the voltage the failing iterate left them at, down the list until it is
met. The load is walked from the flat shape to the blocky one in eight steps, each
warm starting the next, since moving thousands of megawatts between buses in one
jump is further than Newton will go.

One thing had to be added to make that possible. The bisection closes on the very
edge of what the island can carry, and from an edge nothing can move: after South
Carolina's big shed the walk could not take even its first step. So a little more
is shed than the edge demands, trying four sizes of margin and keeping the
smallest that lets the shape get all the way across, which costs a shed with room
to move nothing at all. The overshoot is also what really happens, since a feeder
is not divisible.

What moved. South Carolina's step 7 now serves 42.1% instead of 56.3%, and **89
of its 187 towns go dark while 97 keep full power**, against none and none
before. Oahu's step 7 is 12 branches out and 56.6% served, against 16 and 18.8%:
shedding at the weak buses unloads the corridor that was overheating, which flat
shedding could not do, so four lines that used to go now survive. Its cascade is
over 48 seconds in rather than 72, and the 15 second pause in the middle is gone,
so step 7's text no longer promises one.

What did not move: both cure thresholds (Oahu 15 MW, South Carolina 205 MW), both
N-1 counts, Oahu's max base loading, the free-play demand window, and `acref`,
which still lands on the case's own state in 8 iterations at 18.38 MW of losses.
The free-play window lost its upper edge, though: under flat shedding too large a
shift overloaded the other side, and it no longer does.

Anything quoting Oahu's step 7 needs the new figures. The write-ups in `paper/`
still say 16 branches and 947 MW.

## Oahu 2.1.6

The dark circle under a town is back to meaning one thing, and now covers both
ways a town can get there. 2.1.5 tied it to buses flagged dead, which is how
Oahu's islands go out but not the only way the lights can fail: a town the
shedding has taken to nothing is offline too, whatever its buses are flagged.

It now reads `offline(s)`, which stays at zero while a town is getting most of
its power and comes in only over the last stretch, reaching full when the town
has nothing. So any town that goes out is circled, by either route, and a town
on reduced supply is not.

Oahu's 20 offline towns are unchanged. South Carolina shows no circles, because
under the present shedding its worst-off town still has 56% of its power and
nothing there goes out at all.

## Oahu 2.1.5

The dark patch under a substation now means cut off, and nothing else.

It was drawn from the share of a site's load that was not being served, which
runs two different things together: a bus with no power at all, and a bus that
has power and is being asked to get by on less of it. On Oahu those coincide,
because its cascade kills islands, so the fault never showed. On South Carolina
nothing is ever cut off and all 187 towns shed the same fraction, so every town
on the map wore a patch announcing that its lights were out.

That was the contradiction: live conductors, carrying power, running into towns
the map had marked as disconnected. Softening the patch in 2.1.3 made it quieter
without making it true.

It now reads the share of a site's load sitting on a dead bus. South Carolina's
shed towns wear nothing, because nothing there is disconnected, and the partial
shed is carried by the houses, which is exact and proportional. Oahu's 20
blacked-out towns are unchanged, at full strength.

## Oahu 2.1.4

An open branch is now drawn open. It was a static grey dash, which was meant to
read as out of service against the moving dashes of a live line, and it did not:
every branch on this map dashes, transformers included since 2.1.2, so colour and
motion were all that separated a line from no line. In a still picture there was
nothing at all, and at a glance in a moving one the four branches South Carolina's
cascade opens read as ordinary grey circuits lying across the middle of the map.

The conductor now stops short of the middle, leaves a gap, and carries a bar
across each cut end, which is how a one-line diagram draws a switch that is not
closed. The gap and the bars are sized in screen pixels, so they are the same at
any zoom, and a branch too short to take a gap keeps the plain dash.

The hit test is unchanged: it reads the whole polyline rather than the two drawn
halves, so an open branch is as easy to point at, and to right-click back into
service, as it was.

## Oahu 2.1.3

The map said two things at once after the South Carolina cascade: a network
carrying power into towns that all looked dark. Both halves were drawn wrong.

A house with no power was grey in its walls and its one window, but its roof kept
the same warm colour it always had. Seen from above the roof is most of a house,
so a town at 56% served looked exactly like one at 100%, and nothing on the map
showed which customers had actually lost supply. The roof now goes grey with the
rest.

The dark patch under a site faded in linearly with the share that was off. On Oahu
that is right, because its cascade kills islands and a town is either lit or dark.
On South Carolina every one of the 187 towns sheds the same fraction, so every one
of them got the same patch and the whole state was evenly washed over: the loudest
mark on the map announced a blackout in 187 places at once, and it drowned the
houses underneath it. It now goes as the square of the share, so a lightly shed
town is almost clear while a dead one is as black as it ever was. Oahu's 20 dark
towns are unchanged.

What the map now shows after that cascade is a grid delivering to 56% of
customers, with about half the houses in every town grey. That is what the model
says, and it was the picture that was missing, not the number.

The model is untouched: Oahu is still 16 branches out and 18.8% served, South
Carolina still 4 out and 56.3%.

## Oahu 2.1.2

A transformer is no longer drawn as a transmission line. It never was one: every
transformer in both cases joins two buses of the same substation, so it crosses no
ground at all. What put it on the map as a span was the data tools, which ring a
substation's buses around its centre so that two voltage levels do not draw as one
dot. On Oahu that ring is 0.45 km and invisible. On South Carolina it is 2.0 km, so
York 2's four step-up transformers were strung across two kilometres of countryside
as a four-circuit corridor, and 302 of the state's 597 branches were drawn the same
way.

The ring is now taken back out in `ui.js`. A substation is one point, every bus of
it is drawn there, and every line lands on the yard. A transformer gets a slot
across that yard and is drawn as what it is: a box on the pad, in the colour of its
own loading, so the two hot units at York 2 read orange beside the two cool ones.
A short bar at the same place keeps it selectable, which step 3 needs, because the
busiest branch in South Carolina is one of those transformers.

Two things went with it. The pads drawn under every bus in 2.0.1 are gone, since
there is one yard again: they existed only so the far end of a 2 km transformer had
gravel under it. And `loadHex()` now sits beside `loadColor()`, because `box()`
shades its faces by parsing a hex and an `rgb()` string made every transformer
black.

Nothing in the model moved. This is the renderer only.

## Oahu 2.1.1

### Transformers were drawn as if they carried nothing

A branch drawn solid means de-energized on this map. Transformers were drawn
solid as well, so the two could not be told apart. It went unnoticed while a
transformer was 12 of Oahu's 89 branches and nothing drew the eye to one, but
on South Carolina 302 of the 597 branches are transformers, and half the map
was drawn as carrying no power. Among them are the four York 2 step-ups that
step 3 sends the reader to find, at 603 MW each and the busiest branches in
the case.

They now carry moving dashes like everything else, on a shorter pitch because
they are shorter spans. Length was never the reason: a transformer is 0.90 km
on a 51 km island and 3.87 km on a 249 km state, about the same share of each.

## Oahu 2.1.0

The model answers a failed solve by walking to the answer. That is a change to
what the cascades do, and both of them moved.

### Shedding until something converges, replaced by a continuation

A solve that failed had not shown there was no answer. Newton finds only an
answer it can walk to from where it started, and after a cascade it starts from
the state before the cascade, which can be far away. The engine treated every
failure as a collapse and cut a tenth of the island at a time until something
converged, which cannot tell "no solution exists" from "Newton did not land on
one".

On South Carolina it answered the wrong question. Losing four branches left an
island holding 7,471 MW of plant against 7,449 MW of demand, and it shed
3,500 MW of that for want of a starting point: shedding it from 7,417 MW to
4,332 MW moved the worst voltage from 0.609 to 0.699, which was the model
saying the shedding was not addressing the problem.

`network()` now solves the island at 40% of its load, where the answer is easy
to reach, and uses that answer as the start for 60%, 75%, 87%, 95% and 100%. If
the walk reaches full load there was a solution all along and nothing is shed.
If it stalls, five bisections close on the edge, and that edge is how much load
the island can carry. It costs about six solves, against up to sixteen before.

What is left is a real collapse, in the place a reader would expect it. Two
branches out at 98% demand now sheds 9%, not 44%, because Rock Hill 1 sits at
0.678 pu, Rock Hill 3 at 0.696 and Rock Hill 2 at 0.713 with 17 of the 55
machines already at their var limits. Rock Hill is a city of 160 MW that has
just lost two of its 138 kV feeds. The last two trips cut York 2 off entirely,
taking 1,205 MW of nuclear and its var support out of the corridor.

### Both cascades moved

South Carolina's step 7 now loses 3,319 MW of 7,596 (56.3% served) over four
branches, against 3,706 MW and 48.8%. Its cure is unchanged at 205 MW, and the
sweep is monotonic where it used to have holes: nothing below 100 MW, one line
out and about 89% served from 150 to 200 MW, everything held from 205 MW up.

Oahu's step 7 went the other way, from 13 branches and 46.4% served back to
**16 branches and 942 MW of 1,159 (18.8%)**. Over-shedding had been quietly
saving branches: load cut from a bus is load not flowing through the next line.
With honest shedding the overloads stay and the lines trip. That is the number
the dense solver gave before any of this work and the number the write-ups in
`paper/` quote, so the agreement is a check on the whole chain. The cure is
15 MW again, exactly as it was.

Oahu's free-play window moved with it and now has an upper edge: 0 to 65 MW at
100% demand, 15 to 65 at 102%, 25 to 60 at 103%, 35 to 55 at 104%, exactly
50 MW at 105%, and nothing saves it from 106% up. The dial stops at 105%.

### Every bus has gear on it

2.0.1 put a pad under every bus so that no conductor ended in mid-air, but the
transformers and the status dot were still drawn once per substation, at the
hub. So a generator's step-up transformers ran 2 km out to a bare grey square.
Every bus now carries gear, at 62% size away from the hub, and the status dot
stays on the hub because it belongs to the site.

## Oahu 2.0.1

Three things the South Carolina page showed that Oahu never could.

### Conductors hung in mid-air at a substation

Both data tools ring a substation's buses around its centre so that two voltage
levels do not draw as one dot, 0.45 km apart on Oahu and 2.0 km on South
Carolina. The yard was drawn at the **mean** of those buses, and the mean of a
ring is its centre, where no bus is. At York 2 that put the 138 kV bus, where
six branches land, 2 km from the only pad on the map, so the conductors
converged on open grass with nothing under them.

A site now stands on its highest-voltage bus, which is where the transmission
lands, and `ground()` draws a pad under every bus of the site rather than one
per site, so a transformer from a generator bus has ground at both ends. Oahu's
rings are four pixels wide and nothing there moves visibly.

### Half the state lost power and the map looked normal

Oahu's cascade kills islands: 14 buses go dead, 14 towns go grey, and the
picture is unmistakable. South Carolina's sheds a fraction of every load
instead and leaves no bus dead at all, so neither of the two things that say
"the lights are off" ever fired. An unlit house differed from a lit one by one
three-pixel window, and the dark patch under a site was drawn only when every
bus at it was dead. A house with no power is now grey, and the patch fades in
with the share of the site that is off.

### The power flow could run away to negative voltage

The Newton update was taken whole. On a stressed case that sends |V| through
zero and negative, which is meaningless in polar form, and the iterate after it
is further out still: the South Carolina cascade reached -4.54 pu. `network()`
reads the first failing iterate to find which buses are collapsing, so a
runaway iterate was diagnosing nonsense.

The step is now scaled so the worst unknown moves at most 0.6 rad of angle or
20% of a voltage. The whole step is scaled and never clipped per unknown,
because clipping turns Newton's direction into a different one and it stops
converging. Near the answer the scale is 1, so a healthy solve is untouched:
Oahu still converges in 8 iterations to the same voltages, branch flows and
18.38 MW of losses, and the 500-bus N-1 sweep is 4.0 s.

## Oahu 2.0.0

South Carolina is a second explainer, not a renderer check. `oahu/index-sc.html`
carries its own nine-step cascade lesson on the 500-bus ACTIVSg500 case, built
from the same `engine.js` and `ui.js` as `index.html`, byte for byte. Oahu is
unchanged: same nine steps, same numbers, same cascade.

### A second lesson, on a real case

Steps 1 to 5 run at 95% of the case's own peak and steps 6 to 8 at 98%. At 100%
the published solved state already leaves a Rock Hill circuit at 101.1%, which
trips in the first second, so 95% is where nothing is near a limit.

The shape of the lesson is Oahu's, and the content is the case's. Power splits
like current at Mauldin to Simpsonville 2, two identical 320.3 MVA circuits at
158.0 MW each; tripping one takes the other to 278.7 MW, and about 37 MW goes
the long way round rather than to the twin, which is the first time a reader
sees that a parallel pair is not the whole story. Hodges to Ware Shoals is the
unequal pair, 126.9 MW against 66.6 MW on the same two substations.

N-1 at 95% leaves 16 of 597 outages with a branch over its rating, so this case
is not N-1 secure and the step says so. 254 outages cut customers off, nearly
all of them transformers feeding one town, which is a different thing from a
cascade and the step distinguishes them.

Step 7 trips Rock Hill 3 to York 2. Rock Hill 1 to Fort Mill 1 goes from 58% to
121.5% and overheats ten seconds later, York 2 to Catawba follows at 18.6 s, and
York 2 to Clover at 19.4 s splits the grid in two: four branches out and 3,706 MW
of 7,596 lost. Oahu's cascade is 1% over a limit and takes 34 s to start; this
one is 21% over and takes 10. Watching both is the point of having two.

Step 8's cure is 205 MW or more moved from York 2 to Gaston 1, and it works up
to Gaston 1's full 539 MW of spare capacity. Below 205 MW it does not help and a
few settings make it worse, which the step's text says outright: on 597 branches
a redispatch that unloads one line can load another. The step also says what the
reader has just done, which Oahu's cannot: York 2 is nuclear and Gaston 1 burns
gas, so holding the grid up meant backing down the cheapest machine in the state.

### Everything about a place now lives in the lesson

`ui.js` had Oahu in it in five places: two bus indices, a line-name prefix, a
pair of plant names in a readout, and `LL`, which turned a step's `[lon, lat]`
into world coordinates using Oahu's own origin and kilometres per degree. A
lesson now supplies a `LESSON` object instead, and a step's `view` is a
substation name or a list of them.

A plant is named by its substation rather than a bus, because South Carolina's
York 2 is two 603 MW units and Oahu's Waipahu is one. `setShift` spreads the
shift over a site's machines by what they have to give or to take, and sets it
outright against the dispatch the sim was built with, so dragging cannot drift.

`localStorage` keys are namespaced per lesson. Both pages are served from the
same origin, so one key had the South Carolina page overwriting how far a reader
had got on Oahu.

### The slider no longer springs back when the task is done

`renderLesson()` runs again the moment a step's task completes and rebuilds the
body from its own HTML, which reset the redispatch slider to zero while the
shift holding the grid up stayed in place. `wire()` now restores it from
`S.shift`, the way it already restored the demand dial from `st.load`. This was
wrong on Oahu too.

### The About box is about the place

`body.html` ended with the welcome card and the About dialog, and both were
written about Oahu: the island, the Koolau, the 37-bus case, the capacitor at
Palm. They are now `about.html` and `about-sc.html`, one per location, and the
page shell is shared. The two differ on more than names. The Hawaii case has no
reactive load at all, which its About box has always had to explain; ACTIVSg500
carries 2,067 MVAr of it across 198 buses, so that caveat is gone and a new one
takes its place, that the model stops at the state line and so treats South
Carolina as an island when the real thing is wired to its neighbours.

### Where the files are

`data-sc.js`, `terrain-sc.js` and `build-sc.sh` moved out of `oahu/tests/` and
up into `oahu/`, and the page they build is `oahu/index-sc.html`. They were in
`tests/` while the page was a check on the renderer. `tests/portable.js` stays
where it is and still checks the solve against that case's own solved state.

## Oahu 1.9.0

Groundwork for a second cascade lesson on South Carolina. Nothing about the
Oahu page's controls or text changes except one sentence of step 7, but the
engine underneath it is substantially different, and one calibration number
moved.

### The power flow is sparse, and 79 times faster at 500 buses

The Jacobian is as sparse as the network: a bus's mismatch depends on its own
voltage and angle and on those of the buses it is wired to. Dense elimination
threw that away and cost m^3/3 an iteration. `mdOrder()` now orders the buses
by least degree (Tinney scheme 2) and returns the filled graph, which is the
symbolic factorization; `luFactor()` and `luSolve()` work over that fixed
pattern with the pivots taken down the diagonal. The dense solver is still
there and is the fallback for a pivot that collapses, which has not been seen
on either case.

| | before | after |
|---|---|---|
| Hawaii, one solve | 14 ms | 3 ms |
| South Carolina, one solve | 2,055 ms | 26 ms |
| South Carolina, full N-1 sweep | 8.2 min | 7.3 s |

Hawaii's answers are identical to every digit the tests print: 8 iterations,
|V| within 5.3e-5, losses 18.38 MW. The two solvers were run against each
other on the hardest post-contingency state and agreed, so the sparse path is
faithful and not merely fast.

### A corner of the state no longer blacks out the state

A single outage on South Carolina used to take all 7,751 MW dark. Three things
were wrong, and all three were invisible at 37 buses.

**The shedding never rebalanced generation.** The retry loop shed load and
re-scheduled the injections, but left the island's machines dispatched for the
load it used to have. At 500 buses that put thousands of megawatts on the
slack machine, so each retry diverged harder than the last. The balance is now
a closure and runs after every stage. This one bug was most of it.

**The shedding was uniform.** Under-voltage relays are local: each sits at a
substation and watches its own voltage. The pocket is now read off the first
failing iterate, because Newton-Raphson runs away toward zero at the weak buses
first, and the first four stages shed 25% there. Only if that fails does the
shedding widen to the whole island.

**A failed solve killed the whole island.** Now the pocket separates and goes
dark and `network()` calls itself to rebalance and solve what is left. The
island goes dark only when there is no pocket to separate.

South Carolina's single contingencies now lose 10% to 50% of demand, which is
what a stressed grid does. Losing Rock Hill 3 to York 2 at 98% demand trips
four branches and leaves 51.2% of customers on; with the operator switched on
it trips one and leaves everybody on.

### The operator's search is bounded

Each candidate it weighs costs a power flow. Its load-shedding fallback tried
every bus against every machine, which is 500 x 12 x 3 power flows on South
Carolina, or forty seconds. It now asks the 12 machines with the most room to
move, and for shedding the 10 largest loads against the 4 largest producers.
A 120 s simulation with the operator on went from 43.6 s to 2.1 s. Hawaii has
six machines, is below every cap, and picks the same 40 MW shift it always did.

### What moved on Oahu

Local shedding saves load that uniform shedding threw away, so step 7's cascade
is **13 branches out and 46.4% of customers still on**, against 16 and 18.3%
before. It is still the same cascade from the same trip, and the cure is still
the same 40 MW. It is quicker: first trip at t = 36.3 s, last event at 54.2 s,
with an 8.7 s pause, where it used to run to 84.1 s. Step 7's text said "about
a minute and a half" and now says "inside a minute".

**The write-ups in `paper/` quote the old figures**, where they say the cascade
reaches 16 of 89 branches and sheds 947 of 1,159 MW. Neither has been changed.

### The lesson is a part of its own

`oahu/lesson.js` holds `STEPS`, and `build.sh` concatenates it between
`engine.js` and `ui.js`. Nothing else moved. It is there so a second location
can bring its own lesson without a second copy of the renderer.

## Oahu 1.8.2

### Props are sized in pixels, not in kilometres

`ui.js` draws everything that stands on the ground in world units and lets the
canvas transform scale it by `cam.z`, which is how a substation that fills the
canvas on a 51 km island became a speck on a 249 km state. `carolina/ui.js`
had already met this and answered it with `propUnit()`. The same rule is now
in `oahu/ui.js` as `PROPMIN`: below that zoom a prop stops shrinking with the
map, and the extra magnification goes on as a transform about the object's own
feet, so one factor covers the world coordinates, the ellipse radii and the
pixel literals alike. Shadows and substation pads take the same factor.

`PROPMIN` is 0.4 and Oahu fits between 0.40 and 0.69 depending on the window,
so the island is **pixel-identical at every size it is drawn at**, and the four
Oahu figures in the paper did not move. South Carolina fits at 0.12 and its
props are drawn 3.4 times larger than they otherwise would be, which is what
makes Fig. 5 a picture of a grid instead of a green sheet.

Line towers are the one thing excluded. The conductor is strung to the height
`tw` records and is drawn outside the object list, so a magnified tower would
stand clear of its own wire. They keep true scale and `add()` takes an `ns`
flag to say so.

Still unfixed: the tree loop stops at `OBJ.length < 900`, and 208 substations
fill that before it runs, so South Carolina gets no trees at all.

### The map runs on a second location too

`oahu/tools/mkterrain_sc.py` writes `oahu/tests/terrain-sc.js`, a height map of
South Carolina laid out in the isometric renderer's own world space, from the
same zoom-9 tiles `carolina/` already caches. `sh oahu/tests/build-sc.sh` then
assembles `oahu/tests/index-sc.html` from that plus `data-sc.js`, `engine.js`
and `ui.js`. It is Fig. 5 of the paper, not a second explainer: the nine-step
lesson is written about Oahu, so the page is built with the lesson panel
suppressed.

**The renderer needed one change, and it is data.** `EXAG` now reads
`TERRAIN.exag` and falls back to 2.4, which is what Oahu's file has always
implied. South Carolina asks for 6: the Piedmont rises about 1,000 m over
300 km, and at 2.4 that is a flat green sheet. Everything downstream of `EXAG`
(`W2M`, `onHill`'s slope threshold, `gz`) follows by itself.

Nothing else was touched. Substations land at the case's own coordinates, the
597 branches are strung between towers the way Oahu's 89 are, and the plants,
housing and turbines are built from the case's own quantities.

**The case does not sit still.** ACTIVSg500's published solved state leaves
Rock Hill 3 to Rock Hill 2 at 101.1%, and `newSim` starts every branch at its
thermal equilibrium, so that circuit trips on the first step. York 2 to
Catawba follows at t = 20 s, and the under-voltage shedding then fails to find
a solution and the whole 7,751 MW goes dark. Shedding a flat 8% of every bus
and retrying six times was set against a 37-bus island; at 500 buses it is too
blunt a step. Worth fixing before anything is taught on this footprint.

### The engine runs on a second location

A co-author's review of the paper asked whether the tool can do locations
other than Oahu. Nothing in `engine.js` names a place, but nothing had tested
that, so the 500-bus Texas A&M ACTIVSg500 case on the footprint of South
Carolina was put through it.

`oahu/tools/prep_sc_ac.py` writes `oahu/tests/data-sc.js`, the same
`BUSES`/`BR`/`REF` format `data.js` uses, from `case_ACTIVSg500.m` and
`ACTIVSg500.aux`. `oahu/tests/portable.js` loads any such file beside
`engine.js` and compares the solve against that case's own solved state, the
way `acref.js` does for Hawaii. It takes a data file as its argument, so
`node oahu/tests/portable.js ../data.js` runs Hawaii as a control.

**The bus record gained `qld`, reactive load.** The Hawaii case carries unity
power factor loads and has none; South Carolina carries 2,067 MVAr of it.
`schedule()` now subtracts `qld` from the scheduled reactive injection at a PQ
bus, and from the machine's own output at a PV bus, so a generator standing at
a bus with reactive load serves that load first. `qld` is absent from
`oahu/data.js` and reads 0 there, and every Hawaii number is unchanged to the
digit: `acref.js` still prints 8 iterations, 5.30e-5 pu, 18.38 MW.

What the second case measures:

| | Hawaii 37 | S. Carolina 500 |
| --- | --- | --- |
| Newton-Raphson iterations | 8 | 10 |
| max \|V\| error | 5.30e-5 pu | 1.75e-4 pu |
| max branch P error | 0.057 MW | 0.261 MW |
| losses | 18.38 MW | 92.23 MW |
| one solve | 14 ms | 2,055 ms |
| full N-1 sweep | 606 ms, 89 branches | 8.2 min, 597 branches |

The busiest branch in the South Carolina base case is Rock Hill 3 to Rock
Hill 2 at 101.1%, which is the same branch `carolina/`'s DC optimal power flow
finds binding. Two solvers written for different purposes agree on where the
bottleneck is.

**The dense solver is what stops this being a page.** The linear algebra is
dense and unordered, so its cost goes with the cube of the bus count: 500
buses is correct and is about half a frame per second. A sparse ordered
factorization is the change that would lift that. Nothing else was ported:
the renderer needs a heightfield in its own world space and a coastline, and
the lesson is written about Oahu.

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
