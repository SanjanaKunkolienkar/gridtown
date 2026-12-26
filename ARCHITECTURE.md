# How the GridTown explainers work

A complete account of two of them: `oahu/`, which is about what breaks, and
`carolina/`, which is about what things cost. What each one is, what every piece of it
does, how it was built, and why each decision went the way it did.

**This is written for someone who has never programmed.** It assumes you know nothing
about code, nothing about web pages and nothing about power systems. Every term is
explained the first time it appears, and there is a glossary at the end. If you already
write software, the explanations of what a file or a loop is will be slow going, and you
can skip to part 5.

The two halves can be read independently, but not quite: the Carolina half leans on
[2.3 Power does not choose a route](#23-power-does-not-choose-a-route), which is the
one piece of physics both explainers are built on, and on
[1.2](#12-what-a-web-page-actually-is) and [1.3](#13-why-this-one-is-a-single-file) for
what a web page is and why each explainer is one file. Read those three first if you
start in the second half.

The repository holds a third, older explainer in `town/` that shares no code with
either; it is not described here.

**Book one, `oahu/`: one tripped line, one blackout**

- [Part 1. What the thing is](#part-1-what-the-thing-is)
- [Part 2. The power grid ideas you need first](#part-2-the-power-grid-ideas-you-need-first)
- [Part 3. Every file, and what it holds](#part-3-every-file-and-what-it-holds)
- [Part 4. Where the numbers came from](#part-4-where-the-numbers-came-from)
- [Part 5. The model](#part-5-the-model)
- [Part 6. The picture](#part-6-the-picture)
- [Part 7. The page you touch](#part-7-the-page-you-touch)
- [Part 8. How we know it is right](#part-8-how-we-know-it-is-right)
- [Part 9. Rules for anyone changing it](#part-9-rules-for-anyone-changing-it)

**Book two, `carolina/`: what a megawatt costs, and where**

- [Part 10. The second explainer](#part-10-the-second-explainer)
- [Part 11. The market ideas you need first](#part-11-the-market-ideas-you-need-first)
- [Part 12. Every file in carolina](#part-12-every-file-in-carolina)
- [Part 13. Where these numbers came from](#part-13-where-these-numbers-came-from)
- [Part 14. The model: a linear program](#part-14-the-model-a-linear-program)
- [Part 15. The picture, and the page](#part-15-the-picture-and-the-page)
- [Part 16. How we know this one is right](#part-16-how-we-know-this-one-is-right)
- [Part 17. Rules for anyone changing carolina](#part-17-rules-for-anyone-changing-carolina)

- [Part 18. Glossary](#part-18-glossary)

---

# Part 1. What the thing is

## 1.1 In one paragraph

Open `oahu/index.html` in a web browser and you get a picture of the island of Oahu,
drawn at an angle as though you were looking down at a model of it on a table. Threaded
across the island are its high-voltage power lines, with little dashes crawling along
them to show electricity moving. Beside the picture is a panel with a nine-step lesson.
The lesson walks you through what a power grid is, lets you switch off a power line with
a click, and then shows you that one switched-off line can set off a chain of failures
that blacks out most of the island. Then it asks you to stop it.

The important part is that this is not an animation. Nothing about the collapse is
pre-recorded or scripted. Underneath the picture is a working mathematical model of a
power grid, solving the real equations of electricity, about fifty times a second. When
you switch off a line, the model genuinely recalculates where all the power goes, and
the cascade happens because the numbers say it happens.

## 1.2 What a web page actually is

A **file** is a named lump of information stored on a computer, like a document. A
**text file** is one whose contents are just characters: letters, digits, punctuation.
You could open it and read it.

A **web browser**, such as Chrome or Safari, is a program whose job is to read a
particular kind of text file and turn it into something on your screen. That kind of
file is called **HTML**, and a single HTML file is what people mean by a web page.

Most web pages are written in three languages at once, which do three different jobs:

| Language | Its job | A rough comparison |
|---|---|---|
| **HTML** | says what things are there: a heading, a paragraph, a button | the skeleton |
| **CSS** | says what they look like: colours, sizes, spacing, layout | the clothes |
| **JavaScript** | says what happens: the instructions the browser carries out | the muscles |

The first two are descriptions. The third is different in kind: JavaScript is a
**programming language**, meaning it is a list of instructions that the browser performs
one after another, extremely fast. Everything in this project that calculates,
decides, draws or responds to a click is JavaScript.

A page can also pull in other files from across the internet: pictures, more code, type
fonts. Most modern web pages pull in a great many.

## 1.3 Why this one is a single file

`oahu/index.html` is 188 kilobytes, which is about the size of a long email with a
photograph attached, and it contains everything: the text, the styling, the entire power
flow solver, the island's terrain, and the lesson. It needs no server, no installation
and no internet connection, apart from fetching two type fonts from Google. You can
email it to somebody, or put it on a memory stick, and it works.

That is a deliberate constraint, and it costs something. Most software today is built
from thousands of pre-written components downloaded from the internet, assembled by
specialist tools, with the result being a folder of hundreds of files. This project has
none of that. There is no `package.json` (the file that would list such components), no
**bundler** (the tool that would assemble them) and no **dependencies** (other people's
code that this code needs in order to run). Everything here was written for this, or
generated by a script in this repository.

The benefit is permanence and inspectability. A single file with no dependencies will
still open in ten years, and someone curious can read the whole thing. The cost is that
anything the project needs, it has to do itself, including solving the power flow
equations, decoding image files and drawing every pixel of the island.

## 1.4 The two halves

Everything in `oahu/` divides into two halves, and keeping them apart is the single most
important structural decision in the project.

**The model** is the physics. It knows about voltages, power flows, limits and heat. It
is one file, `engine.js`, and it is forbidden from knowing anything at all about the
screen. It cannot draw. It cannot read a button. Give it the state of a grid and a
length of time, and it gives you back the state of that grid a moment later.

**The picture** is everything else: drawing the island, handling your mouse, writing the
lesson text, moving the camera. That is `ui.js`.

The reason for the split is testability. Because the model never touches the screen, it
can be run outside a browser entirely, by a program with no display, which lets us check
its answers against a known-correct published solution. If the physics and the drawing
were tangled together, that would be impossible, and we would be left trusting that the
cascade looks plausible. Instead we can prove the solver reproduces the reference answer
to five decimal places. Part 8 covers that.

---

# Part 2. The power grid ideas you need first

The code is about electricity, so the code cannot be explained without explaining the
electricity. This part owes you nothing but plain description. Nobody needs to have
studied engineering to follow it.

## 2.1 What a grid has to do

Electricity is not stored anywhere in the system. At every instant, the amount being
generated by power stations has to equal the amount being consumed by everybody's
kettles, air conditioners and data centres, plus a small amount lost as heat along the
way. Not approximately: exactly, continuously, every second of every day.

A **power grid** is the machine that does this. It is a network of generators, wires and
switches connecting places that make electricity to places that use it. On Oahu the
power stations are mostly on the west side of the island and most of the people live on
the east side, around Honolulu, so the grid's daily job is carrying several hundred
megawatts of power across the island.

A **watt** is a unit of power, the rate at which energy is used. A **megawatt**, or MW,
is a million watts, roughly what a thousand homes draw. The grid in this model carries
about 1,136 MW at its busiest.

## 2.2 The parts

A **substation** is a fenced yard full of equipment where power lines meet. It is the
junction box of the grid. On the map in this page each substation is a small pad with a
dot on it, and there are 31 of them.

A **bus** is a confusing word that means something precise: a single piece of metal
inside a substation that several lines all connect to, so that everything attached to it
is electrically the same point. One substation can contain more than one bus, at
different voltages. That is why this model has 31 substations but **37 buses**.

A **transmission line** is the wire strung between towers that carries power from one
substation to another. The model calls both lines and transformers **branches**, because
mathematically they behave the same way: something joining two buses that power flows
through. There are 89 branches.

A **transformer** converts between voltages. The grid runs at two voltages here, 138,000
volts (written 138 kV) for the long-distance lines and 69 kV for the more local ones.
Where a substation has both, a transformer links them. A transformer in this model is a
branch whose two ends are in the same substation, which is why the code can identify
them with a single test: do both ends have the same name?

**Parallel circuits** are two or more separate wires strung along the same route between
the same two substations, for redundancy and capacity. Four of them run between Pearl
City and Waipahu in this model, and they matter enormously to the lesson.

## 2.3 Power does not choose a route

This is the single idea the whole lesson is built on, and it is the one that surprises
people.

If there are two roads between two towns, a driver picks one. Electricity does not. If
there are two wires between two substations, the power splits between **both of them, at
the same time**, in proportions set by the electrical properties of the wires. You
cannot direct it. There is no steering wheel.

The split follows a rule that anyone who has done introductory circuits will recognise.
In a simple circuit, current through a resistor is the voltage difference across it
divided by its resistance, which is Ohm's law. Put two resistors side by side and the
current divides between them in inverse proportion to their resistance: the easier path
takes more. That arrangement is called a **current divider**.

In a power grid very nearly the same thing happens, with two substitutions. The quantity
that pushes power along a line is not a voltage difference but a difference in the
**phase angle** of the voltage at the two ends, written θ (theta). And the quantity that
resists it is not resistance but **reactance**, written X, which is the opposition a wire
offers to alternating current because of the magnetic field around it. The relationship
is:

```
P  =  V₁ V₂ sin(θ₁ − θ₂) / X
```

and because in a healthy grid all the voltages sit close to their nominal value and all
the angles are small, sin θ is very nearly θ itself, so this behaves almost exactly like
a current divider. Step 2 of the lesson has a slider that demonstrates this with two
parallel paths.

The consequence, which is the entire lesson: **if you remove one path, its power does
not vanish and it does not queue up. It redistributes instantly across every remaining
path in the network, whether those paths can carry it or not.**

## 2.4 Real, reactive and apparent power

Alternating current reverses direction many times a second, 60 times here. Because of
that, power in an AC system comes in two flavours and you need both.

**Real power**, measured in megawatts (MW), is the useful kind. It is what turns into
light, heat and motion. It is what you are billed for.

**Reactive power**, measured in megavolt-amperes reactive (MVAr), is the other kind. It
does no useful work. It sloshes back and forth between the magnetic and electric fields
of the system. But the grid cannot run without it, because reactive power is what holds
the voltage up. Let it run short and voltages sag across the network.

**Apparent power**, measured in megavolt-amperes (MVA), is the combination of the two.
It is not their sum. Because they are out of step with each other by a quarter cycle,
they combine the way the two sides of a right-angled triangle combine:

```
MVA  =  square root of ( MW² + MVAr² )
```

This matters for a hard practical reason. **What heats a wire is the current flowing
through it, and current carries both kinds of power.** So a line's rating, the limit on
what it can carry, is expressed in MVA, not MW. A line carrying 78 MW and 5 MVAr is
carrying about 78 MVA in total.

This has a direct consequence in the code, and it is the easiest mistake to make in the
whole project: a branch's loading must always be calculated from its MVA, never from its
MW. Using MW silently ignores the reactive component and makes every line look less
loaded than it is.

**Power factor** is the ratio of real power to apparent power, between 0 and 1. A power
factor of 1 means there is no reactive power at all. That turns out to be true of every
load in this particular case, which is discussed in 4.2.

## 2.5 Per unit

Power engineers almost never write voltages in volts. They write them as a fraction of
what that part of the system is supposed to be, and call it **per unit**, abbreviated pu.

A 138 kV line sitting at exactly 138 kV is at 1.0 per unit. At 131 kV it is at 0.95 per
unit. The advantage is that every voltage in the system, at every different voltage
level, becomes a number near 1.0, and you can see at a glance whether something is
healthy without remembering what that part of the grid is rated for. Healthy is roughly
0.95 to 1.05. In this model at normal demand every bus sits between 0.9749 and 1.0034.

Powers get the same treatment, divided by a reference figure called the **base**, which
is 100 MVA here. So 50 MW is 0.5 per unit. The solver works entirely in per unit, and
converts back to megawatts only when it has an answer to show.

## 2.6 Why lines have limits, and why they do not trip instantly

Current flowing through a wire heats it. A hot wire expands, so it sags lower between
its towers. Sag far enough and it touches a tree, which causes a short circuit, which
causes the protective switches at each end, called **breakers**, to open and disconnect
it. The line is then said to have **tripped**.

The critical detail for this lesson is the **delay**. Pushing a line past its rated limit
does not trip it at once. It starts heating, and the bigger the overload the faster it
heats, so the time to trip might be minutes. That delay is the window in which human
operators can act, and the whole of step 8 of the lesson lives inside it.

The model represents this with a single quantity per branch, called its heat, running
from 0 to 1. Heat climbs toward the square of the loading (double the overload, four
times the heating) with a lag of about ten seconds. At heat = 1 the branch trips.

## 2.7 Islands, balance and blackouts

If enough branches open, the grid stops being one connected network and falls into
disconnected pieces. Each piece is called an **island**, and each island must now balance
its own generation against its own demand, with no help from the rest.

Three things can happen to an island:

- It has more generating capacity than demand. Plants turn down. Everyone keeps power.
- It has less. There is nothing to be done except disconnect customers until supply and
  demand match. That is **load shedding**, and it is a deliberate, controlled act.
- It has no power station in it that can follow demand at all. Then it simply goes dark.

That last case has a subtlety the lesson makes a point of. A wind farm or a solar farm
generates whatever the weather gives it. You cannot ask it for more. An island containing
nothing but wind and solar cannot hold itself up, and goes dark. In the cascade in step
7, this is exactly what kills the eastern side of the island.

## 2.8 N-1

Grid operators do not wait for a failure to find out what it would do. Many times an
hour they run a **contingency analysis**: on paper, remove each component in turn, solve
the whole network again, and check whether anything left would be over its limit.

A grid that can lose any single component and still have everything within limits is
called **N-1 secure**, meaning it survives with N minus 1 of its N components. It is the
basic planning standard of the industry.

Steps 5 and 6 of the lesson run a genuine N-1 check on the live model, 89 outages, each
one a complete re-solve of the network.

## 2.9 A cascade

Now put the pieces together, and you have the subject of the page.

A line trips. Its power instantly redistributes onto the remaining paths, because power
does not choose a route. One of those paths is now over its limit. It begins to heat.
Some seconds later it trips too, and its power redistributes in turn, onto a network that
is now even weaker. Each failure loads the survivors more heavily than the last, so each
one comes sooner than the last. This is a **cascading failure**, and it is how essentially
every large blackout in history has happened.

In the lesson's step 7, at 2% above normal demand, tripping one of the four Pearl
City-Waipahu circuits ends with **16 branches out and 947 MW of customers without
power, which is 82% of the island's demand.** It takes about 85 seconds of real time to
watch, and the first half minute of that is nothing happening at all.

## 2.10 Voltage collapse

There is a second, less familiar way for a grid to fail, and the model includes it.

The equations that describe where power flows in a network do not always have an answer.
Push a network hard enough and you arrive at an operating point that is not physically
achievable: no set of voltages exists that satisfies the laws of electricity for that
much power through that much network. The mathematics simply stops having a solution.
Physically, this is **voltage collapse**, and it is as real a failure mode as a wire
melting.

When the solver in this model fails to find an answer, that is not a bug in the
arithmetic, and the code is careful not to treat it as one. The response is the same one
real equipment has: shed 8% of the island's load and try again, up to six times, which is
what an **under-voltage relay** does. If six rounds still will not solve, the island goes
dark.

---

# Part 3. Every file, and what it holds

## 3.1 The folder

Here is everything in `oahu/`, with its size. A **kilobyte** (KB) is a thousand
characters of text, roughly a third of a page.

| File | Size | What it is |
|---|---|---|
| `index.html` | 189 KB | **the finished page.** Generated, not written. Open this in a browser. |
| `build.sh` | 694 B | the five-line recipe that makes `index.html` out of the pieces below |
| `head.html` | 2.4 KB | the opening of the page, and most of the styling |
| `body.html` | 22.6 KB | the page's furniture: header, panels, buttons, dialogs, and more styling |
| `data.js` | 11.3 KB | **the grid.** 37 buses and 89 branches as numbers. Generated. |
| `terrain.js` | 41.8 KB | **the island.** A height map of Oahu. Generated. |
| `engine.js` | 22.5 KB | **the model.** The physics. Touches nothing on screen. |
| `ui.js` | 84.7 KB | **everything else.** Drawing, camera, panels, lesson, clicks. |
| `tools/prep_pw.py` | 9.5 KB | reads the PowerWorld AUX export of the case |
| `tools/prep.py` | 4.7 KB | the older path: fetches the same case from GridKit, as a cross-check |
| `tools/mkdata.py` | 4.2 KB | writes `data.js` from what either of those produced |
| `tools/mkterrain.py` | 8.9 KB | fetches elevation data and writes `terrain.js` |
| `tools/case.json` | | the intermediate file between those two |
| `tools/dc.py` | 2.5 KB | an old comparison tool, now unused by anything |
| `tests/acref.js` | 2.5 KB | checks the solver against the published answer |
| `tests/cascade.js` | 1.6 KB | runs outages and cascades and prints what happened |
| `tests/terrain.js` | 1.6 KB | checks the height map is sane |

Three of those files are **generated**, meaning a script wrote them and a human must
never edit them by hand: `index.html`, `data.js` and `terrain.js`. If you change one by
hand your change will be silently destroyed the next time anybody regenerates it, and in
the case of `data.js` you would also be falsifying published data. They are all three
kept in the repository anyway, so that the page works with no tools installed.

## 3.2 Pieces, and the page built from them

The page you open is one file, but nobody writes a 2,084-line file by hand. It is
assembled from six smaller ones. **You edit the pieces and rebuild. You never edit
`index.html`.**

The assembly order is:

```
head.html   the <head>: title, fonts, the bulk of the CSS
body.html   the visible furniture: header, canvas, side panel, buttons, dialogs
            then an opening <script> tag, and inside it:
   data.js        the grid's numbers
   terrain.js     the island's heights
   engine.js      the physics
   ui.js          everything else
            then the closing tags
```

That order is not arbitrary. Each of the four JavaScript files uses names defined by the
ones before it. `engine.js` builds its list of branches out of the raw numbers in
`data.js` the moment it is read, and `ui.js` builds its list of substations and its line
drawings out of what `engine.js` just made. There is no startup routine that puts this in
motion; it simply happens in order as the browser reads down the file.

## 3.3 What `build.sh` does

A **shell script** is a short list of commands written for the operating system to run,
rather than for a browser. This one is five lines, and this is the heart of it:

```sh
{ cat head.html body.html; printf '<script>\n{\n'; cat data.js terrain.js engine.js ui.js; ... } > index.html
```

`cat` means "print the contents of these files one after another". `>` means "instead of
printing to the screen, put all that into this file". So the whole thing reads: print
these six files in this order, with a few wrapper lines in the middle, and save the
result as `index.html`. That is all a build is here. There is no compilation, no
minification, no transformation of any kind. What you wrote is what ships.

Two details in those wrapper lines matter.

**The curly brace.** The script writes `<script>` and then a bare `{`, and at the end a
matching `}`. In JavaScript, a pair of braces makes a **block**, and names defined inside
a block exist only inside it. Everything in this page is therefore sealed in one block.
Nothing it defines leaks out into the browser's shared global namespace, so the page
cannot collide with anything else and can be reloaded into a live document without
complaining that its names already exist.

**The test hatch.** Running the build as `DEBUG=1 sh oahu/build.sh` adds one extra line
that deliberately pokes a hole in that seal, exposing the page's internals under the name
`window.__gt` so that automated browser tests can reach in and inspect them. The normal
build does not include it.

That line is written with care. Some of the values it exposes are replaced wholesale
while the page runs: `S`, the state of the grid, is thrown away and rebuilt whenever you
change the demand or press undo. So those are exposed as **getters**, little functions
that fetch the current value on each request, rather than as a copy made once at startup
which would immediately go stale.

## 3.4 A note for anyone on Windows

Windows and Unix disagree about how to end a line of text. Git, the version control
system this project uses, is usually configured on Windows to convert between them
automatically. `build.sh` writes its six wrapper lines in the Unix style, so after every
rebuild those six lines show up as changed even when nothing meaningful has changed. It
is harmless noise. Commit it or discard it as you prefer.

---

# Part 4. Where the numbers came from

Nothing about the grid in this page was invented. Neither was the island. Both were
fetched from public sources and reduced to a compact form by scripts in `tools/`.

Those scripts are written in **Python**, a different programming language from
JavaScript, used here because it is good at this sort of one-off data preparation. They
are run by a person, by hand, occasionally. They are not part of the page and never run
in anybody's browser. Both use nothing but Python's own built-in facilities, so there is
nothing to install.

## 4.1 The grid: a published test case

Power systems researchers have a problem: real grid data is confidential, because a map
of exactly which wires matter most is a map for an attacker. So the field builds
**synthetic grids**, fictional networks that are statistically realistic in size, layout
and behaviour, and publishes those instead.

This page uses the **Hawaii Synthetic Grid, 37 buses**, from the Texas A&M University
Electric Grid Test Case Repository. It is laid over Oahu's real footprint, with realistic
sizes, limits and structure, but it is not the actual Hawaiian Electric grid. The page's
About box says so plainly, as it should.

The case is distributed as a **PowerWorld** file, `.pwb`, which is a proprietary binary
format with no published description. It cannot responsibly be parsed by guesswork: a
misread reactance still solves, it just solves the wrong network. So the case is opened
in PowerWorld once and saved out as an **AUX** file, which is PowerWorld's own text
format and says everything in readable lines. The free educational edition of PowerWorld
is large enough for a 37-bus case. `tools/prep_pw.py` reads that AUX.

The AUX carries, stated rather than inferred: every bus with its type and its **solved
voltage and angle**, every generator with its set point, limits and whether it is in
service, every load, every branch with its impedance and ratings, the one shunt
capacitor, and every substation's real latitude and longitude.

The solved voltages are worth pausing on. It means we do not merely have a network to
solve; we have the case's own correct solution to compare against. That is what makes it
possible to prove this page's solver is right rather than merely plausible. Part 8
returns to it.

**There is a second, older path, kept as a cross-check.** The same case is republished by
**GridKit**, a project at Oak Ridge National Laboratory, as two JSON files:
`Hawaii.case.json` for the network and `Hawaii.state.json` for the solved state.
`tools/prep.py` reads those and writes the same `tools/case.json`, fetching them from one
**pinned commit** identified by the code `208abde1`, so GridKit changing its data
tomorrow does not silently change this page.

Running both and comparing is a better check than either alone, and it found two real
errors. On load, generation, reactive output, the shunt, voltages, angles, renewable
capacity, bus names, and the impedance and rating of all 89 branches, the two agree
**exactly**. They differ in two places, and in both the AUX is right because GridKit was
never given the information:

- **Six generators are out of service**, 681.8 MW of plant at Kalaeloa and Kahe. GridKit's
  equipment list has no in-service field, so `prep.py` counted their capacity as spare
  room that could be called on. It cannot be. Part 8 explains what that cost.
- **Five buses are voltage-controlled** in the case but sit at their reactive limit in the
  solved state, so `prep.py`, which identifies them by looking for buses holding exactly
  1.00, reads them as ordinary load buses. Giving the solver the true types lets its own
  limit logic find the limit, which it does, in eight iterations instead of five.

## 4.2 `prep.py`, and the capacitor nobody listed

The older GridKit path has to work harder, and what it does is worth understanding
because it shows what the AUX is giving us for free. `prep.py` downloads those two files
and boils them down into `tools/case.json`. Three things it does stand out.

**It builds the admittance matrix.** For a network of 37 buses, you can write down a
37-by-37 table describing how every bus is electrically connected to every other. It is
called the **Y bus**, Y being the symbol for admittance, which is the inverse of
impedance: how easily current flows rather than how much the wire resists it. The Y bus
is the compact mathematical description of an entire network, and nearly everything in
power systems is computed from it.

**It recovers what the equipment is doing from the voltages.** Once you have the Y bus
and a complete set of voltages, you can calculate exactly how much power is being
injected or drawn at every single bus, using one compact relationship:

```
S  =  V × conjugate( Y V )
```

This is just the AC version of "power equals voltage times current". `Y V` gives the
currents, and multiplying by voltage gives the power. So `prep.py` does not need the case
to tell it how much each generator is producing; it can work it out from the published
voltages.

**And that is how it finds the missing capacitor.** When this calculation was run, one
bus, Palm, came out needing 32 MVAr of reactive power that nothing in the case's
equipment list accounts for. The reason is that the case contains a **shunt capacitor**
at Palm, a device whose entire purpose is to supply reactive power and hold the local
voltage up, and GridKit's equipment list has no category for that kind of device, so it
simply does not appear. It survives only in the solved voltages. `prep.py` recovers it
from the equations and writes it into the data.

Without that recovery the solver would be trying to solve a subtly different network
from the one that was published, and would land in the wrong place.

The AUX, for its part, simply lists it: one `Shunt` record at bus 16, Palm, fixed, 32.00
MVAr. That the two routes arrive at the same number from opposite directions, one by
reading it and one by deducing it, is a good sign about both.

**One honest limitation, which is the source's and not this project's.** Every load in
this case draws real power only. There is no reactive load anywhere in it, which is to
say every customer is at power factor 1.00. Real customers are not; real loads draw
reactive power too, which would make voltages sag further than they do here. The only
reactive sources in the whole model are generator output, the natural charging of the
lines themselves (present on 77 of the 89 branches) and that one capacitor at Palm.

This is written into the project's rules: **do not add reactive load to make the numbers
look more realistic.** It would be inventing data, it would put the page out of step with
the case it claims to run, and it would break the test that proves the solver correct.
The About box states the limitation instead.

## 4.3 `mkdata.py`, and what `data.js` contains

The second script turns `case.json` into `data.js`, which is the form the browser reads.
It contains three lists.

**`BUSES`**, one entry per bus, 37 of them. Each entry carries:

| Field | Meaning |
|---|---|
| `n` | the substation's name, for example `Pearl City` |
| `kv` | its voltage level, 138 or 69 |
| `e`, `nn` | its position, in kilometres east and north of a reference point off the coast |
| `load` | megawatts drawn by customers here at normal demand |
| `gen` | megawatts produced here by controllable plant |
| `pmax` | the most that plant can produce |
| `ren` , `renCap` | wind and solar output, and their nameplate capacity |
| `qg` | reactive power injected here |
| `sh` | shunt capacitor size, which is where Palm's 32 MVAr lives |
| `vs` | the voltage this bus is set to hold, if it is able to |
| `qmin`, `qmax` | the reactive limits of the machines here |
| `bt` | the bus's type: 0, 1 or 2, explained in 5.7 |
| `fuel`, `rk` | what it burns (oil, coal, biofuel) or what renewable it is (wind, solar) |

**`BR`**, one entry per branch, 89 of them, each a short list of six numbers: the two
buses it joins, its resistance, its reactance, its line charging, and its rating in MVA.

**`REF`**, the published answer: the voltage magnitude and angle at every bus and the
real and reactive flow on every branch, exactly as GridKit solved them. Nothing in the
page uses this. It exists so the test in part 8 has something to check against.

Two human judgements are baked into this script and are worth flagging, because they are
the only parts of the grid data that are not straight from the source.

**Positions.** The case names its buses but does not say where they are. `mkdata.py`
holds a hand-written table of 37 coordinates. Buses named after real Oahu towns were put
near those towns. The case also contains fictional names, such as Aloha, Turtle and
Coconut, and those were placed around Honolulu in positions consistent with how they
connect to everything else. The About box says they are approximate.

**Which output counts as renewable.** The case says how much each bus is generating and
how much renewable capacity it has, but not how that output splits. The script assumes
renewables run at their full capacity where the case leaves room for it, and treats the
remainder as controllable plant. That assumption is why the four wind and solar sites in
the page all read near 100%.

## 4.4 `mkterrain.py`, and the island

The island under the grid is real, and getting it there was the longest single piece of
work in the project. The script is 217 lines and does seven distinct things.

**It fetches elevation tiles.** There is a free public dataset called AWS Terrain Tiles
which covers the whole Earth as small square images, needing no account or key. They use
a trick called **terrarium** encoding: each pixel's red, green and blue values are not a
colour at all, but a number, the height in metres at that point, packed across the three
channels:

```
metres  =  red × 256  +  green  +  blue / 256  −  32768
```

The subtraction is what allows heights below sea level. Twenty tiles cover Oahu at the
zoom level used, about 71 metres per pixel. They are cached in `tools/.tiles` so the
script does not re-download them every run.

**It decodes the images itself.** A PNG image is compressed, and ordinarily you would
hand it to a library to decode. This project has no libraries, so `mkterrain.py` contains
a small PNG decoder written from scratch, about 40 lines, using only Python's built-in
decompression. It handles all five of the per-row filter types the PNG format allows,
because real files use all of them. This is the kind of thing the no-dependencies rule
costs you.

**It converts between map projections.** The tiles are in **Web Mercator**, the
projection every online map uses, in which the world is squashed onto a square and the
vertical scale stretches as you move away from the equator. The code carries the four
formulas to convert longitude and latitude to and from that grid. Then it converts again
into the coordinate system the drawing code uses, explained in 6.2, so that the finished
height grid is already lined up with the picture and needs no rotating at run time.

**It decides how fine the grid should be.** It aims for about 32,000 cells, which works
out at 221 by 145 cells of roughly 327 metres each. That number is not chosen to save
space; it is chosen for speed, because the island is redrawn from scratch every single
frame. Doubling the detail would cost about 11 extra milliseconds per frame, which is
most of a frame's budget.

**It averages each cell carefully, twice over.** For each of the 32,045 cells it looks at
all the original pixels inside that cell, and does two separate things with them:

- *Is this cell land or water?* It counts how many pixels are above sea level. If fewer
  than half are, the cell is water. This matters because a single sample taken at the
  centre of a cell would miss narrow inlets entirely: Pearl Harbour's lochs are thinner
  than 327 metres in places and would average away into the land around them.
- *How high is it?* It takes the mean of the dry pixels, and then leans it 45% of the way
  from that mean toward the **tallest** pixel in the cell. The reason is that a mountain
  crest is narrower than 327 metres, so a plain average planes it flat. Mount Kaala came
  out 45 metres too short with a plain mean, and 23 metres too short after the lean. On
  flat ground the mean and the maximum are nearly the same, so nothing else moves, and
  the file does not get any bigger.

**It carves Pearl Harbour in by hand.** This is the only hand-drawn thing about the whole
island, and the reason is a flaw in the source data. The tiles carry genuine depth
soundings for open ocean, but sheltered and inland water is flattened to a small positive
height. Pearl Harbour therefore reads as 0 to 10 metres, which is no lower than the
coastal plain surrounding it, and no height threshold anywhere can tell them apart. So
the script holds a 14-point outline of the harbour's lochs and sets any cell inside it to
sea afterwards.

**It packs the result into one byte per cell.** Each cell becomes a single number from 0
to 255: zero means sea, and anything else means the height in units of 5 metres, plus
one. That gives 5-metre vertical steps up to 1,270 metres, which comfortably covers
Kaala at 1,220. The 32,045 bytes are then encoded as text using **base64**, a standard way
of writing arbitrary data as ordinary letters and digits so it can live inside a text
file, which inflates it by a third to the 42.8 KB that ships in the page.

---

# Part 5. The model

`engine.js`, 507 lines, is the physics. This part explains all of it.

## 5.0 Six words of programming vocabulary

You need these six and no more.

A **variable** is a name attached to a value, so that later code can refer to it. `BASE`
is a name attached to the number 100.

An **array** is an ordered list of values, numbered from zero. `BUSES` is an array of 37
things. `BUSES[0]` is the first, `BUSES[36]` the last. The number in brackets is called
the **index**.

An **object** is a value with named parts. One bus is an object with a part called `load`
and a part called `kv`, written `BUSES[5].load`.

A **function** is a named piece of work. You hand it some values, called **arguments**,
it does something, and it may hand a value back, which is called **returning**. Writing
`step(S, dt)` means "run the function named `step`, giving it the grid state and a length
of time".

A **loop** repeats an instruction over every item in a list. Almost everything in this
file is a loop over the 37 buses or the 89 branches.

**State** means the complete set of values describing the situation right now. The grid's
state is held in one object, universally called `S` in this code.

## 5.1 The rule this file lives under

`engine.js` is not allowed to touch the screen. It cannot draw, cannot read a button and
cannot refer to the page at all. This is enforced by nothing but discipline, and it buys
something specific: the file can be run outside a browser, by a plain program with no
display, which is what allows it to be tested against a known-correct answer.

There is a second, odder rule that follows from how the tests get hold of it. The tests
do not import the file in the ordinary way. They read it as raw text, perform a single
find-and-replace on it, and then evaluate the result. The replacement swaps the word
`const` for the word `var`, two slightly different ways of naming a value, because of a
technicality: names declared with `const` inside an evaluated chunk of text stay trapped
inside it, while names declared with `var` escape into the surrounding program where the
test can see them.

The consequence is a rule that looks bizarre until you know why: **`engine.js` must not
use `let` or `class` at the top level**, because those have the same trapping behaviour as
`const` and the find-and-replace does not cover them. Everything the tests need must be a
`function`, a `var` or a `const`.

## 5.2 What happens the instant the file is read

Before anything runs, the file turns the raw numbers from `data.js` into a more useful
list of branches, called `LINES`. Each of the 89 entries gets several things the raw data
does not carry:

**A name.** If both ends of a branch have the same substation name, it is a transformer
inside that substation, and it is named "Turtle transformer". Otherwise it is a line, and
it is named for its two ends, "Pearl City-Waipahu".

**A circuit number.** The code looks for other branches joining the same two substations.
Where it finds them, they are numbered, so the four parallel circuits become `Pearl
City-Waipahu #1` through `#4`. It also records how many siblings there are, which the
drawing code later uses to fan them out side by side so you can see there are four.

**Its series admittance.** Resistance and reactance describe how a wire opposes current;
admittance is the same information inverted, describing how readily current flows. The
solver wants it in that form, so it is computed once here rather than 89 times per solve.

**Its own thermal time constant.** How fast this particular span heats up:

```
tau  =  11 seconds × (0.8 + ((index × 7919) mod 13) / 30)
```

which gives a value between 8.8 and 13.2 seconds, different for each branch but always
the same for a given branch. The arithmetic is a cheap way of scattering numbers that
look random but are perfectly reproducible. The reason it exists is presentational and
genuinely important: four identical parallel circuits carrying identical overloads would
otherwise reach their trip point on exactly the same frame and all vanish at once, which
looks like a software fault and destroys the whole lesson about failures arriving one
after another. In reality no two spans are alike, because trees, sag and exposure differ
along a route, so giving them a 20% spread is both more honest and more legible.

## 5.3 The state object

`newSim(cfg)` builds a fresh grid state. You give it a small configuration: a demand
multiplier (`load: 1.1` means everybody draws 10% more than normal), whether the
automatic operator is switched on, and a list of outages to stage at particular times.
It returns `S`, which holds everything:

```
S.t              how many seconds this simulation has been running
S.bus[i]         per bus:    is it dead, what fraction of its customers still have power
S.line[k]        per branch: is it in service, how hot, how much it carries, why it tripped
S.gset[i]        how much controllable plant at this bus is set to produce
S.ren[i]         how much wind and solar it is producing
S.G[i]           total generation injected here (the two above added together)
S.P, S.Q         the real and reactive power scheduled at every bus
S.vm, S.th       the solved voltage magnitude and angle at every bus
S.qg             how much reactive power each generator is actually producing
S.isl            the islands the grid is currently in
S.events         the list of everything that has happened, with times
S.lossFrac       losses as a fraction of demand, used to aim the next dispatch
S.base           what every branch was carrying at the start, for before-and-after displays
```

Everything in there is a plain number, list or object. Nothing clever, nothing with
hidden behaviour. That sounds like a detail and is in fact load-bearing: it is what makes
the undo button possible, as 7.4 explains.

One small touch at the end of `newSim`: every branch's heat is set to the value it would
have settled at, rather than to zero. Starting everything stone cold would mean the first
minute of every simulation was spent warming up, during which the model would not behave
the way it is supposed to.

## 5.4 Deciding what each power station produces

`dispatch(S)` sets the starting output of every plant. At normal demand it simply uses
the case's own figures. Above normal demand, the extra is shared out among the
controllable plants in proportion to how much spare room each has, so the plant with the
most headroom takes the largest share.

Generation is deliberately **not** set exactly equal to demand, because it also has to
cover the losses: about 18.4 MW disappears as heat in the island's own wires at normal
demand, and somebody has to generate it.

## 5.5 Finding the islands

`islandOf(S)` answers the question "which buses can still reach which other buses". It
uses a classic technique called **union-find**, which is worth describing because it is
elegant and takes four lines.

Start by saying every bus is its own group leader. Then walk through all 89 branches, and
for each one that is still in service, declare that the leader of one end's group is now
the leader of the other end's group. By the time you have been through every branch, any
two buses connected by any chain of in-service branches have ended up with the same
leader, and buses in disconnected pieces have different leaders. Group them by leader and
you have your islands.

The function also carries a small performance trick called path compression: each time it
looks up a bus's leader, it rewrites the bus to point straight at it, so the next lookup
is instant.

## 5.6 Balancing each island, and `network()`

`network(S)` is the function that runs after absolutely every change to the grid, and it
is the heart of the model. For each island it does six things in order.

**One: add everything up.** Total the live load, the wind and solar output, the
controllable plant output and the total plant capacity in this island.

**Two: check the island can hold itself up.** If the island contains no controllable
generating capacity at all, every bus in it dies, and an event is logged saying so. This
is where the rule from 2.7 lives: an island with only wind and solar in it cannot follow
demand, so it goes dark. One line of code, and it is what kills eastern Oahu in step 7.

**Three: aim at the right number.** The target is the island's load plus a margin for
losses, using the loss fraction observed on the previous solve. Any shortfall is shared
out among the plants in proportion to their remaining headroom.

**Four: shed if there is not enough.** If the plants run out of headroom before the
target is met, there is no choice: every customer in the island has their supply cut by
the same fraction until supply and demand match, and a "customers cut off" event is
logged. If instead there is a surplus, the controllable plants are backed down first, and
only if that is not enough are the renewables curtailed.

**Five: solve the power flow.** Hand the island's buses and their scheduled power to
`acSolve`, described next. If it cannot find a solution, cut 8% of the island and try
again, up to six times, logging a low-voltage event. If six rounds still will not solve,
the island goes dark with a voltage collapse event.

**Six: tidy up.** The island's slack machine (see 5.7) takes up whatever is left over,
which is the island's losses. The observed loss fraction is recorded for next time,
capped at 25% so a strange solve cannot poison future dispatches. Then every in-service
branch between two live buses gets its flow calculated.

## 5.7 The power flow solve

This is the mathematical centre of the project, and the part worth reading slowly.

### The question it answers

You know the layout of the network. You know how much power is being injected at each
bus by generators and drawn at each bus by customers. You want to know: **what is the
voltage at every bus, and therefore how much power is flowing along every branch?**

### Why it is not simple arithmetic

If this were a straightforward circuit of resistors you could solve it directly with
algebra. It is not, for one awkward reason. What is known at each bus is the **power**,
and power is voltage multiplied by current. So the quantity you are trying to find
appears multiplied by itself inside the equations. Equations like that are called
**nonlinear**, and there is no formula that unties them. They have to be solved by
successive approximation: guess, measure how wrong the guess is, improve it, repeat.

### Newton's method, which is how

The technique used is **Newton-Raphson**, and the idea behind it is more intuitive than
its name.

Imagine you are looking for the point where a curved line crosses zero, but you can only
see a small patch of it at a time. Newton's method says: stand at your current guess,
work out which way the curve is sloping right there, pretend it carries on straight at
that slope, and jump to where that straight line would cross zero. You will not land
exactly on the answer, because the real curve bends. But you will land much closer.
Repeat, and you converge on the answer very quickly, typically doubling the number of
correct digits each round.

The power flow version does exactly this, with two complications. First, there are not
two unknowns but dozens: a voltage magnitude and an angle at nearly every bus. Second,
"which way is it sloping" therefore means the slope of every equation with respect to
every unknown, which is a large table of slopes called the **Jacobian**. Each round of
Newton's method builds that table, solves one large set of simultaneous linear equations
using it, and takes the resulting step.

In this model the whole thing converges in **five rounds** from a standing start.

### Three kinds of bus

Not every bus is the same, and the difference is in what is known and what is unknown.

A **PQ bus** is one where you know the power, real and reactive, and must find the
voltage. Most buses are PQ: a substation serving customers knows what they are drawing.

A **PV bus** is one with a generator on it. A generator does not just produce power; it
actively regulates the voltage at its own terminals, adjusting its reactive output to
hold a target. So at a PV bus you know the real power and the voltage magnitude, and must
find the angle and the reactive power.

A **slack bus** is the one that absorbs the difference. Here is the awkwardness: you
cannot specify the power at every single bus in advance, because the losses in the wires
are not known until after you have solved, and the totals have to balance exactly. So one
bus per island is nominated to take up whatever slack remains. Its voltage is fixed and
its power is whatever it turns out to be.

The model picks each island's slack by a simple rule: use the case's own designated slack
bus if it is in this island and alive, and otherwise use the largest machine present. An
island with no machine at all returns immediately as dark.

### Building the Y bus

Each call builds the admittance matrix for just that island: for every in-service branch,
add its series admittance to the two diagonal entries and subtract it from the two
off-diagonal ones, and add half its line charging to each end. Any shunt capacitors, which
means Palm's, go on the diagonal.

One detail worth noticing is the `skip` argument. A contingency study needs to ask "what
would happen with this branch out" without actually taking it out. Passing an index as
`skip` makes the solver build the matrix as though that branch were absent, while leaving
the real state of the grid completely untouched. That is how the N-1 check in the lesson
examines 89 hypothetical futures without disturbing the present.

### The unknowns, and the Jacobian

The unknowns are listed in a fixed order: first the angle of every bus except the slack,
then the voltage magnitude of every PQ bus. PV buses contribute no magnitude unknown,
because their magnitude is known.

The Jacobian is then built in four blocks, conventionally named H, N, M and L: how real
power changes with angle, how real power changes with voltage, how reactive power changes
with angle, and how reactive power changes with voltage. One small design choice runs
through them: the voltage correction is applied as a **proportion** rather than an
absolute amount, meaning the code multiplies the voltage by (1 + the step) instead of
adding the step. This is standard practice and makes the right-hand columns of the
Jacobian better behaved numerically.

### Knowing when to stop, and when to give up

After each round the solver measures the **mismatch**: for every bus, the difference
between the power that is supposed to be there and the power the current guess implies.
When the worst mismatch anywhere falls below 1e-10 per unit, which is a hundred-millionth
of a megawatt, it is done. It gives up after 25 rounds.

There is also a sanity check on each step: if any voltage magnitude wanders outside the
range 0.25 to 2.5 per unit, the iteration is abandoned as diverging. This matters because
when a network genuinely has no solution, Newton's method does not politely stop; it
flies off to absurd values. Catching that is what turns a numerical failure into the
correct physical conclusion, which is voltage collapse.

### Reactive limits, and the outer loop

A generator holding its bus voltage steady can only do so while it has reactive capacity
left. Past that point it is at its limit and the voltage falls whether it likes it or not.

The solver handles this with a loop around the loop. After an inner solve converges, it
checks every PV bus: is this generator being asked for more reactive power than `qmax`,
or less than `qmin`? If so, that bus stops being a PV bus. It is converted to a PQ bus
with its reactive power pinned at the limit it has hit, its voltage is released, and the
whole island is solved again. This repeats up to eight times, until a round goes by with
nothing switching.

This is the behaviour the About box refers to when it says each generator holds its
voltage steady until it runs out of reactive capability and then stops holding it. It is
a real and important effect: it is often what turns a heavy loading into a voltage
collapse.

### Warm starting

Each solve is handed the previous solution as its starting guess. Since the model
advances in steps of a fiftieth of a second, almost every solve is a tiny perturbation of
the last one, and starting from the previous answer means converging in a round or two
instead of five. That is a large part of why a full AC power flow can run in real time in
a browser at all.

There is one deliberate exception. After load has been shed because the solve failed, the
previous solution is discarded and the solver starts fresh, because the entire reason for
the retry is that the old state was unreachable.

## 5.8 Solving the linear system

Each Newton round produces one set of simultaneous linear equations to solve, and
`solveLin` solves it by **Gaussian elimination with partial pivoting**, which is the
method taught in school for solving simultaneous equations, done carefully.

The school method is: use the first equation to eliminate the first unknown from all the
others, then use the second to eliminate the second from the rest, and so on until the
last equation has one unknown in it, then work back up substituting. "Partial pivoting"
means that at each stage the code first finds the equation with the largest coefficient in
the column it is about to eliminate, and swaps that one to the top. This is purely for
numerical accuracy: dividing by a tiny number magnifies small rounding errors into large
ones, so you always divide by the largest number available.

If at any point there is no usable number to divide by, the matrix is **singular**,
meaning the equations are contradictory or redundant, and the function returns nothing.
The caller treats that as a failure to converge.

## 5.9 Flows, and the one rule you must not break

`branchFlow` works out what is actually flowing along a branch, given the solved
voltages. It returns three numbers: real power, reactive power and apparent power.

And here is the rule, stated once more because it is the single easiest thing to get
wrong in the entire project:

> **A branch's loading is its apparent power divided by its rating. Never its real
> power.**

The MVA figure includes the reactive component; the MW figure does not. Computing loading
from MW quietly under-reports every branch in the model, which means nothing would ever
trip when it should. The real power figure exists only for display, because telling a
reader a line carries "99 MW" is more meaningful than "99 MVA".

## 5.10 Time, heat and tripping

`step(S, dt)` advances the model by one small slice of time, always a fiftieth of a
second. It does four things in a fixed order.

**It fires any scheduled outage** whose time has arrived. This is how a lesson step can
say "two seconds in, this line faults".

**It heats every branch.** Each branch's heat moves toward the square of its loading,
with its own time constant:

```
heat  =  heat  +  ( loading² − heat ) × dt / tau
```

If a branch sits at exactly its rating, loading is 1, so heat drifts toward 1 and never
quite arrives. At 1.2 times its rating, heat heads for 1.44 and crosses 1 on the way.
That is the mechanism of the delay described in 2.6, and the squaring is why a bigger
overload trips so much faster.

**It trips at most one branch per slice**, the hottest one that has reached its limit.
The one-at-a-time rule is deliberate: after a trip the power redistributes, which changes
every other branch's loading, so the next candidate must be chosen from the new situation
rather than the old one.

**It runs the operator**, if the operator is switched on.

## 5.11 Opening a branch, and closing it again

`tripLine` opens a branch. Before it does, it photographs what every branch was carrying,
so the panel can later show you what changed. Then it opens the branch, logs an event,
checks whether the grid has just split into more islands than before and logs that too,
and calls `network` to work out the consequences.

`closeLine` is the opposite, and it is carefully **not** an undo. Two things make it
honest rather than magical.

**The branch comes back cold.** Its heat is reset to zero. So if whatever overloaded it is
still there, it simply heats up again and trips straight back out, which is exactly what
reclosing onto a standing fault does in reality.

**Closing a breaker is also an attempt at restoration.** Every bus the branch can now
reach has its customers offered back, and `network` is left to decide whether the grid can
actually hold them. After the step 7 cascade it usually cannot, and the attempt collapses
things again. That is harsh, and it is correct. The note in the code says that if this
ever needs softening, the lever is how much load the close offers back, not the close
itself.

## 5.12 The automatic operator

With the operator switched on, the model includes a simulated control room engineer. It
acts at most once every three seconds, which stands in for human reaction time.

It finds the most heavily loaded branch that is over 100%. Then it needs to know how much
each power station would help, which is a question about **sensitivity**: if I move a
megawatt from this plant to that one, how much does the flow on the problem branch
change?

The usual way to answer that is with a precomputed linear approximation called a PTDF.
This model does something better: it injects 5 MW at one bus, withdraws it at another,
**actually re-solves the whole AC power flow**, and measures the difference. It is more
expensive and it is exactly right, including the effects a linear approximation misses.

Armed with those sensitivities it builds a list of candidate moves: every pair of plants,
at shift sizes of 20, 40, 80, 120 and 160 MW, scored by how much each would help. It
takes the ten most promising, fully re-solves the network for each one to find what the
worst loading anywhere in the grid would become, and picks the genuine best. If no shift
gets the worst branch below 98%, it considers deliberately disconnecting customers
instead, at 10%, 20% or 35% of a bus, with a small penalty applied so that a solution
which keeps everyone connected always wins a close call.

And it only acts if its chosen move actually improves on doing nothing.

At 102% demand with the first Pearl City-Waipahu circuit out, it raises Kalaeloa and
lowers Waipahu by 40 MW three seconds in, and the cascade never happens.

## 5.13 Asking what-if without doing it

Three functions answer hypothetical questions, each by opening a branch, solving, and
closing it again before returning, so the live simulation is never disturbed.

- **`nMinus1(S)`** takes out every in-service branch in turn and reports, for each: does
  this split the grid, what is the worst loading anywhere afterwards and on which branch,
  and what is the lowest voltage and where. This is the N-1 check behind steps 5 and 6.
  It is 89 complete AC solves, and it takes a moment.
- **`contFlows(S, k)`** returns the complete set of flows with branch `k` out, which is
  what the map shows when you preview an outage.
- **`outage(S, k)`** returns the handful of branches that would pick up the most if `k`
  opened, which is the "if it trips, its flow moves mostly to" list in the side panel.

---

# Part 6. The picture

`ui.js`, 1,221 lines, draws the island and runs the page. This part covers the drawing.

## 6.1 What it is drawing on

The island is drawn on a **canvas**, which is an HTML element that works like a blank
sheet: the code can fill shapes and draw lines on it, one instruction at a time, and the
browser puts the result on screen. It is not a 3D system. There is no scene, no camera
object, no lighting engine, no model of the world that the browser understands. There are
only flat shapes filled with flat colours, in whatever order the code draws them.

Everything that follows, the apparent three dimensions, the hills, the shadows, the sense
of looking down at a model on a table, is produced by arithmetic in this file and by the
order things are painted.

**The entire picture is redrawn from scratch every frame**, about 60 times a second.
Nothing is cached. There is no list of what changed since last time, and consequently
nothing can ever be stale.

## 6.2 World space, and how three dimensions become two

Everything is positioned in a flat coordinate system called **world space**, which you
should picture as the island lying flat on a table, seen from directly above, with north
up. A point in world space has an x, a y, and a height z.

The bus positions arrive from `data.js` as kilometres east and north. The first thing
done to them is a rotation by 45 degrees:

```
toT(east, north)  =  [ (east − north) / 2,  (−east − north) / 2 ]
```

This is what makes the island sit on the diagonal, which is what makes the isometric view
come out looking square rather than like a diamond.

Then the projection, which is the function that turns a point in the three-dimensional
world into a point on the flat screen. It is five lines of arithmetic and everything you
see passes through it:

```
u  =  x × cos(YAW)  −  y × sin(YAW)
v  =  x × sin(YAW)  +  y × cos(YAW)

screen x  =  u × SX
screen y  =  v × SX × sin(PITCH)  −  (z + GZ) × ZP
```

Reading it in pieces:

- The first two lines **rotate** the island about its vertical axis by the angle `YAW`.
  That is what turning the island does. Nothing about the island changes; the coordinates
  are simply read off from a different direction.
- `SX` is just a scale factor, how many pixels one world unit is worth.
- The screen's horizontal position is the rotated x, unchanged.
- The screen's vertical position is the rotated y **squashed** by `sin(PITCH)`. This is
  the whole trick of an isometric view. Tilting the camera down toward the table makes
  distance away from you take up less vertical room on screen. At `PITCH` near 90 degrees
  the squash factor is 1, nothing is squashed, and you are looking straight down at a flat
  map. At a shallow pitch everything compresses toward the horizon.
- Finally height is **subtracted**, because up on the island means up the screen, and
  screen coordinates count downward.

`ZP` controls how much a metre of height counts for on screen, and it is tied to the
pitch: as the view tilts toward straight down, `ZP` shrinks, so hills flatten out. That
is correct, and it is what makes the Top view button produce a genuine flat map rather
than a map with mountains sticking out sideways.

Two companions to that function matter. **`groundAt`** runs the projection backwards,
turning a point on screen back into a point on the table, which is how dragging the map
and zooming toward the pointer work. And **`depth`** returns just the rotated y value,
which is how far away from the viewer something is. Sorting by it is what makes near
things cover far things.

Whenever the view angle changes, a single function recomputes all the trigonometry,
rebuilds every power line's drawn shape, re-sorts everything by depth, and turns the
compass needle.

## 6.3 `GZ`, and the bug it once caused

Props, meaning houses, trees, towers and plant buildings, have to stand **on the
terrain**, which has a different height at every point. Rather than make every drawing
function take a ground height as an argument, the code keeps a single shared value called
`GZ`, which the projection adds to every height automatically. The drawing loop sets `GZ`
to the ground height under each object just before drawing it.

This is efficient and it has one sharp edge, which is worth recording because it caused a
visible defect for months. **Anything drawn inside an object must not add the ground
height itself**, because the drawing loop has already put it into `GZ` and the projection
is adding it. Do it twice and the object floats at double the ground height.

That is exactly what happened to the transmission towers. The line geometry stores
**absolute** heights for its towers, ground included. The tower drawing code therefore has
to subtract the ground height back off before drawing. It did not, so towers on the
Koolau range floated an entire hillside above their own conductors, with their shadows
left behind on the ridge below. The fault was present from the first terrain build and
went unnoticed because the vertical exaggeration was smaller then; raising it to 2.4 made
the error 2.4 times larger, which is what finally made it visible.

## 6.4 Unpacking the island at startup

When the page loads, the 42.8 KB of text in `terrain.js` is unpacked into four parallel
grids, each with one entry per cell.

**`TG.h`** is the real height of each cell, converted from the stored 5-metre steps into
world units. The conversion includes `EXAG`, the **vertical exaggeration**, which is 2.4.

The exaggeration deserves explaining, because it is a deliberate lie. The island as drawn
is 48.8 world units across, and at true scale Mount Kaala's 1,195 metres would be 1.7 of
them: about thirty times wider than tall. Drawn that way it looks like a pancake, and the
mountains that give the island its character are invisible. Every physical relief model
ever made exaggerates height for the same reason. At 2.4 times, Kaala stands 4.1 world
units high, which reads as a mountain.

The exaggeration is applied inside the function that reports ground height, so sites,
props and conductors all rise with the terrain automatically. Only two places in the
entire program need to know the number: the conversion back from world height to metres,
used for choosing the colour bands, and the steepness test, which represents a real
physical slope and so has to be scaled to stay the same slope.

**`TG.hs`** is a blurred copy of the heights, made by two passes of a simple smoothing
filter in each direction. It is used for the shading and the colour bands **and nothing
else**; the actual shape of the land keeps the sharp heights.

The reason is worth understanding, because it is the difference between terrain that
reads as landform and terrain that reads as noise. The brightness of each cell is
computed from its slope, and slope is the difference between neighbouring heights. In a
height map sampled at 327 metres, the random sampling error between adjacent cells is
about as large as the real landform. Computing brightness from the raw heights therefore
produces speckle all over every hillside. Blurring the heights before computing the
slope, but drawing the real heights, removes the speckle and leaves the landform.

**`TG.wet`** marks which cells are water. **`TG.sea`** marks which of those are open
ocean, found by starting at the edges of the grid and spreading inward through connected
water. Anything wet but not reachable from the edge is a harbour or a reservoir, and gets
drawn as water; open ocean is left to the background gradient behind everything.

Finally, **`OUTLINE`** records the leftmost and rightmost land in every row, which is a
cheap tight outline of the island used to work out how to frame the view.

## 6.5 Painting the island

`terrain()` paints the heightfield, and it is the single most expensive thing in the
frame, so it is written with care.

It walks the grid **row by row, from the back of the scene to the front**. It can do this
without sorting anything, because the grid was laid out in world space by the Python
script that built it, which means a row of the grid is a row on the screen. This is the
payoff for doing that conversion offline, and it is why the 32,000 cells cost about 8
milliseconds instead of being impossible.

The direction it walks flips depending on the yaw, so that back-to-front stays
back-to-front however the island is turned.

For each cell it works out a colour, by two steps:

- **Which band** of height it is in. There are six, with boundaries at 10, 80, 200, 400
  and 700 metres, running from sand through two greens to three hill colours.
- **How brightly lit** it is, from the slope of the blurred heights against a fixed sun
  direction, quantised into five steps.

So there are 30 possible colours and the shading is **flat**: each cell is a single
colour, with no gradient within it. This is a style choice that pays for itself, because
of what comes next.

**Runs of neighbouring cells with the same colour are merged and filled as one shape.**
With flat shading, long stretches of coastal plain or open hillside come out identical,
so instead of 32,000 small fills the code performs a few hundred larger ones. Open sea is
skipped entirely, since the background gradient is already there.

Finally, wherever land meets open ocean, a vertical wall is dropped down to a fixed
depth. That is what gives the island its slab edge, as though it were a solid model
sitting on the table rather than a sheet of paper.

## 6.6 Everything standing on the island

The props are all generated by code at startup, not placed by hand. They are collected
into one list and sorted by depth, so they paint back to front.

**Substations** get a gravel pad, two small grey cabinets and a status dot, green when
energised and grey when dark.

**Power stations** are individually modelled, each one recognisable: Kahe gets three tall
chimneys and two storage tanks, Kalaeloa a coal heap and one chimney, Waipahu two
chimneys and a block of solar panels, and Schofield, Cogen and Aloha rows of small
engine houses with narrow stacks. Chimneys emit smoke whose density follows the plant's
actual output, so a plant that is turned off stops smoking. Wind turbines spin only when
their site is generating, and their blades are drawn as three triangles rotated about a
hub.

**Downtown towers** are scattered around the four substations flagged as urban, with
Honolulu getting taller ones and more of them.

**Houses** are scattered around every substation in proportion to its demand, up to
thirteen each. Each house is a box with a pitched roof and a window, and the window is
lit or dark depending on whether that substation still has power. When the lights go out
in the model, they go out on the map.

**Trees** are scattered across the lowlands, up to a budget of 900 objects total.

Every one of those is placed by the same test, which rejects a spot that is in the water,
on a slope steeper than a real threshold, too close to something already placed, or too
near a power line corridor. The scattering uses a **seeded random number generator**,
meaning the sequence of "random" numbers is reproducible, so the island looks identical
every time you load the page rather than rearranging itself.

A final small touch: boxes and houses draw **only the two faces turned toward the
camera**, chosen from the sign of the yaw's sine and cosine. There is no hidden surface
removal, so drawing the back faces would simply waste time painting over them.

## 6.7 The power lines

`buildLP()` works out the drawn shape of all 89 branches, and is rerun whenever the view
angle changes.

**Towers** are placed every 2.6 world units along the route, so a long line gets several
and a short one gets none. There are 103 of them in total.

**The conductor is held up between them.** Each intermediate point sits at whichever is
higher: the actual ground beneath it, or the straight line between the two substations.
That second condition is what stops a span crossing a valley from diving down into the
hillside and disappearing. It has a consequence: on 23 of the 103 towers the wire's
attachment point ends up above the real ground, by as much as a third of a tower height.
The code's answer is that the wire should fly and the tower should stand on something, so
the tower's feet go on the actual ground and its legs stretch up to meet the wire.

**The wire sags** between towers, drawn as a shallow parabola in screen space, scaled so
that the sag flattens as the view goes overhead.

**Parallel circuits are fanned out sideways**, each offset perpendicular to the route by
a few pixels, so that four circuits between Pearl City and Waipahu look like four
circuits rather than one thick one. This matters because the lesson repeatedly asks you
to click one of four.

**Transformers** are drawn as a short flat link rather than a sagging span.

## 6.8 Colour, and the moving dashes

Each branch is stroked in a colour taken from its loading, running teal at nothing,
through yellow at 85%, orange at its limit, to red at 125% and above. Branches over their
limit also get a soft red halo that pulses.

**The legend in the corner of the map is the key to that scale**, and it has to agree with
it exactly, which is fiddlier than it sounds. The breakpoints are not evenly spaced, so on
a bar running from 0 to 125% they fall at 0, 48, 68, 80 and 100 per cent of the width, and
both the gradient's colour stops and the tick labels have to be put there by hand. The
labels carry no per cent sign, because the title does: 100 and 125 are only a fifth of the
bar apart, and with signs the two labels collided. The top one reads 125+ rather than 125,
because the colour stops changing there while a cascade takes branches to twice their
limit and beyond, and a scale that ends in a bare 125 implies nothing exists above it.

The crawling dashes that make power look like it is moving are not an animation in any
real sense. The canvas can stroke a line as a dashed pattern with an **offset** saying
where in the pattern to begin, and the dashes move because that offset is advanced a
little each frame, faster when the branch carries more power, and in the direction the
power is flowing.

That mechanism has a trap in it, and the code carries a comment about it. The canvas
remembers the dash pattern and the offset between one stroke and the next. So **every
branch that is not carrying power must explicitly clear both**, or it inherits them from
whichever live branch happened to be drawn before it, and a dead line appears to be
flowing. The convention the page settled on is: a tripped branch is drawn as a static
dashed line, and a branch that is intact but has no power on it is drawn as a faint solid
line.

## 6.9 The order everything is painted in

```
1.  the sea, as a vertical gradient over the whole canvas
2.  the terrain, then substation pads, then prop shadows
3.  every prop, sorted back to front
4.  a dark ellipse over any substation that has lost power
5.  the branches
6.  expanding rings marking events that just happened
7.  text labels, drawn last, in flat screen coordinates
```

Each stage covers the one before it, which is the entirety of the hidden-surface strategy.

## 6.10 Names, and the figures on them

**Nothing on the map is labelled by default**, and arriving at that was a long argument
with the page.

Thirty-one names drawn at once bury the power lines, which are the thing being taught.
The first attempt thinned them by how much screen room each would need, which still left
about a dozen standing over the island at the default view. The current answer is that a
name appears only when it is asked for:

- Point at a substation and it names itself.
- Point at a **line** and both of its ends name themselves, because a line's name is the
  names of its two ends and you need to see where it goes.
- Whatever is selected keeps its name, so the map and the side panel always agree about
  what you are looking at.

There is a subtlety in that, worth recording. The function that works out what the
pointer is on tries lines before substations, because clicking near a line should select
the line. But a pointer resting on a substation is also, inevitably, resting on several
lines that terminate there. So for **naming**, a separate check tries substations first.
Point at a place and it should tell you the place, not one of its wires.

On a touch screen there is no hovering, so there a name comes from tapping. Text on the
page about pointing is written twice, once for a mouse and once for a finger, and the
styling shows whichever matches the device.

**A figure on the end of a name means that place makes power.** All ten generating sites
have one, showing their output as a share of their own limit. It rides inside the name's
box rather than floating beside it, because a bare percentage sitting on its own belongs
to nothing once the name is gone.

The colour of that figure carries the distinction the lesson needs:

- The line colours, cool through warm, for one of the six **controllable** plants, where
  warm means there is nothing left to give.
- Green for a **wind or solar** site, whose output is the weather's and not yours to turn
  up.

Only the controllable six had a figure at first, which read as arbitrary: Haleiwa sat on
the map with 118 MW of wind and no figure at all while Cogen showed one for 13 MW.
Waipahu has both kinds and shows the controllable share, because that is the one with
headroom in it; its 61 MW of renewables appear in the hover card instead.

A related rule in the code: **a plant's spare room is its limit minus its controllable set
point, never its limit minus its total output**, because total output includes wind and
solar. Use the wrong one and Waipahu appears to be generating more than it is allowed to.

## 6.11 Light and dark

The page has two complete colour palettes, one for daylight and one for a dark theme,
covering around 30 named colours each: sea, land at four elevations, sand, water, trees,
walls, glass, roofs, metal, concrete, lit and unlit windows, smoke and conductors. The
page follows the reader's system preference unless they override it, and a watcher
repaints immediately when it changes.

---

# Part 7. The page you touch

## 7.1 The layout

The page is in three bands: a header with the title and three live numbers, the map, and
a side panel. Above 900 pixels of width the panel sits beside the map; below that it drops
underneath and the whole page scrolls as one, which is what a phone gets.

The three numbers in the header are the status (normal, or something worse), the share of
customers who still have power, and how many of the 89 branches are out.

The controls standing on top of the map, for zoom, rotation and undo, are translucent and
muted until you point at them, so they do not compete with the island.

## 7.2 The lesson

The lesson is a list of nine steps held in the code. Each step carries four things: a
configuration for the model, the text of the step, a task with a test for whether you have
done it, and sometimes a help button.

The **configuration** is what makes the lesson reliable. Moving to a step rebuilds the
simulation from scratch using that step's settings, so a step can state as fact what its
own configuration produces. Step 6 can say "the busiest branch is at 83%" because step 6
always starts from the same place.

The **task test** is checked a few times a second. Step 1 is satisfied when you have
selected a line. Step 5 when you have run the contingency check. Step 7, the cascade, is
the interesting one:

> done when at least six branches have tripped from overheating, **and** six seconds have
> passed with no new event, **and** nothing anywhere is still over its limit.

All three conditions are needed. The cascade has a 25-second quiet spell in the middle,
so waiting for a lull alone would declare it finished while it is still running. The last
condition makes sure the closing text, which talks about what was lost, is not shown while
something is still heating up.

The nine steps are: meet the grid, power splits like current, every line has a limit, trip
a line, run the N-1 check, a hot evening at 102% demand, watch the cascade, stop it in
time, and explore freely.

The **Next** button is deliberately quiet until the step's task is done, and only then
becomes prominent. The principle is that the loudest control on the page should always be
the next thing to do.

## 7.3 The clock, and why there is no pause button

**The model always runs, in real time, and there is no way to stop it.**

There used to be a Run/Pause button, a Step to next event button, and a speed control.
All three are gone, and the reasoning is recorded because it is the kind of decision that
gets reversed by accident:

- *Step to next event* ran until something happened and then stopped. In a model where
  almost every second is uneventful, this mostly meant stopping the clock.
- *Pause* and *Speed* were two more controls to work out before any power systems could be
  learned at all.

The bar under the map now holds Undo and Reset step and nothing else. The frame loop
accumulates real elapsed time and runs the model forward in fiftieth-of-a-second steps to
catch up, except while a contingency sweep is animating or a preview is pinned.

There is no paused state anywhere in the code, and **nothing may reintroduce one**,
because no control exists that could resume from it. Undo used to pause the model, and
had to be changed when the pause button was removed.

The consequence for the reader is that step 7's cascade takes about **80 seconds of real
time to watch**, with a 25-second silence in the middle. The step's text says so
explicitly, because a reader with no speed control needs to be told that the pause is the
model and not the page having frozen.

## 7.4 Undo

Undo **keeps complete photographs of the entire simulation**, not a list of changes to
reverse.

The reason is that there is no such thing as undoing one branch in this model. Tripping a
branch starts a cascade: by the time you want it back, sixteen other branches have
tripped, twenty-three events have been logged and a great deal of load has been shed.
Putting the one branch back would not put any of that back.

This is where the dullness of the state object pays off. Because `S` contains nothing but
plain numbers, lists and objects, with no behaviour hidden inside it, the browser can make
a complete deep copy of it in one instruction. Undo is a stack of up to 24 such copies.
Pressing it swaps the current state for the previous photograph, and everything, the
branches, the events, the shed load, comes back exactly as it was.

Restoring a photograph needs three pieces of bookkeeping: the event log is marked for
redrawing, the count of events already announced is reset so that restored events do not
replay their visual effects, and any pending preview or animation is cleared.

Slider changes are deliberately **not** on the undo stack. They are reversible by dragging
back, and changing the demand rebuilds the simulation anyway.

## 7.5 Two logs, which are not the same thing

The bottom of the side panel holds two lists, and the distinction between them was a
considered decision.

**What happened** is the model's own record: every trip, split, shed and blackout, with
timestamps. It belongs to the simulation, so it is wiped whenever the simulation is
rebuilt.

**What you did** is your record: your own actions, numbered, newest first. It **survives**
a rebuild, which is the point. Changing the demand rebuilds the model and wipes the event
log, and without this list it would also erase any evidence that you were the one who
changed the demand.

Repeated actions of the same kind coalesce into one line, so dragging a slider leaves one
entry rather than forty. But only the newest entry can coalesce, so if you trip a line
between two drags, the record correctly shows two separate slider movements with a trip
between them. An action you undo is **struck through rather than deleted**, because the
fact that you tried it is part of the record.

Above 900 pixels the side panel is split in two, with the lesson scrolling in the upper
part and both logs pinned to the bottom, taking at most 52% of the height. This exists
for one specific reason: step 7 asks you to follow the cascade in the event log, and when
everything was in one scrolling column that log sat 183 pixels below the fold behind 545
pixels of scroll. It was never on screen while the cascade it described was happening.

## 7.6 The panels

**Selected** shows whatever you have clicked. For a branch: its two ends, its voltage
level, its limit, what it is carrying in MW and MVAr and therefore MVA, a loading meter, a
heat meter, and a list of where its flow would go if it tripped. Plus a button to trip it,
or if it is already out, one to put it back.

For a substation: its voltage in per unit and in kV, how many of its customers have power,
its plant output against capacity with the spare figure, its wind and solar separately,
and every branch landing there with its loading.

**The hover card** is a smaller readout that follows your pointer without needing a click.
It shows voltage, demand, fuel and plant output, spare, renewables, reactive output
against the machines' limits, power factor, and how many branches land there. It is a
strict subset of the Selected panel and reads from the same numbers, so the two cannot
disagree. It is hidden entirely on a touch screen, where there is no hovering.

Its treatment of **power factor** is a small example of the page's general attitude. At a
site that only draws power, the power factor is 1.00 by construction, because this case
has no reactive load. Rather than print "1.00" as though it had been measured, the card
says "1.00, no VAr load".

## 7.7 Clicking, and the four-pixel rule

Selection happens when you release the pointer, and only if it moved four pixels or less
since you pressed. That one condition is what lets the same mouse button both select
things and drag the map without the two interfering.

Right-clicking a branch trips it, which is the same operation as the panel's button and
carries the same guards: it must be in service, energised, and there must be no preview
on screen. Right-clicking a branch that is already out closes it again instead.

## 7.8 The tour, and the first card

The **tour** is six stops explaining how to drive the page, as opposed to the lesson,
which is about power systems. It dims everything with a single dark shape that has
rounded holes cut in it over the controls being described, and parks a card beside the
hole, or low inside it when the target is too large to stand beside, as the map is. A
target that is not on screen at the current width drops out of the tour by itself.

The **first card** is what a new reader actually meets, and it is not the tour. It is one
card saying what the page is, how long it takes, what you will do and what it assumes you
know, with two buttons: start the lesson, or show me the controls first.

The reasoning is recorded: opening with six stops about how to tilt an island put
mechanics before motivation, and left three competing calls to action on screen at once,
the tour's Next, the step's task and the lesson's Next.

## 7.9 Remembering where you were

The page remembers four things in the browser's local storage: which step you were on,
whether you have seen the welcome card, whether you have seen the tour, and whether you
have figured out dragging (which retires the gesture hint). Every one of those reads and
writes is wrapped so that a browser with storage disabled simply carries on.

Progress is also mirrored through a hot-reload mechanism, so that the page can be edited
and reloaded without losing your place.

---

# Part 8. How we know it is right

## 8.1 What testing means here

There is no test framework, nothing to install, and no red or green result. The tests are
plain programs that print numbers, and a human reads those numbers against the known-good
values recorded below. For a model like this that is more useful than a pass or fail,
because what you want to know is not merely "did it work" but "is the answer still the
same answer".

They run outside a browser, using **Node**, a program that runs JavaScript on its own.
This is only possible because `engine.js` never touches the screen.

## 8.2 The test with a right answer

```sh
node oahu/tests/acref.js
```

This is the important one. Recall from 4.1 that the case ships with a published solved
state, which is somebody else's correct answer. This test feeds the engine the case's own
power injections and compares its solution against that published one, bus by bus and
branch by branch.

Measured on the current code:

| | Result | Expected |
|---|---|---|
| converged | yes, in 8 iterations, slack bus Waipahu | |
| largest voltage error | 0.0000530 per unit, at Kahuku | about 5e-5 |
| largest angle error | 0.00390 degrees, at Kahuku | |
| largest branch error | 0.0574 MW, on Laie-Wahiawa | under 0.06 MW |
| largest reactive error | 0.0398 MVAr | |
| slack generation | 373.98 MW, the case says 374.00 | |
| total losses | 18.38 MW, the case says 18.39 | |
| voltage range | 0.9749 to 1.0034 per unit | |

Five decimal places on voltage and six hundredths of a megawatt on every one of 89
branches. **What runs in the page is the published case, not an approximation of it.**

One detail in the test: the published angles are measured from a different reference bus,
so the test takes out the constant offset of 2.1 degrees before comparing. Angles are only
ever meaningful as differences.

## 8.3 The behaviour tests

```sh
node oahu/tests/cascade.js 1.0        # contingency scan at normal demand
node oahu/tests/cascade.js 1.02       # at 102%, plus the cascade each violation causes
node oahu/tests/cascade.js 1.02 55 0  # one run: 102% demand, branch 55, operator off
node oahu/tests/cascade.js 1.02 55 1  # the same, operator on
```

These print what actually happens. The values below are the calibration the lesson depends
on, and every one was re-measured against the current code.

**At normal demand.** The busiest branch sits at 80%. The lowest voltage anywhere is
0.9749. Two outages would split the grid, both of them single radial lines to small areas,
which planners accept. Two outages cause a violation, and they are the same pair in
mirror image: losing either Haleiwa-Wahiawa circuit puts the other at 100.07%, just over
its limit. The lowest voltage left by any single outage is 0.9523, at Mililani, when the
Mililani-Waipahu line is the one lost. The Pearl City-Waipahu circuits go from 78 to
99 MVA when one of the four is lost.

So the grid is N-1 secure at normal demand, with nothing whatever to spare.

**At 102% demand.** Eight outages now cause a violation. The grid is not N-1 secure, and
nothing has failed yet. This is the content of lesson step 6, and the reason it is called
"a hot evening". Two per cent is a deliberately small number: the point is not that the
grid breaks under extraordinary load, but that it stops being secure barely above the
demand it was planned for.

**The cascade.** Tripping Pearl City-Waipahu #1, which is branch index 55, at 102%
demand:

- 16 branches end up out of service.
- 23 events are logged, 15 of them trips.
- 18.3% of demand is still served, so 947 MW of 1,159 is lost.
- The three surviving parallel circuits all land on 101% and all three trip within a
  tenth of a second of each other, at 35.3 seconds. One per cent over a limit is a slow
  overload, and that half minute of apparently nothing happening is the model being
  honest about thermal time constants rather than the page having stalled.
- The last event is at 84.1 seconds, and the step's completion test fires six seconds
  later at 90.2.
- There are two lulls, not one: 15.8 seconds after the island splits at 50.1, and
  17.2 seconds from 65.9. Neither is the end, which is why the completion test asks for
  quiet **and** for nothing still over its limit.

**Stopping it.** With the automatic operator on, it raises Kalaeloa and lowers Waipahu by
40 MW at 3 seconds, and the run finishes with **100% of customers served and one branch
out**. By hand, any shift of about 15 MW or more works, and there is no upper edge: the
slider stops at 65 MW because that is every megawatt of spare capacity Kalaeloa has, and
a reader can see the figure in the plant list on the same screen. You cannot move more
power to a plant than it is able to make.

## 8.4 The terrain test

```sh
node oahu/tests/terrain.js
```

Checks the height map is sane: 221 by 145 cells at 327 metres, 32,045 bytes, 48.2% of them
land, highest cell 1,195 metres against Mount Kaala's real 1,220, all 31 substations on
dry land, and the middle of Pearl Harbour reading as water.

Those last two checks exist because the harbour is hand-carved and a mistake in the
outline would be easy to make and hard to spot, and they have already earned their keep.
When the hand-estimated substation coordinates were replaced with the case's own, the
substation check failed at once: the real Ewa Beach sits about a kilometre inside where
the hand-drawn harbour outline had put water. The coordinate was data and the outline was
somebody's approximation, so the outline moved.

## 8.5 Checking it in a real browser

Some things can only be tested by actually driving the page: that clicking works, that the
layout survives a phone-sized window, that nothing crashes mid-cascade. That is done with
**Playwright**, a tool that controls a real browser from a script.

Playwright is deliberately kept **out of this repository**, because adding it would mean
adding the dependency machinery the project does without. It is installed in a scratch
folder elsewhere and pointed at the Chrome already on the machine.

Three things reliably catch people out:

- **The welcome card opens by itself** on a fresh browser profile, and it is modal, so
  every test must close it first or every subsequent click lands on the dialog.
- **Clicking a substation usually selects a line**, because the hit test answers lines
  first and any click at a substation's centre is also on top of the branches terminating
  there. Tests have to try a ring of offsets around it.
- **The cascade must be run all the way to the end.** It does nothing at all for its
  first 34 seconds, then goes quiet twice more, for 16 and 17 seconds, before resuming,
  and that silence once hid a crash in the event log. The lesson learned: every category
  of event must have a matching label defined, or rendering the log throws.

Light theme, dark theme and a 420-pixel-wide phone layout should all be checked.

---

# Part 9. Rules for anyone changing it

These are the things that are easy to break and expensive to notice.

**About the model**

1. A branch's loading is its MVA divided by its rating. Never its MW.
2. A plant's spare room is its limit minus its **controllable** set point, never minus its
   total output, which includes wind and solar.
3. Do not add reactive load to the case. It has none, by construction, and the test that
   proves the solver correct depends on that.
4. Never hand-edit `data.js` or `terrain.js`. Regenerate them.
5. `engine.js` stays free of anything to do with the screen, and free of `let` and `class`
   at the top level, or the tests cannot reach it.
6. A solve that fails to converge is voltage collapse. Do not paper over it.

**About the drawing**

7. Anything drawn inside an object must not add the ground height itself. The drawing loop
   has already done it.
8. Every branch carrying no power must explicitly clear both the dash pattern and the dash
   offset.
9. The vertical exaggeration goes through the ground-height function. Only the metres
   conversion and the steepness test may know the number.

**About the page**

10. Nothing may reintroduce a paused state. No control exists that could resume from one.
11. The About dialog opens as one line and a version, with everything else folded away. It
    was a long scroll once, and a reader who has to scroll to reach the first paragraph
    does not read it.
12. On-page text is for undergraduates who know Kirchhoff's current law and Ohm's law and
    nothing about power systems. Plain sentences, sentence case, no em dashes.
13. The version number lives in `ui.js` and is what the About box shows. Bump it for
    anything a reader would notice, and name that version in `CHANGELOG.md`.
14. Rebuild `index.html` and commit it alongside any change to the pieces.

---

---

# Part 10. The second explainer

## 10.1 In one paragraph

Open `carolina/index.html` and you get a diagram of a power network with two substations
on it, drawn on tilted ground: a coalfield and a city, joined by one line. Beside it is a
eleven-step lesson. It is not about anything breaking. It is about money: why a megawatt
of electricity costs $20 in one place and $80 in another on the same grid at the same
instant, and why that is not anybody overcharging. A few steps in, each substation starts
standing as tall as its own price, and the two stop being the same height. Then a third
appears and the answer changes; four steps after that it
becomes a 500-bus model of South Carolina, where the thing you worked out on two
substations is still exactly what is happening.

As with Oahu, nothing is pre-recorded. Every price on the page is calculated when you
move the slider, by solving an optimisation problem over the costs of every generator
and the capacity of every line.

## 10.2 Why it exists separately from Oahu

`oahu/` answers the question "what happens when a line fails?" `carolina/` answers "what
does a line being full do to the price of electricity?" They are different subjects
taught to the same audience, and they share no code at all, deliberately. The Oahu model
solves AC power flow, where the question is whether the grid can stand up. The Carolina
model solves a DC optimal power flow, where the question is what the cheapest way to run
it costs. Trying to make one program do both would have made both worse.

What they do share is one idea, and it is the one in
[2.3 Power does not choose a route](#23-power-does-not-choose-a-route). If you have not
read that section, read it now; everything in this half depends on it. In Oahu it
explains why removing a line overloads others. Here it explains why a single full line
changes the price of electricity at five hundred different places.

## 10.3 Why the lesson starts on two buses

This was not the first design. The first version opened on all 500 buses, and it did not
work, for a reason worth recording.

A 500-bus network can **show** you congestion. It cannot **teach** it. The page can
colour the map and tell you that one line being full is why the prices differ, but with
597 branches you have no way to check that claim. You are taking the solver's word for
where the power went. And the single most important idea in the subject, that power uses
every path at once so holding back one line changes what generators nowhere near it can
sell, is exactly the claim you cannot check.

On three buses you can check it. You can count the megawatts on each line, confirm they
split two to one, and work out every price on the page with a pencil. So the lesson now
starts small and the real case becomes the payoff rather than the opening: *the thing
you just worked out by hand is what is happening here, to five hundred buses at once.*

There is a second reason it starts at **two** buses rather than three. The triangle was
doing two jobs at once: showing that a full line splits the price in two, and showing
that power takes every path. Those are separate ideas, and the second is only
surprising if you have already met the first. Two buses have one line and therefore no
path to choose, so they teach the first idea cleanly and give the intuitive answer. The
triangle then gives a *different* answer to the same question with the same generation,
and the only thing that changed is the existence of a second route. See
[11.4](#114-two-buses-then-three-worked-out-by-hand).

---

# Part 11. The market ideas you need first

This part is the counterpart of [Part 2](#part-2-the-power-grid-ideas-you-need-first).
It assumes you have read 2.3, and nothing else.

## 11.1 Generators cost different amounts to run

A power station costs money to build and money to run, and those are separate. The
building cost is spent and gone. What matters minute to minute is the **running cost**:
what it costs to produce one more megawatt hour, which is mostly fuel.

That number varies enormously. Water through a turbine and sunlight on a panel cost
nothing at all once the thing is built. Nuclear fuel is cheap per unit of energy. Coal
costs more. Natural gas costs more still. In the South Carolina case the figures are
hydro and solar at $0, nuclear between $5.87 and $9.28, coal between $19.00 and $21.73,
and gas between $24.29 and $27.73 a megawatt hour.

## 11.2 The merit order, and what sets the price

If you need 5,000 MW and you have 9,000 MW of plant, you do not run all of it. You run
the cheapest first and keep switching more on until supply meets demand. Sort the fleet
by running cost and fill from the bottom, and you have the **merit order**. The page
shows it as the stack labelled *What is running*.

Now the central question. You have just met demand. What is a megawatt of electricity
worth?

Not the average of what it cost to make. The answer is **what one more megawatt would
cost**, which is the running cost of the last generator you had to switch on: the
**marginal** unit. Everyone is paid that, including the hydro station that cost nothing
to run.

This strikes most people as wrong the first time, and it is worth being clear about why
it is not. A price is a statement about the next unit, not the last one. If you want one
more megawatt, somebody must burn more gas, and that is what it will cost you. The gap
between that price and a cheap plant's running cost is not a windfall; it is how the
cheap plant pays back what it cost to build. A system that paid every generator its own
running cost would never get anything built.

## 11.3 What a full line does to all of this

Everything above assumed the power can get to where it is wanted. Lines have limits, as
[2.6](#26-why-lines-have-limits-and-why-they-do-not-trip-instantly) explains, and once a
line is at its limit nothing more can be pushed through it.

Here is what that does. Suppose the cheap generator is behind a line that is full. You
want one more megawatt. You cannot simply run the cheap plant harder, because by 2.3 a
fixed share of its output goes down that full line, and there is no room. So you must
run something dearer instead, somewhere else.

The consequence is that **there is no longer one price**. The cost of one more megawatt
now depends on *where* you want it, because where you want it determines which
generators can actually reach it. Every bus on the network gets its own price. That
price is called a **locational marginal price**, usually shortened to LMP, and it is the
subject of the whole explainer.

## 11.4 Two buses, then three, worked out by hand

### Two buses

Start with the simplest congested network there is. A coalfield that will sell power at
$20 a megawatt hour, a city that needs 120 MW and has a gas plant of its own that wants
$50, and **one line** between them, able to carry 60 MW.

There is nothing to work out about where the power goes: there is one route. The
coalfield delivers what the line allows, 60 MW, and the gas plant in the city makes the
other 60.

The prices follow directly. At the coalfield, one more megawatt costs $20, because the
coalfield is standing there with 140 MW spare. In the city, one more megawatt cannot
come from the coalfield, because the line is full, so it comes from the gas plant and
costs **$50**. Two prices, $20 behind the line and $50 in front of it, and **the city
pays what its own dearest plant charges.**

That is the answer anyone would guess, and guessing right is its purpose. Hold on to the
$50.

The money: the city pays `120 x $50 = $6,000`, the generators are paid
`60 x $20 + 60 x $50 = $4,200`, and the $1,800 difference is the congestion rent. The
line's shadow price is $30 and it carries 60 MW, which is the same $1,800 again.

### Three buses

Now move the gas plant out of the city. It is 80 km away with its own line, so there are
three buses and three lines, all with the same reactance. Demand is still 120 MW and the
coalfield's direct line still stops at 60 MW.

First, how the power splits. Send power from the coalfield to the city and it has two
routes: the direct line, and the way round through the gas plant, which is two lines
instead of one and therefore twice the reactance. By the current-divider rule in 2.3,
the direct line takes **two thirds** and the way round takes **one third**.

Now put a limit on the direct line of 60 MW. Writing `Pa` for what the coalfield makes
and `Pb` for the gas plant:

```
flow on the direct line  =  (2/3) Pa  +  (1/3) Pb       both plants feed it
            Pa  +  Pb    =  120                        demand must be met
```

The second term needs explaining. Power injected at the **gas plant** also puts flow on
the coalfield's direct line, one third of it, because it too divides between the two
routes to the city. This is 2.3 again, and it is why you cannot reason about one line in
isolation.

Setting the first equation to 60 and solving gives `Pa = 60` and `Pb = 60`. The coalfield
is held to 60 MW with 140 MW of capacity standing idle, and the gas plant, at two and a
half times the price, makes the other half.

Now the prices. Ask the question that defines a price: what does one more megawatt in
the city cost? You cannot answer "the gas plant's $50", because turning the gas plant up
by 1 MW adds a third of a megawatt to a line that is already full. The only way to
deliver one more megawatt to the city without overloading anything is:

```
+2 MW at the gas plant     puts +2/3 MW on the full line
-1 MW at the coalfield     takes -2/3 MW off it
                           net change on the full line: zero
                           net delivered to the city:   1 MW
```

which costs `2 x $50 - 1 x $20 = $80`. So the city's price is **$80: more than either
generator on the system charges**. Nobody is overcharging. That is genuinely what the
next megawatt costs.

The same question asked at the other two buses gives $20 at the coalfield and $50 at the
gas plant, because at each of those you can simply run the plant standing there.

### What changed, and what did not

Compare the two networks at the same 120 MW of demand:

|  | two buses | three buses |
|---|---|---|
| coalfield makes | 60 MW | 60 MW |
| gas plant makes | 60 MW | 60 MW |
| the full line carries | 60 of 60 MW | 60 of 60 MW |
| price in the city | **$50** | **$80** |
| the full line is worth | $30/MWh | $90/MWh |
| congestion rent | $1,800/h | $5,400/h |

**The dispatch is identical.** The same generators produce the same megawatts and the
same line is full to the same degree. Everything in the top half of that table matches,
and everything in the bottom half does not.

The entire difference is that on three buses the power has a second route, so an extra
megawatt from the gas plant puts a third of itself on the line that is already full, and
the cheap plant has to be backed off to make room for it. That is what the $30 extra is.
This is the single most important thing on the page, and
[`tests/toy.js`](#161-the-test-with-a-right-answer-at-two-and-three-buses) asserts every
row of that table so the two networks cannot drift apart.

## 11.5 The shadow price of a line, and where the extra money goes

The city pays `120 x $80 = $9,600` an hour. The generators are paid the price at their
own bus: `60 x $20 + 60 x $50 = $4,200`. Those do not match, and the $5,400 difference
is real money that has to go somewhere.

It is called the **congestion rent**, and it belongs to whoever owns the line that is
full. In a real market it is paid out to the holders of financial transmission rights on
that line. It is not profit for anybody who ran a power station.

There is a second way to arrive at the same $5,400, and it is the one the model actually
uses. Ask: if that line could carry one more megawatt, how much would the whole system
save? Redo the arithmetic of 11.4 with a limit of 61 MW instead of 60 and you get
`Pa = 63` and `Pb = 57`: three megawatts move from the gas plant to the coalfield, not
one, because only a third of each extra megawatt from the coalfield shows up as extra
flow on that line. The saving is `3 x ($50 - $20) = $90`.

That number is the line's **shadow price**, written with the Greek letter mu, μ. It is
$90 per megawatt hour. Multiply it by what the line carries: `$90 x 60 MW = $5,400`.
The same figure as the money left over, arrived at from the other end.

This is not a coincidence, it is an identity that holds on every network, and
[`tests/sweep.js`](#163-the-audit) checks it on every case the page can produce. It is
also the most useful single number in grid planning: μ is what an extra megawatt of
capacity on that specific line would be worth per hour, which is how you decide what to
build.

The formula tying it all together, which is the whole model in one line:

```
price at bus i  =  lambda  -  sum over every full line k of  ( mu_k  x  PTDF_i,k )
```

`lambda` is what one more megawatt costs at a chosen reference point. `PTDF_i,k` is the
share of an injection at bus i that lands on line k: the two thirds and one third from
2.3, generalised. With nothing full, every μ is zero and every bus sees the same price.
**One full line is enough to give all five hundred buses a different one.**

## 11.6 Two warnings about lambda

Both of these caused real errors on the page before they were understood.

**Lambda depends on where you measure it.** It is the price at the reference bus, which
is an arbitrary choice. The bus *prices* do not depend on that choice, but lambda does.
On the three-bus triangle the reference happens to be the city, so lambda is $80, the
dearest price on the network. The page therefore does not show a "system price" at all
on the small networks, and colours them relative to the middle of their own range
instead of relative to lambda.

**With congestion there is no single price being "set" by anybody.** A panel that says
"setting the price: gas, at $86" is wrong when the gas plant charges $50; $86 was
lambda. The page now reports the marginal unit's own cost and calls it the dearest unit
running whenever a line is full.

---

# Part 12. Every file in `carolina`

## 12.1 The folder

```
carolina/
  index.html     253 KB   the whole explainer, built; this is what you open
  head.html      3.2 KB   <head>: fonts, colours, the description search engines read
  body.html       15 KB   the page's structure and all its layout styling
  data.js         73 KB   the 500-bus South Carolina network, generated
  terrain.js      32 KB   the height of South Carolina, generated
  toy.js         5.3 KB   the two, three and six-bus networks, written by hand
  engine.js       17 KB   the model: no drawing, no page, just the mathematics
  ui.js          105 KB   the diagram, the panels and the lesson
  build.sh       843 B    glues the seven files above into index.html
  tools/
    prep_sc.py    10 KB   builds data.js from the published case files
    mkterrain.py 7.6 KB   builds terrain.js from public elevation tiles
    mkref.m      1.9 KB   asks MATLAB for the right answer, for the test to check
  tests/
    toy.js        10 KB   the small networks against arithmetic done by hand
    opfref.js    6.3 KB   the big network against MATLAB
    sweep.js     4.6 KB   32 cases audited for self-consistency
    ref.json      15 KB   MATLAB's answer, saved
```

The arrangement is the same as Oahu's, for the same reasons given in
[3.2](#32-pieces-and-the-page-built-from-them) and
[3.3](#33-what-buildsh-does): you edit the small files, run `sh carolina/build.sh`, and
it concatenates them into one self-contained `index.html` that needs no server, no
installation and no internet beyond a font. **Never edit `index.html` by hand**; the
next build will overwrite it.

## 12.2 The one difference from Oahu's build

Oahu's build line reads `data.js terrain.js engine.js ui.js`. Carolina's reads
`data.js terrain.js toy.js engine.js ui.js`. `toy.js` has to come before `engine.js` for
the same reason all of them do: the browser reads the file top to bottom, so a thing must
be written down before anything uses it.

## 12.3 What is in `toy.js`

A hundred lines, written by hand, holding the three small networks in exactly the same
shape as the generated `data.js` uses:

```js
const NET_3 = {
  name: 'Three buses', toy: true,
  subs:  [ ... where each place sits, in kilometres ... ],
  buses: [ ... what is at each place: its demand, its voltage ... ],
  br:    [ [from, to, reactance, limit_MW, isTransformer], ... ],
  gens:  [ { bus, fuel, pmax, pmin, cost blocks }, ... ]
};
```

Because the shape matches, the same model code and the same drawing code take all three
networks without knowing which is which.

Two deliberate simplifications make the small networks' arithmetic clean. Every unit has
`pmin: 0`, so no generator is forced to keep running at some minimum, and every unit has
a single cost block, so its running cost is one number rather than a curve. The real
case has neither luxury, and [13.4](#134-two-things-the-real-case-has-that-the-toys-do-not)
says what that costs.

---

# Part 13. Where these numbers came from

## 13.1 The big network: a published synthetic case

The 500-bus network is **ACTIVSg500**, built at Texas A&M under the ARPA-E GRID DATA
programme. The same programme produced the Hawaii case that Oahu uses, described in
[4.1](#41-the-grid-a-published-test-case), and for the same reason: real utility network
data is not public, because a complete map of where to cut a state's power supply is not
something anyone publishes.

So these cases are **synthetic**. The generators, lines and substations are invented, but
the statistics are matched to real systems and the substations are placed on real
coordinates, here across South Carolina. The result looks and behaves like a utility
network and is nobody's actual one. It is published under CC BY 4.0, which permits
redistribution with attribution, and the citation is in the comment at the top of
`data.js`.

What it contains: 500 buses at 208 substations, 597 lines and transformers, 56
generating units, 7,751 MW of demand against 8,864 MW of capacity. The fleet is 35 hydro
units, 9 coal, 6 gas, 5 nuclear and 1 solar. Unlike the Hawaii case it comes with
**cost curves**, which is the only reason this explainer could be built on it at all.

## 13.2 `prep_sc.py`, and joining two files

Two files from the published case are read, by `python -I carolina/tools/prep_sc.py`:

- `case_ACTIVSg500.m`, a MATPOWER case file, holding the network, the generator limits,
  the cost curves and the fuel type of each unit.
- `ACTIVSg500.aux`, a PowerWorld export, holding the latitude and longitude of each
  substation.

Neither has everything. The MATPOWER file knows the electrical network but not where
anything is; the PowerWorld file knows where everything is but is not the thing the
numbers come from. The script reads both, joins them on bus number, projects latitude
and longitude to kilometres, and writes `data.js`. It uses nothing but the Python
standard library, the same rule as Oahu's tools.

One wrinkle worth recording. Several buses share a substation, and if they are drawn at
exactly the same point they overlap into one blob. The script spreads the members of a
substation about 2 km apart so they can be told apart when you zoom in.

## 13.3 Bending the cost curves straight

The case gives each generator's cost as a **quadratic**: a curve, because a plant gets
slightly less efficient as you push it harder. The model in Part 14 is a *linear*
program, which by definition cannot handle a curve. So each curve is approximated by a
few straight segments, which is what MATPOWER's own `poly2pwl` routine does, and
`prep_sc.py` carries a replica of it.

How many segments? That was measured rather than guessed, by solving the same case at
three settings and comparing prices against the original curves:

| points per curve | worst price error |
|---|---|
| 3 | $0.2623 |
| 5 | **$0.0161** |
| 9 | $0.0512 |

Five. Three is visibly wrong and nine is not better, because more segments on a curve
that is nearly straight mostly adds arithmetic. The result is 86 cost blocks across 56
units; 41 units turn out to have a straight-line cost in the source data and need only
one block each.

`tests/ref.json`, the answer the test checks against, is generated at the same five
points, so the test compares like with like rather than charging the engine for an
approximation it was told to make.

## 13.4 Two things the real case has that the toys do not

**Minimum output.** Every unit in the real case has a `pmin`, a level it must hold while
it is running. Deciding which units to switch off overnight is a separate and much
harder problem called unit commitment, which this model does not solve. The consequence
is visible on the page: coal and gas never fall to zero however cheap demand gets,
because they are pinned at their minimums. The About box says so.
The hand-made networks give their units no minimum, which is part of why their numbers
come out whole.

**Standing cost.** A generator's cost curve has a constant term: what it costs to be
switched on at all, before producing anything. The page's *cost of running the fleet*
includes it, which means that at low demand that figure is **larger than everything
demand pays**. This is not an error and it is not unique to this model; it is a real
feature of electricity markets, and the reason capacity markets exist. The About box
explains it. The panel is carefully not labelled "fuel".

## 13.5 The small networks: chosen, not derived

The two-bus network is the smallest thing that can be congested at all, and its numbers
are the triangle's so that the two can be compared directly: same costs, same demand,
same 60 MW limit. That is what makes the identical-dispatch comparison in
[11.4](#114-two-buses-then-three-worked-out-by-hand) possible.

The three-bus network was designed backwards from the arithmetic. The reactances are
equal so the split is exactly two to one; the limit is 60 MW and demand 120 MW so both
units land on exactly 60; the costs are $20 and $50 so the shadow price is exactly $90
and the prices exactly $20, $50 and $80. Every number a reader sees is a whole one,
because a lesson that asks you to check the arithmetic should not ask you to check
$83.47.

### The six-bus network, and why the lesson stopped using it

The six-bus network is the same triangle with a wind farm, a junction and a second town
hung off it, so the reader meets the first network again inside the second. Its ratings
were tuned, by running them, until three specific things happened:

- the junction, which has no generator and no demand, has a price of its own, $26
- the wind farm, which is free to run, is worth **$0**, because the line out of it is
  full and an extra megawatt of wind has nowhere to go
- widening the first full line **moves the bottleneck** to a different line rather than
  ending congestion, and in doing so makes the city cheaper, $86 to $27, and the town
  dearer, $38 to $73

The layout was also chosen so that **no two lines cross**. The town sits where it does
for that reason alone; it was somewhere else first, and its line cut across another.

**The lesson no longer visits it.** It had three steps of its own and the lesson is
shorter for losing them. The junction's price is a footnote; the stranded wind farm is
the triangle's own lesson over again, $0 at a wind farm in place of $20 at a coalfield
that also cannot sell what it has; and the moving bottleneck, which was this network's
best reason for existing, the 500-bus case now demonstrates in its last step with real
figures the reader can read off the header. Four networks meant learning a new picture
four times to be told three ideas.

The network and its tests stayed. Twenty-odd hand-derived numbers that the solver has to
reproduce are a cheap second opinion, and `tests/toy.js` still checks every one of them.
Nothing on the page draws it.


---

# Part 14. The model: a linear program

`carolina/engine.js` is 403 lines and holds the whole thing. Like Oahu's engine it obeys
the rule in [5.1](#51-the-rule-this-file-lives-under): **no drawing, no page, nothing
that assumes a browser.** That is what lets the tests load it directly in Node.

## 14.1 What is actually being asked

Oahu's model answers a question with one right answer: given who is generating what,
where does the power go? Carolina's asks something different. Given what every generator
*could* produce and what every line *can* carry, **what is the cheapest way to meet
demand?** There are billions of answers and the model has to find the best one.

That kind of question is an **optimisation**, and this particular shape of it is a
**linear program**: minimise a total cost, subject to a list of requirements, where cost
and requirements are all straight-line relationships. Linear programs are one of the
genuinely solved problems of computing. There is an algorithm, the **simplex method**,
that finds the exact best answer in a predictable amount of time.

The requirements here are:

- **balance**: everything generated equals everything consumed
- **unit limits**: no generator above its maximum or below its minimum
- **line limits**: no line carrying more than its rating

and the thing being minimised is the total cost of fuel.

## 14.2 Why it is not written down the obvious way

The obvious way is to make every voltage angle in the network a variable and write
Kirchhoff's laws as constraints. On 500 buses that is a program with several thousand
rows, which is slow enough that dragging a slider would stutter.

So the network is **eliminated first**, in three steps:

**Factorise once.** `factor(out)` builds the susceptance matrix, which is the DC
equivalent of the Y bus in [5.7](#building-the-y-bus), strikes out the reference bus's
row and column, and does an LU decomposition of it: a one-off piece of arithmetic that
makes every later question about this network cheap. It is 499 x 499, about 2 MB, and
takes roughly 24 ms. It is redone only when the topology changes, which means when a
line is switched out, not when a slider moves.

**Ask it one question at a time.** With the factorisation in hand, `branchFlows` works
out every line's flow from any pattern of injections with one back-substitution.
`ptdfRow(F, k)` gets one row of the PTDF matrix, the share of an injection at each bus
that lands on line k, the same way. The full PTDF matrix is 597 x 500 and is never
built; only the handful of rows actually needed.

**Only constrain what overloads.** This is the trick that keeps the program small, and
it is called **lazy constraint generation**:

```
dispatch purely on price, ignoring the network entirely
loop:
    work out what that does to every line
    if nothing is over its rating, stop: this is the answer
    give each overloaded line a row in the program
    solve again
```

Almost every line in a real network is nowhere near its limit, so almost none of them
need a row. The loop is capped at 12 passes and in practice takes one or two. **The
program the simplex method actually sees on the 500-bus case is 86 columns and 2 rows.**

## 14.3 The cost blocks

`blocks(S)` turns the fleet into the program's columns. Each unit becomes a fixed floor
at its minimum output, which the program does not get to choose, plus one column per
cost block above it, each with a width in megawatts and a price.

The blocks of a single unit have **increasing** prices, because they came from a curve
that bends upward. That means they need no constraint forcing them to be used in order:
the optimiser will always take the cheap block first because it is cheaper. Getting that
for free is why the piecewise linearisation in
[13.3](#133-bending-the-cost-curves-straight) is worth doing this way.

## 14.4 Simplex, and why not something else

`lp()` is a bounded-variable revised simplex with Phase 1 artificials and an explicit
basis inverse. Three pieces of jargon, each doing a job: *bounded-variable* means each
column knows its own minimum and maximum rather than needing two extra rows apiece;
*Phase 1* is a preliminary solve that finds any valid answer before looking for the best
one, and is how the model discovers that there is no valid answer at all; the *basis
inverse* is kept explicitly because the program is small enough that this is simpler and
quicker than the alternatives.

It matters that this is simplex and not an **interior-point** method, which is the other
standard family and is usually faster on large problems. The reason is **degeneracy**.
In this case several generators have identical running costs, so there are many
different dispatches that cost exactly the same. An interior-point method, asked to pick
between equally good answers, returns something in the middle of them all. Simplex
returns a corner. A corner is a real dispatch that a real operator could instruct;
the middle of a set of them is not, and neither are the prices that come with it.

This had a practical consequence. MATPOWER's default solver for this problem is an
interior-point method called MIPS, and when the reference answer for the test was
generated it had to be told explicitly to use it, after its first choice failed. Section
[16.2](#162-the-test-with-a-right-answer-at-500-buses) covers what that does to the
comparison.

## 14.5 Pulling the prices out, and the sign error that hid

Solving the program gives the dispatch. The **prices** come out of the same solve as a
by-product, in the form of the dual variables: `lambda` for the balance row and `mu_k`
for each line row. They go into the formula from
[11.5](#115-the-shadow-price-of-a-line-and-where-the-extra-money-goes).

There is a trap here that cost real time. A line can be full in either direction, and
the program records which, as a sign. That sign has to be applied **once**: when turning
the simplex multiplier into a shadow price, or in the price formula, but not both. The
first version applied it in both places, so the two cancelled.

What makes this worth writing down is how well it hid. In the base case every constraint
happens to bind in the positive direction, so the sign is +1, so applying it twice makes
no difference whatsoever. The prices matched MATPOWER to five decimal places. It looked
perfect. The error only appeared when a line was switched out or widened, and then
**the congestion rent came out negative**, once at minus $15,202 an hour, which is
money appearing from nowhere.

`S.mu` now holds a magnitude, always positive, matching the convention MATPOWER uses,
and the signed version is kept separately for the price formula. And
[`tests/sweep.js`](#163-the-audit) now checks the rent identity on every case the page
can produce, which is the check that would have caught it on the first run.

## 14.6 One engine, three networks

`useNet(net)` points the engine at a network. The things that describe a network,
`BUSES`, `BR`, `GENS` and the counts derived from them, are variables that `useNet`
reassigns, rather than fixed values read once when the file loads.

Two details stop that becoming a source of bugs. `newSim` records the network on the
simulation it returns, and `solve` calls `useNet` on that record before doing anything
else, so a simulation built on the three-bus network can never accidentally be re-solved
against the 500-bus one's data. And `data.js` now emits a single `NET_SC` object instead
of four separate values, because three networks cannot each claim the name `BUSES`.

---

# Part 15. The picture, and the page

`carolina/ui.js` is 829 lines. It does the job Oahu's does, under quite different
constraints.

## 15.1 No island, no angle

Oahu spends most of [Part 6](#part-6-the-picture) on drawing a three-dimensional island:
a projection, a heightfield, shading, and the ordering problem that comes with drawing
things that stand in front of each other. Carolina has none of that. The map is flat and
seen from directly above, so the entire camera is a pan and a scale over kilometres,
about eight lines. There is no terrain, no `iso()`, no depth sorting.

That is a deliberate trade. Oahu's subject is geography: a cascade spreading across an
island. Carolina's subject is a number at each place, and a three-dimensional view would
put some of those numbers behind hills.

## 15.2 Drawing the small networks

When the network is one of the hand-made ones, the renderer switches into a different
mode, because two or three substations leave room for things five hundred do not. Every line
gets its megawatts and its limit written on it and an arrowhead showing which way the power
is actually going; every bus gets its name above it and its price in large type at the top
of its own price column.

That is the entire pedagogical point of the small networks. A reader who is told power
splits two to one can go and read 56 and 28 off the diagram.

### The ground is tilted, and the third axis is the price

The map is drawn on ground tilted away from the reader, and **every substation stands as
tall as a megawatt costs there**. That is the whole reason for the tilt. The column is cut
in two at `S.lamFree`, the price that would hold if no line on the network were ever full:
grey up to there is what the energy itself costs, red above it is what congestion adds on
top. Where a bus is *cheaper* than `lamFree`, congestion is paying it back rather than
charging it, and the column stops short with a dashed outline marking the level it did not
have to reach.

On the two-bus network at full demand that is two columns of different heights with a red
cap on one of them, which is the lesson in a picture. On the 500-bus case it is a price
surface over the state: a plateau of near-equal prices, a spike at one end of the full line
and a hollow at the other.

The camera is `setView(yaw, tilt)` and `toScr(x, y, z)`, where `z` is a height already in
pixels, and `gScr(x, y, up)` is the same thing with the terrain of
[below](#the-ground-itself) underneath it. Right drag turns the ground and tilts it; a button by the zoom controls switches
between the angled view and straight down, because five hundred buses seen from an angle
stand in front of one another and the reader should be able to look at the network without
the heights. Yaw starts at nothing, twice over on purpose: the two-bus network is drawn
straight across because on two buses there is nothing a direction could mean, and South
Carolina is a real shape that a turned camera would quietly misreport.

### The ground itself

The tilted plane was for a while just that: a plane. It is now ground.

Under the 500-bus case it is **real South Carolina**. `carolina/terrain.js` holds a 161 by
149 grid of heights at about 2 km a cell, from sea level to 1,840 m in the Blue Ridge, one
byte a cell and base64 in the page, 45 KB of a 253 KB file. `carolina/tools/mkterrain.py`
builds it exactly the way Oahu's does, described in [4.4](#44-mkterrainpy-and-the-island): it
fetches 36 public elevation tiles, decodes the PNGs with Python's own `zlib`, and needs
nothing installed. It reads the projection out of `data.js`, which `prep_sc.py` now writes
there as a `geo` block, so the height map and the network cannot drift apart.

Under the two-, three- and six-bus networks the ground is **invented**, generated once per
network from value noise. It is pulled up under a coalfield, a wind farm or a hydro plant
and down under a town, so a reader sees coal in the uplands and a city on the plain.

**Nothing about the ground enters the model.** A line is as long as the case says it is
whatever the hills do between its ends. Step 1 carries a fold that says so and the About
box repeats it. The terrain is there to make a one-line diagram look like a place, and for
no other reason.

Three things were wrong with the first attempt, and each is a general lesson about drawing
landscape.

**Honest light is useless light.** The Piedmont rises about 50 m across a 2 km cell, a slope
of one in forty. Lit at that slope it is a flat green sheet with no shape at all. So the
normals get their own exaggeration, `SHADE_EXAG` at 21 against the geometry's `EXAG` of 6.
This is not a cheat; it is what every shaded relief map in an atlas does.

**The invented hills were too long.** With most of the amplitude at an 80 km wavelength, the
130 km the canvas actually shows held about one and a half waves, and the ground read as
fog rather than country. The octaves are now 44, 19, 8.5 and 3.8 km, and the last three are
folded about their middle, so they crease into ridge lines instead of rounding into blobs.

**The colour was too loud.** The only saturated colours on this page mean a price. A
hypsometric map underneath them takes the page over. The nine bands now barely differ from
one another and almost all the shape comes from the light.

And it was slow: 26 ms a frame across the full state, which is not a map you can drag.
Every colour the land can be is one of nine bands at one of 24 light levels, so all 216 are
computed once and the inner loop picks one with two integers, rather than assembling a
colour string and calling `toFixed` on a float twenty-four thousand times a frame. Runs of
same-coloured cells go into a single path and are filled together. That is 9.9 ms for the
full state, 6.7 for the six-bus network and 2.5 zoomed in on the congested line.

One thing this changes everywhere: **anything that stands on the ground has to be put on the
ground**. The yards, the power stations, the towns, the price columns, the conductors and
both hit tests all go through `gScr`. A thing drawn at one height and clicked at another is
a thing that does not work, and the browser tests had to be taught to ask the page where a
line is rather than work it out themselves.

A price column still measures the price and nothing else, but its foot is now on the
terrain, so a reader comparing the *tops* of two columns is comparing price plus ground.
The lift is small where it matters: across the middle half of the case the substations sit
between 130 and 256 m, two to five pixels, against 39 for the tallest column, and only one
substation in the whole state stands as high as 795 m.

### What stands at each bus

The pad's colour cannot say what is at a bus, because it already means something else: what
a megawatt costs there. For a while the answer was a line of small grey text under each
circle, and it did not work. A reader looking at the two-bus diagram could not tell where
the power was made and where it went, which on that network is the only thing there is to
know.

So each place is built out of solids. A **substation** is a graded pad with two transformers
on it, their bushings, a busbar up on a gantry and the structures the conductors land on;
the conductors are strung between the gantries, and the hit test looks at that height too,
so the reader clicks where the wire is. A **power station** hangs off the yard on a short
spur, built from what it burns: a shed and two stacks for coal, a hall and stacks for gas, a
containment dome and a cooling tower for nuclear, a dam across a reservoir for hydro, four
turbines for wind, rows of panels for solar. **Demand** is still an arrow leaving the yard,
the symbol any textbook uses, but it points into a town of houses and lit towers whose size
follows the megawatts.

The lesson talks about a coalfield, a wind farm and a city as places, so the diagram should
look like it is talking about the same things, and in the six-bus network the junction
visibly has nothing standing on it at all, which is what that step asks the reader to
notice.

Two hundred of these would be two hundred smudges, so the detail is earned by zoom. Below
about 5.5 pixels to the prop unit the yard gear comes off and the pad is drawn alone, and
the fuel says itself in a coloured ring round the pad instead, which is what the old flat
marker did. Substations outside the canvas are skipped entirely: zoomed in on the full line,
two hundred are drawn and about forty can be seen, and culling the rest took a drag from
22 ms a frame to 2.

Props are sized in pixels rather than kilometres. A substation drawn to scale is a speck on
a map of a state and fills the canvas on a map of two buses, and the reader has to recognise
the same object in both.

### Asking the model what a megawatt costs

This is the centre of the page, and until version 4.0 it did not exist.

A locational marginal price is defined as one thing: what it costs the whole system to
serve one more megawatt at one bus. Everything in Part 11 is an argument from that
definition. But the page only ever *stated* the results. It told you the triangle's city
pays $80, it showed you the arithmetic in a fold, and it asked you to believe both. The
small networks exist precisely so a reader can check such a claim with a pencil, and then
nothing on the page let them check it.

Now a button does. `probeAt(bus)` solves the same hour over again with one extra megawatt
of demand at that bus:

```js
function probeAt(bus) {
  const d = {}; d[bus] = 1;
  PR = { bus: bus, S2: newSim({ load: S.load, ren: S.ren, net: NET, dload: d, ... }) };
}
```

The second solve is kept beside the first, not instead of it, because the whole value is
in the comparison. The panel prints three things: every unit that moved, every full line
that did **not** move, and the cost of the hour before and after. On the triangle at full
demand that reads

```
Coal                60 -> 59      -1
Gas                 60 -> 62      +2
Coalfield to City   60 -> 60      still full
Cost of the fleet   $4,200 -> $4,280    +$80.00

$80.00 = $80.00
```

and the diagram says the same thing in place: a delta under each generator, the word
`unchanged` on the line that could not help.

That is the lesson of Part 11.4 happening in front of the reader rather than being
asserted at them. The coalfield turning **down** while demand goes **up** is the moment
the whole subject either lands or does not.

**Why it differences `varcost` and not `cost`.** `S.cost` includes each unit's standing
`run` term, the cost of merely being switched on. One more megawatt does not change that,
but it would jump if the extra megawatt happened to start a unit that was at zero, and a
probe that reported such a jump would be measuring the wrong quantity. `S.varcost` is the
block cost alone, which is the integral of marginal cost, and differencing it lands on
the price exactly.

It does land exactly. `tests/toy.js` asserts it at eight buses across the three small
networks, and a sweep of the 500-bus case agrees to $0.00000 at every bus sampled. Where
it would not agree, because one whole megawatt is enough to run a unit past the end of a
cost block, the panel says so rather than hiding it: a price is a slope at a point, and a
megawatt is not quite a point.

### Energy, and the grid getting in the way

Every price on the page also splits in two, and the split is worth care because the
obvious way to do it is useless here.

The textbook habit is to split against the reference bus: energy is lambda, congestion is
everything else. But the reference bus is an arbitrary modelling choice, and on the
two-bus network it happens to be the city, so that split reports **minus thirty dollars
of congestion at a coalfield where nothing whatever is congested**. A student reading that
learns something false.

So the split is against `S.lamFree`: the price that would hold if no line were ever full.
It costs nothing to compute, because the solver already has it. `solve()` adds line
constraints lazily, so its very first pass is the unconstrained economic dispatch, and
that pass's balance dual is exactly the number wanted:

```js
if (pass === 0) S.lamFree = res.y[0];
```

On all three small networks it is $20, the cost of coal, which has room to spare in every
one of them. So the city's $80 reads as $20 of energy and $60 of the grid getting in the
way, and the junction's $26 as $20 and $6. That is a sentence a reader can carry to the
500-bus case, where no one can count the paths.

### The diorama that was removed, and the one that replaced it

Versions 3.0 to 3.2 drew the two-bus network as an isometric diorama: an invented
heightfield on a plinth, a power station and a scatter of houses standing on it, the
transmission line flying between them on pylons. Version 4.0 deleted all 420 lines of it.

It was not removed for looking wrong. It was removed because **nothing in it moved when
the reader did anything**, on a page whose entire subject is what moves. Three successive
rounds of work went into framing it more efficiently, and the last of those measured the
thing that should have been obvious at the start: the content occupied 40% of the canvas
and no camera change could fix it, because a horizontal two-bus composition is a 2.4:1
strip and the canvas is 1.28:1. The answer to "this picture is not working" was never
going to be a better picture of the same nothing.

Version 5.0 is tilted again, and the difference is the test above. The height is not an
invented hill, it is the price, and it moves whenever the reader moves the demand slider,
takes a line out or widens one. The power stations and the towns earn their place the same
way: they say which bus makes power and which bus uses it, which is the fact the two-bus
lesson turns on. Anything else that ever stands up on this map has to pass the same test.

`NET_2` stays on a straight horizontal line, and the camera's yaw starts at zero so that it
reads as one.

- On a phone, a label beside a symbol can hang off the canvas with it. Every label is
  clamped to stay on screen, the wording shortens below 560 px, and what a unit asks for
  a megawatt comes off the diagram entirely, because that is the one fact on there you
  can also get from the hover card and the panel.

All of those labels go through one routine that keeps a list of what it has already
placed and steps the next one clear of it, because on a small diagram everything wants
the same few pixels.

## 15.3 Drawing five hundred

The opposite problem. The first version drew 208 identical dots and 295 identical lines
and read as a hairball. Three things fixed it:

- The 345 kV backbone is drawn at full weight and carries the shape of the state. The
  138 kV mesh sits behind it at low opacity and comes forward as it loads. A line that
  is **full** is drawn at full strength whatever its voltage, which matters because the
  congested one is 138 kV.
- Markers are sized by how much happens at the site, so the 70 substations under 10 MW
  stay small, and only a site that generates or sits away from the system price gets an
  outline. Outlining all 208 doubled the weight of the map for no information.
- One marker per substation rather than per bus. 205 of the 208 carry less than a dollar
  of price difference between their own buses, so one colour per substation hides
  nothing; the three that spread say so when you point at them.

## 15.4 Finding a line three kilometres long

The congested line on the real case runs between two neighbouring substations and is
about 3 km on a 250 km map. Two steps of the lesson ask the reader to find it and click
it, and no amount of stroke width makes that work.

So it carries a ring drawn at a **fixed size in screen pixels**, which does not shrink
when you zoom out, and the steps that send you to it have a *Show me the line* button
that frames a 70 km window on it.

Clicking it needed a second fix. Oahu's hit test tries lines before substations. Here
both ends of the line *are* substations, so its whole length sits inside a substation's
grab radius, and a substation-first test made the one thing the last step asks for impossible
to click. The test now picks whichever is genuinely nearest, with a substation winning
only within 7 pixels of its centre.

## 15.5 Colours a canvas cannot read

This one is worth a paragraph because it is invisible and total. The page's colours are
defined as CSS custom properties using `light-dark()`, which gives a different value in
light and dark mode. Asking the browser for one of those gives back the unresolved
text, `light-dark(#4d656c,#9bb4b4)`, and a drawing canvas cannot parse it.

What a canvas does with a colour it cannot parse is **nothing**. It does not complain.
The instruction is ignored and it keeps whatever colour it was using before. So every
line on the map inherited the colour of whichever line was drawn before it, and the
entire map rendered in a single hue, with no error anywhere.

Colours are now resolved by setting them on a hidden element and reading back what the
browser computes, which is a real colour. The results are cached, and the cache is
emptied when the theme changes.

## 15.6 The diagram starts nearly bare too

The panels were staged from the beginning: each step carries a `show` object naming what
it has earned, and `render()` applies it. The **drawing** was not, and on two buses that
turned out to matter more. Version 4.0 put eleven text labels on a diagram of two
buses: both names, both prices, two generator captions with output and capacity and
asking price, the line's megawatts against its rating, the demand, and three more while
a probe was up. All of it correct, all of it at once, and none of the symbols explained
before they appeared.

So `show` now stages the canvas as well, with four more keys:

| key | what it lets the diagram do |
| --- | --- |
| `sym` | draw the power station on its spur and the demand arrow into its town |
| `ask` | let those say what a plant charges and what the demand is |
| `nums` | the megawatts: output against capacity, flow against rating, loading colour |
| `price` | the price column on each pad, the pad's colour, the dollars, the legend ramp |

and the lesson opens by turning them on one at a time:

| step | drawn | the one new idea |
| --- | --- | --- |
| 1 | two named substations, one grey line | what a substation and a one-line diagram are |
| 2 | `sym` | a station on a spur makes power, an arrow into a town uses it |
| 3 | `sym ask` | what each plant charges, and the merit order |
| 4 | everything | the clearing price, and the columns that are its height |

Two labels, then five, then five, then eight. On 500 buses there is nothing to stage and
`shv()` returns true for everything.

The rule this enforces is worth stating plainly, because it is easy to break by adding
one more helpful caption: **nothing may appear on the diagram before the step that
explains it.** The leaks found while doing this were a legend that described symbols the
step had not drawn, a title that announced "one price everywhere" three steps before
prices existed, and a line coloured by how loaded it was before loading had been
mentioned. All three were correct information, and all three were noise.

## 15.7 The page starts nearly bare

The first version put four header numbers, two sliders, a dispatch stack and a money
panel on screen at step 1, before any of them meant anything. It was reported as
overwhelming and it was.

Each step now declares what it shows. Step 1 is the diagram and three short paragraphs
and nothing else. The demand slider arrives when the lesson first asks the reader to
move it, the congestion rent when the lesson is about money, the dispatch stack and the
system price when the lesson reaches the real case, the weather slider at the end. Each
step is two or three short sentences, and what was cut is folded into a collapsible
*why* on the step that wanted it, so the depth is there for a reader who asks and absent
for one who does not.

There was a trap in implementing that. HTML has a `hidden` attribute, and the browser's
own rule for it is weak: any element with its own display rule in the page's stylesheet
overrides it. Every panel being revealed had one, so none of them hid, and the feature
appeared to do nothing at all. The page's stylesheet now overrides `hidden` explicitly.

---

# Part 16. How we know this one is right

The philosophy is [8.1](#81-what-testing-means-here)'s, with one difference: Carolina
has two tests that **pass or fail**, where Oahu's mostly print numbers for a human to
read. They can, because they have something exact to check against.

## 16.1 The test with a right answer at two and three buses

`node carolina/tests/toy.js` checks the small networks against the arithmetic in
[11.4](#114-two-buses-then-three-worked-out-by-hand) and
[11.5](#115-the-shadow-price-of-a-line-and-where-the-extra-money-goes), which was done
with a pencil before any code was written. The hand answers are written into the test as
literal numbers and the solver must reproduce them:

```
THREE BUSES
  the direct line full, at 100% of demand
    ok   coalfield held to 60 MW                           60.00
    ok   gas plant makes the other 60                      60.00
    ok   direct line exactly at its 60 MW limit            60.00
    ok   shadow price of the full line                     90.00
    ok   price at the coalfield                            20.00
    ok   price at the gas plant                            50.00
    ok   price in the city, above BOTH generators          80.00
    ok   congestion rent, which is mu x limit            5400.00

TWO BUSES AGAINST THREE, both at 100% of demand
    ok   same coal output                                   0.00
    ok   same gas output                                    0.00
    ok   same flow on the full line                         0.00
    ok   but the city pays $50 on two buses                50.00
    ok   and $80 on three                                  80.00

PASS: all 86 checks against hand-computed values
```

This test does more than check the solver. **The lesson's text quotes those numbers**,
so it is also what keeps the page's prose true. If somebody changes a reactance in
`toy.js`, this test fails and the step text has to be rewritten with it.

## 16.2 The test with a right answer at 500 buses

At 500 buses nobody is checking by hand, so the right answer comes from somewhere else:
**MATPOWER 7.1**, the standard open-source power system package, running on MATLAB on
the same case. `tools/mkref.m` solves it there and saves the answer as `tests/ref.json`;
`node carolina/tests/opfref.js` compares.

```
  1. DC network, given MATPOWER's dispatch
    ok   branch flow          worst 2.50e-6 MW     at index 25
  2. prices
    ok   bus prices (LMP)     worst 2.39e-5 $/MWh  at index 37
    ok   line shadow price    worst 2.80e-5 $/MWh  at index 70
    ok   production cost $70793.35/h against $70793.72/h, gap $-0.3692
```

The test is deliberately in **four parts**, and the reason is the degeneracy from
[14.4](#144-simplex-and-why-not-something-else). Several units have identical costs, so
there is more than one cheapest dispatch, and MATPOWER's interior-point solver and this
engine's simplex legitimately choose different ones. A naive comparison would fail on a
tie that is not a disagreement at all.

So each part is checked at the strictness it deserves. The **network** is checked
exactly, by feeding MATPOWER's own dispatch through this engine's flow calculation. The
**prices** are checked exactly, because prices are unique even when the dispatch is not.
The **dispatch** is only checked in aggregate, per fuel, and where units differ the test
confirms they share one marginal price and reports it as a tie:

```
    4 units split differently; they share 1 marginal price 24.287233
    ok   a split among equal-priced units is a tie, not a disagreement
```

Finally the **identities** are checked, which need no external reference at all: that
generation meets demand, that every unit is inside its limits, that a binding line sits
at exactly 100% of its rating, and that the congestion rent equals the sum of mu times
limit.

## 16.3 The audit

`node carolina/tests/sweep.js` takes 32 cases, across demand levels, weather, individual
lines out of service and widened line ratings, and checks each for the five things that
must be true of any answer: balance, unit limits, nothing over its rating, binding lines
at exactly 100%, and the rent identity. It needs no reference answer, which is what lets
it cover cases MATLAB was never run on. It is the test that found the sign error in
[14.5](#145-pulling-the-prices-out-and-the-sign-error-that-hid).

It also reports the timing, which is what makes the page feel the way it does:

```
  28.1 ms per solve including a fresh factorisation
  4.62 ms per solve reusing the factorisation (what a slider drag costs)
```

## 16.4 In a real browser

The same approach as [8.5](#85-checking-it-in-a-real-browser), driving the installed
Chrome with Playwright from a scratch folder outside the repository. What is checked
here that cannot be checked anywhere else: that **every one of the eleven tasks can
actually be completed** by doing what the step asks, through real clicks and real
pointer movement, and that switching between the three networks in any order leaves the
page consistent. Several of the problems in Part 15 were found that way and by no other
means.

---

# Part 17. Rules for anyone changing `carolina`

These are in addition to [Part 9](#part-9-rules-for-anyone-changing-it), which applies
to both explainers.

1. **Edit the parts, never `index.html`.** Run `sh carolina/build.sh` and commit the
   result along with the change.

2. **`engine.js` stays free of the page.** No drawing, no document, no imports. The
   tests load it by reading the file and evaluating it, so everything they use must be
   a plain top-level function or `var`.

3. **The toy numbers are load-bearing.** The lesson text quotes $20, $50, $80, $30, $90,
   $1,800 and $5,400. Change a reactance, a rating or a cost in `toy.js` and
   `tests/toy.js` will fail; fix the step text at the same time, not later.

   In particular, **the two-bus and three-bus networks must keep the same costs, demand
   and line limit**, because the lesson's central claim is that they produce the same
   dispatch at different prices. Changing one without the other breaks the comparison,
   and the test says so.

4. **Run all three tests after any engine change.** `toy.js` must print PASS with 58
   checks, `opfref.js` must print PASS, `sweep.js` must report 0 problems.

5. **Do not centre the colour scale on lambda for a small network**, and do not show a
   system price there. Lambda is the price at the reference bus, which on the triangle
   is the dearest bus. See [11.6](#116-two-warnings-about-lambda).

6. **Any colour used on the canvas goes through the resolver**, never straight from the
   stylesheet. See [15.5](#155-colours-a-canvas-cannot-read); the failure is silent and
   affects the whole map.

7. **Anything new on the page needs a place in each step's `show` list**, or it will
   appear at step 1 where it means nothing.

8. **`[hidden]` is overridden with `!important` in the stylesheet and must stay that
   way.** Every panel the lesson reveals has its own display rule and would otherwise
   ignore it.

9. **`data.js` is generated. Do not hand-edit it.** Regenerate with
   `python -I carolina/tools/prep_sc.py`. `toy.js`, by contrast, is written by hand and
   is meant to be.

10. **If you change how many points the cost curves are bent at**, regenerate
    `tests/ref.json` with `tools/mkref.m` at the same setting, or the test will charge
    the engine for an approximation it was instructed to make.


# Part 18. Glossary

## Programming

**array**: an ordered list of values, numbered from zero.

**base64**: a way of writing arbitrary data using only ordinary letters and digits, so it
can be stored inside a text file. Costs about a third extra in size.

**bundler**: a tool that assembles many source files and downloaded components into a
finished web page. This project has none.

**canvas**: a blank rectangle in a web page that code can draw shapes on.

**dependency**: somebody else's code that a program needs in order to run. This project
has none.

**function**: a named piece of work that takes values and may return one.

**generated file**: a file written by a script rather than by a person, which must never
be edited by hand.

**getter**: a function disguised as a value, which runs each time the value is read, so
the reader always sees the current one.

**HTML, CSS, JavaScript**: the three languages of a web page: what is there, what it
looks like, and what it does.

**loop**: an instruction repeated over every item in a list.

**Node**: a program that runs JavaScript outside a browser, used here for the tests.

**object**: a value with named parts.

**Playwright**: a tool that drives a real browser from a script, for testing.

**seeded random**: numbers that look random but come out in the same order every time, so
results are reproducible.

**state**: the complete set of values describing the situation right now.

**variable**: a name attached to a value.

## Markets

**Marginal cost.** What it costs to produce one more unit of something. For a power
station, essentially the fuel for one more megawatt hour.

**Merit order.** The fleet sorted by running cost, cheapest first. You fill from the
bottom until supply meets demand.

**Marginal unit.** The last generator you had to switch on. Its running cost is what one
more megawatt would cost, and so, where nothing is congested, it sets the price for
everybody.

**LMP, locational marginal price.** The price of electricity at one particular bus: what
one more megawatt delivered *there* would cost the system. With nothing congested every
bus has the same LMP. One full line is enough to give every bus a different one.

**Lambda.** The price at the reference bus. Note that the choice of reference bus is
arbitrary, so lambda depends on it while the LMPs do not.

**Shadow price, mu.** What one more megawatt of capacity on a particular full line would
save the system, per hour. Zero for every line that is not full. It is the number that
tells a planner which line is worth building.

**PTDF, power transfer distribution factor.** The share of an injection at one bus that
ends up flowing on one particular line. The two thirds and one third of
[2.3](#23-power-does-not-choose-a-route), written down for every bus and every line.

**Congestion rent.** The money left over because demand pays the price where it is and
generators are paid the price where they are, and those differ. It equals the sum, over
every full line, of that line's shadow price times what it carries. It is not profit for
anyone who generated anything.

**Optimal power flow, OPF.** Finding the cheapest way to meet demand subject to the
generators' limits and the lines' limits. **DC** OPF makes the simplifications in
[2.4](#24-real-reactive-and-apparent-power) so that the problem becomes linear.

**Linear program.** An optimisation where the thing being minimised and all the
requirements are straight-line relationships. Solved exactly by the simplex method.

**Degeneracy.** When more than one answer is equally good. Here it happens because
several generators cost the same, so there is more than one cheapest dispatch, which is
why [16.2](#162-the-test-with-a-right-answer-at-500-buses) compares dispatch only in
aggregate.

**Unit commitment.** Deciding which generators to switch on and off, as opposed to how
hard to run the ones that are on. A much harder problem, and not solved here, which is
why nothing in Carolina ever shuts down.

## Power systems

**admittance**: how readily current flows through something. The inverse of impedance.

**apparent power (MVA)**: real and reactive power combined, as the two sides of a right
triangle combine. What a wire's rating is expressed in.

**branch**: anything joining two buses that power flows through: a line or a transformer.

**breaker**: the switch at each end of a line that disconnects it.

**bus**: a single electrical point inside a substation. One substation may hold several.

**cascading failure**: a chain of outages, each caused by the redistribution of power
from the last.

**contingency analysis**: checking, on paper, what each possible single failure would do.

**current divider**: the rule by which current splits between parallel paths in
proportion to how easily each conducts. Power in a grid splits almost the same way.

**island**: a piece of the grid that has become disconnected from the rest and must
balance its own supply and demand.

**Jacobian**: the table of slopes, of every equation with respect to every unknown, that
Newton's method needs.

**load shedding**: deliberately disconnecting customers to match supply.

**N-1 secure**: able to lose any single component with everything remaining within its
limits.

**Newton-Raphson**: the method of solving by repeatedly following the local slope toward
the answer.

**per unit**: a voltage or power written as a fraction of its nominal value, so healthy
numbers sit near 1.0.

**phase angle (θ)**: the timing offset of the alternating voltage at a bus. Differences
in it are what push real power along a line.

**power factor**: real power divided by apparent power. 1.0 means no reactive power.

**PQ, PV and slack buses**: buses where, respectively, the power is known, the power and
voltage magnitude are known, and the voltage is fixed while the power is whatever is left
over.

**reactance (X)**: the opposition an AC circuit offers because of its magnetic field.
Dominates resistance on transmission lines, which is why it sets how power splits.

**reactive power (MVAr)**: power that does no work but is required to hold voltage up.

**real power (MW)**: the useful kind, which becomes light, heat and motion.

**shunt capacitor**: a device connected at a bus purely to supply reactive power and hold
the local voltage up.

**slack**: see PQ, PV and slack.

**substation**: the yard where power lines meet, containing one or more buses.

**synthetic grid**: a fictional but statistically realistic network published for
research, because real grid data is confidential.

**transformer**: equipment converting between voltage levels.

**trip**: for a branch to be automatically disconnected by its protection.

**under-voltage relay**: protection that sheds load when voltage falls too far.

**voltage collapse**: the condition where the power flow equations stop having any
solution at all, and voltage falls away uncontrollably.

**Y bus**: the matrix describing how every bus in a network is electrically connected to
every other. Nearly everything is computed from it.
