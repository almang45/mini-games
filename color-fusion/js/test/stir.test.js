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
const colorAt = (m, x, y) => STIR.painter(m)(m.top, cell(x, y) * KINDS, m.depth[cell(x, y)]);
const showsOnly = (m, rgb) => {
  const paint = STIR.painter(m);
  return m.depth.every((d, i) => d <= 0 || MIX.distance(paint(m.top, i * KINDS, d), rgb) < 0.001);
};

ok("an emptied palette is drawn anew", STIR.createMix().dirty !== null);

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
  m.depth.forEach((d, i) => { if (d > 0) seen.add(STIR.painter(m)(m.top, i * KINDS, d).join()); });
  ok("one stroke leaves marbled paint", seen.size > 5, seen.size);
  for (let n = 0; n < 20; n++) drag(m, ...along(STIR.wholeStroke(m)));
  const final = MIX.mixRecipe(m.recipe);
  const paint = STIR.painter(m);
  let far = 0;
  m.depth.forEach((d, i) => { if (d > 0 && MIX.distance(paint(m.top, i * KINDS, d), final) > 0.05) far++; });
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
  let told = 0;
  for (let n = 0; n < 12; n++) {
    drag(m, [-0.3, 0.1 - n % 3 * 0.1], [0.3, n % 3 * 0.1 - 0.1]);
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
  m.depth.forEach((d, i) => { if (d > 0) seen.add(STIR.painter(m)(m.top, i * KINDS, d).join()); });
  ok("Ups takes smeared red out and leaves the rest uneven", conserved(m) && STIR.needsMixing(m) && seen.size > 5, [amounts(m), seen.size]);
}

{
  const m = mixWith("yellow", "blue", "blue");
  drag(m, ...along(STIR.wholeStroke(m)));
  STIR.evenOut(m);
  STIR.undo(m);
  ok("Ups in a finished mix keeps it finished", STIR.isMixed(m) && conserved(m) && showsOnly(m, MIX.NAMED_BY_ID.green.rgb));
  ok("nothing to take off an empty palette", STIR.undo(STIR.createMix()) === null);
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
