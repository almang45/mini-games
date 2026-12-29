// Draws the oil paint, the palette and the palette knife for Color Fusion, all in the flat, inked
// style of the tubes and buttons. The paint itself (what lies where, how the knife moves it) lives
// in stir.js as a grid of spots. Here its outline and its flat steps of light and shade are found
// for every pixel of the screen, so the paint is as crisp as the drawings around it.
(function () {
  "use strict";
  const MIX = window.MIX;
  const STIR = window.STIR;

  const INK = "#22324b";
  const [INK_R, INK_G, INK_B] = [34, 50, 75];
  const { SIZE, SPAN, KINDS } = STIR;
  // The blade's working edge, in half palettes. One size for every amount of paint.
  const KNIFE = { width: STIR.EDGE, length: 0.56 };

  // The outline runs between these two levels of the softened paint mask.
  const OUTSIDE = 0.08;
  const INSIDE = 0.76;
  const MASK_SLOPE = 0.14; // how much the mask rises per spot at an edge
  // From these slopes on, a ridge is drawn lit, glossy or shaded.
  const LIT = 0.12;
  const GLOSS = 0.3;
  const SHADED = 0.16;
  const SEAM = 0.13;
  const SHADOW = 3; // spots; the hard shadow the paint casts on the palette

  // ---- the paint --------------------------------------------------------------------------

  // Shared by both palettes, because only one is on screen; showing the other redraws them.
  const field = () => new Float32Array(SIZE * SIZE);
  const rough = field();
  const rounder = field();
  const mask = field();
  const ridges = field();
  const halfway = field();
  const slope = field();
  const half = field();
  const tones = [field(), field(), field()];
  // What the knife has mixed: the share of each pigment but the last, softened, so that the borders
  // between colors are smooth lines at any screen resolution.
  const shares = Array.from({ length: KINDS - 1 }, field);
  const weight = field();
  const mixed = field();
  const seams = field(); // the ink line around paint the knife hasn't touched
  // One row of each, stretched over the height of a pixel row.
  const rows = Array.from({ length: 12 }, () => new Float32Array(SIZE));
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  const raw = field();
  function fill(value, box) {
    const { left, right, top, bottom } = grown(box, 2);
    for (let y = top; y <= bottom; y++) {
      for (let i = y * SIZE + left; i <= y * SIZE + right; i++) raw[i] = value(i);
    }
    return raw;
  }

  function soften(from, to, box) {
    const { left, right, top, bottom } = box;
    for (let y = top - 2; y <= bottom + 2; y++) {
      for (let x = left; x <= right; x++) {
        const i = y * SIZE + x;
        half[i] = (from[i - 2] + from[i + 2] + 2 * (from[i - 1] + from[i + 1]) + 3 * from[i]) / 9;
      }
    }
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const i = y * SIZE + x;
        to[i] = (half[i - 2 * SIZE] + half[i + 2 * SIZE] + 2 * (half[i - SIZE] + half[i + SIZE]) + 3 * half[i]) / 9;
      }
    }
  }

  const grown = (box, by) => ({
    left: Math.max(10, box.left - by), right: Math.min(SIZE - 11, box.right + by),
    top: Math.max(10, box.top - by), bottom: Math.min(SIZE - 11, box.bottom + by),
  });

  // The nearest paint to a bare spot, for pinholes and for the color right under the outline.
  function nextTo(depth, i) {
    for (let d = 1; d <= 6; d++) {
      for (const n of [i - d, i + d, i - d * SIZE, i + d * SIZE, i - d * SIZE - d, i - d * SIZE + d, i + d * SIZE - d, i + d * SIZE + d]) {
        if (depth[n] > 0) return n;
      }
    }
    return i;
  }

  // Colors of mixed paint by its rounded shares, packed as pixels.
  const { STEPS } = STIR;
  const packed = new Uint32Array(Math.pow(STEPS + 1, KINDS - 1));
  const pack = (rgb) => (255 << 24 | rgb[2] << 16 | rgb[1] << 8 | rgb[0]) >>> 0;
  function colorFor(key) {
    const parts = new Array(KINDS).fill(0);
    let left = STEPS;
    for (let k = KINDS - 2, rest = key; k >= 0; k--, rest = Math.floor(rest / (STEPS + 1))) {
      parts[k] = rest % (STEPS + 1);
      left -= parts[k];
    }
    parts[KINDS - 1] = Math.max(0, left);
    packed[key] = pack(STIR.colorOf(parts, 0) || [INK_R, INK_G, INK_B]);
    return packed[key];
  }

  function measureMixed(m, around) {
    const { depth, stirred, top: paint } = m;
    const wider = grown(around, 2);
    soften(stirred, halfway, wider);
    soften(halfway, weight, around);
    shares.forEach((share, k) => {
      soften(fill((i) => (stirred[i] ? paint[i * KINDS + k] / depth[i] : 0), wider), halfway, wider);
      soften(halfway, share, around);
    });
    // Untouched paint gets its line only where it is more than a sliver: it goes on for a few spots.
    const untouched = (i, on) => !stirred[i] && depth[i + on] > 0 && !stirred[i + on];
    const differs = (i, j) => !(stirred[i] && stirred[j]) && depth[i] > 0 && depth[j] > 0 && (untouched(i, (i - j) * 5) || untouched(j, (j - i) * 5)) &&
      Math.abs(tones[0][i] - tones[0][j]) + Math.abs(tones[1][i] - tones[1][j]) + Math.abs(tones[2][i] - tones[2][j]) > 60;
    soften(fill((i) => (differs(i, i + 1) || differs(i, i + SIZE) ? 1 : 0), grown(around, -3)), seams, grown(around, -3));
    for (let y = around.top; y <= around.bottom; y++) {
      for (let x = around.left; x <= around.right; x++) {
        const i = y * SIZE + x;
        mixed[i] = weight[i] > 0 && (stirred[i] || depth[i] <= 0) ? 1 : 0;
        if (weight[i] > 0) for (const share of shares) share[i] /= weight[i];
      }
    }
  }

  function measure(m, box) {
    const { depth, relief, top: paint } = m;
    const around = grown(box, 8);
    // Softened, cut at half and softened again: that rounds the outline and drops slivers of paint
    // too thin to have an inside.
    soften(fill((i) => (depth[i] > 0 ? 1 : 0), grown(box, 14)), rough, grown(box, 14));
    soften(rough, rounder, grown(box, 12));
    soften(rounder, rough, grown(box, 10));
    soften(fill((i) => clamp01((rough[i] - 0.5) * 4 + 0.5), around), mask, around);
    soften(relief, halfway, grown(around, 2));
    soften(halfway, ridges, around);
    const paintOf = m.history.length ? STIR.painter(m) : null;
    for (let y = around.top; y <= around.bottom; y++) {
      for (let x = around.left; x <= around.right; x++) {
        const i = y * SIZE + x;
        // Light from the top left: slopes facing it shine, slopes facing away fall into shade.
        slope[i] = mask[i] > 0 ? ridges[i + SIZE + 1] - ridges[i - SIZE - 1] : 0;
        const from = depth[i] > 0 || mask[i] < 0.2 ? i : nextTo(depth, i);
        const rgb = depth[from] > 0 ? paintOf(paint, from * KINDS, depth[from]) : null;
        tones[0][i] = rgb ? rgb[0] : INK_R;
        tones[1][i] = rgb ? rgb[1] : INK_G;
        tones[2][i] = rgb ? rgb[2] : INK_B;
      }
    }
    measureMixed(m, around);
  }

  // Draws what changed since the last time; `ctx` belongs to a square canvas of any size.
  function drawPaint(ctx, m) {
    if (!m.dirty) return;
    const box = grown(m.dirty, 0);
    m.dirty = null;
    measure(m, box);
    const width = ctx.canvas.width;
    const scale = width / SIZE; // pixels per spot
    const area = grown(box, 9 + SHADOW);
    const x0 = Math.floor(area.left * scale);
    const y0 = Math.floor(area.top * scale);
    const w = Math.min(width, Math.ceil((area.right + 1) * scale)) - x0;
    const h = Math.min(width, Math.ceil((area.bottom + 1) * scale)) - y0;
    const image = ctx.createImageData(w, h);
    const px = new Uint32Array(image.data.buffer);
    const [maskRow, shadowRow, slopeRow, redRow, greenRow, blueRow, mixedRow, seamRow, ...shareRows] = rows;
    const count = Math.max(1, m.history.length);
    const wanted = MIX.PIGMENTS.map((p) => m.recipe[p] / count);
    const final = pack(MIX.mixRecipe(m.recipe) || [INK_R, INK_G, INK_B]);
    const crisp = scale / MASK_SLOPE;
    const step = scale * 5; // softens the edge of a light or shade over about a pixel
    for (let y = 0; y < h; y++) {
      const gy = (y + y0 + 0.5) / scale - 0.5;
      const cy = Math.floor(gy);
      const fy = gy - cy;
      let any = false;
      for (let x = area.left - 1; x <= area.right + 1; x++) {
        const i = cy * SIZE + x;
        const j = i + SIZE;
        const s = i - SHADOW * SIZE - 1;
        maskRow[x] = mask[i] + (mask[j] - mask[i]) * fy;
        shadowRow[x] = s >= 0 ? mask[s] + (mask[s + SIZE] - mask[s]) * fy : 0;
        any = any || maskRow[x] > 0 || shadowRow[x] > 0;
        if (maskRow[x] === 0) continue;
        slopeRow[x] = slope[i] + (slope[j] - slope[i]) * fy;
        redRow[x] = tones[0][i] + (tones[0][j] - tones[0][i]) * fy;
        greenRow[x] = tones[1][i] + (tones[1][j] - tones[1][i]) * fy;
        blueRow[x] = tones[2][i] + (tones[2][j] - tones[2][i]) * fy;
        mixedRow[x] = mixed[i] + (mixed[j] - mixed[i]) * fy;
        seamRow[x] = seams[i] + (seams[j] - seams[i]) * fy;
        for (let k = 0; k < KINDS - 1; k++) {
          // Paint without mixed paint around it has no shares to blend with.
          const upper = weight[i] > 0 ? shares[k][i] : shares[k][j];
          const lower = weight[j] > 0 ? shares[k][j] : upper;
          shareRows[k][x] = upper + (lower - upper) * fy;
        }
      }
      if (!any) continue;
      for (let x = 0; x < w; x++) {
        const gx = (x + x0 + 0.5) / scale - 0.5;
        const c = Math.floor(gx);
        const f = gx - c;
        const m0 = maskRow[c] + (maskRow[c + 1] - maskRow[c]) * f;
        const inside = clamp01((m0 - OUTSIDE) * crisp + 0.5);
        const shadow = inside < 1 ? 0.2 * clamp01((shadowRow[c] + (shadowRow[c + 1] - shadowRow[c]) * f - OUTSIDE) * crisp + 0.5) : 0;
        if (inside === 0) {
          if (shadow > 0) px[y * w + x] = (Math.round(shadow * 255) << 24 | INK_B << 16 | INK_G << 8 | INK_R) >>> 0;
          continue;
        }
        let r = INK_R;
        let g = INK_G;
        let b = INK_B;
        let paint = clamp01((m0 - INSIDE) * crisp + 0.5);
        if (paint > 0) {
          let pr;
          let pg;
          let pb;
          if (mixedRow[c] + (mixedRow[c + 1] - mixedRow[c]) * f >= 0.5) {
            let key = 0;
            let same = true;
            for (let k = 0; k < KINDS - 1; k++) {
              const a = shareRows[k][c];
              const share = a + (shareRows[k][c + 1] - a) * f;
              key = key * (STEPS + 1) + Math.round(share * STEPS);
              if (Math.abs(share - wanted[k]) > STIR.ALIKE) same = false;
            }
            const color = same ? final : packed[key] || colorFor(key);
            pr = color & 255;
            pg = color >> 8 & 255;
            pb = color >> 16 & 255;
          } else {
            pr = redRow[c] + (redRow[c + 1] - redRow[c]) * f;
            pg = greenRow[c] + (greenRow[c + 1] - greenRow[c]) * f;
            pb = blueRow[c] + (blueRow[c + 1] - blueRow[c]) * f;
          }
          const s = slopeRow[c] + (slopeRow[c + 1] - slopeRow[c]) * f;
          if (s > 0) {
            const light = 0.3 * clamp01((s - LIT) * step + 0.5) + 0.42 * clamp01((s - GLOSS) * step + 0.5);
            pr += (255 - pr) * light;
            pg += (255 - pg) * light;
            pb += (255 - pb) * light;
          } else {
            const shade = 0.22 * clamp01((-s - SHADED) * step + 0.5);
            pr += (INK_R - pr) * shade;
            pg += (INK_G - pg) * shade;
            pb += (INK_B - pb) * shade;
          }
          const seam = clamp01((seamRow[c] + (seamRow[c + 1] - seamRow[c]) * f - SEAM) * scale * 5 + 0.5);
          paint *= 1 - seam;
          r += (pr - r) * paint;
          g += (pg - g) * paint;
          b += (pb - b) * paint;
        }
        const alpha = inside + (1 - inside) * shadow;
        px[y * w + x] = (Math.round(alpha * 255) << 24 | b << 16 | g << 8 | r) >>> 0;
      }
    }
    ctx.putImageData(image, x0, y0);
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

  // What the edge carries, place by place, in the same flat streaks, lights and shades as the paint.
  function drawLoad(ctx, m, side, over, up) {
    const paintOf = STIR.painter(m);
    const width = side * 2 / STIR.SLOTS;
    let color = null;
    const colorAt = (s) => {
      let sum = 0;
      for (let k = 0; k < KINDS; k++) sum += m.blade[s * KINDS + k];
      return sum > 0.01 ? MIX.toHex(paintOf(m.blade, s * KINDS, sum)) : null;
    };
    for (let s = 0; s < STIR.SLOTS && !color; s++) color = colorAt(s);
    for (let s = 0; s < STIR.SLOTS; s++) {
      color = colorAt(s) || color; // a bare place shows its neighbor's paint
      ctx.fillStyle = color;
      // The edge's places run against the canvas once the handle points down.
      ctx.fillRect(side - (s + 1) * width - 0.002, -over, width + 0.004, over + up);
    }
    ctx.lineCap = "round";
    [[-0.72, 0.03, "rgba(255, 255, 255, 0.72)"], [-0.3, 0.02, "rgba(255, 255, 255, 0.3)"], [0.12, 0.02, "rgba(255, 255, 255, 0.3)"],
      [-0.5, 0.02, "rgba(34, 50, 75, 0.22)"], [-0.08, 0.02, "rgba(34, 50, 75, 0.22)"], [0.36, 0.02, "rgba(34, 50, 75, 0.22)"],
      [0.88, 0.06, "rgba(34, 50, 75, 0.22)"]].forEach(([x, size, style]) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = size;
      ctx.beginPath();
      ctx.moveTo(x * side, up * 0.08);
      ctx.quadraticCurveTo(x * side - 0.008, up * 0.35, x * side, up * 0.62);
      ctx.stroke();
    });
  }

  function drawKnife(ctx, m) {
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

    const load = STIR.knifeFor(m.history.length).load * STIR.bladeCoat(m);
    if (load < 0.03) return;
    ctx.save();
    const { side, over, up } = loadPath(ctx, load);
    ctx.clip();
    drawLoad(ctx, m, side, over, up);
    ctx.restore();
    loadPath(ctx, load);
    ctx.lineWidth = line * 0.9;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }

  window.PAINT = { KNIFE_BOX, drawPaint, drawPalette, drawKnife };
})();
