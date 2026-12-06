// Sorting rules for Sortir Mainan: toys with a kind, color, shape and size, baskets that each
// hold a rule ("animals", "red", "red AND round", or "everything else"), and rounds where every
// toy fits exactly one basket. Framework-agnostic (no DOM).
(function (root) {
  "use strict";

  const { shuffle } = typeof module !== "undefined" && module.exports ? require("../../shared/kids/random.js") : root.KIDS_RANDOM;

  // A kind's group is what the first level sorts by; `shape` is fixed for a ball, chosen for a
  // block, and doesn't apply to the rest.
  const KINDS = {
    ball: { group: "toy", shape: "round" },
    block: { group: "toy", shape: null },
    doll: { group: "toy", shape: undefined },
    car: { group: "vehicle", shape: undefined },
    boat: { group: "vehicle", shape: undefined },
    plane: { group: "vehicle", shape: undefined },
    cat: { group: "animal", shape: undefined },
    fish: { group: "animal", shape: undefined },
    duck: { group: "animal", shape: undefined },
  };
  const KIND_NAMES = Object.keys(KINDS);
  // Four colors from color-fusion/js/mix.js that are far apart; each also has its own pattern.
  const COLORS = ["red", "yellow", "blue", "green"];
  const SHAPES = ["round", "square", "triangle"];
  const SIZES = ["big", "small"];
  const TOYS_PER_ROUND = 6;
  const HINT_AFTER_MISSES = 2;
  // A hidden rule shows itself after this many right answers in a row.
  const REVEAL_AFTER = 3;

  const ATTRS = ["group", "kind", "color", "shape", "size"];

  const LEVELS = [
    { id: "group", type: "group", secret: false },
    { id: "ball-doll", type: "kind", secret: false },
    { id: "color-2", type: "color", baskets: 2, secret: false },
    { id: "color-3", type: "color", baskets: 3, secret: false },
    { id: "shape", type: "shape", secret: false },
    { id: "size", type: "size", secret: false },
    { id: "and-1", type: "and", ands: 1, secret: false },
    { id: "and-2", type: "and", ands: 2, secret: false },
    { id: "secret-color", type: "color", baskets: 2, secret: true },
    { id: "secret-shape", type: "shape", secret: true },
  ].map((level) => Object.freeze(level));

  const pick = (list, rng) => list[Math.floor(rng() * list.length)];

  function makeToy(kind, color, shape, size) {
    const info = KINDS[kind];
    if (!info) throw new Error("toy-sort: unknown kind " + kind);
    const s = info.shape === null ? shape : info.shape === undefined ? null : info.shape;
    return Object.freeze({ kind, group: info.group, color, shape: s || null, size });
  }

  // A rule is a list of conditions that must all hold, or `else` for "everything else".
  const cond = (attr, value) => Object.freeze({ attr, value });
  const rule = (...conds) => Object.freeze({ all: Object.freeze(conds), else: false });
  const ELSE = Object.freeze({ all: Object.freeze([]), else: true });

  function matches(r, toy) {
    return !r.else && r.all.every((c) => toy[c.attr] === c.value);
  }

  // The basket a toy belongs in: the one rule it meets, or the "else" basket. -1 if none.
  function basketFor(baskets, toy) {
    const hits = baskets.map((r, i) => (matches(r, toy) ? i : -1)).filter((i) => i >= 0);
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) return -1;
    return baskets.findIndex((r) => r.else);
  }

  // Every toy a level can deal, so the tests can check the baskets cover all of them once.
  function toySpace(level, params) {
    const out = [];
    const kinds = params.kinds;
    for (const kind of kinds) {
      const shapes = KINDS[kind].shape === null ? params.shapes : [null];
      for (const color of params.colors) for (const shape of shapes) for (const size of params.sizes) out.push(makeToy(kind, color, shape, size));
    }
    return out;
  }

  // What a level is made of this round: its baskets and the toys it may deal.
  function setup(level, rng) {
    const all = { colors: COLORS, sizes: ["big"], shapes: SHAPES };
    switch (level.type) {
      case "group":
        return { baskets: shuffle([rule(cond("group", "animal")), rule(cond("group", "vehicle"))], rng), params: Object.assign({}, all, { kinds: ["cat", "fish", "duck", "car", "boat", "plane"] }) };
      case "kind":
        return { baskets: shuffle([rule(cond("kind", "ball")), rule(cond("kind", "doll"))], rng), params: Object.assign({}, all, { kinds: ["ball", "doll"] }) };
      case "color": {
        const colors = shuffle(COLORS, rng).slice(0, level.baskets);
        return { baskets: colors.map((c) => rule(cond("color", c))), params: Object.assign({}, all, { colors, kinds: ["ball", "doll", "car", "boat", "cat", "duck"] }) };
      }
      case "shape":
        return { baskets: shuffle(SHAPES, rng).map((s) => rule(cond("shape", s))), params: Object.assign({}, all, { kinds: ["ball", "block"] }) };
      case "size":
        return { baskets: shuffle(SIZES, rng).map((s) => rule(cond("size", s))), params: Object.assign({}, all, { sizes: SIZES, kinds: ["ball", "doll", "car", "cat", "fish", "plane"] }) };
      case "and": {
        // Two or three colors and shapes, so some toys meet one condition but not the other.
        const colors = shuffle(COLORS, rng).slice(0, level.ands + 1);
        const shapes = shuffle(SHAPES, rng);
        const ands = Array.from({ length: level.ands }, (_, i) => rule(cond("color", colors[i]), cond("shape", shapes[i])));
        return { baskets: ands.concat([ELSE]), params: Object.assign({}, all, { colors, kinds: ["ball", "block"] }) };
      }
      default:
        throw new Error("toy-sort: unknown level type " + level.type);
    }
  }

  const sameToy = (a, b) => a.kind === b.kind && a.color === b.color && a.shape === b.shape && a.size === b.size;

  // Six toys: at least one per basket (so a hidden rule always gets examples), near misses in
  // the AND levels, and never the same toy twice in a row.
  function makeRound(level, rng) {
    const random = rng || Math.random;
    for (let tries = 0; tries < 200; tries++) {
      const { baskets, params } = setup(level, random);
      const space = toySpace(level, params);
      const byBasket = baskets.map((_, i) => space.filter((toy) => basketFor(baskets, toy) === i));
      if (byBasket.some((list) => !list.length)) continue;
      const toys = byBasket.map((list) => pick(list, random));
      if (level.type === "and") {
        // One toy with the right color but wrong shape, and one the other way round.
        const first = baskets[0].all;
        const half = (keep) => space.filter((toy) => basketFor(baskets, toy) === baskets.length - 1 && toy[first[keep].attr] === first[keep].value);
        toys.push(pick(half(0), random), pick(half(1), random));
      }
      while (toys.length < TOYS_PER_ROUND) toys.push(pick(space, random));
      const order = shuffle(toys, random);
      if (order.some((toy, i) => i > 0 && sameToy(toy, order[i - 1]))) continue;
      return Object.freeze({ level, baskets: Object.freeze(baskets), toys: Object.freeze(order), space: Object.freeze(space) });
    }
    throw new Error("toy-sort: couldn't deal " + level.id);
  }

  function sort(round, toy, basket) {
    if (basket < 0 || basket >= round.baskets.length) throw new Error("toy-sort: no basket " + basket);
    return basketFor(round.baskets, toy) === basket ? "ok" : "wrong";
  }

  const api = {
    KINDS,
    KIND_NAMES,
    COLORS,
    SHAPES,
    SIZES,
    ATTRS,
    TOYS_PER_ROUND,
    HINT_AFTER_MISSES,
    REVEAL_AFTER,
    LEVELS,
    makeToy,
    matches,
    basketFor,
    makeRound,
    sort,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.TOY_SORT = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
