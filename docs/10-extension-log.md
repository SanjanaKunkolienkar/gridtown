# 10. Extension log

[← Index](README.md)

A record of directions explored for extending the tool, what was measured, and why each
was taken up, deferred or dropped. It exists so that a direction is not re-proposed
after it has already been tested and found wanting, and so that the measurements behind
a rejection survive the decision.

Entries are newest first. Each states what was built or measured, the numbers, and the
verdict. Conventions are those of the rest of `docs/`: statements are **verified** by
running the code unless marked `**Inferred:**`.

---

## Sensitivity map: "what moves this line"

**Date:** 2027-01-01. **Verdict:** dropped. **State:** prototype written against
`oahu/ui.js`, never committed.

### What was built

Selecting an in-service, energized line added a **Show what moves this line** button to
the detail panel. Clicking it injected 1 MW at every live bus in the line's island,
withdrew the same at the island slack, re-solved, and took

```
effect = sign(S.line[k].flow) * ptdf(S, I, k, u, d)
```

so that a negative number always means relief whichever way the power runs on that
branch. The map then drew each substation as a disc over the diorama, area-proportional
to the magnitude and coloured blue for relief and red for aggravation, and the panel
listed the four most effective dispatchable plants.

Measured cost: 36 AC solves, **22 ms in Chrome** on Oahu. A cap of 120 buses withheld
the button on `index-sc.html`, where the same question is 500 solves and about six
seconds of a frozen page.

### Why it was dropped

Two reasons, the second of which invalidates the premise.

**It produced no decision.** Every bus in a meshed island has a non-zero effect on every
branch, so the map drew 36 discs and said that everything matters somewhat. Which plant
an operator actually uses is set by headroom and cost, not by sensitivity rank, so the
ranking changed nothing a student would do. A geographic display earns a quantity only
when position changes the action.

**The lesson it was built on was an artifact of Oahu's size.** The feature was justified
by the claim that distance does not predict influence, measured on Oahu as a correlation
of `r = -0.07` between a bus's effect on line 56 and its distance from that line. Oahu
is about 50 km across, so no bus is far from any line and the correlation has nothing to
act on. Repeating the test on the 500-bus South Carolina case, 250 km across, reverses
it:

| injection → response | response-weighted distance | if uniform | ratio |
| --- | --- | --- | --- |
| MW → branch flow | 62.6 km | 104.3 km | **0.60** |

**51.7%** of the real-power flow response lands within 50 km of the injection. Real-power
sensitivity *is* spatially local at realistic scale, so the feature's headline claim is
false off Oahu.

Sampling: 59 injection sites spread evenly across the bus list, +25 MW each with takeback
at the island slack, response measured as the summed absolute change in branch real power
over all 597 branches, distance measured from the injecting bus to each branch's midpoint.
Two identical solves were checked to be bit-identical, so none of this is solver noise.

### What was measured alongside, and is worth keeping

The same sweep was run for reactive injections, asking whether voltage is more local than
flow. On **Oahu** it is unambiguous: for +25 MVAr at a PQ bus, the largest voltage change
is at the injected bus itself, every time, for all five buses tested.

On **South Carolina** the test did not resolve, and the reason is itself interesting.
The largest voltage response appears at **York 2 regardless of where the vars are
injected**, from 30 km to 132 km away:

| +25 MVAr at | own ΔV | largest ΔV | where | distance |
| --- | --- | --- | --- | --- |
| Winnsboro | 8.14e-3 | 3.22e-2 | York 2 | 78 km |
| Columbia 11 | 4.11e-3 | 3.32e-2 | York 2 | 105 km |
| Smyrna | 1.32e-2 | 3.45e-2 | York 2 | 30 km |
| Chappells 2 | 1.40e-2 | 2.35e-2 | York 2 | 122 km |
| Pelzer | 4.46e-3 | 1.69e-2 | York 2 | 132 km |

**Inferred:** this is generator var-limit switching at the York 2 nuclear plant, a
discrete PV-to-PQ transition, dominating what would otherwise be a smooth local
response. The case already runs 17 of 55 machines at their var limits. Any future
measurement of voltage locality on this case has to hold var limits fixed or exclude
buses that switch.

### Revisit if

A case needs a single dominant-injector answer rather than a field, or the question is
posed as a ranked shortlist in the panel with no map encoding at all.

### Residue in the working tree

A `sel` setter was added to the `DEBUG` hook in `build.sh`, `build-sc.sh` and
`build-open.sh`, because `sel` was getter-only and no browser test could select a chosen
circuit among parallel ones that overlap on screen. That change is independent of the
feature and is worth keeping.

---

## Directions identified but not started

From a review of what utilities report new hires lacking, against what a geographic
display can carry that a one-line diagram cannot.

| Direction | Geographic? | Produces a decision? | Engine work |
| --- | --- | --- | --- |
| Correlated geographic outage: trip everything inside a storm footprint | Yes, and impossible on a one-line | Yes: N-1 passes, the corridor still fails | Small; multi-outage and cascade already exist |
| Switching as the first remedy: open a line to relieve an overload | Partly | Yes, and it is counterintuitive | `closeLine`/`tripLine` already exist; needs a check that a relieving open exists |
| Ratings and the clock: normal, emergency and short-term, with time allowed | No | Yes | Small; thermal time constants already exist, ratings are a single number today |

**Inferred:** the first of these is the strongest argument for the display being
geographic at all, which is currently the weakest part of the paper's case. Correlated
failure is what recent system events turn on, and a polygon over a map is the only
interface that can pose it.
