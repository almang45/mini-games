const assert = require("assert");
const D = require("../dance.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

// Small seeded generator so every run checks the same dances.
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

// Every row of 1..n moves.
function rows(n) {
  let out = [[]];
  const all = [];
  for (let len = 1; len <= n; len++) {
    out = out.flatMap((r) => D.MOVES.map((m) => r.concat([m])));
    all.push(...out);
  }
  return all;
}

(function expandUnrollsTheLoop() {
  const ab = ["jump", "clap"];
  ok("×1 is the row itself", D.expand(D.program(ab)).join() === "jump,clap");
  ok("×2 dances it twice", D.expand(D.program(ab, 2)).join() === "jump,clap,jump,clap");
  ok("×3 dances it three times", D.expand(D.program(ab, 3)).join() === "jump,clap,jump,clap,jump,clap");
  ok("an empty program dances nothing", D.expand(D.program([], 3)).length === 0);
  ok("step 4 of AB×3 comes from slot 0", D.slotOf(D.program(ab, 3), 4) === 0);
  ok("step 5 of AB×3 comes from slot 1", D.slotOf(D.program(ab, 3), 5) === 1);
  let threw = false;
  try { D.program(ab, 4); } catch (err) { threw = true; }
  ok("only ×1, ×2, ×3", threw);
  threw = false;
  try { D.program(["moonwalk"]); } catch (err) { threw = true; }
  ok("unknown move is an error", threw);
})();

(function compareNamesProgramSlots() {
  const target = ["jump", "clap", "jump", "clap", "jump", "clap"];
  let r = D.compare(D.program(["jump", "clap"], 3), target);
  ok("AB×3 matches ABABAB", r.match && !r.diffAt.length);
  r = D.compare(D.program(["jump", "spin"], 3), target);
  ok("a wrong move points at its slot, not the steps", r.diffAt.join() === "1" && !r.match, r);
  r = D.compare(D.program(["jump", "clap"], 2), target);
  ok("×2 for ×3 is too short with no slot wrong", r.tooShort && !r.diffAt.length && !r.match, r);
  r = D.compare(D.program(["jump", "clap"]), target);
  ok("no loop is too short", r.tooShort && !r.match);
  r = D.compare(D.program(["jump", "clap", "jump"], 3), ["jump", "clap", "jump"]);
  ok("too many repeats is too long", r.tooLong && !r.diffAt.length && !r.match, r);
  r = D.compare(D.program(["clap", "jump", "jump"]), ["jump", "clap", "jump"]);
  ok("two wrong slots", r.diffAt.join() === "0,1", r);
  r = D.compare(D.program(["jump"]), ["jump", "clap"]);
  ok("a missing move is too short", r.tooShort && !r.diffAt.length);
  r = D.compare(D.program([]), ["jump", "clap"]);
  ok("an empty program doesn't match", !r.match && r.tooShort);
  r = D.compare(D.program(["jump", "spin"], 2), ["jump", "clap", "jump", "spin"]);
  ok("a slot wrong in any repeat is wrong", r.diffAt.join() === "1", r);
})();

(function levelsFollowTheIssue() {
  ok("ten levels", D.LEVELS.length === 10);
  ok("six copy levels of 2, 3, 4 moves", D.levelsFor("copy").map((l) => l.length).join() === "2,2,3,3,4,4");
  ok("loop levels AB×2, AB×3, ABC×2, ABC×3", D.levelsFor("loop").map((l) => l.length + "x" + l.times).join() === "2x2,2x3,3x2,3x3");
  ok("no level needs more than the slots there are", D.LEVELS.every((l) => l.slots <= D.MAX_SLOTS));
})();

(function everyTargetIsFairAndSolvable() {
  for (const level of D.LEVELS) {
    for (let seed = 1; seed <= 300; seed++) {
      const target = D.makeTarget(level, seeded(seed * 7 + level.id.length));
      const label = level.id + " seed " + seed;
      ok(label + ": dance length", target.length === level.length * level.times);
      ok(label + ": only known moves", target.every((m) => D.MOVES.includes(m)));
      ok(label + ": at least two different moves", new Set(target).size >= 2);
      if (level.mode === "loop") {
        const base = target.slice(0, level.length);
        ok(label + ": the repeating part has no repeats", new Set(base).size === level.length);
        // Without the repeat block no row that fits the slots can dance it.
        const fitsWithoutLoop = rows(level.slots).some((r) => D.compare(D.program(r), target).match);
        ok(label + ": the slots aren't enough without a loop", !fitsWithoutLoop);
      } else {
        ok(label + ": no move twice in a row for short dances", level.length > 3 || target.every((m, i) => i === 0 || m !== target[i - 1]));
      }
      const sol = D.solve(target, level.slots);
      ok(label + ": solvable in the slots", sol && sol.moves.length <= level.slots && D.compare(sol, target).match, sol);
      if (level.mode === "loop") ok(label + ": the answer uses the loop", sol.times === level.times);
    }
  }
})();

(function onlyTheRightProgramsMatch() {
  // Brute force over every program that fits: the matches are exactly the ones that unroll to
  // the target, and diffAt is empty only when every slot agrees.
  const level = D.levelsFor("loop")[2];
  const target = D.makeTarget(level, seeded(11));
  for (const r of rows(level.slots)) {
    for (const times of D.TIMES) {
      const prog = D.program(r, times);
      const res = D.compare(prog, target);
      ok("match iff the dance is the same", res.match === (D.expand(prog).join() === target.join()));
      ok("diffAt is a list of slots", res.diffAt.every((i) => i >= 0 && i < r.length));
      if (!res.diffAt.length && !res.tooShort && !res.tooLong) ok("no differences means a match", res.match);
    }
  }
})();

console.log("dance.test.js: " + passed + " assertions passed");
