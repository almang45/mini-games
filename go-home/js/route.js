// Route rules for Antar Pulang: a chick on a small grid, four absolute arrows, rocks in the
// way, and the hen at home. Runs a program of arrows step by step and says where and why it
// stopped. Framework-agnostic (no DOM).
(function (root) {
  "use strict";

  // Absolute directions: the chick slides without turning, so "left" is always screen-left.
  const DIRS = Object.freeze({
    up: Object.freeze({ dx: 0, dy: -1 }),
    down: Object.freeze({ dx: 0, dy: 1 }),
    left: Object.freeze({ dx: -1, dy: 0 }),
    right: Object.freeze({ dx: 1, dy: 0 }),
  });
  const DIR_NAMES = Object.keys(DIRS);
  const MAX_SLOTS = 4;
  const HINT_AFTER_FAILS = 2;

  const p = (x, y) => Object.freeze({ x, y });

  // direct: each arrow moves the chick at once. plan: arrows fill slots, ▶ runs them.
  // debug: a finished program has one wrong arrow; find it and swap it.
  const LEVELS = [
    { id: "direct-1", mode: "direct", size: 3, start: p(0, 1), home: p(1, 1), rocks: [] },
    { id: "direct-2", mode: "direct", size: 3, start: p(0, 1), home: p(2, 1), rocks: [] },
    { id: "direct-turn", mode: "direct", size: 3, start: p(0, 2), home: p(1, 1), rocks: [] },
    { id: "direct-rock", mode: "direct", size: 3, start: p(0, 1), home: p(2, 1), rocks: [p(1, 1)] },
    { id: "plan-1", mode: "plan", size: 3, start: p(1, 2), home: p(1, 1), rocks: [], slots: 1 },
    { id: "plan-2", mode: "plan", size: 3, start: p(0, 0), home: p(0, 2), rocks: [], slots: 2 },
    { id: "plan-2-turn", mode: "plan", size: 3, start: p(0, 0), home: p(1, 1), rocks: [], slots: 2 },
    { id: "plan-3", mode: "plan", size: 3, start: p(0, 2), home: p(2, 1), rocks: [], slots: 3 },
    { id: "plan-3-rocks", mode: "plan", size: 3, start: p(0, 0), home: p(1, 2), rocks: [p(0, 1), p(2, 1)], slots: 3 },
    { id: "plan-4", mode: "plan", size: 4, start: p(0, 3), home: p(2, 1), rocks: [p(1, 2), p(2, 3)], slots: 4 },
    { id: "debug-3", mode: "debug", size: 3, start: p(0, 2), home: p(2, 1), rocks: [], program: ["right", "down", "up"], bug: 1 },
    { id: "debug-4", mode: "debug", size: 4, start: p(0, 3), home: p(2, 1), rocks: [p(1, 2)], program: ["up", "up", "left", "right"], bug: 2 },
  ].map((level) => Object.freeze(Object.assign({}, level, {
    rocks: Object.freeze(level.rocks),
    program: level.program ? Object.freeze(level.program.slice()) : undefined,
    slots: level.mode === "debug" ? level.program.length : level.slots,
  })));

  const same = (a, b) => a.x === b.x && a.y === b.y;
  const inside = (level, pos) => pos.x >= 0 && pos.y >= 0 && pos.x < level.size && pos.y < level.size;
  const isRock = (level, pos) => level.rocks.some((r) => same(r, pos));

  function dirOf(name) {
    const d = DIRS[name];
    if (!d) throw new Error("go-home: unknown direction " + name);
    return d;
  }

  // One arrow from `pos`. A rock or the edge keeps the chick where it is.
  function step(level, pos, dirName) {
    const d = dirOf(dirName);
    const next = p(pos.x + d.dx, pos.y + d.dy);
    if (!inside(level, next)) return { pos, outcome: "edge" };
    if (isRock(level, next)) return { pos, outcome: "blocked" };
    return { pos: next, outcome: same(next, level.home) ? "home" : "move" };
  }

  // Runs the program from the start. `trace` has one entry per arrow carried out, the last
  // being the arrow that got home or failed; `failAt` is that arrow's index on a rock or edge,
  // and null when the chick got home or simply ran out of arrows ("short").
  function run(program, level) {
    const trace = [];
    let pos = level.start;
    for (let i = 0; i < program.length; i++) {
      const out = step(level, pos, program[i]);
      pos = out.pos;
      trace.push({ pos, blockIndex: i });
      if (out.outcome === "home") return { trace, outcome: "home", failAt: null };
      if (out.outcome === "edge" || out.outcome === "blocked") return { trace, outcome: out.outcome, failAt: i };
    }
    return { trace, outcome: "short", failAt: null };
  }

  const key = (pos) => pos.x + "," + pos.y;

  // Fewest arrows from every reachable square to home (breadth-first from home).
  function distances(level) {
    const dist = new Map([[key(level.home), 0]]);
    let frontier = [level.home];
    while (frontier.length) {
      const next = [];
      for (const pos of frontier) {
        for (const name of DIR_NAMES) {
          const d = DIRS[name];
          const to = p(pos.x + d.dx, pos.y + d.dy);
          if (!inside(level, to) || isRock(level, to) || dist.has(key(to))) continue;
          dist.set(key(to), dist.get(key(pos)) + 1);
          next.push(to);
        }
      }
      frontier = next;
    }
    return dist;
  }

  function distanceHome(level, pos) {
    const d = distances(level).get(key(pos));
    return d === undefined ? Infinity : d;
  }

  // The first arrow of a shortest way home from `pos`, in DIR_NAMES order; null at home.
  function nextMove(level, pos) {
    const dist = distances(level);
    const here = dist.get(key(pos));
    if (here === undefined || here === 0) return null;
    return DIR_NAMES.find((name) => {
      const out = step(level, pos, name);
      return out.outcome !== "edge" && out.outcome !== "blocked" && dist.get(key(out.pos)) === here - 1;
    }) || null;
  }

  // Where the program stops being a shortest way home (`at`) and the arrow that belongs there
  // (`dir`). `at` equals the program's length when every arrow so far is right.
  function hint(level, program) {
    const dist = distances(level);
    let pos = level.start;
    for (let i = 0; i < program.length; i++) {
      const out = step(level, pos, program[i]);
      const moved = out.outcome === "move" || out.outcome === "home";
      if (!moved || dist.get(key(out.pos)) !== dist.get(key(pos)) - 1) return { at: i, dir: nextMove(level, pos) };
      pos = out.pos;
      if (out.outcome === "home") return { at: i + 1, dir: null };
    }
    return { at: program.length, dir: nextMove(level, pos) };
  }

  // The debug level's program with arrow `index` swapped for `dirName`.
  function swap(program, index, dirName) {
    dirOf(dirName);
    return program.map((name, i) => (i === index ? dirName : name));
  }

  // The arrow that, swapped in at `index`, gets the whole program home; null if none does.
  function fixFor(level, program, index) {
    return DIR_NAMES.find((name) => run(swap(program, index, name), level).outcome === "home") || null;
  }

  const api = {
    DIRS,
    DIR_NAMES,
    MAX_SLOTS,
    HINT_AFTER_FAILS,
    LEVELS,
    same,
    isRock,
    step,
    run,
    distanceHome,
    nextMove,
    hint,
    swap,
    fixFor,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.GO_HOME = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
