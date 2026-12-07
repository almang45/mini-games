const assert = require("assert");
const R = require("../recipe.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

// Small seeded generator so every run checks the same trays.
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

function permutations(list) {
  if (list.length <= 1) return [list.slice()];
  return list.flatMap((x, i) => permutations(list.slice(0, i).concat(list.slice(i + 1))).map((rest) => [x].concat(rest)));
}

const isTopo = (recipe, order) => order.every((id, i) => R.stepOf(recipe, id).after.every((a) => order.indexOf(a) > -1 && order.indexOf(a) < i));

// Plays an order from scratch; returns the index of the first refused step, or -1.
function playOrder(recipe, order, mode) {
  let state = R.newState();
  for (let i = 0; i < order.length; i++) {
    const res = R.play(recipe, state, order[i], mode);
    if (res.result === "wrong") {
      ok(recipe.id + ": a refusal leaves the state alone", res.state === state);
      return i;
    }
    ok(recipe.id + ": the last step finishes the recipe", (res.result === "done") === (i === order.length - 1));
    state = res.state;
  }
  ok(recipe.id + ": recipe is done", R.isDone(recipe, state));
  return -1;
}

(function recipesFollowTheIssue() {
  ok("five recipes", R.RECIPES.length === 5);
  ok("recipe ids", R.RECIPES.map((r) => r.id).join() === "bread-jam,iced-tea,orange-juice,fried-banana,cake");
  for (const r of R.RECIPES) {
    ok(r.id + " is a DAG", R.validate(r));
    ok(r.id + " has 2 to 4 steps", r.steps.length >= 2 && r.steps.length <= 4);
    ok(r.id + ": the card's order is a valid order", isTopo(r, r.steps.map((s) => s.id)));
  }
  const hot = R.RECIPES.flatMap((r) => r.steps.filter((s) => s.hot).map((s) => s.id)).join();
  ok("hot steps are frying and baking", hot === "fry,bake", hot);
  const many = R.RECIPES.filter((r) => R.topoOrders(r).length > 1).map((r) => r.id).join();
  ok("tea and cake can be made in more than one order", many === "iced-tea,cake", many);
})();

(function validateCatchesBrokenRecipes() {
  const bad = (steps) => { try { R.validate({ id: "bad", steps }); return false; } catch (err) { return true; } };
  ok("a cycle is an error", bad([{ id: "a", after: ["b"] }, { id: "b", after: ["a"] }]));
  ok("a self loop is an error", bad([{ id: "a", after: ["a"] }]));
  ok("a longer cycle is an error", bad([{ id: "a", after: ["c"] }, { id: "b", after: ["a"] }, { id: "c", after: ["b"] }]));
  ok("an unknown prerequisite is an error", bad([{ id: "a", after: ["z"] }]));
  ok("a duplicate step is an error", bad([{ id: "a", after: [] }, { id: "a", after: [] }]));
})();

(function everyOrderIsJudgedRight() {
  for (const r of R.RECIPES) {
    const ids = r.steps.map((s) => s.id);
    const topo = R.topoOrders(r).map((o) => o.join());
    for (const order of permutations(ids)) {
      const valid = isTopo(r, order);
      ok(r.id + " " + order + ": topoOrders lists exactly the valid orders", topo.includes(order.join()) === valid);
      const freeStop = playOrder(r, order, "free");
      if (valid) ok(r.id + " " + order + ": free mode takes every valid order", freeStop === -1);
      else {
        // Free mode refuses at the first step whose prerequisites aren't done, and no earlier.
        const firstBad = order.findIndex((id, i) => R.stepOf(r, id).after.some((a) => order.indexOf(a) > i));
        ok(r.id + " " + order + ": free mode refuses the first violation", freeStop === firstBad, [freeStop, firstBad]);
      }
      const followStop = playOrder(r, order, "follow");
      const firstOff = order.findIndex((id, i) => id !== ids[i]);
      ok(r.id + " " + order + ": follow mode wants the card's order", followStop === firstOff);
    }
  }
})();

(function needPointsAtADoableStep() {
  for (const r of R.RECIPES) {
    for (const order of R.topoOrders(r)) {
      let state = R.newState();
      for (const id of order) {
        for (const s of r.steps) {
          if (state.done.includes(s.id)) continue;
          for (const mode of R.MODES) {
            const res = R.play(r, state, s.id, mode);
            if (res.result !== "wrong") continue;
            ok(r.id + " " + mode + ": need is named", typeof res.need === "string");
            ok(r.id + " " + mode + ": need can be done now", R.canDo(r, state, res.need));
            ok(r.id + " " + mode + ": need is accepted", R.expected(r, state, mode).includes(res.need));
          }
        }
        state = R.play(r, state, id, "free").state;
      }
    }
  }
  const cake = R.RECIPES.find((r) => r.id === "cake");
  ok("baking first sends you back to the flour", R.needFirst(cake, R.newState(), "bake") === "flour");
  ok("a step that can be done needs nothing first", R.needFirst(cake, R.newState(), "egg") === null);
  const done = R.play(cake, R.newState(), "flour", "free");
  const again = R.play(cake, done.state, "flour", "free");
  ok("a step already done is refused", again.result === "wrong" && again.state === done.state);
})();

(function traysAreShuffled() {
  for (const r of R.RECIPES) {
    const ids = r.steps.map((s) => s.id);
    for (let seed = 1; seed <= 300; seed++) {
      const tray = R.makeTray(r, seeded(seed));
      ok(r.id + " seed " + seed + ": every card once", tray.slice().sort().join() === ids.slice().sort().join());
      ok(r.id + " seed " + seed + ": not already in order", tray.join() !== ids.join());
    }
  }
})();

(function unknownStepIsAnError() {
  let threw = false;
  try { R.play(R.RECIPES[0], R.newState(), "nope", "free"); } catch (err) { threw = true; }
  ok("an unknown step is an error", threw);
})();

console.log("recipe.test.js: " + passed + " assertions passed");
