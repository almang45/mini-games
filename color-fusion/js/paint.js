// Draws the wet paint in the bowl and the palette knife for Color Fusion. The paint is a small
// grid of cells, each holding its own bit of every pigment. The blade picks paint up from the
// cells it crosses and lays it down further on, which is what makes the streaks. The rules
// (when a mix is done, how big the knife is) live in stir.js; colors come from mix.js.
(function () {
  "use strict";
  const MIX = window.MIX;
  const STIR = window.STIR;

  // The browser scales this fixed grid up to the bowl, so the work per frame is the same on
  // every screen, whatever its size or pixel density.
  const GRID = 160;
  const HALF = GRID / 2;
  const CELLS = GRID * GRID;
  const KINDS = MIX.PIGMENTS.length;
  const INK = "#22324b";

  // Slots along the blade edge. Each carries its own paint, so a stroke leaves separate streaks.
  const SLOTS = 72;
  const LAY_DOWN = 0.75;
  const slotNoise = Array.from({ length: SLOTS }, (_, s) =>
    0.5 + 0.28 * Math.sin(s * 0.95) + 0.22 * Math.sin(s * 0.41 + 2));

  const SETTLE_S = 0.55;
  const PLOP_S = 0.22;
  const RELAX_S = 0.22;

  const inBowl = new Uint8Array(CELLS);
  for (let i = 0; i < CELLS; i++) {
    const x = (i % GRID) + 0.5 - HALF;
    const y = Math.floor(i / GRID) + 0.5 - HALF;
    // The margin keeps the neighbors read by the lighting inside the grid.
    inBowl[i] = Math.hypot(x, y) < HALF - 2 ? 1 : 0;
  }

  const smoothstep = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  const easeOut = (t) => 1 - (1 - t) * (1 - t);

  // mixRecipe for a cell's shares of each pigment, rounded so that few distinct mixes exist.
  const SHARE_STEPS = 24;
  const mixCache = new Map();
  function cellColor(parts, at) {
    let total = 0;
    for (let k = 0; k < KINDS; k++) total += parts[at + k];
    if (total < 0.01) return null;
    let key = 0;
    for (let k = 0; k < KINDS; k++) key = key * (SHARE_STEPS + 1) + Math.round(parts[at + k] / total * SHARE_STEPS);
    let rgb = mixCache.get(key);
    if (!rgb) {
      const recipe = {};
      MIX.PIGMENTS.forEach((p, k) => { recipe[p] = Math.round(parts[at + k] / total * SHARE_STEPS); });
      rgb = MIX.mixRecipe(recipe);
      mixCache.set(key, rgb);
    }
    return rgb;
  }

  const image = new ImageData(GRID, GRID);
  const height = new Float32Array(CELLS);
  // What each cell shows: red, green and blue weighted by how much paint covers it, then that cover.
  const shown = new Float32Array(CELLS * 4);

  // A cell averaged with its neighbors, so blob edges and furrows don't show the grid.
  const soften = (a, i, step, row) => a[i] * 0.4 + (a[i - step] + a[i + step] + a[i - row] + a[i + row]) * 0.15;

  // ---- the paint of one bowl -----------------------------------------------------------

  function createPaint() {
    const parts = new Float32Array(CELLS * KINDS);
    const amount = new Float32Array(CELLS);
    const rgb = new Float32Array(CELLS * 3);
    const ridge = new Float32Array(CELLS);
    const pool = new Float32Array(CELLS); // the puddle the finished mix settles into
    const blade = new Float32Array(SLOTS * KINDS);
    let snapshots = [];
    let plops = [];
    let share = new Float32Array(KINDS);
    let final = null;
    let drops = 0;
    let coat = 0; // how much of its load the blade has picked up, 0 to 1
    let mixed = true;
    let settling = 0; // seconds left
    let settleFrom = 0;
    let pull = 0; // how far every cell is shown on its way to the final color
    let dirty = true;

    function recolor(i) {
      const color = cellColor(parts, i * KINDS);
      let total = 0;
      for (let k = 0; k < KINDS; k++) total += parts[i * KINDS + k];
      amount[i] = total;
      if (color) { rgb[i * 3] = color[0]; rgb[i * 3 + 1] = color[1]; rgb[i * 3 + 2] = color[2]; }
    }

    function recolorAll() {
      for (let i = 0; i < CELLS; i++) if (inBowl[i]) recolor(i);
      dirty = true;
    }

    function setRecipe(recipe) {
      drops = MIX.dropCount(recipe);
      final = MIX.mixRecipe(recipe);
      share = Float32Array.from(MIX.PIGMENTS, (p) => (drops ? recipe[p] / drops : 0));
      const radius = STIR.paintRadius(drops) * HALF;
      for (let i = 0; i < CELLS; i++) {
        const x = (i % GRID) + 0.5 - HALF;
        const y = Math.floor(i / GRID) + 0.5 - HALF;
        const angle = Math.atan2(y, x);
        const edge = radius * (1 + 0.025 * Math.sin(angle * 3 + 1) + 0.015 * Math.sin(angle * 5));
        pool[i] = drops && inBowl[i] ? 1 - smoothstep(edge - 3, edge + 3, Math.hypot(x, y)) : 0;
      }
      dirty = true;
    }

    // Makes the finished color the real content of every cell.
    function bake(toPool) {
      for (let i = 0; i < CELLS; i++) {
        if (toPool) amount[i] = pool[i];
        for (let k = 0; k < KINDS; k++) parts[i * KINDS + k] = share[k] * amount[i];
        for (let k = 0; k < 3; k++) rgb[i * 3 + k] = final ? final[k] : 0;
      }
      for (let s = 0; s < SLOTS; s++) {
        let held = 0;
        for (let k = 0; k < KINDS; k++) held += blade[s * KINDS + k];
        for (let k = 0; k < KINDS; k++) blade[s * KINDS + k] = share[k] * held;
      }
      dirty = true;
    }

    function endSettling() {
      plops.forEach((p) => stampPlop(p, 1));
      plops = [];
      if (settling > 0) {
        settling = 0;
        pull = 1;
        bake(true);
      }
    }

    // A blob covers what lies under it instead of blending with it.
    function stampPlop(plop, grown) {
      const reach = plop.r * grown * 1.1;
      for (let y = Math.max(1, Math.floor(plop.y - reach)); y <= Math.min(GRID - 2, plop.y + reach); y++) {
        for (let x = Math.max(1, Math.floor(plop.x - reach)); x <= Math.min(GRID - 2, plop.x + reach); x++) {
          const i = y * GRID + x;
          if (!inBowl[i]) continue;
          const angle = Math.atan2(y - plop.y, x - plop.x);
          const r = plop.r * grown * (1 + 0.06 * Math.sin(angle * 3 + plop.x) + 0.04 * Math.sin(angle * 5 + plop.y));
          const d = Math.hypot(x - plop.x, y - plop.y) / r;
          if (d >= 1) continue;
          for (let k = 0; k < KINDS; k++) parts[i * KINDS + k] = k === plop.kind ? 1 : 0;
          ridge[i] = 1.5 * Math.sqrt(1 - d * d);
          recolor(i);
        }
      }
      dirty = true;
    }

    // Drops land around the middle, each on its own side of the last one.
    function drop(pigment, recipe) {
      endSettling();
      if (mixed && drops) bake(false);
      snapshots.push({ parts: parts.slice(), ridge: ridge.slice(), stirred: false });
      setRecipe(recipe);
      const n = drops - 1;
      const away = n === 0 ? 0 : STIR.paintRadius(drops) * 0.62;
      const angle = n * 2.4 + 0.5;
      plops.push({
        kind: MIX.PIGMENTS.indexOf(pigment),
        x: HALF + Math.cos(angle) * away * HALF,
        y: HALF + Math.sin(angle) * away * HALF,
        r: Math.max(0.27, 0.46 - 0.028 * n) * HALF,
        t: 0,
      });
      mixed = false;
      pull = 0;
    }

    function takeBack(pigment, recipe) {
      endSettling();
      const before = snapshots.pop();
      setRecipe(recipe);
      if (!before) return;
      if (!before.stirred) {
        parts.set(before.parts);
        ridge.set(before.ridge);
      } else {
        const kind = MIX.PIGMENTS.indexOf(pigment);
        const keep = recipe[pigment] / (recipe[pigment] + 1);
        for (let i = 0; i < CELLS; i++) {
          const at = i * KINDS;
          const extra = parts[at + kind] - Math.max(before.parts[at + kind], parts[at + kind] * keep);
          if (extra <= 0) continue;
          parts[at + kind] -= extra;
          // What was under the blob shows again where the blob's paint goes away.
          for (let k = 0; k < KINDS; k++) if (k !== kind) parts[at + k] += before.parts[at + k] * extra;
        }
        for (let s = 0; s < SLOTS; s++) blade[s * KINDS + kind] *= keep;
        if (snapshots.length) snapshots[snapshots.length - 1].stirred = true;
      }
      recolorAll();
    }

    // The mix is finished: everything flows into one even puddle of exactly the mixed color.
    function settle(recipe) {
      if (settling > 0) endSettling();
      setRecipe(recipe);
      snapshots = [];
      settleFrom = mixed ? 0 : pull;
      mixed = true;
      settling = SETTLE_S;
      if (!drops) clear();
    }

    function clear() {
      [parts, amount, ridge, blade, pool].forEach((a) => a.fill(0));
      snapshots = [];
      plops = [];
      final = null;
      drops = 0;
      coat = 0;
      mixed = true;
      settling = 0;
      pull = 0;
      dirty = true;
    }

    // Drags the blade edge from one point to the next, in bowl radii.
    function smear(x0, y0, x1, y1, knife, progress) {
      const dist = Math.hypot(x1 - x0, y1 - y0) * HALF;
      if (dist < 0.05 || !drops) return;
      const dx = (x1 - x0) * HALF / dist;
      const dy = (y1 - y0) * HALF / dist;
      const halfEdge = knife.length * 0.47 * HALF;
      const steps = Math.ceil(dist / 0.8);
      const toMix = mixed ? 0 : 0.04 + 0.16 * progress;
      for (let step = 1; step <= steps; step++) {
        const cx = HALF + x0 * HALF + dx * dist * step / steps;
        const cy = HALF + y0 * HALF + dy * dist * step / steps;
        for (let s = 0; s < SLOTS; s++) {
          const across = s / (SLOTS - 1) * 2 - 1;
          const back = across * across * 4; // the rounded blade trails at its ends
          const x = Math.floor(cx - dy * across * halfEdge - dx * back);
          const y = Math.floor(cy + dx * across * halfEdge - dy * back);
          if (x < 1 || y < 1 || x >= GRID - 1 || y >= GRID - 1) continue;
          const i = y * GRID + x;
          if (!inBowl[i]) continue;
          const at = i * KINDS;
          const slot = s * KINDS;
          let held = 0;
          let here = 0;
          for (let k = 0; k < KINDS; k++) { held += blade[slot + k]; here += parts[at + k]; }
          if (here < 0.02 && held < 0.02) continue;
          // A clean blade loads up fast; a loaded one swaps paint slowly, so streaks run long.
          const pick = held < 0.4 && here > held ? 0.5 : 0.03 + 0.07 * slotNoise[s];
          const lay = LAY_DOWN * Math.min(1, held * 1.6);
          let after = 0;
          for (let k = 0; k < KINDS; k++) {
            const was = parts[at + k];
            const on = blade[slot + k];
            blade[slot + k] = on + (was - on) * pick;
            let now = was + (on - was) * lay;
            now += (share[k] * (here + (held - here) * lay) - now) * toMix;
            parts[at + k] = now;
            after += now;
          }
          if (after > 0.08) {
            const lip = Math.abs(across) > 0.86 ? 0.9 : 0;
            ridge[i] += ((slotNoise[s] * 0.75 + lip) * knife.ridge - ridge[i]) * 0.6;
          }
          recolor(i);
        }
      }
      coat = Math.min(1, coat + dist / HALF / 0.8);
      for (const snap of snapshots) snap.stirred = true;
      dirty = true;
    }

    // Moves the paint's own animations on; returns whether anything still moves. `wet` keeps
    // the ridges up while the knife is working.
    function tick(dt, progress, wet) {
      let busy = false;
      if (plops.length) {
        plops = plops.filter((plop) => {
          plop.t = Math.min(1, plop.t + dt / PLOP_S);
          stampPlop(plop, easeOut(plop.t));
          return plop.t < 1;
        });
        busy = plops.length > 0;
      }
      if (settling > 0) {
        settling = Math.max(0, settling - dt);
        pull = settleFrom + (1 - settleFrom) * easeOut(1 - settling / SETTLE_S);
        if (settling === 0) bake(true);
        dirty = true;
        busy = busy || settling > 0;
      } else if (!mixed) {
        const next = 0.6 * progress * progress;
        if (next !== pull) { pull = next; dirty = true; }
      }
      if (mixed && !wet && settling === 0) {
        let top = 0;
        const keep = Math.exp(-dt / RELAX_S);
        for (let i = 0; i < CELLS; i++) if (ridge[i] > top) top = ridge[i];
        if (top > 0) {
          // Wet paint levels out: the furrows sink and the smears flow back into the puddle.
          if (top * keep < 0.02) {
            ridge.fill(0);
            bake(true);
          } else {
            for (let i = 0; i < CELLS; i++) {
              ridge[i] *= keep;
              amount[i] += (pool[i] - amount[i]) * (1 - keep);
            }
            busy = true;
          }
          dirty = true;
        }
      }
      return busy;
    }

    function draw(ctx) {
      if (!dirty) return;
      dirty = false;
      const settled = mixed && settling === 0;
      for (let i = 0; i < CELLS; i++) {
        // While stirring, paint only changes color; it flows out into the puddle once it's done.
        const goal = settled ? amount[i] : (settling > 0 ? pool[i] : amount[i]) * pull;
        const own = settled ? 0 : amount[i] * (1 - pull);
        const cover = own + goal;
        for (let k = 0; k < 3; k++) shown[i * 4 + k] = rgb[i * 3 + k] * own + (final ? final[k] : 0) * goal;
        shown[i * 4 + 3] = cover;
        height[i] = Math.min(1, cover) + ridge[i] * Math.min(1, cover * 2);
      }
      const px = image.data;
      for (let i = 0; i < CELLS; i++) {
        const at = i * 4;
        const cover = inBowl[i] ? soften(shown, at + 3, 4, GRID * 4) : 0;
        const alpha = smoothstep(0.12, 0.5, cover);
        px[at + 3] = alpha * 255;
        if (alpha === 0) continue;
        // Light from the top left: a slope facing it is brighter, one facing away is darker.
        const slope = soften(height, i + GRID + 1, 1, GRID) - soften(height, i - GRID - 1, 1, GRID);
        const light = Math.max(-0.42, Math.min(0.5, slope * 0.62));
        const rim = 0.72 + 0.28 * alpha;
        for (let k = 0; k < 3; k++) {
          const base = soften(shown, at + k, 4, GRID * 4) / cover;
          px[at + k] = (light >= 0 ? base + (255 - base) * light : base * (1 + light)) * rim;
        }
      }
      ctx.putImageData(image, 0, 0);
    }

    // The colors along the blade, from tip to neck, for drawing the knife.
    function bladeColors(count) {
      const colors = [];
      for (let n = 0; n < count; n++) {
        const slot = Math.floor((n + 0.5) / count * SLOTS) * KINDS;
        const own = cellColor(blade, slot);
        if (mixed && final) {
          const from = own && settling > 0 ? own : final;
          colors.push(from.map((v, k) => Math.round(v + (final[k] - v) * (settling > 0 ? pull : 1))));
        } else if (own) {
          colors.push(own.map((v, k) => Math.round(v + ((final ? final[k] : v) - v) * pull)));
        }
      }
      return colors;
    }

    return {
      drop, takeBack, settle, clear, smear, tick, draw, bladeColors, endSettling,
      redraw: () => { dirty = true; },
      coat: () => coat,
    };
  }

  // ---- the palette knife ------------------------------------------------------------------

  // The knife's canvas in bowl radii. The blade's middle sits at (0, 0) and is what the finger
  // holds; the handle points down until the page rotates the canvas.
  const KNIFE_BOX = { width: 1.1, height: 2.5, x: 0.55, y: 0.66 };

  function bladePath(ctx, w, l) {
    const top = -l / 2;
    ctx.beginPath();
    ctx.moveTo(0, top);
    ctx.bezierCurveTo(w * 0.42, top, w * 0.55, -l * 0.1, w * 0.5, l * 0.18);
    ctx.bezierCurveTo(w * 0.46, l * 0.38, w * 0.2, l * 0.44, w * 0.1, l / 2);
    ctx.lineTo(-w * 0.1, l / 2);
    ctx.bezierCurveTo(-w * 0.2, l * 0.44, -w * 0.46, l * 0.38, -w * 0.5, l * 0.18);
    ctx.bezierCurveTo(-w * 0.55, -l * 0.1, -w * 0.42, top, 0, top);
    ctx.closePath();
  }

  // A thick dollop hugging the working edge: it creeps up the blade and bulges over it.
  function loadPath(ctx, w, l, load) {
    const top = -l / 2;
    const bulge = 0.02 + 0.05 * load;
    const end = top + l * (0.28 + 0.52 * load);
    const bumps = 3 + Math.round(load);
    const side = (t) => w * 0.5 * Math.sqrt(Math.sin(Math.PI * Math.min(0.5, 0.06 + t * 0.62))) + bulge;
    ctx.beginPath();
    ctx.moveTo(0, top - bulge);
    for (const dir of [1, -1]) {
      // Down the right side, across the lower lip, then up the left side.
      for (let n = 0; n < bumps; n++) {
        const t0 = dir === 1 ? n / bumps : 1 - n / bumps;
        const t1 = dir === 1 ? (n + 1) / bumps : 1 - (n + 1) / bumps;
        const y0 = top + (end - top) * t0;
        const y1 = top + (end - top) * t1;
        const x1 = t1 <= 0 ? 0 : dir * side(t1);
        const swell = dir * (side((t0 + t1) / 2) + bulge * ((n + (dir === 1 ? 0 : 1)) % 2 ? 1.7 : 0.7));
        ctx.quadraticCurveTo(swell, (y0 + y1) / 2, x1, t1 <= 0 ? top - bulge : y1);
      }
      if (dir === 1) ctx.bezierCurveTo(w * 0.25, end + l * 0.1, -w * 0.1, end - l * 0.06, -side(1), end);
    }
    ctx.closePath();
  }

  function drawKnife(ctx, unit, knife, colors, coat) {
    const canvas = ctx.canvas;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(unit, 0, 0, unit, KNIFE_BOX.x * unit, KNIFE_BOX.y * unit);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    const { width: w, length: l } = knife;
    const line = 0.032;
    const heel = l / 2;
    const thick = 0.075 + w * 0.17;
    const handleTop = heel + 0.24;
    const handleEnd = handleTop + 0.72 + w * 0.3;

    ctx.save();
    ctx.translate(0.035, 0.05);
    ctx.fillStyle = "rgba(34, 50, 75, 0.22)";
    bladePath(ctx, w, l);
    ctx.fill();
    ctx.restore();

    // Bent neck, drawn as ink with steel on top.
    for (const [color, size] of [[INK, thick * 0.62 + line], [ "#9fb0c0", Math.max(0.03, thick * 0.62 - line)]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(0, heel - 0.04);
      ctx.bezierCurveTo(0, heel + 0.1, 0.05, heel + 0.08, 0.04, handleTop + 0.03);
      ctx.stroke();
    }

    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#cf9257";
    ctx.beginPath();
    ctx.moveTo(0.04 - thick * 0.62, handleTop);
    ctx.lineTo(0.04 + thick * 0.62, handleTop);
    ctx.bezierCurveTo(0.04 + thick * 1.25, handleTop + 0.3, 0.04 + thick * 1.1, handleEnd - 0.1, 0.04 + thick * 0.8, handleEnd - 0.04);
    ctx.quadraticCurveTo(0.04, handleEnd + 0.05, 0.04 - thick * 0.8, handleEnd - 0.04);
    ctx.bezierCurveTo(0.04 - thick * 1.1, handleEnd - 0.1, 0.04 - thick * 1.25, handleTop + 0.3, 0.04 - thick * 0.62, handleTop);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 240, 214, 0.75)";
    ctx.lineWidth = thick * 0.22;
    ctx.beginPath();
    ctx.moveTo(0.04 - thick * 0.45, handleTop + 0.18);
    ctx.lineTo(0.04 - thick * 0.5, handleEnd - 0.2);
    ctx.stroke();
    ctx.fillStyle = "#f2c94c";
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.beginPath();
    ctx.rect(0.04 - thick * 0.72, handleTop - 0.03, thick * 1.44, 0.1);
    ctx.fill();
    ctx.stroke();

    bladePath(ctx, w, l);
    const steel = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    steel.addColorStop(0, "#f4f8fb");
    steel.addColorStop(0.5, "#cfdae3");
    steel.addColorStop(0.52, "#b4c3d0");
    steel.addColorStop(1, "#dde6ed");
    ctx.fillStyle = steel;
    ctx.fill();
    ctx.lineWidth = line;
    ctx.strokeStyle = INK;
    ctx.stroke();

    const load = knife.load * coat;
    if (load < 0.03 || !colors.length) return;
    ctx.save();
    loadPath(ctx, w, l, load);
    ctx.fillStyle = MIX.toHex(colors[0]);
    ctx.fill();
    ctx.clip();
    const top = -l / 2 - 0.1;
    const band = (l + 0.2) / colors.length;
    colors.forEach((rgb, n) => {
      const y = top + band * n;
      ctx.fillStyle = MIX.toHex(rgb);
      ctx.beginPath();
      ctx.moveTo(-w, y + 0.06);
      ctx.bezierCurveTo(-w * 0.3, y - 0.05, w * 0.2, y + 0.1, w, y - 0.04);
      ctx.lineTo(w, top + l + 0.4);
      ctx.lineTo(-w, top + l + 0.4);
      ctx.fill();
      // Fine furrows, so the paint looks thick even once it is all one color.
      ctx.strokeStyle = n % 2 ? "rgba(255, 255, 255, 0.28)" : "rgba(34, 50, 75, 0.16)";
      ctx.lineWidth = 0.012;
      ctx.beginPath();
      ctx.moveTo(-w, y + 0.06);
      ctx.bezierCurveTo(-w * 0.3, y - 0.05, w * 0.2, y + 0.1, w, y - 0.04);
      ctx.stroke();
    });
    ctx.restore();
    loadPath(ctx, w, l, load);
    ctx.lineWidth = line * 0.8;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.7)";
    ctx.lineWidth = 0.02 + 0.02 * load;
    ctx.beginPath();
    ctx.moveTo(-w * 0.26, -l * 0.32);
    ctx.quadraticCurveTo(-w * 0.36, -l * 0.22, -w * 0.36, -l * 0.12);
    ctx.stroke();
  }

  window.PAINT = { GRID, KNIFE_BOX, createPaint, drawKnife };
})();
