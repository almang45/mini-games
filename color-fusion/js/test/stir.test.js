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

function bowlWith(...pigments) {
  const b = STIR.createBowl();
  pigments.forEach((p) => STIR.add(b, p));
  return b;
}

// Short strokes back and forth through the middle until the mix is done.
function strokesToFinish(b) {
  let side = -0.5;
  let count = 0;
  while (STIR.needsMixing(b)) {
    STIR.stroke(b, side, 0, -side, 0);
    side = -side;
    count++;
    assert.ok(count < 50, "stirring always finishes");
  }
  return count;
}

(function progressFollowsDistance() {
  const b = bowlWith("yellow", "blue", "red", "white");
  let last = STIR.progress(b);
  ok("a fresh mix starts at zero", last === 0);
  const points = [[0, 0], [0.3, 0.1], [0.1, 0.4], [-0.5, 0.2], [0.9, 0.9], [3, 3], [0.2, -0.4], [0, 0]];
  for (let i = 1; i < points.length && STIR.needsMixing(b); i++) {
    STIR.stroke(b, ...points[i - 1], ...points[i]);
    ok("stroking never takes progress back", STIR.progress(b) >= last, { i, last });
    last = STIR.progress(b);
  }
  const short = bowlWith("yellow", "blue");
  const long = bowlWith("yellow", "blue");
  STIR.stroke(short, 0, 0, 0.2, 0);
  STIR.stroke(long, 0, 0, 0.4, 0);
  ok("twice the distance is twice the progress", Math.abs(STIR.progress(long) - 2 * STIR.progress(short)) < 1e-9);
})();

(function onlyMovementInThePaintCounts() {
  const b = bowlWith("yellow", "blue");
  ok("holding still counts for nothing", STIR.stroke(b, 0.1, 0.1, 0.1, 0.1) === 0);
  for (let i = 0; i < 500; i++) STIR.stroke(b, 0, 0, i % 2 ? 0.01 : -0.005, 0);
  ok("a trembling finger counts for nothing", STIR.progress(b) === 0);
  ok("moving outside the bowl counts for nothing", STIR.stroke(b, 1.5, -1, 1.5, 1) === 0);
  const crossing = STIR.stroke(b, -3, 0, 3, 0);
  ok("a stroke across the bowl counts only its part in the paint",
    Math.abs(crossing - 2 * STIR.reach(2)) < 1e-9, crossing);
  const empty = STIR.createBowl();
  ok("an empty bowl has nothing to stir", STIR.stroke(empty, -0.5, 0, 0.5, 0) === 0 && !STIR.isMixed(empty));
})();

(function strokesNeeded() {
  const strokes = (n) => strokesToFinish(bowlWith(...FULL.slice(0, n)));
  ok("1 drop needs no stirring", strokes(1) === 0);
  ok("2 drops need 2 or 3 strokes", strokes(2) >= 2 && strokes(2) <= 3, strokes(2));
  ok("6 drops need more than 2 drops", strokes(6) > strokes(2) && strokes(6) < strokes(12), strokes(6));
  ok("12 drops need at most 8 strokes", strokes(12) <= 8, strokes(12));
})();

(function onePigmentIsDoneAtOnce() {
  const b = bowlWith("red", "red", "red");
  ok("three reds are already mixed", STIR.isMixed(b));
  STIR.stroke(b, -0.3, 0, 0.3, 0);
  ok("stirring one pigment changes nothing", STIR.isMixed(b) && b.done === 0);
  STIR.add(b, "yellow");
  ok("a second pigment needs mixing", STIR.needsMixing(b) && !STIR.isMixed(b));
})();

(function dropAfterAFinishedMix() {
  const b = bowlWith("yellow", "blue");
  strokesToFinish(b);
  ok("two drops blend", STIR.isMixed(b) && STIR.progress(b) === 1);
  STIR.add(b, "white");
  ok("the old mix stays as one base", b.base === 2 && STIR.needsMixing(b) && STIR.progress(b) === 0);
  ok("one more drop is less work than three loose ones",
    STIR.neededWork(b) <= STIR.neededWork(bowlWith("yellow", "blue", "white")));
  strokesToFinish(b);
  ok("it blends again", STIR.isMixed(b) && b.base === 3);
})();

(function dropIntoAHalfDoneMix() {
  const b = bowlWith(...FULL.slice(0, 6));
  while (STIR.progress(b) < 0.85) STIR.stroke(b, 0, 0, 0.1, 0);
  STIR.add(b, "black");
  ok("work already done mostly stays", STIR.progress(b) > 0.4, STIR.progress(b));
  ok("the new blob still takes two strokes", STIR.neededWork(b) - b.done >= 2 * STIR.STROKE - 1e-9);
})();

(function undoWhileUnfinished() {
  const b = bowlWith("yellow", "blue", "red");
  STIR.stroke(b, -0.5, 0, 0.5, 0);
  const before = b.done;
  ok("undo returns the drop it took", STIR.undo(b) === "red");
  ok("the rest stays unfinished with its work", STIR.needsMixing(b) && b.done === before && b.history.length === 2);
  while (STIR.neededWork(b) - b.done > 0.2) STIR.stroke(b, 0, 0, 0.1, 0);
  STIR.add(b, "red");
  while (STIR.neededWork(b) - b.done > 0.2) STIR.stroke(b, 0, 0, 0.1, 0);
  STIR.undo(b);
  ok("undo never finishes a mix of blobs by itself", STIR.needsMixing(b) && STIR.progress(b) < 1);
  STIR.undo(b);
  ok("back to one pigment is finished", STIR.isMixed(b) && b.recipe.yellow === 1 && b.recipe.blue === 0);

  const onBase = bowlWith("yellow", "blue");
  STIR.finish(onBase);
  STIR.add(onBase, "red");
  STIR.undo(onBase);
  ok("taking the only blob off a finished mix leaves it finished", STIR.isMixed(onBase) && onBase.base === 2);
})();

(function undoWhenFinished() {
  const b = bowlWith("yellow", "blue", "blue");
  STIR.finish(b);
  STIR.undo(b);
  ok("a finished mix stays finished after undo", STIR.isMixed(b));
  ok("with the color of what is left", MIX.toHex(MIX.mixRecipe(b.recipe)) === MIX.toHex(MIX.NAMED_BY_ID.green.rgb));
  STIR.undo(b);
  STIR.undo(b);
  ok("undoing everything empties the bowl", !STIR.isMixed(b) && !STIR.needsMixing(b) && MIX.mixRecipe(b.recipe) === null);
  ok("undo on an empty bowl does nothing", STIR.undo(b) === null);
})();

(function fullBowl() {
  const b = bowlWith(...FULL);
  ok("a 13th drop is refused", STIR.add(b, "red") === false && b.history.length === MIX.MAX_DROPS);
  ok("recipe and history agree", MIX.dropCount(b.recipe) === b.history.length);
})();

(function knifeGrowsWithTheAmount() {
  const states = Array.from({ length: MIX.MAX_DROPS }, (_, i) => STIR.knifeFor(i + 1));
  for (const key of ["length", "width", "load", "lag", "ridge"]) {
    for (let i = 1; i < states.length; i++) ok("knife " + key + " grows at " + (i + 1) + " drops", states[i][key] > states[i - 1][key]);
  }
  ok("a full bowl loads the whole blade", Math.abs(states[MIX.MAX_DROPS - 1].load - 1) < 1e-9);
  ok("the knife is clean in an empty bowl", STIR.knifeFor(0).load === 0);
  ok("the lag stays playable", states[MIX.MAX_DROPS - 1].lag <= 0.2);
  for (let n = 1; n <= MIX.MAX_DROPS; n++) ok("paint fits the bowl at " + n, STIR.paintRadius(n) < 1 && STIR.reach(n) <= 1);
})();

console.log("stir.test.js: " + passed + " assertions passed");
