// The paint on Color Fusion's palette, as amounts of each pigment per spot: squeezing, dragging
// it with the knife, taking it back, and deciding when a mix is done. Paint only mixes where the
// knife goes, and no pigment appears or gets lost. Framework-agnostic (no DOM); js/paint.js draws
// it. Distances are in half palettes: (0, 0) is the middle and the edges are at 1.
(function (root) {
  "use strict";
  const MIX = typeof module !== "undefined" && module.exports ? require("./mix.js") : root.MIX;

  // One short child-sized stroke.
  const STROKE = 0.8;
  // A trembling finger that means to hold still must not mix anything.
  const MIN_STEP = 0.02;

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

  // ---- the grid ---------------------------------------------------------------------------

  const KINDS = MIX.PIGMENTS.length;
  const SIZE = 300;
  const CELLS = SIZE * SIZE;
  // Half the grid in half palettes; the bit over 1 leaves room for the palette's outline.
  const SPAN = 1.04;
  const UNIT = SIZE / 2 / SPAN; // cells per half palette
  const cellAt = (v) => (v / SPAN + 1) * SIZE / 2;
  const spotAt = (c) => ((c + 0.5) / SIZE * 2 - 1) * SPAN;

  // Paint stays this far inside the palette's edge.
  const RIM = 1.06;
  const onGrid = new Uint8Array(CELLS);
  for (let y = 3; y < SIZE - 3; y++) {
    for (let x = 3; x < SIZE - 3; x++) {
      const px = spotAt(x);
      const py = spotAt(y);
      const nearHole = Math.hypot(px - HOLE.x, py - HOLE.y) < HOLE.r + 0.045;
      onGrid[y * SIZE + x] = onPalette(px * RIM, py * RIM) && !nearHole ? 1 : 0;
    }
  }

  // One squeeze, in cells of paint one unit deep.
  const SQUEEZE = 2600;
  const DOLLOP_R = 0.2;
  const TRACE = 1e-6;
  const THIN = 0.01; // the blade wipes thinner paint off the palette

  // The blade's working edge. One size for every amount of paint.
  const EDGE = 0.4;
  const HALF_EDGE = EDGE / 2;
  // Places along the edge that each carry their own paint, so a stroke leaves streaks.
  const SLOTS = 32;
  // How far the knife spreads paint. Tuned in js/test/stir.test.js with clumsy strokes: about 4
  // short ones for 2 squeezes, 5 for 6 and around 8 for 12.
  const HOLD = 0.2; // the part of all paint the blade can carry
  const TAKE = 0.5; // the part of the paint under the edge that it swaps with the blade's
  const FILM = 0.42; // how deep a layer it leaves on the bare palette
  const CREEP = 0.3; // paint moving to the next place along the edge
  const ROLL = 0.04; // paint rolling along the whole edge
  const FACE = 0.56; // how much of the blade lies flat on the paint, in half palettes
  const PRESS = 0.9; // the part of that paint it kneads each time it presses
  const ACROSS = 1; // the part of the kneaded paint that moves sideways
  const PRESS_STEP = 0.03;
  const slotNoise = Array.from({ length: SLOTS }, (_, n) =>
    0.5 + 0.3 * Math.sin(n * 1.9) + 0.2 * Math.sin(n * 0.83 + 2));

  // A mix is done when this much of the paint in sight looks like the whole recipe's color. The
  // rest may stay streaky, but the named color is clearly the one the child sees most of.
  const DONE_SHARE = 0.65;
  const LOOKS_LIKE = 0.07;
  // Or when this much would be called by its name, in whatever shades.
  const NAMED_SHARE = 0.85;

  function createMix() {
    return {
      recipe: MIX.emptyRecipe(),
      history: [],
      done: false,
      even: true, // every spot has the same color
      top: new Float32Array(CELLS * KINDS), // the paint in sight, per pigment
      under: new Float32Array(CELLS * KINDS), // paint covered by a dollop, until the knife gets there
      depth: new Float32Array(CELLS), // all paint in sight, 0 on the bare palette
      relief: new Float32Array(CELLS), // ridges, for drawing only
      stirred: new Uint8Array(CELLS),
      // Each spot keeps looking as it did when it was last touched, also when new paint elsewhere
      // changes the recipe: `era` is the number of the recipe it was colored for.
      era: new Uint16Array(CELLS),
      eras: [],
      now: 0,
      blade: new Float32Array(SLOTS * KINDS),
      dry: new Uint8Array(SLOTS),
      dollops: [], // the squeezes, each with what it covered
      traveled: 0,
      unpressed: 0,
      // What changed since it was drawn: the first and last spot of each row.
      dirty: true,
      from: new Int16Array(SIZE).fill(0),
      to: new Int16Array(SIZE).fill(SIZE - 1),
    };
  }

  const needsMixing = (m) => m.history.length > 0 && !m.done;
  const isMixed = (m) => m.history.length > 0 && m.done;
  const hasOnePigment = (m) => MIX.PIGMENTS.filter((p) => m.recipe[p] > 0).length === 1;

  function touch(m, i) {
    const y = Math.floor(i / SIZE);
    const x = i - y * SIZE;
    if (x < m.from[y]) m.from[y] = x;
    if (x > m.to[y]) m.to[y] = x;
    m.dirty = true;
  }
  function redraw(m) {
    m.from.fill(0);
    m.to.fill(SIZE - 1);
    m.dirty = true;
  }
  function drawn(m) {
    m.from.fill(SIZE);
    m.to.fill(-1);
    m.dirty = false;
  }

  // ---- colors -----------------------------------------------------------------------------

  // mixRecipe for a spot's paint, with shares rounded so that few distinct mixes exist.
  const STEPS = 12;
  const ALIKE = 0.04; // shares this close to the recipe's count as the recipe's
  const colors = new Map();
  function colorOf(amounts, at) {
    let sum = 0;
    for (let k = 0; k < KINDS; k++) sum += amounts[at + k];
    if (sum <= TRACE) return null;
    let key = 0;
    for (let k = 0; k < KINDS; k++) key = key * (STEPS + 1) + Math.round(amounts[at + k] / sum * STEPS);
    let rgb = colors.get(key);
    if (!rgb) {
      const recipe = {};
      MIX.PIGMENTS.forEach((p, k) => { recipe[p] = Math.round(amounts[at + k] / sum * STEPS); });
      rgb = MIX.mixRecipe(recipe);
      colors.set(key, rgb);
    }
    return rgb;
  }

  // The recipe changed: paint that is touched from now on is colored for the new one.
  function startEra(m) {
    const count = m.history.length;
    const shares = MIX.PIGMENTS.map((p) => m.recipe[p] / count);
    m.now = m.eras.findIndex((era) => era.shares.every((v, k) => v === shares[k]));
    if (m.now < 0) m.now = m.eras.push({ shares, rgb: MIX.mixRecipe(m.recipe) }) - 1;
  }

  // The color of paint: with the shares of the recipe it belongs to it shows exactly that recipe's
  // color, without the rounding above.
  function painter(m) {
    return (amounts, at, sum, era = m.now) => {
      const { shares, rgb } = m.eras[era];
      for (let k = 0; k < KINDS; k++) {
        if (Math.abs(amounts[at + k] / sum - shares[k]) > ALIKE) return colorOf(amounts, at);
      }
      return rgb;
    };
  }
  const colorAt = (m, i) => painter(m)(m.top, i * KINDS, m.depth[i], m.era[i]);

  const nearest = new Map();
  function nearestNamed(rgb) {
    if (!nearest.has(rgb)) nearest.set(rgb, MIX.nearestNamed(rgb));
    return nearest.get(rgb);
  }

  // Looks at all paint in sight: the share the knife has blended to about the whole recipe's color,
  // the share that goes by the same name, and whether that color leads: more of the paint looks like
  // it than like any other color with a name. A mix with a name leads with all paint that is nearest
  // to that name. A mix without one leads with all paint that a child would not call by a name.
  function survey(m) {
    if (!m.history.length) return { share: 0, shown: 0, leads: false };
    const { rgb: final } = m.eras[m.now];
    const own = nearestNamed(final);
    const named = own.distance <= MIX.MATCH_DISTANCE;
    const paint = painter(m);
    const looks = new Map();
    const areas = new Map([["final", 0]]);
    let seen = 0;
    let blended = 0;
    let called = 0;
    for (let i = 0; i < CELLS; i++) {
      if (m.depth[i] <= TRACE) continue;
      seen++;
      const rgb = paint(m.top, i * KINDS, m.depth[i], m.era[i]);
      let look = looks.get(rgb);
      if (!look) {
        const far = MIX.distance(rgb, final);
        const other = nearestNamed(rgb);
        const lead = named ? other.named.id === own.named.id : far <= other.distance || other.distance > MIX.MATCH_DISTANCE;
        look = { alike: far <= LOOKS_LIKE, name: lead ? "final" : other.named.id };
        looks.set(rgb, look);
      }
      if (look.alike && m.stirred[i]) blended++;
      if (named && look.name === "final" && m.stirred[i]) called++;
      areas.set(look.name, (areas.get(look.name) || 0) + 1);
    }
    const part = (count) => (seen ? count / seen : 0);
    return { share: part(blended), shown: part(called), leads: Math.max(...areas.values()) === areas.get("final") };
  }

  const blend = (m) => survey(m).share;
  function isBlended(m) {
    const { share, shown, leads } = survey(m);
    return leads && (share >= DONE_SHARE || shown >= NAMED_SHARE);
  }

  // Finishes the mix once the paint itself is blended enough; true only at that moment.
  function settle(m) {
    if (!needsMixing(m) || (!hasOnePigment(m) && !isBlended(m))) return false;
    m.done = true;
    return true;
  }

  // ---- squeezing --------------------------------------------------------------------------

  // The cells a new dollop covers, and what was there.
  function footprint(m, spot) {
    const cx = cellAt(spot.x);
    const cy = cellAt(spot.y);
    const reach = Math.ceil(DOLLOP_R * 1.06 * UNIT);
    const cells = [];
    for (let y = Math.max(0, Math.floor(cy) - reach); y <= Math.min(SIZE - 1, cy + reach); y++) {
      for (let x = Math.max(0, Math.floor(cx) - reach); x <= Math.min(SIZE - 1, cx + reach); x++) {
        if (onGrid[y * SIZE + x] && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= reach) cells.push(y * SIZE + x);
      }
    }
    const was = { top: new Float32Array(cells.length * KINDS), under: new Float32Array(cells.length * KINDS),
      depth: new Float32Array(cells.length), relief: new Float32Array(cells.length), stirred: new Uint8Array(cells.length), era: new Uint16Array(cells.length) };
    cells.forEach((i, n) => {
      for (let k = 0; k < KINDS; k++) {
        was.top[n * KINDS + k] = m.top[i * KINDS + k];
        was.under[n * KINDS + k] = m.under[i * KINDS + k];
      }
      was.depth[n] = m.depth[i];
      was.relief[n] = m.relief[i];
      was.stirred[n] = m.stirred[i];
      was.era[n] = m.era[i];
    });
    return { cells, was };
  }

  function putBack(m, dollop, n) {
    const { cells, was } = dollop;
    const i = cells[n];
    for (let k = 0; k < KINDS; k++) {
      m.top[i * KINDS + k] = was.top[n * KINDS + k];
      m.under[i * KINDS + k] = was.under[n * KINDS + k];
    }
    m.depth[i] = was.depth[n];
    m.relief[i] = was.relief[n];
    m.stirred[i] = was.stirred[n];
    m.era[i] = was.era[n];
    touch(m, i);
  }

  // A coil of thick paint out of the nozzle, ending in a little peak. It covers what lies there.
  function stamp(m, dollop) {
    const { cells, was, kind, turn, x: sx, y: sy } = dollop;
    const r = DOLLOP_R * (0.35 + 0.65 * dollop.grown);
    const deep = new Float32Array(cells.length);
    dollop.covers = deep;
    let sum = 0;
    cells.forEach((i, n) => {
      putBack(m, dollop, n);
      const dx = spotAt(i % SIZE) - sx;
      const dy = spotAt(Math.floor(i / SIZE)) - sy;
      const angle = Math.atan2(dy, dx);
      const far = Math.hypot(dx, dy) / (r * (1 + 0.03 * Math.sin(angle * 3 + turn) + 0.015 * Math.sin(angle * 5 + turn * 2)));
      if (far >= 1) return;
      const dome = Math.pow(1 - far * far, 0.55);
      const coil = Math.cos(2 * Math.PI * (far * 1.9 - (angle + turn) / (2 * Math.PI)));
      deep[n] = 0.3 + dome;
      sum += deep[n];
      m.relief[i] = 0.5 + dome + 0.3 * coil * Math.min(1, far * 3) * Math.min(1, (1 - far) * 5);
    });
    cells.forEach((i, n) => {
      if (!deep[n]) return;
      for (let k = 0; k < KINDS; k++) {
        m.under[i * KINDS + k] += was.top[n * KINDS + k];
        m.top[i * KINDS + k] = 0;
      }
      m.depth[i] = deep[n] / sum * SQUEEZE;
      m.top[i * KINDS + kind] = m.depth[i];
      m.stirred[i] = 0;
      m.era[i] = m.now;
    });
  }

  // Squeezes one unit of paint onto the palette; false when it is full.
  function squeeze(m, pigment, spot) {
    if (m.history.length >= MIX.MAX_DROPS) return false;
    grow(m, 1);
    const dollop = Object.assign(footprint(m, spot), {
      x: spot.x, y: spot.y, kind: MIX.PIGMENTS.indexOf(pigment), turn: m.history.length * 1.7, grown: 0,
      wasDone: m.done, wasEven: m.even,
    });
    m.dollops.push(dollop);
    m.recipe[pigment]++;
    m.history.push(pigment);
    startEra(m);
    m.done = hasOnePigment(m);
    m.even = m.done;
    stamp(m, dollop);
    return true;
  }

  // Lets the newest dollop come out of its tube by `step`; true while it still grows.
  function grow(m, step) {
    const dollop = m.dollops[m.dollops.length - 1];
    if (!dollop || dollop.grown >= 1) return false;
    dollop.grown = Math.min(1, dollop.grown + step);
    stamp(m, dollop);
    return dollop.grown < 1;
  }

  // ---- the knife --------------------------------------------------------------------------

  // The handle's angle, from straight down (0) towards the right (90), and how far it may turn.
  const KNIFE_ANGLE = 45;
  const KNIFE_TURN = 38;

  // Turns the handle in line with the stroke, so the edge pushes or pulls the paint broadside.
  function turnKnife(angle, dx, dy) {
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return angle;
    const along = (dx + dy) / dist;
    // Straight across, both ways of holding it are as good: keep the hand where it is.
    let wanted = angle;
    if (Math.abs(along) >= 0.3) wanted = Math.atan2(dx * along, dy * along) * 180 / Math.PI;
    wanted = Math.max(KNIFE_ANGLE - KNIFE_TURN, Math.min(KNIFE_ANGLE + KNIFE_TURN, wanted));
    return angle + (wanted - angle) * (1 - Math.exp(-dist / 0.14));
  }

  // Calls visit(cell, -1 to 1 along the edge) for each cell the edge sweeps between two spots, in
  // cells. `axis` points from the edge to the handle.
  function sweep(x0, y0, x1, y1, axis, visit) {
    const half = HALF_EDGE * UNIT;
    const mx = x1 - x0;
    const my = y1 - y0;
    const travel = mx * axis.x + my * axis.y;
    const side = -mx * axis.y + my * axis.x;
    const way = travel < 0 ? -1 : 1;
    const far = Math.abs(travel);
    const reachX = half * Math.abs(axis.y) + 1;
    const reachY = half * Math.abs(axis.x) + 1;
    const left = Math.max(0, Math.floor(Math.min(x0, x1) - reachX));
    const right = Math.min(SIZE - 1, Math.ceil(Math.max(x0, x1) + reachX));
    const top = Math.max(0, Math.floor(Math.min(y0, y1) - reachY));
    const bottom = Math.min(SIZE - 1, Math.ceil(Math.max(y0, y1) + reachY));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const px = x + 0.5 - x0;
        const py = y + 0.5 - y0;
        const v = (px * axis.x + py * axis.y) * way;
        if (v <= 0 || v > far || !onGrid[y * SIZE + x]) continue;
        const u = -px * axis.y + py * axis.x - side * v / far;
        if (Math.abs(u) <= half) visit(y * SIZE + x, u / half);
      }
    }
  }

  const slotAt = (u) => Math.min(SLOTS - 1, Math.floor((u + 1) / 2 * SLOTS));
  const swept = [];
  const sweptAt = [];
  const picked = new Float32Array(SLOTS * KINDS);
  const found = new Uint16Array(SLOTS);
  const layer = new Float32Array(SLOTS);

  // Drags the edge from one spot to the next. The blade swaps part of what lies there with what it
  // carries, and its flat side kneads the paint under it. Returns the distance that met paint.
  function smear(m, x0, y0, x1, y1, axis) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    if (dist < 0.0005 || !m.history.length) return 0;
    grow(m, 1);
    const steps = Math.ceil(dist * UNIT / 1.5);
    let met = 0;
    for (let n = 0; n < steps; n++) {
      const at = (f) => [cellAt(x0 + (x1 - x0) * f), cellAt(y0 + (y1 - y0) * f)];
      if (knead(m, at(n / steps), at((n + 1) / steps), axis)) met++;
      m.traveled += dist / steps;
      m.unpressed += dist / steps;
      if (m.unpressed >= PRESS_STEP) {
        m.unpressed = 0;
        press(m, ...at((n + 1) / steps), axis);
      }
    }
    return dist * met / steps;
  }

  function knead(m, from, to, axis) {
    swept.length = 0;
    sweptAt.length = 0;
    picked.fill(0);
    found.fill(0);
    let met = false;
    sweep(from[0], from[1], to[0], to[1], axis, (i, u) => {
      const s = slotAt(u);
      swept.push(i);
      sweptAt.push(u);
      found[s]++;
      if (m.depth[i] <= 0) return;
      met = true;
      for (let k = 0; k < KINDS; k++) {
        const n = i * KINDS + k;
        const all = m.top[n] + m.under[n];
        picked[s * KINDS + k] += all * TAKE;
        m.top[n] = all * (1 - TAKE);
        m.under[n] = 0;
      }
    });
    const hold = HOLD * SQUEEZE * m.history.length / SLOTS;
    for (let s = 0; s < SLOTS; s++) {
      layer[s] = 0;
      if (!found[s]) continue;
      let scraped = 0;
      let all = 0;
      for (let k = 0; k < KINDS; k++) {
        scraped += picked[s * KINDS + k];
        picked[s * KINDS + k] += m.blade[s * KINDS + k];
        all += picked[s * KINDS + k];
      }
      const least = FILM * found[s] * (0.7 + 0.6 * slotNoise[s]);
      let left = Math.min(all, scraped > 0 ? Math.min(scraped, all - Math.min(hold, 0.9 * all)) : least);
      // Too little for a layer stays on the blade, so a stroke ends in streaks, not in dust.
      if (scraped === 0 && (left < 0.6 * least || m.dry[s])) left = 0;
      // An empty place stays dry until it meets paint again.
      m.dry[s] = scraped > 0 ? 0 : Number(left === 0);
      layer[s] = left / found[s];
      for (let k = 0; k < KINDS; k++) {
        const share = all > 0 ? picked[s * KINDS + k] / all : 0;
        picked[s * KINDS + k] = share;
        m.blade[s * KINDS + k] = share * (all - left);
      }
    }
    if (swept.length) lay(m);
    creep(m.blade);
    return met;
  }

  // Some places keep most of their own paint: those are the streaks.
  const across = slotNoise.map((_, s) => ACROSS * (Math.sin(s * 1.25 + 0.6) + 0.6 * Math.sin(s * 0.55) > 0.35 ? 0.4 : 1));
  const pressure = slotNoise.map((noise) => Math.min(1, PRESS * (0.4 + 1.2 * noise)));
  const pressed = [];
  const pressedSlot = [];
  const given = new Float32Array(SLOTS);
  // The flat of the blade presses on the paint under it: each place along the blade kneads its own
  // stripe, and part of that moves across to the others.
  function press(m, x, y, axis) {
    const half = HALF_EDGE * UNIT;
    const deep = FACE * UNIT;
    pressed.length = 0;
    pressedSlot.length = 0;
    picked.fill(0);
    given.fill(0);
    const xs = [-half, half].flatMap((u) => [x - axis.y * u, x - axis.y * u + axis.x * deep]);
    const ys = [-half, half].flatMap((u) => [y + axis.x * u, y + axis.x * u + axis.y * deep]);
    const left = Math.max(0, Math.floor(Math.min(...xs)));
    const right = Math.min(SIZE - 1, Math.ceil(Math.max(...xs)));
    const top = Math.max(0, Math.floor(Math.min(...ys)));
    const bottom = Math.min(SIZE - 1, Math.ceil(Math.max(...ys)));
    for (let cy = top; cy <= bottom; cy++) {
      for (let cx = left; cx <= right; cx++) {
        const i = cy * SIZE + cx;
        if (m.depth[i] <= 0) continue;
        const px = cx + 0.5 - x;
        const py = cy + 0.5 - y;
        const v = px * axis.x + py * axis.y;
        const u = (-px * axis.y + py * axis.x) / half;
        // The blade narrows towards the handle.
        if (v < 0 || v > deep || Math.abs(u) > 1 - 0.5 * (v / deep) * (v / deep)) continue;
        const s = slotAt(u);
        pressed.push(i);
        pressedSlot.push(s);
        const take = pressure[s];
        for (let k = 0; k < KINDS; k++) {
          const n = i * KINDS + k;
          m.top[n] += m.under[n];
          m.under[n] = 0;
          picked[s * KINDS + k] += m.top[n] * take;
          given[s] += m.top[n] * take;
        }
      }
    }
    const pool = new Float32Array(KINDS);
    let sum = 0;
    for (let s = 0; s < SLOTS; s++) {
      sum += given[s] * across[s];
      for (let k = 0; k < KINDS; k++) pool[k] += picked[s * KINDS + k] * across[s];
    }
    if (!sum) return;
    for (let s = 0; s < SLOTS; s++) {
      if (!given[s]) continue;
      for (let k = 0; k < KINDS; k++) {
        picked[s * KINDS + k] = picked[s * KINDS + k] / given[s] * (1 - across[s]) + pool[k] / sum * across[s];
      }
    }
    for (let n = 0; n < pressed.length; n++) {
      const i = pressed[n];
      const s = pressedSlot[n];
      const take = pressure[s];
      let all = 0;
      for (let k = 0; k < KINDS; k++) all += m.top[i * KINDS + k];
      for (let k = 0; k < KINDS; k++) m.top[i * KINDS + k] += (picked[s * KINDS + k] * all - m.top[i * KINDS + k]) * take;
      m.depth[i] = all;
      m.stirred[i] = 1;
      m.era[i] = m.now;
      touch(m, i);
    }
  }

  function lay(m) {
    for (let n = 0; n < swept.length; n++) {
      const i = swept[n];
      const u = sweptAt[n];
      const s = slotAt(u);
      let deep = 0;
      for (let k = 0; k < KINDS; k++) {
        m.top[i * KINDS + k] += picked[s * KINDS + k] * layer[s];
        deep += m.top[i * KINDS + k];
      }
      if (m.depth[i] > 0 || deep > 0) touch(m, i);
      if (deep < THIN) {
        for (let k = 0; k < KINDS; k++) {
          m.blade[s * KINDS + k] += m.top[i * KINDS + k];
          m.top[i * KINDS + k] = 0;
        }
        deep = 0;
      }
      m.depth[i] = deep;
      m.stirred[i] = deep > 0 ? 1 : 0;
      m.era[i] = m.now;
      m.relief[i] = deep > 0 ? 0.8 + 0.22 * Math.sin(u * 9 + 1 + m.traveled * 0.9) + 0.25 * Math.exp(-Math.pow((Math.abs(u) - 0.86) / 0.1, 2)) : 0;
    }
  }

  // Paint creeps sideways along the edge, faster in some places, which leaves uneven streaks.
  function creep(blade) {
    const mean = new Float32Array(KINDS);
    for (let n = 0; n < blade.length; n++) mean[n % KINDS] += blade[n] / SLOTS;
    for (let s = 0; s < SLOTS; s++) {
      for (let k = 0; k < KINDS; k++) blade[s * KINDS + k] += (mean[k] - blade[s * KINDS + k]) * ROLL;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let s = pass; s < SLOTS - 1; s += 2) {
        const flow = CREEP * (0.4 + slotNoise[s]);
        for (let k = 0; k < KINDS; k++) {
          const here = s * KINDS + k;
          const moved = (blade[here] - blade[here + KINDS]) * Math.min(0.5, flow);
          blade[here] -= moved;
          blade[here + KINDS] += moved;
        }
      }
    }
  }

  // How full the blade looks, 0 to 1.
  function bladeCoat(m) {
    let sum = 0;
    for (let n = 0; n < m.blade.length; n++) sum += m.blade[n];
    return m.history.length ? Math.min(1, sum / (0.3 * HOLD * SQUEEZE * m.history.length)) : 0;
  }

  // ---- taking a squeeze back --------------------------------------------------------------

  // Takes the last squeeze off. Where the knife never touched it, it comes off and uncovers what
  // lay below. What the knife spread leaves the stirred paint, which keeps its marbling.
  function undo(m) {
    grow(m, 1);
    const pigment = m.history.pop();
    if (!pigment) return null;
    const last = m.dollops.pop();
    m.recipe[pigment]--;
    if (!m.history.length) {
      Object.assign(m, createMix());
      redraw(m);
      return pigment;
    }
    startEra(m);
    let taken = 0;
    last.cells.forEach((i, n) => {
      if (!last.covers[n] || m.stirred[i] || m.depth[i] <= 0) return;
      taken += m.depth[i];
      putBack(m, last, n);
    });
    const spread = SQUEEZE - taken;
    const touched = spread > SQUEEZE * 0.001;
    if (touched) drain(m, last.kind, spread);
    const alone = hasOnePigment(m);
    m.even = alone || m.even || (!touched && last.wasEven);
    // Else the paint may show another color than the one that would be named.
    m.done = alone || (!touched && last.wasDone) || isBlended(m);
    redraw(m);
    return pigment;
  }

  function drain(m, kind, amount) {
    const mixed = [];
    let pool = 0;
    let before = 0;
    for (let i = 0; i < CELLS; i++) {
      if (!m.stirred[i]) continue;
      mixed.push(i);
      before += m.depth[i];
      pool += m.top[i * KINDS + kind];
    }
    before /= Math.max(1, mixed.length);
    for (let s = 0; s < SLOTS; s++) pool += m.blade[s * KINDS + kind];
    const keep = Math.max(0, 1 - amount / pool);
    for (let s = 0; s < SLOTS; s++) m.blade[s * KINDS + kind] *= keep;
    const loose = new Float32Array(KINDS);
    let left = 0;
    let area = 0;
    let changed = 0;
    for (const i of mixed) {
      const was = colorOf(m.top, i * KINDS);
      if (m.top[i * KINDS + kind] > 0) m.era[i] = m.now;
      m.depth[i] -= m.top[i * KINDS + kind] * (1 - keep);
      m.top[i * KINDS + kind] *= keep;
      if (m.depth[i] < 0.1) scrapeOff(m, i, loose);
      if (m.depth[i] > 0) { area++; left += m.depth[i]; }
      if (colorOf(m.top, i * KINDS) !== was) changed++;
    }
    // Less paint covers less of the palette: the patch shrinks from its edges until it is as deep
    // as before, and always when nothing else would show that paint is gone.
    let target = area * Math.min(1, left / Math.max(1, area) / Math.min(before, 0.9));
    if (changed < SQUEEZE * 0.05) target = Math.min(target, area * m.history.length / (m.history.length + 1));
    erode(m, mixed, area, target, loose);
    spreadOut(m, mixed, loose);
  }

  function scrapeOff(m, i, into) {
    for (let k = 0; k < KINDS; k++) {
      into[k] += m.top[i * KINDS + k];
      m.top[i * KINDS + k] = 0;
    }
    m.depth[i] = 0;
    m.relief[i] = 0;
    m.stirred[i] = 0;
  }

  // Moves the paint at the rim of the stirred patch inwards, one ring at a time.
  function erode(m, mixed, area, target, loose) {
    const around = [-1, 1, -SIZE, SIZE];
    while (area > target) {
      const rim = mixed.filter((i) => m.stirred[i] && around.some((d) => m.depth[i + d] <= 0));
      if (!rim.length) return;
      const onRim = new Set(rim);
      for (const i of rim) {
        if (area <= target) return;
        const inner = around.find((d) => m.stirred[i + d] && !onRim.has(i + d));
        if (inner === undefined) {
          scrapeOff(m, i, loose);
        } else {
          const to = i + inner;
          m.depth[to] += m.depth[i];
          for (let k = 0; k < KINDS; k++) m.top[to * KINDS + k] += m.top[i * KINDS + k];
          scrapeOff(m, i, new Float32Array(KINDS));
        }
        area--;
      }
    }
  }

  // Shares loose paint out over the stirred paint, or puts it on the blade if none is left.
  function spreadOut(m, mixed, loose) {
    const cells = mixed.filter((i) => m.stirred[i]);
    const to = cells.length ? m.top : m.blade;
    const places = cells.length ? cells : Array.from({ length: SLOTS }, (_, n) => n);
    for (const i of places) {
      for (let k = 0; k < KINDS; k++) {
        to[i * KINDS + k] += loose[k] / places.length;
        if (cells.length) m.depth[i] += loose[k] / places.length;
      }
    }
  }

  // ---- strokes the game makes -------------------------------------------------------------

  // Gives every spot the whole recipe's color. Only the mix button ends in this.
  function evenOut(m) {
    if (!m.history.length) return;
    grow(m, 1);
    const count = m.history.length;
    let seen = 0;
    let onBlade = 0;
    for (let i = 0; i < CELLS; i++) seen += m.depth[i];
    for (let n = 0; n < m.blade.length; n++) onBlade += m.blade[n];
    const deeper = seen > 0 ? (count * SQUEEZE - onBlade) / seen : 0;
    m.under.fill(0);
    for (let i = 0; i < CELLS; i++) {
      if (m.depth[i] <= 0) continue;
      m.depth[i] *= deeper;
      m.stirred[i] = 1;
      m.era[i] = m.now;
      MIX.PIGMENTS.forEach((p, k) => { m.top[i * KINDS + k] = m.depth[i] * m.recipe[p] / count; });
    }
    for (let n = 0; n < m.blade.length; n++) m.blade[n] = onBlade / SLOTS * m.recipe[MIX.PIGMENTS[n % KINDS]] / count;
    m.done = true;
    m.even = true;
    redraw(m);
  }

  // The two blade-sized places that need each other's paint most: the one furthest from the
  // recipe's shares, and the one that has most of what it lacks.
  const BLOCKS = 15;
  const BLOCK = SIZE / BLOCKS;
  function opposites(m) {
    const count = m.history.length;
    const off = Array.from({ length: BLOCKS * BLOCKS }, () => new Float32Array(KINDS));
    for (let i = 0; i < CELLS; i++) {
      if (m.depth[i] <= 0) continue;
      const block = off[Math.floor(i / SIZE / BLOCK) * BLOCKS + Math.floor(i % SIZE / BLOCK)];
      let all = 0;
      for (let k = 0; k < KINDS; k++) {
        const here = m.top[i * KINDS + k] + m.under[i * KINDS + k];
        block[k] += here;
        all += here;
      }
      MIX.PIGMENTS.forEach((p, k) => { block[k] -= all * m.recipe[p] / count; });
    }
    const places = [];
    for (let y = 1; y < BLOCKS - 1; y++) {
      for (let x = 1; x < BLOCKS - 1; x++) {
        const sum = new Float32Array(KINDS);
        for (let n = 0; n < 9; n++) {
          const block = off[(y + Math.floor(n / 3) - 1) * BLOCKS + x + n % 3 - 1];
          for (let k = 0; k < KINDS; k++) sum[k] += block[k];
        }
        places.push({ x: spotAt((x + 0.5) * BLOCK), y: spotAt((y + 0.5) * BLOCK), off: sum });
      }
    }
    const times = (a, b) => a.off.reduce((sum, v, k) => sum + v * b.off[k], 0);
    const one = places.reduce((best, at) => (times(at, at) > times(best, best) ? at : best));
    const other = places.reduce((best, at) => (times(at, one) < times(best, one) ? at : best));
    return [one, other];
  }

  // Less than this much paint too much or too little, and there is nothing left to blend.
  const LEVEL = 0.002 * SQUEEZE;

  // A tap's stroke, as points: from the tapped spot over the two places that need each other's
  // paint most. So taps always get a mix done, also when they all land on the same spot.
  function tapStroke(m, tap) {
    const pull = Math.min(1, PAINT_AREA / Math.max(0.01, Math.hypot(tap.x, tap.y)));
    const from = { x: tap.x * pull, y: tap.y * pull };
    const far = (at) => Math.hypot(at.x - from.x, at.y - from.y);
    const pair = opposites(m);
    if (pair[0].off.every((v) => Math.abs(v) < LEVEL)) {
      // Nothing left to blend: a short stroke around the tapped spot.
      const inside = Math.min(1, (PAINT_AREA - 0.16) / Math.max(0.01, Math.hypot(tap.x, tap.y)));
      const [x, y] = [tap.x * inside, tap.y * inside];
      return [{ x: x - 0.15, y: y + 0.05 }, { x: x + 0.15, y: y - 0.05 }];
    }
    const [near, last] = pair.sort((a, b) => far(a) - far(b)).map(({ x, y }) => ({ x, y }));
    return [from, near, last];
  }

  // The mix button's strokes, as points: back and forth over all paint, lengthwise and across.
  function wholeStroke(m) {
    let left = SIZE;
    let right = 0;
    let top = SIZE;
    let bottom = 0;
    for (let i = 0; i < CELLS; i++) {
      if (m.depth[i] <= 0) continue;
      left = Math.min(left, i % SIZE);
      right = Math.max(right, i % SIZE);
      top = Math.min(top, Math.floor(i / SIZE));
      bottom = Math.max(bottom, Math.floor(i / SIZE));
    }
    const points = [];
    const rows = (a0, a1, b0, b1, put) => {
      const count = Math.max(2, Math.ceil((b1 - b0) / (EDGE * 0.8)) + 1);
      for (let n = 0; n < count; n++) {
        const b = b0 + (b1 - b0) * n / (count - 1);
        points.push(put(n % 2 ? a1 : a0, b), put(n % 2 ? a0 : a1, b));
      }
    };
    const inset = 0.1;
    const [x0, x1, y0, y1] = [spotAt(left), spotAt(right), spotAt(top) + inset, spotAt(bottom) - inset];
    rows(x0, x1, y0, y1, (a, b) => ({ x: a, y: b }));
    rows(y1, y0, x0 + inset, x1 - inset, (a, b) => ({ x: b, y: a }));
    return points;
  }

  const api = {
    STROKE, MIN_STEP, HOLE, PAINT_AREA, SIZE, SPAN, KINDS, EDGE, SLOTS, SQUEEZE, KNIFE_ANGLE,
    createMix, needsMixing, isMixed, squeeze, grow, smear, settle, blend, undo, evenOut, touch, redraw, drawn, painter, colorAt, colorOf, STEPS, ALIKE, bladeCoat,
    tapStroke, wholeStroke, turnKnife, knifeFor, edgeAt, onPalette, spotFor,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.STIR = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
