const assert = require("assert");
const MB = require("../buttons.js");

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

const stateKey = (state) => MB.EVENTS.map((e) => (state[e.id] ? 1 : 0)).join("");

// Fewest presses from the round's start to its goal, or -1 when the goal can't be reached.
function shortestPath(round) {
  const seen = new Set([stateKey(round.state)]);
  let frontier = [round.state];
  for (let depth = 0; depth <= 8; depth++) {
    if (frontier.some((s) => MB.isGoal(round, s))) return depth;
    const next = [];
    for (const s of frontier) {
      for (let b = 0; b < round.buttons.length; b++) {
        const out = MB.press(round, s, b).state;
        const k = stateKey(out);
        if (!seen.has(k)) { seen.add(k); next.push(out); }
      }
    }
    frontier = next;
  }
  return -1;
}

(function eventsAreWellFormed() {
  const ids = MB.EVENTS.map((e) => e.id);
  ok("six happenings in the garden", ids.length === 6);
  ok("event ids are unique", new Set(ids).size === ids.length);
  for (const e of MB.EVENTS) {
    let chain = null;
    try { chain = MB.chainOf(e.id); } catch (err) { chain = null; }
    ok(e.id + " has no requirement cycle", Array.isArray(chain));
    ok(e.id + " ends its own chain", chain[chain.length - 1] === e.id);
    for (const req of e.requires) ok(e.id + " needs a known happening", ids.includes(req.id));
  }
  ok("there are two-step chains", MB.EVENTS.some((e) => MB.depthOf(e.id) === 2));
  ok("there are three-step chains", MB.EVENTS.some((e) => MB.depthOf(e.id) === 3));
  ok("four distinct button shapes", new Set(MB.BUTTONS).size === 4);
})();

(function cycleIsCaught() {
  const looped = [{ id: "a", requires: [{ id: "b", state: true }] }, { id: "b", requires: [{ id: "a", state: true }] }];
  let threw = false;
  try { MB.chainOf("a", looped); } catch (err) { threw = /cycle/.test(err.message); }
  ok("a requirement cycle is an error", threw);
  threw = false;
  try { MB.chainOf("nope"); } catch (err) { threw = /unknown event/.test(err.message); }
  ok("an unknown event is an error, not a silent skip", threw);
  ok("EVENTS are frozen so a round can't rewrite them", MB.EVENTS.every(Object.isFrozen));
})();

(function levelsFollowStars() {
  ok("guess starts with three buttons", MB.levelFor("guess", 0).buttons === 3);
  ok("guess moves to four buttons", MB.levelFor("guess", MB.GUESS_FOUR_AFTER).buttons === 4);
  ok("chain starts two deep", MB.levelFor("chain", 0).depth === 2);
  ok("chain moves to three deep", MB.levelFor("chain", MB.CHAIN_DEEP_AFTER).depth === 3);
  let threw = false;
  try { MB.levelFor("race", 0); } catch (err) { threw = true; }
  ok("unknown mode is refused", threw);
})();

(function roundsAreSound() {
  const levels = [MB.levelFor("free", 0), MB.levelFor("guess", 0), MB.levelFor("guess", 9), MB.levelFor("chain", 0), MB.levelFor("chain", 9)];
  for (const level of levels) {
    for (let seed = 1; seed <= 200; seed++) {
      const round = MB.makeRound(level, seeded(seed * 31 + level.buttons));
      const label = level.mode + (level.depth || level.buttons) + " seed " + seed;
      const events = round.buttons.map((b) => b.event);
      const shapes = round.buttons.map((b) => b.shape);
      ok(label + ": button count", round.buttons.length === level.buttons);
      ok(label + ": no two buttons share a happening", new Set(events).size === events.length);
      ok(label + ": no two buttons share a shape", new Set(shapes).size === shapes.length);
      if (level.mode === "free") {
        ok(label + ": free play has no goal", round.goal === null && !round.rules);
        continue;
      }
      ok(label + ": goal is on a button", events.includes(round.goal.id));
      ok(label + ": goal isn't already reached", !MB.isGoal(round, round.state));
      const steps = shortestPath(round);
      if (level.mode === "guess") {
        ok(label + ": guess is one press away", steps === 1, steps);
        ok(label + ": guess ignores requirements", !round.rules);
      } else {
        ok(label + ": chain needs exactly its depth in presses", steps === level.depth, steps);
        ok(label + ": goal has the asked depth", MB.depthOf(round.goal.id) === level.depth);
        for (const id of events) {
          ok(label + ": " + id + "'s whole chain is on the buttons", MB.chainOf(id).every((step) => events.includes(step)));
        }
      }
    }
  }
})();

(function wiringChangesBetweenRounds() {
  const level = MB.levelFor("guess", 9);
  const wirings = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const round = MB.makeRound(level, seeded(seed));
    wirings.add(round.buttons.map((b) => b.shape + ">" + b.event).join(","));
  }
  ok("button to happening pairs are shuffled each round", wirings.size > 20, wirings.size);
})();

(function pressTogglesAndBlocks() {
  const round = {
    rules: true,
    goal: { id: "cat", state: true },
    buttons: [{ shape: "circle", event: "door" }, { shape: "square", event: "chicken" }, { shape: "star", event: "cat" }, { shape: "triangle", event: "lamp" }],
  };
  let state = MB.offState();

  let out = MB.press(round, state, 1);
  ok("chicken stays in while the door is shut", out.fired === null && out.state === state);
  ok("blockedBy names the open door", out.blockedBy && out.blockedBy.id === "door" && out.blockedBy.state === true);
  ok("hint points at the door first", MB.nextButton(round, state) === 0);

  out = MB.press(round, state, 2);
  ok("cat blocked by the chicken", out.blockedBy && out.blockedBy.id === "chicken");

  state = MB.press(round, state, 0).state;
  ok("door opens", state.door === true);
  ok("hint moves to the chicken", MB.nextButton(round, state) === 1);
  state = MB.press(round, state, 1).state;
  ok("chicken comes out", state.chicken === true);

  // Shutting the door behind the chicken doesn't send the hint back to the door.
  state = MB.press(round, state, 0).state;
  ok("switching off is never blocked", state.door === false);
  ok("hint skips steps already done", MB.nextButton(round, state) === 2);

  out = MB.press(round, state, 2);
  ok("cat wakes up", out.fired && out.fired.id === "cat" && out.fired.state === true);
  ok("goal reached", MB.isGoal(round, out.state));
  ok("no hint once the goal is reached", MB.nextButton(round, out.state) === -1);

  const off = MB.press(round, out.state, 3);
  ok("lamp toggles on", off.fired.state === true);
  ok("press doesn't mutate the old state", out.state.lamp === false);
  ok("lamp toggles back off", MB.press(round, off.state, 3).fired.state === false);

  const free = Object.assign({}, round, { rules: false });
  ok("without rules the chicken just comes out", MB.press(free, MB.offState(), 1).fired.id === "chicken");
})();

console.log("buttons.test.js: " + passed + " assertions passed");
