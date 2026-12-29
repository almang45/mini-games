// Mixing progress for Color Fusion: which drops are already one color, how much stirring is
// left, and how the palette knife looks for the amount of paint. Framework-agnostic (no DOM).
// Distances are in bowl radii, with (0, 0) at the bowl's center.
(function (root) {
  "use strict";
  const MIX = typeof module !== "undefined" && module.exports ? require("./mix.js") : root.MIX;

  // One short child-sized stroke.
  const STROKE = 1;
  // A trembling finger that means to hold still must not mix anything.
  const MIN_STEP = 0.02;
  // However much is already blended, a new drop still takes this much work.
  const NEW_DROP_WORK = 2 * STROKE;

  // The first `base` drops of the history are blended into one color; the rest lie in blobs.
  function createBowl() {
    return { recipe: MIX.emptyRecipe(), history: [], base: 0, done: 0 };
  }

  const looseCount = (b) => b.history.length - b.base;
  const needsMixing = (b) => looseCount(b) > 0;
  const isMixed = (b) => b.history.length > 0 && !needsMixing(b);

  // Work left in a fresh mix: 2.4 strokes for 2 drops, 7.9 for 12. A finished mix counts as one
  // blob, so stirring in a single extra drop stays quick.
  function neededWork(b) {
    if (!needsMixing(b)) return 0;
    const blobs = looseCount(b) + (b.base > 0 ? 1 : 0);
    return STROKE * (1.3 + 0.45 * blobs + 0.1 * b.history.length);
  }

  function progress(b) {
    return needsMixing(b) ? b.done / neededWork(b) : 1;
  }

  function finish(b) {
    b.base = b.history.length;
    b.done = 0;
  }

  const hasOnePigment = (b) => MIX.PIGMENTS.filter((p) => b.recipe[p] > 0).length === 1;

  function add(b, pigment) {
    if (b.history.length >= MIX.MAX_DROPS) return false;
    b.recipe[pigment]++;
    b.history.push(pigment);
    if (hasOnePigment(b)) finish(b);
    else b.done = Math.max(0, Math.min(b.done, neededWork(b) - NEW_DROP_WORK));
    return true;
  }

  function undo(b) {
    const pigment = b.history.pop();
    if (!pigment) return null;
    b.recipe[pigment]--;
    if (b.history.length <= b.base || hasOnePigment(b)) finish(b);
    // Taking a blob out must not finish the mix by itself: the child still makes the last stroke.
    else b.done = Math.min(b.done, neededWork(b) - STROKE);
    return pigment;
  }

  // Everything about the knife that follows the amount of paint, for 1 to MAX_DROPS drops.
  // Lengths are in bowl radii; `lag` is how many seconds the blade trails the finger.
  function knifeFor(drops) {
    const amount = Math.min(1, Math.max(0, drops - 1) / (MIX.MAX_DROPS - 1));
    return {
      length: 0.52 + 0.44 * amount,
      width: 0.22 + 0.32 * amount,
      load: drops === 0 ? 0 : 0.22 + 0.78 * amount,
      lag: 0.015 + 0.125 * amount,
      ridge: 0.35 + 0.65 * amount,
    };
  }

  function paintRadius(drops) {
    return drops === 0 ? 0 : 0.5 + 0.43 * Math.sqrt((Math.min(drops, MIX.MAX_DROPS) - 1) / (MIX.MAX_DROPS - 1));
  }

  // The blade is wide, so it still touches paint when the finger is just past the edge.
  function reach(drops) {
    return drops === 0 ? 0 : Math.min(1, paintRadius(drops) + knifeFor(drops).length / 2);
  }

  // How much of the segment lies inside a centered circle.
  function lengthInside(x0, y0, x1, y1, radius) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const a = dx * dx + dy * dy;
    if (a === 0) return 0;
    const half = x0 * dx + y0 * dy;
    const disc = half * half - a * (x0 * x0 + y0 * y0 - radius * radius);
    if (disc <= 0) return 0;
    const root = Math.sqrt(disc);
    const from = Math.max(0, (-half - root) / a);
    const to = Math.min(1, (-half + root) / a);
    return Math.max(0, to - from) * Math.sqrt(a);
  }

  // Moves the finger from one point to the next; returns the distance that touched paint.
  function stroke(b, x0, y0, x1, y1) {
    if (Math.hypot(x1 - x0, y1 - y0) < MIN_STEP) return 0;
    const inside = lengthInside(x0, y0, x1, y1, reach(b.history.length));
    if (needsMixing(b)) {
      b.done += inside;
      if (b.done >= neededWork(b)) finish(b);
    }
    return inside;
  }

  const api = {
    STROKE, MIN_STEP, createBowl, needsMixing, isMixed, neededWork, progress, finish, add, undo,
    stroke, knifeFor, paintRadius, reach,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.STIR = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
