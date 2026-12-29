const assert = require("assert");
const MIX = require("../mix.js");
const STIR = require("../stir.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

const FULL = ["red", "yellow", "blue", "white", "red", "yellow", "blue", "white", "red", "yellow", "blue", "white"];

function mixWith(...pigments) {
  const b = STIR.createMix();
  pigments.forEach((p) => STIR.add(b, p));
  return b;
}

const everywhere = () => true;
const stroke = (b, ...points) => STIR.stroke(b, ...points, everywhere);

// Short strokes back and forth through the middle until the mix is done.
function strokesToFinish(b) {
  let side = -STIR.STROKE / 2;
  let count = 0;
  while (STIR.needsMixing(b)) {
    stroke(b, side, 0, -side, 0);
    side = -side;
    count++;
    assert.ok(count < 50, "stirring always finishes");
  }
  return count;
}

(function progressFollowsDistance() {
  const b = mixWith("yellow", "blue", "red", "white");
  let last = STIR.progress(b);
  ok("a fresh mix starts at zero", last === 0);
  const points = [[0, 0], [0.3, 0.1], [0.1, 0.4], [-0.5, 0.2], [0.9, 0.9], [3, 3], [0.2, -0.4], [0, 0]];
  for (let i = 1; i < points.length && STIR.needsMixing(b); i++) {
    stroke(b, ...points[i - 1], ...points[i]);
    ok("stroking never takes progress back", STIR.progress(b) >= last, { i, last });
    last = STIR.progress(b);
  }
  const short = mixWith("yellow", "blue");
  const long = mixWith("yellow", "blue");
  stroke(short, 0, 0, 0.2, 0);
  stroke(long, 0, 0, 0.4, 0);
  ok("twice the distance is twice the progress", Math.abs(STIR.progress(long) - 2 * STIR.progress(short)) < 1e-9);
})();

(function onlyMovementInThePaintCounts() {
  const b = mixWith("yellow", "blue");
  ok("holding still counts for nothing", stroke(b, 0.1, 0.1, 0.1, 0.1) === 0);
  for (let i = 0; i < 500; i++) stroke(b, 0, 0, i % 2 ? 0.01 : -0.005, 0);
  ok("a trembling finger counts for nothing", STIR.progress(b) === 0);
  const leftHalf = (x) => x < 0;
  ok("moving over the bare palette counts for nothing", STIR.stroke(b, 0.1, 0, 0.9, 0, leftHalf) === 0);
  const crossing = STIR.stroke(b, -0.5, 0, 0.5, 0, leftHalf);
  ok("a stroke counts only its part in the paint", Math.abs(crossing - 0.5) < 1e-9, crossing);
})();

(function strokesNeeded() {
  const strokes = (n) => strokesToFinish(mixWith(...FULL.slice(0, n)));
  ok("1 squeeze needs no stirring", strokes(1) === 0);
  ok("2 squeezes need 2 or 3 strokes", strokes(2) >= 2 && strokes(2) <= 3, strokes(2));
  ok("6 squeezes need more than 2 squeezes", strokes(6) > strokes(2) && strokes(6) < strokes(12), strokes(6));
  ok("12 squeezes need at most 8 strokes", strokes(12) <= 8, strokes(12));
})();

(function onePigmentIsDoneAtOnce() {
  const b = mixWith("red", "red", "red");
  ok("three reds are already mixed", STIR.isMixed(b));
  stroke(b, -0.3, 0, 0.3, 0);
  ok("stirring one pigment changes nothing", STIR.isMixed(b) && b.done === 0);
  STIR.add(b, "yellow");
  ok("a second pigment needs mixing", STIR.needsMixing(b) && !STIR.isMixed(b));
})();

(function squeezeAfterAFinishedMix() {
  const b = mixWith("yellow", "blue");
  strokesToFinish(b);
  ok("two squeezes blend", STIR.isMixed(b) && STIR.progress(b) === 1);
  STIR.add(b, "white");
  ok("the old mix stays as one base", b.base === 2 && STIR.needsMixing(b) && STIR.progress(b) === 0);
  ok("one more squeeze is less work than three loose ones",
    STIR.neededWork(b) <= STIR.neededWork(mixWith("yellow", "blue", "white")));
  strokesToFinish(b);
  ok("it blends again", STIR.isMixed(b) && b.base === 3);
})();

(function squeezeIntoAHalfDoneMix() {
  const b = mixWith(...FULL.slice(0, 6));
  while (STIR.progress(b) < 0.85) stroke(b, 0, 0, 0.1, 0);
  STIR.add(b, "black");
  ok("work already done mostly stays", STIR.progress(b) > 0.4, STIR.progress(b));
  ok("the new squeeze still takes two strokes", STIR.neededWork(b) - b.done >= 2 * STIR.STROKE - 1e-9);
})();

(function undoWhileUnfinished() {
  const b = mixWith("yellow", "blue", "red");
  stroke(b, -0.5, 0, 0.5, 0);
  const before = b.done;
  ok("undo returns the paint it took", STIR.undo(b) === "red");
  ok("the rest stays unfinished with its work", STIR.needsMixing(b) && b.done === before && b.history.length === 2);
  while (STIR.neededWork(b) - b.done > 0.2) stroke(b, 0, 0, 0.1, 0);
  STIR.add(b, "red");
  while (STIR.neededWork(b) - b.done > 0.2) stroke(b, 0, 0, 0.1, 0);
  STIR.undo(b);
  ok("undo never finishes a mix of loose lumps by itself", STIR.needsMixing(b) && STIR.progress(b) < 1);
  STIR.undo(b);
  ok("back to one pigment is finished", STIR.isMixed(b) && b.recipe.yellow === 1 && b.recipe.blue === 0);

  const onBase = mixWith("yellow", "blue");
  STIR.finish(onBase);
  STIR.add(onBase, "red");
  STIR.undo(onBase);
  ok("taking the only loose squeeze off a finished mix leaves it finished", STIR.isMixed(onBase) && onBase.base === 2);
})();

(function undoWhenFinished() {
  const b = mixWith("yellow", "blue", "blue");
  STIR.finish(b);
  STIR.undo(b);
  ok("a finished mix stays finished after undo", STIR.isMixed(b));
  ok("with the color of what is left", MIX.toHex(MIX.mixRecipe(b.recipe)) === MIX.toHex(MIX.NAMED_BY_ID.green.rgb));
  STIR.undo(b);
  STIR.undo(b);
  ok("undoing everything empties the palette", !STIR.isMixed(b) && !STIR.needsMixing(b) && MIX.mixRecipe(b.recipe) === null);
  ok("undo on an empty palette does nothing", STIR.undo(b) === null);
})();

(function fullPalette() {
  const b = mixWith(...FULL);
  ok("a 13th squeeze is refused", STIR.add(b, "red") === false && b.history.length === MIX.MAX_DROPS);
  ok("recipe and history agree", MIX.dropCount(b.recipe) === b.history.length);
})();

(function onlyThePaintOnTheKnifeChanges() {
  const states = Array.from({ length: MIX.MAX_DROPS }, (_, i) => STIR.knifeFor(i + 1));
  ok("the knife has no size of its own per amount", Object.keys(states[0]).sort().join() === "lag,load");
  for (const key of ["load", "lag"]) {
    for (let i = 1; i < states.length; i++) ok("knife " + key + " grows at " + (i + 1) + " squeezes", states[i][key] > states[i - 1][key]);
  }
  ok("a full palette loads the whole blade", Math.abs(states[MIX.MAX_DROPS - 1].load - 1) < 1e-9);
  ok("the knife is clean on an empty palette", STIR.knifeFor(0).load === 0);
  ok("the lag stays playable", states[MIX.MAX_DROPS - 1].lag <= 0.2);
})();

(function paletteShape() {
  ok("the middle is on the palette", STIR.onPalette(0, 0));
  ok("the thumb hole is not", !STIR.onPalette(STIR.HOLE.x, STIR.HOLE.y));
  ok("outside the corners is not", !STIR.onPalette(0.95, -0.95) && !STIR.onPalette(1.05, 0));
  for (let i = 0; i < 360; i++) {
    const a = i * Math.PI / 180;
    const edge = STIR.edgeAt(a);
    ok("the edge fits its square at " + i, Math.abs(Math.cos(a) * edge) <= 1.0001 && Math.abs(Math.sin(a) * edge) <= 1.0001);
    ok("hole and rim leave the paint area free at " + i, STIR.onPalette(Math.cos(a) * STIR.PAINT_AREA, Math.sin(a) * STIR.PAINT_AREA));
  }
  for (let n = 0; n < MIX.MAX_DROPS; n++) {
    const spot = STIR.spotFor(n);
    ok("squeeze " + (n + 1) + " lands in the paint area", Math.hypot(spot.x, spot.y) < STIR.PAINT_AREA - 0.15);
  }
})();

console.log("stir.test.js: " + passed + " assertions passed");
