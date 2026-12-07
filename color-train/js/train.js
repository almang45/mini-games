// Train rules for Kereta Warna: build a sample train of cars, deal the tray, and check each
// car a kid couples on. Framework-agnostic (no DOM).
(function (root) {
  "use strict";

  const { shuffle } = typeof module !== "undefined" && module.exports ? require("../../shared/kids/random.js") : root.KIDS_RANDOM;

  // Color ids from color-fusion/js/mix.js, so a car is called what the paint is called. Each
  // color also has its own pattern on the car (see css/style.css), so trains read in grayscale.
  const COLORS = ["red", "yellow", "blue", "green", "orange", "purple", "pink", "indigo"];
  // Same look-alike rule as Lanjutkan Pola: these never share a train or a tray.
  const CLOSE_PAIRS = [["blue", "indigo"], ["purple", "indigo"], ["orange", "pink"]];
  const CARGO = ["ball", "box", "triangle"];
  const ROUNDS_PER_LEVEL = 3;
  const HINT_AFTER_MISSES = 2;
  // The memory mode opens once this many levels are cleared in the copy mode.
  const REMEMBER_AFTER = 6;

  // `cars` long, using `colors` different colors; with `cargo` some cars share a color and
  // are told apart by what they carry.
  const LEVELS = [
    { id: "c2-k2", cars: 2, colors: 2, cargo: false },
    { id: "c3-k2", cars: 3, colors: 2, cargo: false },
    { id: "c3-k3", cars: 3, colors: 3, cargo: false },
    { id: "c4-k3", cars: 4, colors: 3, cargo: false },
    { id: "c4-k4", cars: 4, colors: 4, cargo: false },
    { id: "c3-cargo", cars: 3, colors: 2, cargo: true },
    { id: "c4-cargo", cars: 4, colors: 2, cargo: true },
    { id: "c4-k3-cargo", cars: 4, colors: 3, cargo: true },
    { id: "c5-k4", cars: 5, colors: 4, cargo: false },
    { id: "c5-k3-cargo", cars: 5, colors: 3, cargo: true },
  ].map((level) => Object.freeze(level));

  const tooClose = (a, b) => CLOSE_PAIRS.some(([x, y]) => (a === x && b === y) || (a === y && b === x));
  const sameCar = (a, b) => a.color === b.color && a.cargo === b.cargo;
  const carKey = (car) => car.color + "/" + (car.cargo || "-");

  function pickColors(count, rng, avoid) {
    const chosen = [];
    const taken = avoid || [];
    for (const color of shuffle(COLORS, rng)) {
      if (chosen.length === count) break;
      if (taken.includes(color)) continue;
      if (!chosen.concat(taken).some((other) => tooClose(color, other))) chosen.push(color);
    }
    if (chosen.length < count) throw new Error("color-train: not enough distinct colors for " + count);
    return chosen;
  }

  // A free order, not a pattern: no car right behind its twin, and no AB-AB style repeat.
  function isPlainSequence(cars) {
    for (let i = 1; i < cars.length; i++) if (sameCar(cars[i], cars[i - 1])) return false;
    for (let period = 1; period <= cars.length / 2; period++) {
      if (cars.length % period !== 0) continue;
      if (cars.every((car, i) => sameCar(car, cars[i % period]))) return false;
    }
    return true;
  }

  // The kinds of car this level's train is made of: with cargo, fewer colors than cars, so at
  // least two cars share a color and differ by cargo.
  function kindsFor(level, rng) {
    const colors = pickColors(level.colors, rng);
    if (!level.cargo) return colors.map((color) => Object.freeze({ color, cargo: null }));
    const kinds = colors.map((color) => ({ color, cargo: CARGO[Math.floor(rng() * CARGO.length)] }));
    const twin = colors[Math.floor(rng() * colors.length)];
    const used = kinds.find((k) => k.color === twin).cargo;
    kinds.push({ color: twin, cargo: shuffle(CARGO.filter((c) => c !== used), rng)[0] });
    return kinds.map((k) => Object.freeze(k));
  }

  function makeTarget(level, kinds, rng) {
    for (let tries = 0; tries < 500; tries++) {
      const cars = shuffle(kinds, rng);
      while (cars.length < level.cars) cars.push(kinds[Math.floor(rng() * kinds.length)]);
      const order = shuffle(cars, rng);
      if (isPlainSequence(order)) return order;
    }
    throw new Error("color-train: no plain order for " + level.id);
  }

  // One car that isn't in the train. With cargo it may share a color with a train car, so the
  // kid has to look at the cargo; without, it's a new color that isn't a look-alike.
  function makeOdd(level, kinds, rng) {
    if (level.cargo && rng() < 0.6) {
      const options = [];
      for (const k of kinds) for (const cargo of CARGO) {
        const car = { color: k.color, cargo };
        if (!kinds.some((x) => sameCar(x, car))) options.push(car);
      }
      if (options.length) return Object.freeze(options[Math.floor(rng() * options.length)]);
    }
    const color = pickColors(1, rng, kinds.map((k) => k.color))[0];
    return Object.freeze({ color, cargo: level.cargo ? CARGO[Math.floor(rng() * CARGO.length)] : null });
  }

  function makeRound(level, rng) {
    const random = rng || Math.random;
    const kinds = kindsFor(level, random);
    const target = makeTarget(level, kinds, random);
    const odd = makeOdd(level, kinds, random);
    return Object.freeze({ level, target: Object.freeze(target), tray: Object.freeze(shuffle(kinds.concat([odd]), random)) });
  }

  // "ok" for the right car in place `index`, "done" when that car finishes the train.
  function check(round, index, car) {
    if (index < 0 || index >= round.target.length) throw new Error("color-train: no place " + index);
    if (!sameCar(round.target[index], car)) return "wrong";
    return index === round.target.length - 1 ? "done" : "ok";
  }

  const api = {
    COLORS,
    CLOSE_PAIRS,
    CARGO,
    ROUNDS_PER_LEVEL,
    HINT_AFTER_MISSES,
    REMEMBER_AFTER,
    LEVELS,
    sameCar,
    carKey,
    isPlainSequence,
    makeRound,
    check,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.COLOR_TRAIN = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
