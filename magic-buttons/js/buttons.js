// Cause-and-effect rules for Tombol Ajaib: which button sets off which happening in the
// garden, which happenings need another one first, and how a round is dealt. No DOM.
(function (root) {
  "use strict";

  const { shuffle } = typeof module !== "undefined" && module.exports ? require("../../shared/kids/random.js") : root.KIDS_RANDOM;

  // Every happening is a switch (off/on). `requires` only matters in the chain mode and only
  // when switching on: the chicken can't come out while the door is shut, and so on.
  const EVENTS = [
    { id: "lamp", requires: [] },
    { id: "door", requires: [] },
    { id: "rain", requires: [] },
    { id: "chicken", requires: [{ id: "door", state: true }] },
    { id: "flower", requires: [{ id: "rain", state: true }] },
    { id: "cat", requires: [{ id: "chicken", state: true }] },
  ].map((e) => Object.freeze(e));

  // Four buttons, each its own shape and color, so they stay apart in grayscale too.
  const BUTTONS = ["triangle", "circle", "square", "star"];
  const MODES = ["free", "guess", "chain"];

  // Stars earned in a mode raise its difficulty: three buttons before four, a two-step chain
  // before a three-step one.
  const GUESS_FOUR_AFTER = 4;
  const CHAIN_DEEP_AFTER = 3;
  const HINT_AFTER_MISSES = 3;

  function eventIn(list, id) {
    const e = list.find((x) => x.id === id);
    if (!e) throw new Error("magic-buttons: unknown event " + id);
    return e;
  }
  const event = (id) => eventIn(EVENTS, id);

  // Every happening `id` needs on first, deepest first, itself last. Throws on a cycle so a
  // bad edit to EVENTS fails the tests instead of hanging a round. `list` is for the tests.
  function chainOf(id, list, path) {
    const events = list || EVENTS;
    const seen = path || [];
    if (seen.includes(id)) throw new Error("magic-buttons: requirement cycle at " + seen.concat(id).join(" > "));
    const out = [];
    for (const req of eventIn(events, id).requires) {
      for (const step of chainOf(req.id, events, seen.concat(id))) if (!out.includes(step)) out.push(step);
    }
    out.push(id);
    return out;
  }

  const depthOf = (id) => chainOf(id).length;

  function offState() {
    return Object.fromEntries(EVENTS.map((e) => [e.id, false]));
  }

  function levelFor(mode, stars) {
    if (!MODES.includes(mode)) throw new Error("magic-buttons: unknown mode " + mode);
    if (mode === "free") return { mode, buttons: 4 };
    if (mode === "guess") return { mode, buttons: stars >= GUESS_FOUR_AFTER ? 4 : 3 };
    return { mode, buttons: 4, depth: stars >= CHAIN_DEEP_AFTER ? 3 : 2 };
  }

  function pick(list, rng) {
    return list[Math.floor(rng() * list.length)];
  }

  // The buttons in play, each wired to a different happening, in a fresh order every round.
  function wire(events, rng) {
    const shapes = shuffle(BUTTONS, rng).slice(0, events.length);
    return shuffle(events, rng).map((id, i) => Object.freeze({ shape: shapes[i], event: id }));
  }

  function makeRound(level, rng) {
    const random = rng || Math.random;
    const state = offState();
    if (level.mode === "free") {
      return Object.freeze({ level, rules: false, buttons: wire(shuffle(EVENTS.map((e) => e.id), random).slice(0, level.buttons), random), state, goal: null });
    }
    if (level.mode === "guess") {
      const ids = shuffle(EVENTS.map((e) => e.id), random).slice(0, level.buttons);
      const goal = pick(ids, random);
      // Some of the other happenings already on, so the garden isn't the same every round.
      for (const id of ids) if (id !== goal) state[id] = random() < 0.5;
      return Object.freeze({ level, rules: false, buttons: wire(ids, random), state, goal: Object.freeze({ id: goal, state: true }) });
    }
    const goals = EVENTS.filter((e) => depthOf(e.id) === level.depth).map((e) => e.id);
    if (!goals.length) throw new Error("magic-buttons: no chain of depth " + level.depth);
    const goal = pick(goals, random);
    const chain = chainOf(goal);
    // Extra buttons are happenings that need nothing, so every button can always fire.
    const spare = shuffle(EVENTS.filter((e) => !e.requires.length && !chain.includes(e.id)).map((e) => e.id), random);
    const ids = chain.concat(spare.slice(0, level.buttons - chain.length));
    return Object.freeze({ level, rules: true, buttons: wire(ids, random), state, goal: Object.freeze({ id: goal, state: true }) });
  }

  function unmet(rules, state, id) {
    if (!rules) return null;
    return event(id).requires.find((req) => state[req.id] !== req.state) || null;
  }

  // Pressing a button flips its happening. When a rule holds it back nothing changes and
  // `blockedBy` names the missing step, so the page can show the chicken peeking out.
  function press(round, state, button) {
    const wired = round.buttons[button];
    if (!wired) throw new Error("magic-buttons: no button " + button);
    const next = !state[wired.event];
    const blockedBy = next ? unmet(round.rules, state, wired.event) : null;
    if (blockedBy) return { state, fired: null, blockedBy, event: wired.event };
    return { state: Object.assign({}, state, { [wired.event]: next }), fired: { id: wired.event, state: next }, blockedBy: null, event: wired.event };
  }

  function isGoal(round, state) {
    return Boolean(round.goal) && state[round.goal.id] === round.goal.state;
  }

  // The happening to switch on next on the way to `id`: follows unmet requirements down, so a
  // chicken already out doesn't send the kid back to the door.
  function nextStep(rules, state, id) {
    const req = unmet(rules, state, id);
    return req ? nextStep(rules, state, req.id) : id;
  }

  // The button that moves the garden closest to the goal. -1 when there's no goal or it's
  // already reached.
  function nextButton(round, state) {
    if (!round.goal || isGoal(round, state)) return -1;
    const step = nextStep(round.rules, state, round.goal.id);
    return round.buttons.findIndex((b) => b.event === step);
  }

  const api = {
    EVENTS,
    BUTTONS,
    MODES,
    HINT_AFTER_MISSES,
    GUESS_FOUR_AFTER,
    CHAIN_DEEP_AFTER,
    chainOf,
    depthOf,
    offState,
    levelFor,
    makeRound,
    press,
    isGoal,
    nextButton,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.MAGIC_BUTTONS = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
