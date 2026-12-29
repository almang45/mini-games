const assert = require("assert");
const MIX = require("../mix.js");
const STIR = require("../stir.js");

const { SIZE, SPAN, KINDS, SQUEEZE } = STIR;
let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

const FULL = ["red", "yellow", "blue", "white", "red", "yellow", "blue", "white", "red", "yellow", "red", "white"];
const SETS = {
  2: ["yellow", "blue"],
  6: ["red", "yellow", "white", "blue", "red", "yellow"],
  12: FULL,
};

function mixWith(...pigments) {
  const m = STIR.createMix();
  pigments.forEach((p) => STIR.squeeze(m, p, STIR.spotFor(m.history.length)));
  STIR.grow(m, 1);
  return m;
}

// Drags the knife along points like a finger does, in small moves.
function drag(m, ...points) {
  let angle = STIR.KNIFE_ANGLE;
  let met = 0;
  for (let n = 1; n < points.length; n++) {
    const [ax, ay] = points[n - 1];
    const [bx, by] = points[n];
    const moves = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.04));
    const dx = (bx - ax) / moves;
    const dy = (by - ay) / moves;
    for (let k = 0; k < moves; k++) {
      angle = STIR.turnKnife(angle, dx, dy);
      const t = angle * Math.PI / 180;
      met += STIR.smear(m, ax + dx * k, ay + dy * k, ax + dx * (k + 1), ay + dy * (k + 1), { x: Math.sin(t), y: Math.cos(t) });
    }
  }
  return met;
}
const along = (points) => points.map((p) => [p.x, p.y]);

// Squeezes of each pigment there are: in sight, covered and on the blade.
function amounts(m) {
  const sums = new Array(KINDS).fill(0);
  for (const paint of [m.top, m.under, m.blade]) paint.forEach((v, n) => { sums[n % KINDS] += v / SQUEEZE; });
  return sums;
}
const conserved = (m) => amounts(m).every((v, k) => Math.abs(v - m.recipe[MIX.PIGMENTS[k]]) < 0.01);
const cell = (x, y) => Math.floor((y / SPAN + 1) * SIZE / 2) * SIZE + Math.floor((x / SPAN + 1) * SIZE / 2);
const area = (m) => m.depth.reduce((sum, d) => sum + (d > 0), 0);
const picture = (m) => [m.top, m.under, m.depth, m.relief, m.stirred, m.blade].map((a) => a.slice());
const same = (a, b) => a.every((layer, n) => layer.every((v, i) => v === b[n][i]));
const colorAt = (m, x, y) => STIR.colorAt(m, cell(x, y));
const showsOnly = (m, rgb) => m.depth.every((d, i) => d <= 0 || MIX.distance(STIR.colorAt(m, i), rgb) < 0.001);

ok("an emptied palette is drawn anew", STIR.createMix().dirty);

// ---- no knife, no mixing --------------------------------------------------------------------

{
  const m = mixWith("yellow", "blue");
  ok("two pigments wait for the knife", STIR.needsMixing(m) && !STIR.settle(m));
  const before = picture(m);
  STIR.smear(m, 0, 0, 0, 0, { x: 0, y: 1 });
  STIR.settle(m);
  ok("a knife that holds still changes nothing", same(before, picture(m)));
  drag(m, [-0.7, 0.7], [0.1, 0.72]);
  ok("nor does a stroke beside the paint", same(before, picture(m)));

  const spot = STIR.spotFor(1);
  drag(m, [spot.x - 0.05, spot.y], [spot.x + 0.25, spot.y]);
  const after = picture(m);
  const changed = before[2].reduce((sum, d, i) => sum + (d !== after[2][i]), 0);
  const untouched = m.stirred.every((s, i) => s || [0, 1, 2, 3, 4].every((k) => before[0][i * KINDS + k] === after[0][i * KINDS + k]));
  ok("a stroke changes only what the knife met", changed > 0 && untouched);
  ok("ridges stay where it didn't pass", m.stirred.every((s, i) => s || m.depth[i] <= 0 || before[3][i] === after[3][i]));
}

for (const pigment of MIX.PIGMENTS) {
  const m = mixWith(pigment, pigment);
  ok("only " + pigment + ": nothing to mix", STIR.isMixed(m) && m.even);
}

// ---- pigment is never lost, and each spot shows its own ------------------------------------------

for (const [count, set] of Object.entries(SETS)) {
  const m = mixWith(...set);
  ok(count + " squeezes are all there", conserved(m), amounts(m));
  drag(m, [-0.6, -0.3], [0.6, -0.1], [-0.5, 0.2], [0.3, 0.6], [0.9, 0.9], [-0.9, 0.1]);
  ok(count + ": and still are after wild strokes", conserved(m), amounts(m));
}

{
  const m = mixWith("yellow", "blue");
  const [a, b] = [STIR.spotFor(0), STIR.spotFor(1)];
  drag(m, [a.x, a.y], [b.x, b.y]);
  const seen = new Set();
  m.depth.forEach((d, i) => { if (d > 0) seen.add(STIR.colorAt(m, i).join()); });
  ok("one stroke leaves marbled paint", seen.size > 5, seen.size);
  for (let n = 0; n < 20; n++) drag(m, ...along(STIR.wholeStroke(m)));
  const final = MIX.mixRecipe(m.recipe);
  let far = 0;
  m.depth.forEach((d, i) => { if (d > 0 && MIX.distance(STIR.colorAt(m, i), final) > 0.05) far++; });
  ok("stirring everything ends at the recipe's color", far < area(m) * 0.02, far / area(m));
}

// ---- when a mix is done ---------------------------------------------------------------------------

// A repeatable stream of numbers from 0 to 1.
function random(seed) {
  let state = seed;
  return () => (state = state * 16807 % 2147483647) / 2147483647;
}
const REACH = { 2: 0.3, 6: 0.5, 12: 0.65 };
const CLUMSY = {
  "back and forth": (n, r, rnd) => {
    const y = (rnd() - 0.5) * r * 1.4;
    const side = n % 2 ? 0.4 : -0.4;
    return [[side, y], [-side, y + (rnd() - 0.5) * 0.3]];
  },
  "any direction": (n, r, rnd) => {
    const a = rnd() * 2 * Math.PI;
    const b = a + 2.4 + rnd() * 1.4;
    return [[Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9], [Math.cos(b) * r * 0.9, Math.sin(b) * r * 0.9]];
  },
  circles: (n, r) => {
    const q = r * (0.35 + 0.35 * (n * 0.37 % 1));
    return Array.from({ length: 13 }, (_, k) => {
      const a = (n + k / 12) * STIR.STROKE / q;
      return [Math.cos(a) * q, Math.sin(a) * q];
    });
  },
};
const MOST = { 2: [2, 5], 6: [3, 9], 12: [5, 13] };
for (const [count, set] of Object.entries(SETS)) {
  const all = [];
  for (const [way, strokeOf] of Object.entries(CLUMSY)) {
    for (const seed of [11, 108, 205]) {
      const m = mixWith(...set);
      const rnd = random(seed);
      let met = 0;
      let strokes = 0;
      while (!STIR.settle(m) && strokes < 40) met += drag(m, ...strokeOf(strokes++, REACH[count], rnd));
      ok(count + ", " + way + ": gets done", STIR.isMixed(m), STIR.blend(m));
      ok(count + ", " + way + ": most of the paint has the named color", STIR.blend(m) >= 0.65);
      all.push(met / STIR.STROKE);
    }
  }
  all.sort((a, b) => a - b);
  const middle = all[4];
  const [least, most] = MOST[count];
  ok(count + ": takes " + least + " to " + most + " short strokes", middle >= least && middle <= most, all);
  console.log(count + " squeezes, clumsy strokes until done: " + all.map((n) => n.toFixed(1)).join(" "));
}

{
  // Scribbling in one corner leaves the rest alone, and taps lead out of it.
  const m = mixWith(...FULL);
  const corner = STIR.spotFor(11);
  for (let n = 0; n < 30; n++) drag(m, [corner.x - 0.06, corner.y], [corner.x + 0.06, corner.y + 0.04 * (n % 2)]);
  ok("a scribble in one place doesn't finish 12 squeezes", !STIR.settle(m));
  let taps = 0;
  while (!STIR.settle(m) && taps < 20) { drag(m, ...along(STIR.tapStroke(m, corner))); taps++; }
  ok("taps in that same place do", STIR.isMixed(m) && taps < 15, taps);
}

{
  const m = mixWith("yellow", "blue");
  const rnd = random(11);
  let told = 0;
  for (let n = 0; n < 12; n++) {
    drag(m, ...CLUMSY["any direction"](n, REACH[2], rnd));
    if (STIR.settle(m)) {
      told++;
      const final = MIX.mixRecipe(m.recipe);
      ok("streaks stay when the mix is named", !m.even && !showsOnly(m, final));
    }
  }
  ok("a mix is done once, however long it is stirred", told === 1 && m.done, told);

  // New paint on it.
  const old = picture(m);
  STIR.squeeze(m, "red", { x: 0.55, y: -0.4 });
  STIR.grow(m, 1);
  ok("new paint must be stirred in", STIR.needsMixing(m) && colorAt(m, 0.55, -0.4).join() === MIX.PIGMENT_RGB.red.join());
  ok("the rest keeps its marbling", old[2].every((d, i) => d <= 0 || m.depth[i] !== d || !m.stirred[i] || m.top[i * KINDS] === old[0][i * KINDS]));
  STIR.undo(m);
  ok("taking it off gives the finished, streaky mix back", STIR.isMixed(m) && same(old, picture(m)));
}

{
  const m = mixWith(...SETS[6]);
  drag(m, ...along(STIR.wholeStroke(m)));
  STIR.evenOut(m);
  ok("the mix button leaves one even color", STIR.isMixed(m) && m.even && showsOnly(m, MIX.mixRecipe(m.recipe)) && conserved(m), amounts(m));
}

// ---- taking a squeeze back --------------------------------------------------------------------------

{
  const m = mixWith("yellow", "blue");
  const before = picture(m);
  STIR.squeeze(m, "red", { x: 0, y: 0 });
  STIR.grow(m, 1);
  ok("a dollop covers what lies there", colorAt(m, 0, 0).join() === MIX.PIGMENT_RGB.red.join());
  STIR.undo(m);
  ok("an untouched dollop comes off without a trace", same(before, picture(m)) && m.history.length === 2);
}

// One color: every Ups must show, also after the knife was in the paint, thin or in a thick pile.
for (const spotOf of [STIR.spotFor, () => ({ x: 0, y: 0 })]) {
  const m = STIR.createMix();
  for (let n = 0; n < 6; n++) STIR.squeeze(m, "red", spotOf(n));
  drag(m, [-0.4, 0], [0.4, 0.1], [-0.4, 0.2]);
  let was = area(m);
  while (m.history.length > 1) {
    STIR.undo(m);
    ok("Ups removes smeared red paint, " + m.history.length + " left", area(m) < was * 0.95 && conserved(m), [was, area(m)]);
    was = area(m);
  }
  STIR.undo(m);
  ok("the last Ups leaves a bare palette and blade", area(m) === 0 && amounts(m).every((v) => v === 0));
}

{
  // Yellow right on top of red, barely touched.
  const m = STIR.createMix();
  STIR.squeeze(m, "red", { x: 0, y: 0 });
  STIR.grow(m, 1);
  const was = area(m);
  STIR.squeeze(m, "yellow", { x: 0, y: 0 });
  drag(m, [-0.03, 0], [0.03, 0]);
  STIR.undo(m);
  ok("covered paint comes back", area(m) > was * 0.7 && conserved(m) && showsOnly(m, MIX.PIGMENT_RGB.red), [was, area(m)]);
}

{
  const m = mixWith("yellow", "blue", "red");
  drag(m, [-0.4, 0], [0.4, 0]);
  STIR.undo(m);
  const seen = new Set();
  m.depth.forEach((d, i) => { if (d > 0) seen.add(STIR.colorAt(m, i).join()); });
  ok("Ups takes smeared red out and leaves the rest uneven", conserved(m) && STIR.needsMixing(m) && seen.size > 5, [amounts(m), seen.size]);
}

// Stirs with clumsy strokes until the mix is done; taps help out if that takes long.
function stirUntilDone(m, strokeOf, rnd) {
  const reach = 0.27 + 0.035 * m.history.length;
  for (let n = 0; !m.done && !STIR.settle(m) && n < 60; n++) {
    drag(m, ...(n < 25 ? strokeOf(n, reach, rnd) : along(STIR.tapStroke(m, { x: 0.1, y: 0.1 }))));
  }
  return m;
}

const nearest = new Map(); // by the color's array, which stir.js shares between spots

// How many spots show each named color, by the nearest name.
function namesSeen(m) {
  const seen = {};
  m.depth.forEach((d, i) => {
    const rgb = d > 0 && STIR.colorAt(m, i);
    if (!rgb) return;
    if (!nearest.has(rgb)) nearest.set(rgb, MIX.nearestNamed(rgb).named.id);
    seen[nearest.get(rgb)] = (seen[nearest.get(rgb)] || 0) + 1;
  });
  return seen;
}
const showsMostly = (m, id) => Object.entries(namesSeen(m)).sort((a, b) => b[1] - a[1])[0][0] === id;

{
  // Every level, squeezed in any order and stirred in different ways: with its recipe, with twice
  // the paint, and with other ratios that the level accepts too, like 3 red and 1 yellow.
  const recipes = [];
  const collect = (left, amounts) => {
    if (amounts.length === KINDS) { recipes.push(amounts); return; }
    for (let n = 0; n <= left; n++) collect(left - n, amounts.concat(n));
  };
  collect(7, []);
  const rnd = random(77);
  const wrong = [];
  const unnamed = [];
  let wins = 0;
  let inexact = 0;
  for (const { target, pots } of MIX.LEVELS) {
    const own = MIX.PIGMENTS.map((p) => target.recipe[p] || 0);
    const size = own.reduce((sum, n) => sum + n, 0);
    const accepted = recipes.filter((amounts) => {
      const count = amounts.reduce((sum, n) => sum + n, 0);
      if (!count || amounts.some((n, k) => n && !pots.includes(MIX.PIGMENTS[k]))) return false;
      if (amounts.every((n, k) => n * size === own[k] * count)) return false;
      const recipe = Object.fromEntries(amounts.map((n, k) => [MIX.PIGMENTS[k], n]));
      return MIX.distance(MIX.mixRecipe(recipe), target.rgb) <= MIX.MATCH_DISTANCE;
    });
    inexact += accepted.length;
    for (const amounts of [own, own.map((n) => n * 2), ...accepted]) {
      const set = amounts.flatMap((n, k) => Array(n).fill(MIX.PIGMENTS[k]));
      if (set.length > MIX.MAX_DROPS) continue;
      for (const [way, strokeOf] of Object.entries(CLUMSY)) {
        const order = set.map((p) => [rnd(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
        const m = mixWith(...order);
        const reach = 0.27 + 0.035 * set.length;
        for (let n = 0; !STIR.settle(m) && n < 25; n++) drag(m, ...strokeOf(n, reach, rnd));
        const seen = namesSeen(m);
        if (!m.done && seen[target.id] >= 0.85 * area(m)) unnamed.push([target.id, order, way, seen]);
        stirUntilDone(m, strokeOf, rnd);
        wins++;
        if (!m.done || !showsMostly(m, target.id)) wrong.push([target.id, order, way, m.done, namesSeen(m)]);
      }
    }
  }
  ok("a level is won only while the palette shows its color most, " + wins + " wins", inexact > 10 && !wrong.length, wrong);
  ok("no palette that shows the color nearly everywhere stays unnamed", !unnamed.length, unnamed);
}

{
  // A trace of paint, too little to have a color.
  const m = mixWith("yellow", "blue");
  const spot = cell(0.8, 0);
  m.top[spot * KINDS] = 5e-7;
  m.depth[spot] = 5e-7;
  m.stirred[spot] = 1;
  ok("a trace of paint has no say in the color", !STIR.settle(m) && STIR.tapStroke(m, { x: 0, y: 0 }).length > 1);
  drag(m, [-0.5, 0], [0.5, 0]);
  stirUntilDone(m, CLUMSY["any direction"], random(11));
  ok("and the mix still gets done", m.done && showsMostly(m, "green"));
}

{
  // Whatever a child does in whatever order: nothing throws, no pigment is lost, no dust stays.
  const rnd = random(4242);
  const anywhere = () => [rnd() * 1.8 - 0.9, rnd() * 1.8 - 0.9];
  for (let session = 0; session < 10; session++) {
    let m = STIR.createMix();
    for (let n = 0; n < 40; n++) {
      const what = rnd();
      if (what < 0.25) {
        const [x, y] = anywhere();
        STIR.squeeze(m, MIX.PIGMENTS[Math.floor(rnd() * KINDS)], { x: x * 0.6, y: y * 0.6 });
      } else if (what < 0.65) drag(m, anywhere(), anywhere());
      else if (what < 0.82) {
        const [x, y] = anywhere();
        if (m.history.length) drag(m, ...along(STIR.tapStroke(m, { x, y })));
      } else if (what < 0.94) STIR.undo(m);
      else if (what < 0.98) STIR.evenOut(m);
      else m = STIR.createMix();
      STIR.settle(m);
    }
    STIR.grow(m, 1);
    ok("random session " + session, conserved(m) && m.depth.every((d, i) => d === 0 || (d > 0.001 && STIR.colorAt(m, i))), amounts(m));
  }
}

{
  // Purple that the palette hardly shows must not be named after Ups.
  let tested = 0;
  for (const seed of [11, 108, 205]) {
    for (const strokeOf of Object.values(CLUMSY)) {
      const m = stirUntilDone(mixWith("blue", "red", "red"), strokeOf, random(seed));
      STIR.undo(m);
      ok("after Ups a mix is done only if it shows its color", conserved(m) && (!m.done || showsMostly(m, "purple")), namesSeen(m));
      if (m.done) continue;
      tested++;
      stirUntilDone(m, strokeOf, random(seed));
      ok("and stirring on gets it done", m.done && showsMostly(m, "purple"));
    }
  }
  ok("Ups in a marbled finished mix asks for more stirring", tested > 0, tested);
}

{
  // Red stirred into a finished purple and taken out again takes some of the purple's red along.
  let changed = 0;
  for (const seed of [11, 108, 205, 302, 399, 496]) {
    const rnd = random(seed);
    const stroke = (n, reach) => CLUMSY["any direction"](n, reach, rnd);
    const m = stirUntilDone(mixWith("blue", "red"), stroke, rnd);
    STIR.squeeze(m, "red", { x: 0.15, y: 0 });
    STIR.grow(m, 1);
    drag(m, ...stroke(0, 0.4));
    STIR.undo(m);
    ok("a stirred squeeze doesn't leave the old name behind", !m.done || (STIR.blend(m) >= 0.65 && showsMostly(m, "purple")), namesSeen(m));
    if (!m.done) changed++;
  }
  ok("some of these need stirring again", changed > 0, changed);
}

{
  const m = mixWith("yellow", "blue", "blue");
  STIR.evenOut(m);
  STIR.undo(m);
  ok("so it does in an even mix that has another color without the squeeze", conserved(m) && m.done === showsMostly(m, "green"));
  ok("nothing to take off an empty palette", STIR.undo(STIR.createMix()) === null);
}

// ---- paint added to an even mix, and taps on one ---------------------------------------------------------

{
  const m = mixWith("red", "yellow", "white", "blue", "red"); // fifths, which rounding would change
  STIR.evenOut(m);
  const before = Array.from(m.depth, (d, i) => (d > 0 ? STIR.colorAt(m, i).join() : ""));
  const depth = m.depth.slice();
  STIR.squeeze(m, "white", { x: 0.3, y: 0 });
  STIR.grow(m, 1);
  const shifted = m.depth.reduce((sum, d, i) => sum + (d > 0 && d === depth[i] && STIR.colorAt(m, i).join() !== before[i]), 0);
  ok("new paint doesn't change the shade of the old", shifted === 0, shifted);
}

for (const m of [mixWith("red"), mixWith(...SETS[6])]) {
  STIR.evenOut(m);
  for (const [x, y] of [[0, 0], [0.3, 0.2], [-0.5, 0.4]]) {
    const points = STIR.tapStroke(m, { x, y });
    ok("a tap on even paint strokes around that spot", points.length > 1 && points.every((p) => Math.hypot(p.x - x, p.y - y) < 0.3 && Math.hypot(p.x, p.y) <= STIR.PAINT_AREA), points);
  }
}

// ---- limits, the knife and the palette ---------------------------------------------------------------

{
  const m = mixWith(...FULL);
  ok("the palette is full at " + MIX.MAX_DROPS, STIR.squeeze(m, "red", { x: 0, y: 0 }) === false && m.history.length === MIX.MAX_DROPS);
  const [one, two, all] = [1, 2, 12].map(STIR.knifeFor);
  ok("more paint loads and slows the knife", STIR.knifeFor(0).load === 0 && one.load < two.load && two.load < all.load && one.lag < all.lag && all.lag < 0.2);
}
ok("handle in line with a stroke", Math.abs(STIR.turnKnife(45, 2, 2) - 45) < 1 && STIR.turnKnife(45, 1, 0) > 80 && STIR.turnKnife(45, 0, 1) < 10);
ok("paint lands on the palette, not in the hole or a corner",
  FULL.every((_, n) => { const s = STIR.spotFor(n); return STIR.onPalette(s.x, s.y); })
  && !STIR.onPalette(STIR.HOLE.x, STIR.HOLE.y) && !STIR.onPalette(0.97, -0.97) && STIR.onPalette(0.85, 0));

console.log("stir.test.js: " + passed + " assertions passed");
