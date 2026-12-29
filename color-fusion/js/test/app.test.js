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
    setAttribute(name, value) { this[name] = value; },
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 208, bottom: 208, width: 208, height: 208 }),
  }, data));
}

function startGame({ slowTubes = false, stir = STIR } = {}) {
  const byId = {};
  const tabs = ["free", "challenge", "book"].map((mode) => element({ dataset: { mode } }));
  const made = [];
  const frames = [];
  const timers = new Map();
  const said = [];
  const inWindow = {};
  const inDocument = {};
  let landing = null; // with `slowTubes`: what the tubes in the air do when they land
  let now = 0;
  let timerId = 0;
  let touches = 0;
  const window = {
    MIX,
    STIR: stir,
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
    addEventListener: (type, fn) => { inWindow[type] = fn; },
    devicePixelRatio: 1,
  };
  const document = {
    hidden: false,
    body: element(),
    getElementById: (id) => (byId[id] = byId[id] || element()),
    querySelectorAll: () => tabs,
    addEventListener: (type, fn) => { inDocument[type] = fn; },
    createElement: () => {
      // Tubes fly to the palette in no time, or wait for land().
      const arrive = (fn) => { if (slowTubes) landing = fn; else fn(); };
      const el = element({ animate: () => ({ addEventListener: (type, fn) => { if (type === "finish") arrive(fn); } }) });
      made.push(el);
      return el;
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../app.js"), "utf8"), {
    window, console, document,
    performance: { now: () => 1e6 },
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    setTimeout: (fn, ms) => { timers.set(++timerId, { fn, at: now + ms }); return timerId; },
    clearTimeout: (id) => timers.delete(id),
  });
  return {
    byId, said, frames,
    tab: (mode) => tabs.find((el) => el.dataset.mode === mode).on.click(),
    squeeze: (pigment) => made.find((el) => el.dataset.pigment === pigment).on.click(),
    land: () => landing(),
    resize: () => inWindow.resize(),
    hide(hidden) {
      document.hidden = hidden;
      inDocument.visibilitychange();
    },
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
      const at = { button: 0, pointerId: ++touches, clientX: x, clientY: y, preventDefault() {} };
      byId.palette.on.pointerdown(at);
      byId.stage.on.pointerup(Object.assign({ type: "pointerup" }, at));
    },
  };
}

const frames = (game, count) => { for (let n = 0; n < count; n++) game.frame(); };
const times = (game, text) => game.said.filter((line) => line.includes(text)).length;
const label = (game) => game.byId.mixName.textContent;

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

{
  const game = startGame();
  game.squeeze("yellow");
  game.squeeze("blue");
  frames(game, 60);
  for (let n = 0; n < 8 && game.byId.mixName.textContent !== "Green"; n++) { game.tap(100, 100); frames(game, 60); }
  ok("taps alone stir the paint until it has a name", label(game) === "Green", label(game));
  ok("and leave streaks for the mix button", game.byId.btnMix["aria-disabled"] === "false");
}

for (const pause of [100, 150, 250, 350]) {
  for (const [count, most] of [[2, 6], [12, 16]]) {
    const game = startGame();
    for (let n = 0; n < count; n++) game.squeeze(["yellow", "blue", "red", "white"][n % (count === 2 ? 2 : 4)]);
    frames(game, 60);
    let taps = 0;
    while (label(game) === "Mix the paint!" && taps < 40) {
      game.tap(100, 100);
      taps++;
      frames(game, Math.round(pause / 16));
    }
    ok(count + " squeezes: a tap every " + pause + " ms gets the mix done", taps <= most, taps);
  }
}

{
  // Something goes wrong while a stroke ends: the error shows, and the knife still works after it.
  let broken = false;
  const settle = (m) => {
    if (broken) throw new Error("broken");
    return STIR.settle(m);
  };
  const game = startGame({ stir: Object.assign({}, STIR, { settle }) });
  game.squeeze("yellow");
  game.squeeze("blue");
  frames(game, 60);
  broken = true;
  assert.throws(() => game.tap(100, 100), /broken/);
  broken = false;
  for (let n = 0; n < 8 && label(game) !== "Green"; n++) { game.tap(100, 100); frames(game, 60); }
  ok("an error doesn't leave the knife stuck", label(game) === "Green", label(game));
}

// ---- the mix button, interrupted -------------------------------------------------------------------

function mixingGreen() {
  const game = startGame();
  game.squeeze("yellow");
  game.squeeze("blue");
  frames(game, 60);
  game.byId.btnMix.on.click();
  frames(game, 25);
  ok("the mix button is still at work", label(game) === "Mix the paint!", label(game));
  return game;
}

for (const [how, leave, back] of [
  ["another tab", (game) => game.tab("challenge"), (game) => game.tab("free")],
  ["the color book", (game) => game.tab("book"), (game) => game.tab("free")],
  ["a hidden page", (game) => game.hide(true), (game) => game.hide(false)],
]) {
  const game = mixingGreen();
  leave(game);
  frames(game, 200);
  ok(how + ": the color isn't named while the child is away", times(game, "Green") === 0, game.said);
  back(game);
  frames(game, 200);
  ok(how + ": but it is once back", label(game) === "Green" && times(game, "Green") === 1, game.said);
  ok(how + ": with nothing left to mix", game.byId.btnMix["aria-disabled"] === "true");
  leave(game);
  back(game);
  ok(how + ": and only once", times(game, "Green") === 1, game.said);
}

{
  const game = mixingGreen();
  game.resize();
  frames(game, 200);
  ok("a resize finishes the mix", label(game) === "Green" && times(game, "Green") === 1, game.said);
}

{
  const game = mixingGreen();
  game.byId.btnUndo.on.click();
  frames(game, 200);
  ok("Ups cancels the mix button", label(game) === "Yellow" && times(game, "Green") === 0, game.said);
}

{
  const game = mixingGreen();
  game.byId.btnEmpty.on.click();
  frames(game, 200);
  ok("so does emptying the palette", label(game) === "Squeeze out some paint!" && times(game, "Green") === 0, game.said);
}

{
  const game = mixingGreen();
  game.squeeze("red");
  frames(game, 200);
  ok("a new squeeze: the old mix is named, the new paint waits", times(game, "Green") === 1 && label(game) === "Mix the paint!", game.said);
}

for (const [how, between, named] of [
  ["starts once it lands", () => {}, true],
  ["is cancelled by emptying the palette", (game) => game.byId.btnEmpty.on.click(), false],
]) {
  const game = startGame({ slowTubes: true });
  game.squeeze("yellow");
  game.land();
  game.squeeze("blue");
  game.byId.btnMix.on.click();
  between(game);
  game.land();
  frames(game, 260);
  ok("the mix button with a tube on its way " + how, (times(game, "Green") === 1) === named, game.said);
}

{
  const game = startGame({ slowTubes: true });
  for (const pigment of ["yellow", "red"]) { game.squeeze(pigment); game.land(); }
  game.squeeze("blue");
  game.byId.btnMix.on.click();
  game.byId.btnUndo.on.click();
  game.land();
  frames(game, 260);
  ok("the mix button with a tube on its way is cancelled by Ups", label(game) === "Mix the paint!", game.said);
}

console.log("app.test.js: " + passed + " assertions passed");
