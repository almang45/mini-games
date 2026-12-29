// Draws the oil paint, the palette and the palette knife for Color Fusion. The paint is kept in
// two grids: a coarse one with the pigments in each spot, and a fine one with the paint's
// thickness, which gives the ridges, the highlights and the outline. The blade picks up the
// colors it crosses and lays them down further on, which makes the streaks. The rules (when a
// mix is done, how loaded the knife is) live in stir.js; colors come from mix.js.
(function () {
  "use strict";
  const MIX = window.MIX;
  const STIR = window.STIR;

  // Fixed grids that the browser scales to the palette, so the work per frame doesn't depend on
  // the screen. FINE gives a phone about one cell per CSS pixel or better.
  const FINE = 440;
  const COARSE = FINE / 2;
  const KINDS = MIX.PIGMENTS.length;
  const INK = "#22324b";
  // Half the canvas in half palettes; the bit over 1 leaves room for the palette's outline.
  const SPAN = 1.04;
  const fineAt = (v) => (v / SPAN + 1) * FINE / 2;
  const coarseAt = (v) => (v / SPAN + 1) * COARSE / 2;
  const FINE_UNIT = FINE / 2 / SPAN;
  const COARSE_UNIT = COARSE / 2 / SPAN;

  // The blade's working edge, in half palettes. One size for every amount of paint.
  const KNIFE = { width: 0.4, length: 0.56 };
  const HALF_EDGE = KNIFE.width / 2;
  const BEAD = 0.035; // paint pushed up in front of the edge

  // Places along the edge that each carry their own paint, so a stroke leaves separate streaks.
  const SLOTS = 40;
  const slotNoise = Array.from({ length: SLOTS }, (_, s) =>
    0.5 + 0.28 * Math.sin(s * 0.9) + 0.22 * Math.sin(s * 0.37 + 2));
  // The paint seen on the blade: a trail of what the edge picked up, newest row first.
  const TRAIL_ROWS = 8;
  const TRAIL_COLS = 10;
  const TRAIL_STEP = 0.09;

  const DOLLOP_R = 0.2;
  const SQUEEZE_S = 0.45;
  const SETTLE_S = 0.5;
  const COVERED = 0.1; // thinner than this counts as bare palette

  const smoothstep = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

  // Paint stays this far inside the palette's edge.
  const RIM = 1.05;
  function maskOf(size) {
    const mask = new Uint8Array(size * size);
    for (let y = 2; y < size - 2; y++) {
      for (let x = 2; x < size - 2; x++) {
        const px = ((x + 0.5) / size * 2 - 1) * SPAN;
        const py = ((y + 0.5) / size * 2 - 1) * SPAN;
        const nearHole = Math.hypot(px - STIR.HOLE.x, py - STIR.HOLE.y) < STIR.HOLE.r + 0.03;
        mask[y * size + x] = STIR.onPalette(px * RIM, py * RIM) && !nearHole ? 1 : 0;
      }
    }
    return mask;
  }
  const fineMask = maskOf(FINE);
  const coarseMask = maskOf(COARSE);

  // mixRecipe for a spot's shares of each pigment, rounded so that few distinct mixes exist.
  const SHARE_STEPS = 24;
  const mixCache = new Map();
  function colorOf(shares, at) {
    let key = 0;
    for (let k = 0; k < KINDS; k++) key = key * (SHARE_STEPS + 1) + Math.round(shares[at + k] * SHARE_STEPS);
    let rgb = mixCache.get(key);
    if (!rgb) {
      const recipe = {};
      MIX.PIGMENTS.forEach((p, k) => { recipe[p] = Math.round(shares[at + k] * SHARE_STEPS); });
      rgb = MIX.mixRecipe(recipe) || [0, 0, 0];
      mixCache.set(key, rgb);
    }
    return rgb;
  }

  function layer(size) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    return { canvas, ctx, image: ctx.createImageData(size, size) };
  }

  // Shared by both palettes, because only one is on screen; showing the other redraws them.
  const colorLayer = layer(COARSE);
  const lightLayer = layer(FINE);
  const coverLayer = layer(FINE);
  const acrossOnly = new Float32Array(FINE * FINE);
  const smooth = new Float32Array(FINE * FINE);
  const trail = document.createElement("canvas");
  trail.width = TRAIL_COLS;
  trail.height = TRAIL_ROWS;
  const trailCtx = trail.getContext("2d");

  // Calls visit(cell, v along the axis, u along the edge) for every cell the edge sweeps from
  // (x0, y0) to (x1, y1), all in cells. `axis` points from the edge to the handle.
  function sweep(size, x0, y0, x1, y1, axis, half, before, after, visit) {
    const mx = x1 - x0;
    const my = y1 - y0;
    const travel = mx * axis.x + my * axis.y;
    const side = -mx * axis.y + my * axis.x;
    const way = travel < 0 ? -1 : 1;
    const far = Math.abs(travel);
    const reachX = half * Math.abs(axis.y) + (before + after) * Math.abs(axis.x) + 1;
    const reachY = half * Math.abs(axis.x) + (before + after) * Math.abs(axis.y) + 1;
    const left = Math.max(2, Math.floor(Math.min(x0, x1) - reachX));
    const right = Math.min(size - 3, Math.ceil(Math.max(x0, x1) + reachX));
    const top = Math.max(2, Math.floor(Math.min(y0, y1) - reachY));
    const bottom = Math.min(size - 3, Math.ceil(Math.max(y0, y1) + reachY));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const px = x + 0.5 - x0;
        const py = y + 0.5 - y0;
        const v = (px * axis.x + py * axis.y) * way;
        if (v <= -before || v > far + after) continue;
        const u = -px * axis.y + py * axis.x - side * (far > 0 ? clamp(v / far, 0, 1) : 1);
        if (Math.abs(u) <= half) visit(y * size + x, v - far, u / half);
      }
    }
    return { left, right, top, bottom };
  }

  // ---- the paint on one palette --------------------------------------------------------

  function createPaint() {
    const shares = new Float32Array(COARSE * COARSE * KINDS);
    const painted = new Uint8Array(COARSE * COARSE);
    const rgb = new Float32Array(COARSE * COARSE * 3);
    const thick = new Float32Array(FINE * FINE);
    const slots = new Float32Array(SLOTS * KINDS);
    const slotLoad = new Float32Array(SLOTS);
    const picked = new Float32Array(SLOTS * KINDS);
    const pickedCells = new Uint16Array(SLOTS);
    const bareCells = new Uint16Array(SLOTS);
    const trailRgb = new Float32Array(TRAIL_ROWS * TRAIL_COLS * 3);
    let dollops = []; // the latest squeezes, each with what it covered, for undo
    let recipeShare = new Float32Array(KINDS);
    let final = null;
    let squeezes = 0;
    let coat = 0; // how much of its load the blade has picked up, 0 to 1
    let sinceTrail = TRAIL_STEP;
    let traveled = 0;
    let mixed = true;
    let settling = 0; // seconds left
    let settleFrom = 0;
    let pull = 0; // how far every spot is shown on its way to the final color
    let colorDirty = true;
    let dirty = { left: 0, top: 0, right: FINE - 1, bottom: FINE - 1 };

    function touch(left, top, right, bottom) {
      const box = { left: Math.max(0, left), top: Math.max(0, top), right: Math.min(FINE - 1, right), bottom: Math.min(FINE - 1, bottom) };
      dirty = dirty ? {
        left: Math.min(dirty.left, box.left), top: Math.min(dirty.top, box.top),
        right: Math.max(dirty.right, box.right), bottom: Math.max(dirty.bottom, box.bottom),
      } : box;
    }

    function redraw() {
      colorDirty = true;
      touch(0, 0, FINE - 1, FINE - 1);
    }

    function setRgb(i, color) {
      rgb[i * 3] = color[0];
      rgb[i * 3 + 1] = color[1];
      rgb[i * 3 + 2] = color[2];
    }

    function setRecipe(recipe) {
      squeezes = MIX.dropCount(recipe);
      final = MIX.mixRecipe(recipe);
      recipeShare = Float32Array.from(MIX.PIGMENTS, (p) => (squeezes ? recipe[p] / squeezes : 0));
      colorDirty = true;
    }

    // Makes the finished color the real content of every painted spot and of the blade.
    function endSettling() {
      if (settling <= 0) return;
      settling = 0;
      pull = 0;
      for (let i = 0; i < painted.length; i++) {
        if (!painted[i]) continue;
        shares.set(recipeShare, i * KINDS);
        setRgb(i, final);
      }
      for (let s = 0; s < SLOTS; s++) if (slotLoad[s] > 0) slots.set(recipeShare, s * KINDS);
      for (let n = 0; n < trailRgb.length; n += 3) trailRgb.set(final, n);
      colorDirty = true;
    }

    // ---- squeezing ----

    // What lies in the box around a new dollop, so it can be taken back exactly.
    function remember(x, y) {
      const reach = Math.ceil(DOLLOP_R * 1.2 * COARSE_UNIT) + 2;
      const left = clamp(Math.floor(coarseAt(x)) - reach, 0, COARSE - 1);
      const top = clamp(Math.floor(coarseAt(y)) - reach, 0, COARSE - 1);
      const size = Math.min(2 * reach, COARSE - left, COARSE - top);
      const under = {
        left, top, size,
        shares: new Float32Array(size * size * KINDS),
        painted: new Uint8Array(size * size),
        rgb: new Float32Array(size * size * 3),
        thick: new Float32Array(size * size * 4),
      };
      copyBox(under, (kept, at, live, from, to) => kept.set(live.subarray(from, to), at));
      return under;
    }

    // Runs copy(kept array, offset, live array, start, end) for each row of each grid in the box.
    function copyBox(under, copy) {
      const { left, top, size } = under;
      for (let row = 0; row < size; row++) {
        const live = (top + row) * COARSE + left;
        copy(under.shares, row * size * KINDS, shares, live * KINDS, (live + size) * KINDS);
        copy(under.painted, row * size, painted, live, live + size);
        copy(under.rgb, row * size * 3, rgb, live * 3, (live + size) * 3);
        for (let half = 0; half < 2; half++) {
          const fine = ((top + row) * 2 + half) * FINE + left * 2;
          copy(under.thick, (row * 2 + half) * size * 2, thick, fine, fine + size * 2);
        }
      }
    }

    function squeeze(pigment, recipe, spot) {
      endSettling();
      growAll(1);
      setRecipe(recipe);
      dollops.push({
        x: spot.x, y: spot.y, kind: MIX.PIGMENTS.indexOf(pigment), grown: 0, spread: false,
        turn: squeezes * 1.7, under: remember(spot.x, spot.y),
      });
      mixed = false;
      pull = 0;
    }

    // A coil of thick paint out of the nozzle, ending in a little peak.
    function stampDollop(d) {
      const { under } = d;
      const r = DOLLOP_R * (0.35 + 0.65 * d.grown);
      const pure = MIX.PIGMENT_RGB[MIX.PIGMENTS[d.kind]];
      const wobble = (angle) => 1 + 0.035 * Math.sin(angle * 3 + d.turn) + 0.015 * Math.sin(angle * 5 + d.turn * 2);
      const size2 = under.size * 2;
      const cx = fineAt(d.x);
      const cy = fineAt(d.y);
      for (let row = 0; row < size2; row++) {
        for (let col = 0; col < size2; col++) {
          const x = under.left * 2 + col;
          const y = under.top * 2 + row;
          const i = y * FINE + x;
          if (!fineMask[i]) continue;
          const dx = (x + 0.5 - cx) / FINE_UNIT;
          const dy = (y + 0.5 - cy) / FINE_UNIT;
          const angle = Math.atan2(dy, dx);
          const far = Math.hypot(dx, dy) / (r * wobble(angle));
          const below = under.thick[row * size2 + col];
          if (far >= 1) { thick[i] = below; continue; }
          const dome = Math.pow(1 - far * far, 0.55);
          const coil = Math.cos(2 * Math.PI * (far * 2.3 - (angle + d.turn) / (2 * Math.PI)));
          const tip = Math.exp(-Math.pow(Math.hypot(dx - 0.012, dy - 0.012) / 0.034, 2));
          thick[i] = below * (1 - dome) + d.grown * (dome * (1 + 0.2 * coil * Math.min(1, far * 3)) + 0.5 * tip);
        }
      }
      for (let row = 0; row < under.size; row++) {
        for (let col = 0; col < under.size; col++) {
          const i = (under.top + row) * COARSE + under.left + col;
          if (!coarseMask[i]) continue;
          const dx = (under.left + col + 0.5 - coarseAt(d.x)) / COARSE_UNIT;
          const dy = (under.top + row + 0.5 - coarseAt(d.y)) / COARSE_UNIT;
          const far = Math.hypot(dx, dy) / (r * wobble(Math.atan2(dy, dx)));
          if (far >= 1) continue;
          painted[i] = 1;
          for (let k = 0; k < KINDS; k++) shares[i * KINDS + k] = k === d.kind ? 1 : 0;
          setRgb(i, pure);
        }
      }
      colorDirty = true;
      touch(under.left * 2 - 4, under.top * 2 - 4, (under.left + under.size) * 2 + 4, (under.top + under.size) * 2 + 4);
    }

    // Lets every dollop still coming out of its tube grow by `step`; true while any still does.
    function growAll(step) {
      let growing = false;
      for (const d of dollops) {
        if (d.grown >= 1) continue;
        d.grown = Math.min(1, d.grown + step);
        stampDollop(d);
        growing = growing || d.grown < 1;
      }
      return growing;
    }

    // ---- undo and finish ----

    function takeBack(pigment, recipe) {
      endSettling();
      growAll(1);
      setRecipe(recipe);
      const last = dollops.pop();
      if (last && !last.spread) {
        copyBox(last.under, (kept, at, live, from, to) => live.set(kept.subarray(at, at + to - from), from));
      } else if (last) {
        fadePigment(MIX.PIGMENTS.indexOf(pigment), recipe[pigment] / (recipe[pigment] + 1));
      } else {
        shrink(Math.sqrt(squeezes / (squeezes + 1)));
      }
      if (!squeezes) clear();
      redraw();
    }

    // Takes one squeeze's part of a pigment out of paint the knife has already spread.
    function fadePigment(kind, keep) {
      for (let i = 0; i < painted.length; i++) {
        const at = i * KINDS;
        const gone = shares[at + kind] * (1 - keep);
        if (!painted[i] || gone <= 0) continue;
        const left = 1 - gone;
        if (left < 0.2) {
          bare(i);
          continue;
        }
        shares[at + kind] *= keep;
        for (let k = 0; k < KINDS; k++) shares[at + k] /= left;
        setRgb(i, colorOf(shares, at));
      }
      for (let s = 0; s < SLOTS; s++) {
        const at = s * KINDS;
        const left = 1 - slots[at + kind] * (1 - keep);
        if (left < 0.2) slotLoad[s] = 0;
        slots[at + kind] *= keep;
        for (let k = 0; k < KINDS && left >= 0.2; k++) slots[at + k] /= left;
      }
    }

    function bare(i) {
      painted[i] = 0;
      shares.fill(0, i * KINDS, (i + 1) * KINDS);
      const fine = Math.floor(i / COARSE) * 2 * FINE + (i % COARSE) * 2;
      thick[fine] = thick[fine + 1] = thick[fine + FINE] = thick[fine + FINE + 1] = 0;
    }

    // A finished mix is one color, so with less paint in it the patch simply gets smaller.
    function shrink(factor) {
      let sumX = 0;
      let sumY = 0;
      let count = 0;
      for (let i = 0; i < painted.length; i++) {
        if (painted[i]) { sumX += i % COARSE; sumY += Math.floor(i / COARSE); count++; }
      }
      if (!count) return;
      const from = { thick: thick.slice(), painted: painted.slice() };
      const scale = (live, old, size, cx, cy) => {
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const ox = Math.round(cx + (x - cx) / factor);
            const oy = Math.round(cy + (y - cy) / factor);
            live[y * size + x] = ox >= 0 && oy >= 0 && ox < size && oy < size ? old[oy * size + ox] : 0;
          }
        }
      };
      scale(thick, from.thick, FINE, sumX / count * 2, sumY / count * 2);
      scale(painted, from.painted, COARSE, sumX / count, sumY / count);
      for (let i = 0; i < painted.length; i++) {
        if (!painted[i]) continue;
        // Spots are one color here; the final one follows in settle().
        shares.set(recipeShare, i * KINDS);
        if (!from.painted[i]) setRgb(i, final);
      }
    }

    // The mix is finished: every spot takes on exactly the mixed color, and the ridges stay.
    function settle(recipe) {
      if (settling > 0) endSettling();
      setRecipe(recipe);
      if (!squeezes) { clear(); return; }
      // Dollops of one pigment lie there unmixed, so each can still be taken back by itself.
      if (MIX.PIGMENTS.filter((p) => recipe[p] > 0).length > 1) {
        growAll(1);
        dollops = [];
      }
      settleFrom = mixed ? 0 : pull;
      mixed = true;
      settling = SETTLE_S;
    }

    function clear() {
      [shares, painted, thick, slots, slotLoad, trailRgb].forEach((a) => a.fill(0));
      dollops = [];
      final = null;
      squeezes = 0;
      coat = 0;
      sinceTrail = TRAIL_STEP;
      mixed = true;
      settling = 0;
      pull = 0;
      redraw();
    }

    // ---- the knife's work ----

    const isWet = (x, y) => {
      const fx = Math.floor(fineAt(x));
      const fy = Math.floor(fineAt(y));
      return fx >= 0 && fy >= 0 && fx < FINE && fy < FINE && thick[fy * FINE + fx] > COVERED;
    };

    // Whether the edge meets paint with its middle at this spot.
    function touches(x, y, axis) {
      return [-0.7, -0.35, 0, 0.35, 0.7].some((s) => isWet(x - axis.y * s * HALF_EDGE, y + axis.x * s * HALF_EDGE));
    }

    // Drags the edge from one spot to the next, in half palettes.
    function smear(x0, y0, x1, y1, axis, progress) {
      const dist = Math.hypot(x1 - x0, y1 - y0);
      if (dist < 0.0005 || !squeezes) return;
      growAll(1);
      const toMix = mixed ? 0 : 0.03 + 0.14 * progress;
      const steps = Math.ceil(dist * COARSE_UNIT / 1.5);
      const at = (n) => [x0 + (x1 - x0) * n / steps, y0 + (y1 - y0) * n / steps];
      for (let n = 1; n <= steps; n++) dragColor(at(n - 1), at(n), axis, toMix, dist / steps);
      const box = dragThickness(x0, y0, x1, y1, axis);
      markSpread(box);
      traveled += dist;
      colorDirty = true;
      touch(box.left - 4, box.top - 4, box.right + 4, box.bottom + 4);
    }

    function dragColor(from, to, axis, toMix, dist) {
      picked.fill(0);
      pickedCells.fill(0);
      bareCells.fill(0);
      sweep(COARSE, coarseAt(from[0]), coarseAt(from[1]), coarseAt(to[0]), coarseAt(to[1]), axis,
        HALF_EDGE * COARSE_UNIT, 0, 0, (i, v, u) => {
          if (!coarseMask[i]) return;
          const s = Math.round((u + 1) / 2 * (SLOTS - 1));
          const cell = i * KINDS;
          const slot = s * KINDS;
          if (painted[i]) {
            pickedCells[s]++;
            for (let k = 0; k < KINDS; k++) picked[slot + k] += shares[cell + k];
          } else {
            bareCells[s]++;
            if (slotLoad[s] < 0.15) return;
            painted[i] = 1;
            for (let k = 0; k < KINDS; k++) shares[cell + k] = slots[slot + k];
          }
          const lay = 0.82 * Math.min(1, slotLoad[s] * 2);
          for (let k = 0; k < KINDS; k++) {
            const laid = shares[cell + k] + (slots[slot + k] - shares[cell + k]) * lay;
            shares[cell + k] = laid + (recipeShare[k] - laid) * toMix;
          }
          setRgb(i, mixed && settling === 0 ? final : colorOf(shares, cell));
        });
      let met = false;
      for (let s = 0; s < SLOTS; s++) {
        const slot = s * KINDS;
        if (pickedCells[s]) {
          met = true;
          // A clean blade loads up at once; a loaded one swaps paint slowly, so streaks run long.
          const swap = slotLoad[s] < 0.15 ? 1 : 0.07 + 0.12 * slotNoise[s];
          for (let k = 0; k < KINDS; k++) {
            slots[slot + k] += (picked[slot + k] / pickedCells[s] - slots[slot + k]) * swap;
          }
          slotLoad[s] = Math.min(1, Math.max(slotLoad[s], 0.35) + dist * 3);
        } else if (bareCells[s]) {
          slotLoad[s] = Math.max(0, slotLoad[s] - dist * (0.8 + slotNoise[s]));
        }
      }
      if (!met) return;
      coat = Math.min(1, coat + dist / 0.6);
      sinceTrail += dist;
      if (sinceTrail >= TRAIL_STEP) {
        sinceTrail = 0;
        pushTrail();
      }
    }

    // The paint seen on the blade is what the edge just met, pushed up by what comes after it.
    function pushTrail() {
      const row = TRAIL_COLS * 3;
      const empty = !trailRgb.some((v) => v > 0);
      trailRgb.copyWithin(row, 0, trailRgb.length - row);
      for (let c = 0; c < TRAIL_COLS; c++) {
        let s = Math.round((c + 0.5) / TRAIL_COLS * SLOTS);
        // Where the edge met no paint, the nearest place that did stands in.
        for (let n = 0; n < SLOTS && !pickedCells[s]; n++) s = (s + 1) % SLOTS;
        const met = Array.from({ length: KINDS }, (_, k) => picked[s * KINDS + k] / pickedCells[s]);
        const color = colorOf(met, 0);
        for (let r = 0; r < (empty ? TRAIL_ROWS : 1); r++) trailRgb.set(color, r * row + c * 3);
      }
      if (empty) trailRgb.set(trailRgb.subarray(0, row), row);
    }

    // Broad furrows with a lip at both ends of the edge, and a bead in front of it.
    function dragThickness(x0, y0, x1, y1, axis) {
      const body = 0.5 + 0.2 * squeezes / MIX.MAX_DROPS;
      const drift = traveled * 1.3;
      return sweep(FINE, fineAt(x0), fineAt(y0), fineAt(x1), fineAt(y1), axis,
        HALF_EDGE * 1.08 * FINE_UNIT, 2.5, BEAD * FINE_UNIT, (i, v, u) => {
          if (!fineMask[i]) return;
          const s = u * 1.08;
          const place = clamp((s + 1) / 2 * (SLOTS - 1), 0, SLOTS - 1.001);
          const n = Math.floor(place);
          const load = slotLoad[n] + (slotLoad[n + 1] - slotLoad[n]) * (place - n);
          const old = thick[i];
          if (old < COVERED && load < 0.15) return;
          const end = 1 - smoothstep(0.94, 1.08, Math.abs(s));
          const lip = Math.exp(-Math.pow((Math.abs(s) - 0.9) / 0.07, 2));
          const furrows = 0.17 * Math.sin(s * 10 + 1 + drift) + 0.09 * Math.sin(s * 17 - drift * 0.7);
          const laid = (body + furrows + 0.3 * lip) * Math.min(1, 0.25 + load * 1.2);
          if (v > 0) {
            const bead = Math.sqrt(Math.max(0, 1 - Math.pow(v / (BEAD * FINE_UNIT) * 2 - 0.6, 2) / 1.96));
            thick[i] = Math.max(old, (body + 0.35) * bead * end * Math.min(1, load * 1.5));
          } else {
            thick[i] = old + (laid - old) * end;
          }
        });
    }

    function markSpread(box) {
      for (const d of dollops) {
        const { left, top, size } = d.under;
        if (box.left < (left + size) * 2 && box.right > left * 2 && box.top < (top + size) * 2 && box.bottom > top * 2) d.spread = true;
      }
    }

    // ---- frames ----

    // Moves the paint's own animations on; returns whether anything still moves.
    function tick(dt, progress) {
      let busy = growAll(dt / SQUEEZE_S);
      if (settling > 0) {
        const left = settling - dt;
        if (left <= 0) {
          endSettling();
        } else {
          settling = left;
          const t = 1 - settling / SETTLE_S;
          pull = settleFrom + (1 - settleFrom) * t * (2 - t);
          busy = true;
        }
        colorDirty = true;
      } else if (!mixed) {
        const next = 0.6 * progress * progress;
        if (next !== pull) { pull = next; colorDirty = true; }
      }
      return busy;
    }

    function paintedNextTo(i) {
      if (painted[i - 1]) return i - 1;
      if (painted[i + 1]) return i + 1;
      if (painted[i - COARSE]) return i - COARSE;
      return painted[i + COARSE] ? i + COARSE : -1;
    }

    function drawColors() {
      const px = colorLayer.image.data;
      for (let i = 0; i < painted.length; i++) {
        let from = i;
        if (!painted[i]) {
          // One spot beyond the paint takes its neighbor's color, so the smooth outline has no fringe.
          from = coarseMask[i] ? paintedNextTo(i) : -1;
          if (from < 0) { px[i * 4 + 3] = 0; continue; }
        }
        for (let k = 0; k < 3; k++) {
          const own = rgb[from * 3 + k];
          px[i * 4 + k] = own + (final[k] - own) * pull;
        }
        px[i * 4 + 3] = 255;
      }
      colorLayer.ctx.putImageData(colorLayer.image, 0, 0);
    }

    // The thickness without its hard steps, so outlines and ridges stay soft at any screen size.
    function soften(box) {
      const left = Math.max(2, box.left - 4);
      const right = Math.min(FINE - 3, box.right + 4);
      const top = Math.max(2, box.top - 4);
      const bottom = Math.min(FINE - 3, box.bottom + 4);
      const blur = (from, to, step, y0, y1) => {
        for (let y = y0; y <= y1; y++) {
          for (let i = y * FINE + left, end = y * FINE + right; i <= end; i++) {
            to[i] = (from[i - 2 * step] + from[i + 2 * step] + 2 * (from[i - step] + from[i + step]) + 3 * from[i]) / 9;
          }
        }
      };
      blur(thick, acrossOnly, 1, Math.max(0, top - 2), Math.min(FINE - 1, bottom + 2));
      blur(acrossOnly, smooth, FINE, top, bottom);
    }

    // Light from the top left: slopes facing it shine, slopes facing away fall into shade.
    function drawRelief(box) {
      soften(box);
      const light = lightLayer.image.data;
      const cover = coverLayer.image.data;
      const skip = FINE * 2 + 2;
      for (let y = Math.max(2, box.top); y <= Math.min(FINE - 3, box.bottom); y++) {
        for (let x = Math.max(2, box.left); x <= Math.min(FINE - 3, box.right); x++) {
          const i = y * FINE + x;
          const at = i * 4;
          const here = smooth[i];
          cover[at] = 34;
          cover[at + 1] = 50;
          cover[at + 2] = 75;
          cover[at + 3] = smoothstep(COVERED * 0.5, COVERED * 2, here) * 255;
          if (here <= COVERED * 0.5) { light[at + 3] = 0; continue; }
          const slope = smooth[i + skip] - smooth[i - skip];
          const lit = slope > 0;
          const strength = lit ? Math.min(0.62, slope * 0.85 + slope * slope * 1.6) : Math.min(0.42, -slope * 0.75);
          light[at] = lit ? 255 : 26;
          light[at + 1] = lit ? 255 : 26;
          light[at + 2] = lit ? 250 : 48;
          light[at + 3] = strength * 255;
        }
      }
      const w = box.right - box.left + 1;
      const h = box.bottom - box.top + 1;
      lightLayer.ctx.putImageData(lightLayer.image, 0, 0, box.left, box.top, w, h);
      coverLayer.ctx.putImageData(coverLayer.image, 0, 0, box.left, box.top, w, h);
    }

    function draw(ctx) {
      if (!colorDirty && !dirty) return;
      if (colorDirty) drawColors();
      if (dirty) drawRelief(dirty);
      colorDirty = false;
      dirty = null;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, FINE, FINE);
      if (!squeezes) return;
      // Four shifted copies, averaged, round off the coarse grid's steps between two colors.
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, y], n) => {
        ctx.globalAlpha = 1 / (n + 1);
        ctx.drawImage(colorLayer.canvas, x, y, FINE, FINE);
      });
      ctx.globalAlpha = 1;
      ctx.drawImage(lightLayer.canvas, 0, 0);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(coverLayer.canvas, 0, 0);
      // The shadow that thick paint casts on the palette.
      ctx.globalCompositeOperation = "destination-over";
      ctx.globalAlpha = 0.32;
      ctx.drawImage(coverLayer.canvas, 3, 4);
      ctx.globalAlpha = 1;
    }

    // The blade's paint as a tiny picture (edge on top), or null while the blade is clean.
    function bladePaint() {
      if (coat === 0) return null;
      const image = trailCtx.createImageData(TRAIL_COLS, TRAIL_ROWS);
      for (let n = 0; n < TRAIL_COLS * TRAIL_ROWS; n++) {
        for (let k = 0; k < 3; k++) {
          const own = trailRgb[n * 3 + k];
          image.data[n * 4 + k] = own + (final[k] - own) * pull;
        }
        image.data[n * 4 + 3] = 255;
      }
      trailCtx.putImageData(image, 0, 0);
      return trail;
    }

    return { squeeze, takeBack, settle, touches, smear, tick, draw, redraw, bladePaint, coat: () => coat };
  }

  // ---- the palette ------------------------------------------------------------------------

  function palettePath(ctx) {
    ctx.beginPath();
    for (let n = 0; n <= 180; n++) {
      const angle = n / 90 * Math.PI;
      const edge = STIR.edgeAt(angle);
      ctx.lineTo(Math.cos(angle) * edge, Math.sin(angle) * edge);
    }
    ctx.closePath();
    ctx.moveTo(STIR.HOLE.x + STIR.HOLE.r, STIR.HOLE.y);
    ctx.arc(STIR.HOLE.x, STIR.HOLE.y, STIR.HOLE.r, 0, 2 * Math.PI, true);
  }

  // Pale wood: light enough for dark paint, and tinted enough for white paint to stand out.
  function drawPalette(ctx) {
    const unit = ctx.canvas.width / 2 / SPAN;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(unit, 0, 0, unit, ctx.canvas.width / 2, ctx.canvas.height / 2);
    palettePath(ctx);
    ctx.fillStyle = "#e9c897";
    ctx.fill("evenodd");
    ctx.save();
    ctx.clip("evenodd");
    ctx.strokeStyle = "rgba(150, 98, 44, 0.16)";
    for (let n = -7; n < 9; n++) {
      ctx.lineWidth = n % 3 ? 0.012 : 0.024;
      ctx.beginPath();
      ctx.moveTo(-1.1, n * 0.15);
      ctx.bezierCurveTo(-0.4, n * 0.15 - 0.12, 0.3, n * 0.15 + 0.14, 1.1, n * 0.15 - 0.05);
      ctx.stroke();
    }
    palettePath(ctx);
    ctx.lineWidth = 0.09;
    ctx.strokeStyle = "rgba(255, 246, 226, 0.75)";
    ctx.stroke();
    ctx.restore();
    palettePath(ctx);
    ctx.lineWidth = 0.028;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  // ---- the palette knife ------------------------------------------------------------------

  // The knife's canvas in half palettes. The middle of the working edge sits at (0, 0), right
  // under the finger; the handle points down until the page turns the canvas.
  const KNIFE_BOX = { width: 0.72, height: 1.85, x: 0.36, y: 0.14 };

  function bladePath(ctx) {
    const w = KNIFE.width / 2;
    const l = KNIFE.length;
    ctx.beginPath();
    ctx.moveTo(-w * 0.7, 0);
    ctx.quadraticCurveTo(0, -0.018, w * 0.7, 0);
    ctx.quadraticCurveTo(w, 0.005, w, 0.07);
    ctx.bezierCurveTo(w * 1.02, l * 0.55, w * 0.5, l * 0.72, w * 0.17, l);
    ctx.lineTo(-w * 0.17, l);
    ctx.bezierCurveTo(-w * 0.5, l * 0.72, -w * 1.02, l * 0.55, -w, 0.07);
    ctx.quadraticCurveTo(-w, 0.005, -w * 0.7, 0);
    ctx.closePath();
  }

  // Paint heaped on the edge. More paint reaches further up the blade and hangs over it more.
  function loadPath(ctx, load) {
    const w = KNIFE.width / 2;
    const over = 0.008 + 0.05 * load;
    const up = 0.07 + 0.36 * load;
    const side = w + over * 0.7;
    ctx.beginPath();
    ctx.moveTo(-side * 0.72, -over * 0.8);
    ctx.bezierCurveTo(-side * 0.3, -over * 1.5, side * 0.2, -over * 0.6, side * 0.7, -over);
    ctx.bezierCurveTo(side * 1.02, -over * 0.8, side * 1.05, up * 0.2, side * 0.98, up * 0.5);
    ctx.bezierCurveTo(side * 0.96, up * 0.9, side * 0.62, up * 0.72, side * 0.42, up * 0.92);
    ctx.bezierCurveTo(side * 0.2, up * 1.12, 0, up * 0.8, -side * 0.24, up * 0.86);
    ctx.bezierCurveTo(-side * 0.5, up * 0.94, -side * 0.86, up * 0.86, -side * 0.98, up * 0.56);
    ctx.bezierCurveTo(-side * 1.08, up * 0.24, -side * 1.02, -over * 0.5, -side * 0.72, -over * 0.8);
    ctx.closePath();
    return { side: side * 1.06, over: over * 1.5, up: up * 1.05 };
  }

  function drawHandle(ctx, line) {
    const heel = KNIFE.length;
    const top = heel + 0.2;
    const end = top + 0.82;
    for (const [color, size] of [[INK, 0.052 + line], ["#a9b9c7", 0.052 - line * 0.4]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(0, heel - 0.04);
      ctx.bezierCurveTo(0, heel + 0.09, 0.04, heel + 0.07, 0.035, top + 0.03);
      ctx.stroke();
    }
    ctx.translate(0.035, 0);
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#b5673a";
    ctx.beginPath();
    ctx.moveTo(-0.055, top);
    ctx.lineTo(0.055, top);
    ctx.bezierCurveTo(0.12, top + 0.3, 0.1, end - 0.1, 0.075, end - 0.03);
    ctx.quadraticCurveTo(0, end + 0.04, -0.075, end - 0.03);
    ctx.bezierCurveTo(-0.1, end - 0.1, -0.12, top + 0.3, -0.055, top);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 236, 210, 0.7)";
    ctx.lineWidth = 0.02;
    ctx.beginPath();
    ctx.moveTo(-0.042, top + 0.16);
    ctx.lineTo(-0.05, end - 0.2);
    ctx.stroke();
    ctx.fillStyle = "#f2c94c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.rect(-0.064, top - 0.03, 0.128, 0.09);
    ctx.fill();
    ctx.stroke();
  }

  function drawKnife(ctx, load, bladePaint) {
    const unit = ctx.canvas.width / KNIFE_BOX.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(unit, 0, 0, unit, KNIFE_BOX.x * unit, KNIFE_BOX.y * unit);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const line = 0.022;

    ctx.save();
    ctx.translate(0.025, 0.035);
    ctx.fillStyle = "rgba(34, 50, 75, 0.2)";
    bladePath(ctx);
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawHandle(ctx, line);
    ctx.restore();

    bladePath(ctx);
    const steel = ctx.createLinearGradient(-KNIFE.width / 2, 0, KNIFE.width / 2, 0);
    steel.addColorStop(0, "#f6fafc");
    steel.addColorStop(0.55, "#d3dee7");
    steel.addColorStop(0.57, "#bccad6");
    steel.addColorStop(1, "#e2eaf0");
    ctx.fillStyle = steel;
    ctx.fill();
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.stroke();

    if (!bladePaint || load < 0.02) return;
    ctx.save();
    const { side, over, up } = loadPath(ctx, load);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(bladePaint, -side, -over, side * 2, over + up);
    // Furrows along the blade, light on one flank and dark on the other.
    for (let n = 0; n < 6; n++) {
      const x = side * (n * 0.34 - 0.86);
      for (const [color, shift] of [["rgba(255, 255, 255, 0.34)", 0], ["rgba(26, 26, 48, 0.17)", 0.02]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.016;
        ctx.beginPath();
        ctx.moveTo(x + shift, -over);
        ctx.bezierCurveTo(x + shift + 0.02, up * 0.3, x + shift - 0.02, up * 0.6, x + shift + 0.01, up);
        ctx.stroke();
      }
    }
    ctx.restore();
    loadPath(ctx, load);
    ctx.lineWidth = line * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
    ctx.lineWidth = 0.014 + 0.012 * load;
    ctx.beginPath();
    ctx.moveTo(-side * 0.7, up * 0.12);
    ctx.quadraticCurveTo(-side * 0.76, up * 0.3, -side * 0.7, up * 0.5);
    ctx.stroke();
  }

  window.PAINT = { FINE, SPAN, KNIFE_BOX, createPaint, drawPalette, drawKnife };
})();
