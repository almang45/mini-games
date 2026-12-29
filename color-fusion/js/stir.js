// Mixing progress for Color Fusion: which squeezes of paint are already one color, how much
// stirring is left, the palette's shape, and how loaded the knife is. Framework-agnostic (no
// DOM). Distances are in half palettes: (0, 0) is the middle and the edges are at 1.
(function (root) {
  "use strict";
  const MIX = typeof module !== "undefined" && module.exports ? require("./mix.js") : root.MIX;

  // One short child-sized stroke.
  const STROKE = 0.8;
  // A trembling finger that means to hold still must not mix anything.
  const MIN_STEP = 0.02;
  // However much is already blended, a new squeeze still takes this much work.
  const NEW_PAINT_WORK = 2 * STROKE;

  // The first `base` squeezes of the history are blended into one color; the rest lie loose.
  function createMix() {
    return { recipe: MIX.emptyRecipe(), history: [], base: 0, done: 0 };
  }

  const looseCount = (b) => b.history.length - b.base;
  const needsMixing = (b) => looseCount(b) > 0;
  const isMixed = (b) => b.history.length > 0 && !needsMixing(b);

  // Work left in a fresh mix: 2.4 strokes for 2 squeezes, 7.9 for 12. A finished mix counts
  // as one lump, so stirring in a single extra squeeze stays quick.
  function neededWork(b) {
    if (!needsMixing(b)) return 0;
    const lumps = looseCount(b) + (b.base > 0 ? 1 : 0);
    return STROKE * (1.3 + 0.45 * lumps + 0.1 * b.history.length);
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
    else b.done = Math.max(0, Math.min(b.done, neededWork(b) - NEW_PAINT_WORK));
    return true;
  }

  function undo(b) {
    const pigment = b.history.pop();
    if (!pigment) return null;
    b.recipe[pigment]--;
    if (b.history.length <= b.base || hasOnePigment(b)) finish(b);
    // Taking a lump out must not finish the mix by itself: the child still makes the last stroke.
    else b.done = Math.min(b.done, neededWork(b) - STROKE);
    return pigment;
  }

  // What the knife does with the amount of paint. The knife itself never changes: only the
  // paint on its blade (`load`, 0 to 1) and how many seconds it trails the finger (`lag`).
  function knifeFor(squeezes) {
    const amount = Math.min(1, Math.max(0, squeezes - 1) / (MIX.MAX_DROPS - 1));
    return {
      load: squeezes === 0 ? 0 : 0.12 + 0.88 * amount,
      lag: 0.015 + 0.125 * amount,
    };
  }

  // The thumb hole sits in the corner, outside the round area where paint is squeezed.
  const HOLE = { x: -0.655, y: 0.655, r: 0.105 };
  const PAINT_AREA = 0.76;

  // Distance from the middle to the palette's edge: a rounded square with a thumb bay beside
  // the hole. The angle is clockwise from the right, as on a canvas.
  function edgeAt(angle) {
    const c = Math.abs(Math.cos(angle));
    const s = Math.abs(Math.sin(angle));
    const round = Math.pow(c * c * c + s * s * s, -1 / 3);
    const turn = Math.atan2(Math.sin(angle - 2.78), Math.cos(angle - 2.78));
    return round * (1 - 0.1 * Math.exp(-turn * turn / 0.018));
  }

  function onPalette(x, y) {
    return Math.hypot(x, y) <= edgeAt(Math.atan2(y, x)) && Math.hypot(x - HOLE.x, y - HOLE.y) > HOLE.r;
  }

  // Where the next squeeze lands when the child doesn't choose: around the middle, each one
  // away from the last.
  function spotFor(index) {
    const angle = index * 2.4 + 2.9;
    const away = 0.56 * Math.sqrt((index + 0.6) / (MIX.MAX_DROPS - 0.4));
    return { x: Math.cos(angle) * away, y: Math.sin(angle) * away };
  }

  // Moves the finger from one point to the next and returns the distance that touched paint.
  // `touches(x, y)` tells whether the blade meets paint there.
  function stroke(b, x0, y0, x1, y1, touches) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < MIN_STEP) return 0;
    const pieces = Math.ceil(dist / 0.05);
    let hits = 0;
    for (let i = 0; i < pieces; i++) {
      const f = (i + 0.5) / pieces;
      if (touches(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f)) hits++;
    }
    const inside = dist * hits / pieces;
    if (needsMixing(b)) {
      b.done += inside;
      if (b.done >= neededWork(b)) finish(b);
    }
    return inside;
  }

  const api = {
    STROKE, MIN_STEP, HOLE, PAINT_AREA, createMix, needsMixing, isMixed, neededWork, progress,
    finish, add, undo, stroke, knifeFor, edgeAt, onPalette, spotFor,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.STIR = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
