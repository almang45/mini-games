const assert = require("assert");
const R = require("../route.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

const byId = (id) => R.LEVELS.find((l) => l.id === id);

// Every program of exactly `n` arrows.
function programs(n) {
  if (n === 0) return [[]];
  return programs(n - 1).flatMap((prog) => R.DIR_NAMES.map((d) => prog.concat(d)));
}

(function levelsAreWellFormed() {
  ok("twelve levels", R.LEVELS.length === 12);
  ok("level ids are unique", new Set(R.LEVELS.map((l) => l.id)).size === 12);
  const modes = R.LEVELS.map((l) => l.mode).join(",");
  ok("levels 1-4 direct, 5-10 plan, 11-12 debug", modes === "direct,direct,direct,direct,plan,plan,plan,plan,plan,plan,debug,debug");
  for (const level of R.LEVELS) {
    ok(level.id + ": start and home differ", !R.same(level.start, level.home));
    ok(level.id + ": start and home aren't rocks", !R.isRock(level, level.start) && !R.isRock(level, level.home));
    ok(level.id + ": grid is 3x3 or 4x4", level.size === 3 || level.size === 4);
    ok(level.id + ": home is reachable", Number.isFinite(R.distanceHome(level, level.start)));
    if (level.mode !== "direct") ok(level.id + ": at most four slots", level.slots >= 1 && level.slots <= R.MAX_SLOTS);
  }
  ok("first rock level is direct", byId("direct-rock").rocks.length === 1);
  ok("the 4x4 plan level needs four arrows", R.distanceHome(byId("plan-4"), byId("plan-4").start) === 4);
})();

(function planLevelsFitTheirSlots() {
  const wanted = { "plan-1": 1, "plan-2": 2, "plan-2-turn": 2, "plan-3": 3, "plan-3-rocks": 3, "plan-4": 4 };
  for (const level of R.LEVELS.filter((l) => l.mode === "plan")) {
    ok(level.id + ": shortest way home fills the slots exactly", R.distanceHome(level, level.start) === level.slots && level.slots === wanted[level.id]);
    const winners = programs(level.slots).filter((prog) => R.run(prog, level).outcome === "home");
    ok(level.id + ": some program of that length gets home", winners.length > 0);
  }
  const turn = byId("plan-2-turn");
  ok("plan-2-turn needs a turn", !["up,up", "down,down", "left,left", "right,right"].some((s) => R.run(s.split(","), turn).outcome === "home"));
  const rocky = byId("plan-3-rocks");
  ok("plan-3-rocks has rocks in the way", rocky.rocks.length >= 1 && R.run(["down", "down", "right"], rocky).outcome === "blocked");
})();

(function directLevelsArePlayable() {
  for (const level of R.LEVELS.filter((l) => l.mode === "direct")) {
    let pos = level.start;
    let steps = 0;
    while (!R.same(pos, level.home) && steps < 10) {
      const out = R.step(level, pos, R.nextMove(level, pos));
      ok(level.id + ": hint move is legal", out.outcome === "move" || out.outcome === "home");
      pos = out.pos;
      steps++;
    }
    ok(level.id + ": following the hint gets home", R.same(pos, level.home));
  }
  ok("direct-2 is two straight steps", R.run(["right", "right"], byId("direct-2")).outcome === "home");
})();

(function everyOutcome() {
  const level = byId("plan-3-rocks"); // start (0,0), home (1,2), rocks (0,1) (2,1)
  let out = R.run(["right", "down", "down"], level);
  ok("home outcome", out.outcome === "home" && out.failAt === null && out.trace.length === 3);
  ok("trace ends at home", R.same(out.trace[2].pos, level.home) && out.trace[2].blockIndex === 2);

  out = R.run(["down", "right"], level);
  ok("blocked outcome", out.outcome === "blocked" && out.failAt === 0);
  ok("blocked chick stays put", R.same(out.trace[0].pos, level.start));
  ok("program stops at the rock", out.trace.length === 1);

  out = R.run(["right", "up", "down"], level);
  ok("edge outcome", out.outcome === "edge" && out.failAt === 1 && out.trace.length === 2);
  ok("edge chick stays put", R.same(out.trace[1].pos, { x: 1, y: 0 }));

  out = R.run(["right", "down"], level);
  ok("short outcome", out.outcome === "short" && out.failAt === null && out.trace.length === 2);

  out = R.run([], level);
  ok("empty program is short", out.outcome === "short" && out.trace.length === 0);

  out = R.run(["right", "down", "down", "left"], level);
  ok("the run stops once home", out.outcome === "home" && out.trace.length === 3);

  let threw = false;
  try { R.run(["north"], level); } catch (err) { threw = /unknown direction/.test(err.message); }
  ok("unknown arrow is an error", threw);
})();

(function debugLevelsFailAtTheirBug() {
  for (const level of R.LEVELS.filter((l) => l.mode === "debug")) {
    const out = R.run(level.program, level);
    ok(level.id + ": buggy program fails on a rock or the edge", out.outcome === "blocked" || out.outcome === "edge");
    ok(level.id + ": it fails exactly at the marked arrow", out.failAt === level.bug, out.failAt);
    ok(level.id + ": the hint points at the bug", R.hint(level, level.program).at === level.bug);
    const fixes = R.DIR_NAMES.filter((d) => R.run(R.swap(level.program, level.bug, d), level).outcome === "home");
    ok(level.id + ": exactly one arrow fixes it", fixes.length === 1, fixes);
    ok(level.id + ": fixFor names that arrow", R.fixFor(level, level.program, level.bug) === fixes[0]);
    for (let i = 0; i < level.program.length; i++) {
      if (i === level.bug) continue;
      const any = R.DIR_NAMES.some((d) => R.run(R.swap(level.program, i, d), level).outcome === "home");
      ok(level.id + ": swapping arrow " + i + " can't fix it", !any);
    }
  }
  ok("debug programs are three and four arrows", byId("debug-3").program.length === 3 && byId("debug-4").program.length === 4);
})();

(function hintsFollowTheProgram() {
  const level = byId("plan-4"); // start (0,3), home (2,1), rocks (1,2) (2,3)
  ok("empty program: hint is the first arrow", R.hint(level, []).at === 0 && R.hint(level, []).dir === "up");
  ok("good prefix: hint continues it", R.hint(level, ["up", "up"]).at === 2 && R.hint(level, ["up", "up"]).dir === "right");
  ok("wrong arrow: hint marks it", R.hint(level, ["up", "left"]).at === 1);
  ok("hint after a finished program", R.hint(level, ["up", "up", "right", "right"]).dir === null);
  const original = ["up", "up"];
  const swapped = R.swap(original, 0, "down");
  ok("swap returns the changed program", swapped.join() === "down,up");
  ok("swap leaves the original alone", original.join() === "up,up" && swapped !== original);
})();

console.log("route.test.js: " + passed + " assertions passed");
