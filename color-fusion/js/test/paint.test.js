// Draws paint onto a stand-in canvas and looks at the pixels.
const assert = require("assert");
const MIX = require("../mix.js");
const STIR = require("../stir.js");
global.window = { MIX, STIR };
require("../paint.js");
const { drawPaint } = global.window.PAINT;

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

const { SIZE, KINDS } = STIR;
const WIDTH = 2 * SIZE;
const INK = [34, 50, 75];

function draw(m) {
  let data;
  drawPaint({
    canvas: { width: WIDTH, height: WIDTH },
    createImageData: (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }),
    putImageData: (image) => { data = image.data; },
  }, m);
  return data;
}

// Counts opaque ink and paint in a part of the picture, given in spots.
function look(data, left, right) {
  let ink = 0;
  let paint = 0;
  for (let y = 0; y < WIDTH; y++) {
    for (let x = left * 2; x < right * 2; x++) {
      const at = (y * WIDTH + x) * 4;
      if (data[at + 3] < 250) continue;
      if (INK.every((v, k) => Math.abs(data[at + k] - v) < 8)) ink++;
      else paint++;
    }
  }
  return { ink, paint };
}

// Yellow dollop on the left; on the right a strip of stirred yellow, `thick` spots high.
function withStrip(thick) {
  const m = STIR.createMix();
  STIR.squeeze(m, "yellow", { x: -0.4, y: 0 });
  STIR.grow(m, 1);
  for (let y = 150; y < 150 + thick; y++) {
    for (let x = 200; x < 240; x++) {
      const i = y * SIZE + x;
      m.top[i * KINDS + MIX.PIGMENTS.indexOf("yellow")] = 0.4;
      m.depth[i] = 0.4;
      m.stirred[i] = 1;
    }
  }
  return m;
}

const dollop = look(draw(withStrip(0)), 0, 180);
ok("a dollop is paint with an outline", dollop.ink > 500 && dollop.paint > 5000, dollop);
for (const thick of [2, 4, 6, 8]) {
  const m = withStrip(thick);
  const data = draw(m);
  const strip = look(data, 190, 250);
  ok(thick + " spots of paint, thinner than its outline, are no blot of ink", strip.ink === 0, strip);
  ok("and stay on the palette", m.depth[151 * SIZE + 220] > 0);
  assert.deepStrictEqual(look(data, 0, 180), dollop);
}
const wide = look(draw(withStrip(24)), 190, 250);
ok("a wide strip shows, with more paint than ink", wide.paint > wide.ink && wide.ink > 100, wide);

console.log("paint.test.js: " + passed + " assertions passed");
