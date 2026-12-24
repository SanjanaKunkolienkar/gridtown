// Two small networks, hand-made, that come before the real one.
//
// WHY THEY EXIST. The 500-bus case can show congestion but it cannot teach it.
// With 597 branches you have to take the solver's word for where the power
// went. The one idea a reader most needs is that power takes every path at
// once, so holding back one line changes the price at buses that are not on
// it, and that needs a network small enough to work out with a pencil.
//
// Same shape as data.js, so the same engine and the same renderer take them:
//   subs   {n, x, y}            placed in kilometres, like the real case
//   buses  {n, kv, sub, x, y, load, ref}
//   br     [from, to, x_pu, rate_MW, isTransformer]
//   gens   {bus, fuel, type, pmax, pmin, run, blk:[[MW, $/MWh], ...]}
//
// Every unit here has pmin 0 and a single cost block, so its marginal cost is
// one number and there is no must-run floor to explain. The real case has
// neither luxury.

// -- two buses --------------------------------------------------------------
// The simplest congestion there is: one line, so no path to choose. Hold it to
// 60 MW against 120 MW of demand and the coalfield sells 60, the gas plant in
// the city makes the other 60, and the city pays $50, which is the gas plant's
// own price. That is the intuitive answer, and it is why this network comes
// first: the triangle gives $80 instead, and the only thing that changed is
// that the power had somewhere else to go.
const NET_2 = {
  name: 'Two buses', toy: true, terrain: 1,
  // Straight across, and that has to survive the projection. This network is
  // drawn as a tilted diorama at a 45 degree yaw, where a span laid along the
  // world x axis comes back out as a diagonal, which is the thing the straight
  // line was meant to fix. A span projects horizontally when it runs along
  // y = x, so the city sits 90 km away down that diagonal.
  subs: [{ n: 'Coalfield', x: 0, y: 0 }, { n: 'City', x: 63.64, y: 63.64 }],
  buses: [
    { n: 'Coalfield', kv: 345, sub: 0, x: 0, y: 0, load: 0, ref: 0 },
    { n: 'City', kv: 345, sub: 1, x: 63.64, y: 63.64, load: 120, ref: 1 }
  ],
  br: [
    [0, 1, 0.1, 60, 0]         // 0  the only line there is
  ],
  gens: [
    { bus: 0, fuel: 'coal', type: 'Coal', pmax: 200, pmin: 0, run: 0, blk: [[200, 20]] },
    { bus: 1, fuel: 'ng', type: 'Gas', pmax: 200, pmin: 0, run: 0, blk: [[200, 50]] }
  ]
};

// -- three buses ------------------------------------------------------------
// A triangle, every line the same reactance. Power from the coalfield to the
// city therefore splits two ways: two thirds down the direct line, one third
// the long way round through the gas plant, because that path is twice the
// reactance. Hold the direct line to 60 MW and the arithmetic is all integers:
// the coalfield and the gas plant each make 60, the line's shadow price is
// $90, and the prices come out $20, $50 and $80. The city pays more than the
// dearest generator on the system charges, which is the whole lesson.
const NET_3 = {
  name: 'Three buses', toy: true,
  subs: [{ n: 'Coalfield', x: 0, y: 46 }, { n: 'Gas plant', x: 80, y: 46 },
         { n: 'City', x: 40, y: 0 }],
  buses: [
    { n: 'Coalfield', kv: 345, sub: 0, x: 0, y: 46, load: 0, ref: 0 },
    { n: 'Gas plant', kv: 345, sub: 1, x: 80, y: 46, load: 0, ref: 0 },
    { n: 'City', kv: 345, sub: 2, x: 40, y: 0, load: 120, ref: 1 }
  ],
  br: [
    [0, 2, 0.1, 60, 0],        // 0  coalfield to city, the one that fills
    [0, 1, 0.1, 200, 0],       // 1  coalfield to gas plant
    [1, 2, 0.1, 200, 0]        // 2  gas plant to city
  ],
  gens: [
    { bus: 0, fuel: 'coal', type: 'Coal', pmax: 200, pmin: 0, run: 0, blk: [[200, 20]] },
    { bus: 1, fuel: 'ng', type: 'Gas', pmax: 200, pmin: 0, run: 0, blk: [[200, 50]] }
  ]
};

// -- six buses --------------------------------------------------------------
// The same triangle with three more buses hung off it, so the reader meets the
// first network again inside the second. It adds three things three buses
// cannot show: a bus with nothing at it still has a price, a free generator is
// worth nothing if it is stranded behind a small line, and widening the line
// that is full moves the queue to the next one rather than ending it.
const NET_6 = {
  name: 'Six buses', toy: true,
  subs: [{ n: 'Coalfield', x: 0, y: 46 }, { n: 'Gas plant', x: 80, y: 46 },
         { n: 'City', x: 40, y: 0 }, { n: 'Wind farm', x: -46, y: 92 },
         { n: 'Junction', x: 6, y: 96 }, { n: 'Town', x: 120, y: 86 }],
  buses: [
    { n: 'Coalfield', kv: 345, sub: 0, x: 0, y: 46, load: 0, ref: 0 },
    { n: 'Gas plant', kv: 345, sub: 1, x: 80, y: 46, load: 0, ref: 0 },
    { n: 'City', kv: 345, sub: 2, x: 40, y: 0, load: 120, ref: 1 },
    { n: 'Wind farm', kv: 345, sub: 3, x: -46, y: 92, load: 0, ref: 0 },
    { n: 'Junction', kv: 345, sub: 4, x: 6, y: 96, load: 0, ref: 0 },
    { n: 'Town', kv: 345, sub: 5, x: 120, y: 86, load: 80, ref: 0 }
  ],
  br: [
    [0, 2, 0.1, 60, 0],        // 0  coalfield to city, full first
    [0, 1, 0.1, 200, 0],       // 1  coalfield to gas plant
    [1, 2, 0.1, 200, 0],       // 2  gas plant to city
    [3, 4, 0.1, 90, 0],        // 3  wind farm to junction, fills when the wind blows
    [4, 0, 0.1, 200, 0],       // 4  junction to coalfield
    [4, 5, 0.2, 60, 0],        // 5  junction to town, the next bottleneck
    [1, 5, 0.2, 150, 0]        // 6  gas plant to town
  ],
  gens: [
    { bus: 0, fuel: 'coal', type: 'Coal', pmax: 200, pmin: 0, run: 0, blk: [[200, 20]] },
    { bus: 1, fuel: 'ng', type: 'Gas', pmax: 250, pmin: 0, run: 0, blk: [[250, 50]] },
    { bus: 3, fuel: 'wind', type: 'Wind', pmax: 120, pmin: 0, run: 0, blk: [[120, 0]] }
  ]
};
