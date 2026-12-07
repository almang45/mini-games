// Dance rules for Robot Menari: a program is a row of moves wrapped in an optional repeat
// block (×1, ×2, ×3). `expand` unrolls it into the moves the robot dances; `compare` checks
// it against the teacher's dance and points at the program slots that differ, not at steps
// of the unrolled dance. Framework-agnostic (no DOM).
(function (root) {
  "use strict";

  const { shuffle } = typeof module !== "undefined" && module.exports ? require("../../shared/kids/random.js") : root.KIDS_RANDOM;

  const MOVES = ["jump", "clap", "spin", "arms"];
  const TIMES = [1, 2, 3];
  const MAX_SLOTS = 4;
  const HINT_AFTER_FAILS = 2;

  // Copy levels have a slot per move; loop levels have a slot per move of the repeating part
  // only, so the dance can't fit without the repeat block.
  const LEVELS = [
    { id: "copy-2a", mode: "copy", length: 2, times: 1 },
    { id: "copy-2b", mode: "copy", length: 2, times: 1 },
    { id: "copy-3a", mode: "copy", length: 3, times: 1 },
    { id: "copy-3b", mode: "copy", length: 3, times: 1 },
    { id: "copy-4a", mode: "copy", length: 4, times: 1 },
    { id: "copy-4b", mode: "copy", length: 4, times: 1 },
    { id: "loop-ab2", mode: "loop", length: 2, times: 2 },
    { id: "loop-ab3", mode: "loop", length: 2, times: 3 },
    { id: "loop-abc2", mode: "loop", length: 3, times: 2 },
    { id: "loop-abc3", mode: "loop", length: 3, times: 3 },
  ].map((l) => Object.freeze(Object.assign({ slots: l.length }, l)));

  const levelsFor = (mode) => LEVELS.filter((l) => l.mode === mode);

  function program(moves, times) {
    const t = times === undefined ? 1 : times;
    if (!TIMES.includes(t)) throw new Error("robot-dance: can't repeat " + t + " times");
    for (const m of moves) if (!MOVES.includes(m)) throw new Error("robot-dance: unknown move " + m);
    return Object.freeze({ moves: Object.freeze(moves.slice()), times: t });
  }

  function expand(prog) {
    const out = [];
    for (let k = 0; k < prog.times; k++) out.push(...prog.moves);
    return out;
  }

  // The program slot a step of the unrolled dance comes from.
  const slotOf = (prog, step) => (prog.moves.length ? step % prog.moves.length : -1);

  // `diffAt` lists program slots that dance a different move than the teacher at any step
  // both dances have; `tooShort` / `tooLong` say the unrolled lengths differ.
  function compare(prog, target) {
    const dance = expand(prog);
    const len = prog.moves.length;
    const diffAt = [];
    for (let i = 0; i < len; i++) {
      for (let k = 0; k < prog.times; k++) {
        const at = k * len + i;
        if (at < target.length && target[at] !== prog.moves[i]) { diffAt.push(i); break; }
      }
    }
    const tooShort = dance.length < target.length;
    const tooLong = dance.length > target.length;
    return { match: !diffAt.length && !tooShort && !tooLong, diffAt, tooShort, tooLong };
  }

  // The teacher's dance for a level: the repeating part never repeats a move inside itself,
  // so AB AB reads as a pattern; a copy dance uses at least two different moves.
  function makeTarget(level, rng) {
    const random = rng || Math.random;
    if (level.mode === "loop") {
      const base = shuffle(MOVES, random).slice(0, level.length);
      return Object.freeze(expand(program(base, level.times)));
    }
    for (let tries = 0; tries < 50; tries++) {
      const moves = Array.from({ length: level.length }, () => MOVES[Math.floor(random() * MOVES.length)]);
      const twice = moves.some((m, i) => i > 0 && m === moves[i - 1]);
      if (new Set(moves).size >= Math.min(level.length, 2) && (!twice || level.length > 3)) return Object.freeze(moves);
    }
    return Object.freeze(shuffle(MOVES, random).slice(0, level.length));
  }

  // The shortest program that dances `target` within `slots`: the smallest repeating part.
  function solve(target, slots) {
    for (let len = 1; len <= Math.min(slots, target.length); len++) {
      if (target.length % len) continue;
      const times = target.length / len;
      if (!TIMES.includes(times)) continue;
      const prog = program(target.slice(0, len), times);
      if (compare(prog, target).match) return prog;
    }
    return null;
  }

  const api = {
    MOVES,
    TIMES,
    MAX_SLOTS,
    HINT_AFTER_FAILS,
    LEVELS,
    levelsFor,
    program,
    expand,
    slotOf,
    compare,
    makeTarget,
    solve,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.ROBOT_DANCE = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
