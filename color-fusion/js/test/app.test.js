// Runs the real controller with the page, the drawing and the clock stubbed out.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const MIX = require("../mix.js");
const STIR = require("../stir.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

// Stands in for any object or function of the page that these tests don't look at.
function anything(own) {
  const props = Object.assign({ [Symbol.toPrimitive]: () => 0 }, own);
  return new Proxy(function () {}, {
    get: (_, key) => (key in props ? props[key] : (props[key] = anything())),
    set: (_, key, value) => { props[key] = value; return true; },
    apply: () => anything(),
  });
}

function element(data) {
  const on = {};
  return anything(Object.assign({
    on,
    dataset: {},
    children: [],
    clientWidth: 208,
    addEventListener: (type, fn) => { on[type] = fn; },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 208, bottom: 208, width: 208, height: 208 }),
  }, data));
}

function startGame() {
  const byId = {};
  const tabs = ["free", "challenge", "book"].map((mode) => element({ dataset: { mode } }));
  const made = [];
  const frames = [];
  const timers = new Map();
  const said = [];
  let now = 0;
  let timerId = 0;
  const window = {
    MIX, STIR,
    PAINT: { KNIFE_BOX: { width: 1, height: 1, x: 0, y: 0 }, drawPaint() {}, drawPalette() {}, drawKnife() {} },
    KIDS: anything({
      translator: (strings) => (key, values) => strings.en[key].replace(/\{(\w+)\}/g, (_, name) => values[name]),
      load: () => null,
      prefs: { lang: "en", sound: false },
      reducedMotion: { matches: false },
      audio: () => null,
      speak: (text) => said.push(text),
      fitSquare: () => () => {},
      onPrefs() {},
    }),
    addEventListener() {},
    devicePixelRatio: 1,
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../app.js"), "utf8"), {
    window, console,
    performance: { now: () => 1e6 },
    document: {
      hidden: false,
      body: element(),
      getElementById: (id) => (byId[id] = byId[id] || element()),
      querySelectorAll: () => tabs,
      addEventListener() {},
      createElement: () => {
        // Tubes fly to the palette in no time.
        const el = element({ animate: () => ({ addEventListener: (type, fn) => { if (type === "finish") fn(); } }) });
        made.push(el);
        return el;
      },
    },
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, at: now + ms }); return timerId; },
    clearTimeout: (id) => timers.delete(id),
  });
  return {
    byId, said, frames,
    tab: (mode) => tabs.find((el) => el.dataset.mode === mode).on.click(),
    squeeze: (pigment) => made.find((el) => el.dataset.pigment === pigment).on.click(),
    // Shows one frame; returns how many callbacks ran in it.
    frame() {
      const due = frames.splice(0);
      now += 16;
      due.forEach((fn) => fn(now));
      return due.length;
    },
    wait(ms) {
      now += ms;
      for (const [id, timer] of [...timers]) if (timer.at <= now && timers.delete(id)) timer.fn();
    },
    tap(x, y) {
      const at = { button: 0, pointerId: 1, clientX: x, clientY: y, preventDefault() {} };
      byId.palette.on.pointerdown(at);
      byId.stage.on.pointerup(Object.assign({ type: "pointerup" }, at));
    },
  };
}

{
  const game = startGame();
  game.squeeze("yellow");
  game.squeeze("blue");
  let most = 0;
  const play = (count) => { for (let n = 0; n < count; n++) most = Math.max(most, game.frame()); };
  play(60);
  for (let n = 0; n < 6; n++) { game.tap(90 + n * 5, 100); play(60); }
  game.byId.btnMix.on.click();
  play(200);
  ok("every frame runs one loop, however many strokes ended", most === 1, most);
  ok("and none once the knife rests", game.frames.length === 0, game.frames.length);
  ok("the mix was named", game.byId.mixName.textContent === "Green", game.byId.mixName.textContent);
}

{
  const game = startGame();
  game.squeeze("yellow");
  game.squeeze("blue");
  const calls = () => game.said.filter((text) => text === "Mix the paint!").length;
  const before = calls();
  game.tab("book");
  game.wait(10000);
  ok("no reminder to mix inside the color book", calls() === before, game.said);
  game.tab("free");
  game.wait(10000);
  ok("but back at the palette there is", calls() === before + 1, game.said);
}

console.log("app.test.js: " + passed + " assertions passed");
