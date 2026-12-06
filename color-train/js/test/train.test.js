const assert = require("assert");
const T = require("../train.js");
const MIX = require("../../../color-fusion/js/mix.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

// Small seeded generator so every run checks the same rounds.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

(function paletteComesFromColorFusion() {
  for (const color of T.COLORS) ok(color + " is a Color Fusion color", Boolean(MIX.NAMED_BY_ID[color]));
  const closeIds = new Set(T.CLOSE_PAIRS.map((pair) => pair.slice().sort().join("+")));
  for (let i = 0; i < T.COLORS.length; i++) {
    for (let j = i + 1; j < T.COLORS.length; j++) {
      const a = T.COLORS[i];
      const b = T.COLORS[j];
      if (closeIds.has([a, b].sort().join("+"))) continue;
      const d = MIX.distance(MIX.NAMED_BY_ID[a].rgb, MIX.NAMED_BY_ID[b].rgb);
      ok(a + " and " + b + " are easy to tell apart", d >= 0.15, d.toFixed(3));
    }
  }
})();

(function levelsAreWellFormed() {
  ok("ten levels", T.LEVELS.length === 10);
  ok("level ids are unique", new Set(T.LEVELS.map((l) => l.id)).size === 10);
  ok("starts with two cars in two colors", T.LEVELS[0].cars === 2 && T.LEVELS[0].colors === 2);
  ok("ends with five cars", T.LEVELS[9].cars === 5);
  ok("cargo comes in from level 6", T.LEVELS.findIndex((l) => l.cargo) === 5);
  for (let i = 1; i < T.LEVELS.length; i++) ok(T.LEVELS[i].id + " is no shorter than the one before", T.LEVELS[i].cars >= T.LEVELS[i - 1].cars - 1);
  ok("memory mode opens after level 6", T.REMEMBER_AFTER === 6);
})();

(function plainSequence() {
  const c = (color, cargo) => ({ color, cargo: cargo || null });
  ok("ABC is plain", T.isPlainSequence([c("red"), c("blue"), c("green")]));
  ok("ABA is plain", T.isPlainSequence([c("red"), c("blue"), c("red")]));
  ok("AAB is not", !T.isPlainSequence([c("red"), c("red"), c("blue")]));
  ok("ABAB is a pattern, not plain", !T.isPlainSequence([c("red"), c("blue"), c("red"), c("blue")]));
  ok("same color, different cargo, side by side is plain", T.isPlainSequence([c("red", "ball"), c("red", "box")]));
})();

(function roundsAreSound() {
  for (const level of T.LEVELS) {
    for (let seed = 1; seed <= 300; seed++) {
      const round = T.makeRound(level, seeded(seed * 53 + level.cars * 7 + level.colors));
      const label = level.id + " seed " + seed;
      const target = round.target;
      ok(label + ": train has the level's length", target.length === level.cars);
      ok(label + ": train is a plain order", T.isPlainSequence(target));
      const colors = new Set(target.map((c) => c.color));
      ok(label + ": train uses the level's color count", colors.size === level.colors, [...colors]);

      const kinds = new Set(target.map(T.carKey));
      const trayKeys = round.tray.map(T.carKey);
      ok(label + ": tray cars are all different", new Set(trayKeys).size === trayKeys.length);
      ok(label + ": tray has every car in the train", [...kinds].every((k) => trayKeys.includes(k)));
      ok(label + ": tray has exactly one decoy", trayKeys.filter((k) => !kinds.has(k)).length === 1 && trayKeys.length === kinds.size + 1);

      const trayColors = new Set(round.tray.map((c) => c.color));
      ok(label + ": no look-alike colors in the tray", !T.CLOSE_PAIRS.some(([a, b]) => trayColors.has(a) && trayColors.has(b)));

      if (level.cargo) {
        ok(label + ": every car carries cargo", round.tray.every((c) => T.CARGO.includes(c.cargo)));
        // Cars that look alike (same color) always carry different cargo.
        for (let i = 0; i < round.tray.length; i++) for (let j = i + 1; j < round.tray.length; j++) {
          const a = round.tray[i];
          const b = round.tray[j];
          if (a.color === b.color) ok(label + ": same-color cars differ by cargo", a.cargo !== b.cargo);
        }
        ok(label + ": cargo is needed to tell some cars apart", target.some((a) => target.some((b) => a.color === b.color && a.cargo !== b.cargo)));
      } else {
        ok(label + ": no cargo before the cargo levels", round.tray.every((c) => c.cargo === null));
        ok(label + ": decoy is a new color", round.tray.filter((c) => !colors.has(c.color)).length === 1);
      }
    }
  }
})();

(function checkingCars() {
  const round = T.makeRound(T.LEVELS[2], seeded(9));
  const t = round.target;
  ok("right first car is ok", T.check(round, 0, t[0]) === "ok");
  const wrong = round.tray.find((c) => !T.sameCar(c, t[0]));
  ok("other car is wrong", T.check(round, 0, wrong) === "wrong");
  ok("last car finishes the train", T.check(round, t.length - 1, t[t.length - 1]) === "done");
  let threw = false;
  try { T.check(round, t.length, t[0]); } catch (err) { threw = true; }
  ok("a place past the end is an error", threw);
})();

console.log("train.test.js: " + passed + " assertions passed");
