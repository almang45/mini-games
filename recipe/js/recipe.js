// Recipe rules for Resep Kue: each recipe is a small DAG of steps, where a step lists the steps
// that must come before it. "Follow" mode wants the recipe card's order; "free" mode takes any
// order that never does a step before what it needs. Framework-agnostic (no DOM).
(function (root) {
  "use strict";

  const { shuffle } = typeof module !== "undefined" && module.exports ? require("../../shared/kids/random.js") : root.KIDS_RANDOM;

  const MODES = ["follow", "free"];
  const HINT_AFTER_MISSES = 2;

  const step = (id, after, hot) => Object.freeze({ id, after: Object.freeze(after || []), hot: Boolean(hot) });

  // Steps are listed in the recipe card's order, which is one valid order of the DAG. `hot`
  // steps need an adult's help.
  const RECIPES = [
    { id: "bread-jam", steps: [step("bread"), step("jam", ["bread"])] },
    { id: "iced-tea", steps: [step("glass"), step("tea", ["glass"]), step("ice", ["glass"])] },
    { id: "orange-juice", steps: [step("cut"), step("squeeze", ["cut"]), step("pour", ["squeeze"])] },
    { id: "fried-banana", steps: [step("peel"), step("batter", ["peel"]), step("fry", ["batter"], true)] },
    { id: "cake", steps: [step("flour"), step("egg"), step("mix", ["flour", "egg"]), step("bake", ["mix"], true)] },
  ].map((r) => Object.freeze({ id: r.id, steps: Object.freeze(r.steps) }));

  function stepOf(recipe, id) {
    const s = recipe.steps.find((x) => x.id === id);
    if (!s) throw new Error("recipe: " + recipe.id + " has no step " + id);
    return s;
  }

  // Throws on a duplicate step, an unknown prerequisite or a cycle; returns true otherwise.
  function validate(recipe) {
    const ids = recipe.steps.map((s) => s.id);
    if (new Set(ids).size !== ids.length) throw new Error("recipe: duplicate step in " + recipe.id);
    for (const s of recipe.steps) for (const a of s.after) if (!ids.includes(a)) throw new Error("recipe: " + s.id + " needs unknown " + a);
    const seen = new Set();
    const onPath = new Set();
    const visit = (id) => {
      if (onPath.has(id)) throw new Error("recipe: cycle through " + id + " in " + recipe.id);
      if (seen.has(id)) return;
      onPath.add(id);
      for (const a of stepOf(recipe, id).after) visit(a);
      onPath.delete(id);
      seen.add(id);
    };
    ids.forEach(visit);
    return true;
  }

  const newState = () => Object.freeze({ done: Object.freeze([]) });
  const isDone = (recipe, state) => state.done.length === recipe.steps.length;

  function canDo(recipe, state, id) {
    return !state.done.includes(id) && stepOf(recipe, id).after.every((a) => state.done.includes(a));
  }

  // The steps the game accepts next.
  function expected(recipe, state, mode) {
    if (isDone(recipe, state)) return [];
    if (mode === "follow") return [recipe.steps.find((s) => !state.done.includes(s.id)).id];
    return recipe.steps.filter((s) => canDo(recipe, state, s.id)).map((s) => s.id);
  }

  // For a step that can't happen yet: the step to do first, following missing prerequisites
  // back to one that can be done now ("peel it first, then fry").
  function needFirst(recipe, state, id) {
    let current = id;
    for (let guard = 0; guard <= recipe.steps.length; guard++) {
      const missing = stepOf(recipe, current).after.filter((a) => !state.done.includes(a));
      if (!missing.length) return current === id ? null : current;
      current = missing[0];
    }
    throw new Error("recipe: cycle in " + recipe.id);
  }

  // Tapping a step card: "ok" moves the recipe on, "done" finishes it, "wrong" changes nothing
  // and `need` names the step to do instead.
  function play(recipe, state, id, mode) {
    stepOf(recipe, id);
    if (state.done.includes(id)) return { state, result: "wrong", need: expected(recipe, state, mode)[0] || null };
    const okNow = expected(recipe, state, mode).includes(id);
    if (!okNow) {
      const need = mode === "follow" ? expected(recipe, state, mode)[0] : needFirst(recipe, state, id);
      return { state, result: "wrong", need };
    }
    const next = Object.freeze({ done: Object.freeze(state.done.concat([id])) });
    return { state: next, result: isDone(recipe, next) ? "done" : "ok", need: null };
  }

  // Every order of the steps that respects the prerequisites.
  function topoOrders(recipe) {
    const out = [];
    const walk = (state) => {
      if (isDone(recipe, state)) { out.push(state.done.slice()); return; }
      for (const id of expected(recipe, state, "free")) walk({ done: state.done.concat([id]) });
    };
    walk(newState());
    return out;
  }

  // The tray: every step card, shuffled so it never already reads in the card's order.
  function makeTray(recipe, rng) {
    const ids = recipe.steps.map((s) => s.id);
    for (let tries = 0; tries < 50; tries++) {
      const tray = shuffle(ids, rng);
      if (tray.some((id, i) => id !== ids[i])) return tray;
    }
    return ids.slice().reverse();
  }

  const api = {
    MODES,
    HINT_AFTER_MISSES,
    RECIPES,
    stepOf,
    validate,
    newState,
    isDone,
    canDo,
    expected,
    needFirst,
    play,
    topoOrders,
    makeTray,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.RECIPE = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
