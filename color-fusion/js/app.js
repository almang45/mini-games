// Color Fusion controller: wires the colors (js/mix.js), the paint on the palette (js/stir.js) and
// the drawn paint, palette and knife (js/paint.js) to the paint tubes, the three modes and saved
// progress in index.html. Speech, sound effects, the header
// toggles and confetti come from shared/kids/kids.js.
(function () {
  "use strict";
  const MIX = window.MIX;
  const STIR = window.STIR;
  const PAINT = window.PAINT;
  const KIDS = window.KIDS;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "color-fusion.v1";
  const REACH_MS = 300;
  const SQUEEZE_MS = 480;
  const SQUEEZE_S = 0.45;
  const LOOK_EVERY = 0.1; // half palettes
  const DRAG_START_PX = 10;
  const FLASH_MS = 1400;
  const NUDGE_AFTER_MS = 5000;
  const TAP_STROKE_S = 0.4;
  // Where the resting knife's edge lies, in half palettes: just outside the paint area.
  const KNIFE_REST = { x: 0.56, y: 0.56 };
  // Sharp on every phone, while the paint's canvas stays affordable on a large tablet.
  const MAX_PIXEL_RATIO = 3;
  const MAX_PAINT_PX = 1100;

  const STRINGS = {
    id: {
      modes: "Mode permainan",
      modeFree: "Bebas",
      modeChallenge: "Tantangan",
      modeBook: "Buku Warna",
      squeeze: "Pencet tube catnya, yuk!",
      stir: "Ayo aduk catnya!",
      mix: "Aduk",
      almost: "Hampir {name}",
      mystery: "Warna ajaib!",
      full: "Paletnya sudah penuh!",
      undo: "Ups",
      undoLabel: "Ambil cat terakhir",
      empty: "Kosongkan",
      hint: "Petunjuk",
      next: "Lanjut",
      makeThis: "Buat warna ini",
      letsMake: "Ayo buat warna {name}!",
      great: "Hebat! {name}!",
      newColor: "Warna baru! {name}",
      allDone: "Semua tantangan selesai!",
      level: "Tantangan {n}",
      levelLocked: "Tantangan {n}, belum terbuka",
      squeezes: "{n} kali pencet cat di palet",
      bookCount: "{n} dari {total} warna ditemukan",
      notFound: "Belum ditemukan",
      reset: "Mulai dari awal",
      resetConfirm: "Hapus semua warna yang ditemukan dan progres tantangan?",
      and: " dan ",
    },
    en: {
      modes: "Game mode",
      modeFree: "Free play",
      modeChallenge: "Challenges",
      modeBook: "Color book",
      squeeze: "Squeeze out some paint!",
      stir: "Mix the paint!",
      mix: "Mix",
      almost: "Almost {name}",
      mystery: "A magic color!",
      full: "The palette is full!",
      undo: "Oops",
      undoLabel: "Take back the last paint",
      empty: "Clear",
      hint: "Hint",
      next: "Next",
      makeThis: "Make this color",
      letsMake: "Can you make {name}?",
      great: "You did it! {name}!",
      newColor: "New color! {name}",
      allDone: "Every challenge done!",
      level: "Challenge {n}",
      levelLocked: "Challenge {n}, still locked",
      squeezes: "{n} squeezes of paint on the palette",
      bookCount: "{n} of {total} colors found",
      notFound: "Not found yet",
      reset: "Start over",
      resetConfirm: "Clear every color found and all challenge progress?",
      and: " and ",
    },
  };
  const t = KIDS.translator(STRINGS);

  // ---- saved progress ----------------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY);
    if (!data) return { discovered: [], cleared: [] };
    // Saves from before the shared Kids preferences carried their own language and sound.
    if (!KIDS.hasSavedPrefs && (data.lang === "id" || data.lang === "en")) {
      KIDS.setPrefs({ lang: data.lang, sound: data.sound !== false });
    }
    const levelTargets = new Set(MIX.LEVELS.map((l) => l.target.id));
    return {
      discovered: Array.isArray(data.discovered) ? data.discovered.filter((id) => MIX.NAMED_BY_ID[id]) : [],
      cleared: Array.isArray(data.cleared) ? data.cleared.filter((id) => levelTargets.has(id)) : [],
    };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- state ----------------------------------------------------------------------

  // Free play and challenges each keep their own palette, so peeking at the other tab
  // doesn't throw away a mix, finished or not.
  const palettes = { free: STIR.createMix(), challenge: STIR.createMix() };
  let mode = "free";
  let levelIndex = firstOpenLevel();
  let matched = false;
  let hintShown = false;
  let onTheWay = 0; // tubes tapped but not squeezed yet
  let mixNext = null; // the palette whose mix button was pressed with a tube on its way
  const unnamed = new WeakSet(); // palettes the mix button finished while the child was elsewhere
  let suppressClickUntil = 0;

  const paletteEl = $("palette");
  const boardEl = $("board");
  const paintEl = $("paint");
  const stageEl = $("stage");
  const mixNameEl = $("mixName");
  const squeezesEl = $("squeezes");
  const shelfEl = $("shelf");
  const btnMix = $("btnMix");
  const btnUndo = $("btnUndo");
  const btnEmpty = $("btnEmpty");
  const btnHint = $("btnHint");
  const btnNext = $("btnNext");
  const tubeButtons = {};

  const palette = () => palettes[mode];
  const level = () => MIX.LEVELS[levelIndex];
  const isCleared = (i) => save.cleared.includes(MIX.LEVELS[i].target.id);
  const isUnlocked = (i) => i === 0 || isCleared(i) || isCleared(i - 1);
  const hex = (rgb) => MIX.toHex(rgb);
  const colorName = (named) => named.name[KIDS.prefs.lang];

  function firstOpenLevel() {
    const i = MIX.LEVELS.findIndex((l) => !save.cleared.includes(l.target.id));
    return i === -1 ? 0 : i;
  }

  // ---- effects ------------------------------------------------------------------------

  // The five labels differ in pattern as well as in color.
  const LABEL_MARKS = {
    red: "M13 44 L30 27 M17 57 L44 30 M31 60 L46 45",
    yellow: "M20 34 h.1 M30 34 h.1 M40 34 h.1 M25 43 h.1 M35 43 h.1 M20 52 h.1 M30 52 h.1 M40 52 h.1",
    blue: "M13 34 H47 M13 43 H47 M14 52 H46",
    white: "M30 34 a9 9 0 1 0 .1 0 Z",
    black: "M21 30 V58 M30 30 V58 M39 30 V58",
  };

  // An oil paint tube standing on its open nozzle: flat folded end on top, creases running into
  // the round body, a colored label, shoulders, a threaded neck and a bit of paint coming out.
  function makeTube(pigment) {
    const color = hex(MIX.PIGMENT_RGB[pigment]);
    const pale = pigment === "yellow" || pigment === "white";
    const svg = KIDS.svgEl("svg", { viewBox: "0 0 60 92", class: "tube-art", "aria-hidden": "true" });
    const ink = { stroke: "#22324b", "stroke-width": 2.4, "stroke-linejoin": "round" };
    const line = { fill: "none", "stroke-linecap": "round" };
    KIDS.svgEl("ellipse", { cx: 30, cy: 86.5, rx: 6, ry: 4, fill: color, ...ink, "stroke-width": 1.8 }, svg);
    KIDS.svgEl("rect", { x: 24, y: 73, width: 12, height: 11, rx: 1.5, fill: "#b9c6d1", ...ink }, svg);
    KIDS.svgEl("path", { d: "M25 77.2 H35 M25 80.6 H35", stroke: "#6d7f92", "stroke-width": 1.4 }, svg);
    const body = KIDS.svgEl("g", { class: "tube-body" }, svg);
    KIDS.svgEl("path", { d: "M3 10 C7 22 10 34 10.5 60 Q11 68 23 74 H37 Q49 68 49.5 60 C50 34 53 22 57 10 Z", fill: "#e4ebf1", ...ink }, body);
    KIDS.svgEl("path", { d: "M14 13 L19 23 M46 13 L41 23 M30 13 V19", stroke: "#9fb0bf", "stroke-width": 1.8, ...line }, body);
    KIDS.svgEl("path", { d: "M8.6 27 C10 36 10.4 46 10.5 61 H49.5 C49.6 46 50 36 51.4 27 Z", fill: color, ...ink, "stroke-width": 1.8 }, body);
    KIDS.svgEl("path", {
      d: LABEL_MARKS[pigment], ...line, "stroke-width": pigment === "yellow" ? 5 : 3,
      stroke: pale ? "rgba(34, 50, 75, .32)" : "rgba(255, 255, 255, .38)",
    }, body);
    KIDS.svgEl("path", { d: "M14.5 31 C15.4 41 15.6 50 15.8 62", ...line, stroke: "rgba(255, 255, 255, .72)", "stroke-width": 3 }, body);
    KIDS.svgEl("path", { d: "M2 2 H58 L57 11 H3 Z", fill: "#cdd8e1", ...ink }, body);
    KIDS.svgEl("path", { d: "M7 6.5 H53", stroke: "#8a9bab", "stroke-width": 1.8, "stroke-dasharray": "2.5 2.5" }, body);
    return svg;
  }

  // A loose tube held by its nozzle: placed, its nozzle points at (x, y).
  function pickUpTube(pigment) {
    const tube = document.createElement("div");
    tube.className = "tube-held";
    tube.append(makeTube(pigment));
    document.body.append(tube);
    return tube;
  }

  function placeTube(tube, x, y) {
    tube.style.left = x + "px";
    tube.style.top = y + "px";
  }

  // The tube gives a little while the paint comes out, and is then gone.
  function squeezeAndPutAway(tube) {
    tube.classList.add("is-squeezing");
    setTimeout(() => tube.remove(), SQUEEZE_MS);
  }

  // Brings the tube to its spot on the palette, then squeezes.
  function bringTube(pigment, fromEl, spot, done) {
    if (KIDS.reducedMotion.matches) { done(); return; }
    const from = fromEl.getBoundingClientRect();
    const to = toPage(spot);
    const tube = pickUpTube(pigment);
    placeTube(tube, to.x, to.y);
    if (typeof tube.animate !== "function") { squeezeAndPutAway(tube); done(); return; }
    const dx = from.left + from.width / 2 - to.x;
    const dy = from.bottom - to.y;
    const anim = tube.animate([
      { transform: "translate(" + dx + "px, " + dy + "px)" },
      { transform: "translate(" + dx * 0.4 + "px, " + (dy * 0.4 - 36) + "px)", offset: 0.6 },
      { transform: "translate(0, 0)" },
    ], { duration: REACH_MS, easing: "ease-out" });
    let arrived = false;
    const arrive = () => {
      if (arrived) return;
      arrived = true;
      squeezeAndPutAway(tube);
      done();
    };
    anim.addEventListener("finish", arrive);
    anim.addEventListener("cancel", arrive);
  }

  // KIDS.flashClass waits for an animation to end, which never happens under reduced motion;
  // there the class shows a still ring instead, so it is timed here.
  const flashTimers = {};
  function flashPalette(cls) {
    clearTimeout(flashTimers[cls]);
    paletteEl.classList.remove(cls);
    void paletteEl.offsetWidth; // restart the animation if it's still running
    paletteEl.classList.add(cls);
    flashTimers[cls] = setTimeout(() => paletteEl.classList.remove(cls), FLASH_MS);
  }

  const burstFromPalette = (colors, count) => KIDS.burst(KIDS.centerOf(paletteEl), colors, count);

  // ---- mixing ---------------------------------------------------------------------------

  function room() {
    return MIX.MAX_DROPS - palette().history.length - onTheWay;
  }

  function paletteFull() {
    KIDS.sfx.boop();
    flashPalette("is-full");
    KIDS.toast(t("full"));
    KIDS.speak(t("full"), 0);
  }

  function squeezeFrom(pigment, tubeEl) {
    if (room() <= 0) { paletteFull(); return; }
    const target = palette();
    const spot = STIR.spotFor(target.history.length + onTheWay);
    onTheWay++;
    bringTube(pigment, tubeEl, spot, () => {
      onTheWay--;
      // The kid may have switched tabs, cleared the palette or started a level meanwhile; this
      // paint belongs to the palette it was meant for.
      if (target === palette()) addPaint(pigment, spot);
      if (onTheWay > 0 || !mixNext) return;
      const next = mixNext;
      mixNext = null;
      if (next === palette()) mixAll();
      else finishMix(next);
    });
  }

  function addPaint(pigment, spot) {
    const p = palette();
    const wasLoose = STIR.needsMixing(p);
    endGlide(); // the mix button's mix is finished and named without the new paint
    if (!STIR.squeeze(p, pigment, spot)) { paletteFull(); return; }
    squelch();
    if (STIR.isMixed(p)) { mixDone(); return; }
    renderPalette();
    wake();
    if (!wasLoose) KIDS.speak(t("stir"));
  }

  function undoPaint() {
    const p = palette();
    if (!p.history.length) return;
    const wasLoose = STIR.needsMixing(p);
    mixNext = null;
    if (glide) glide.toTheEnd = false; // taken back, not finished
    endGlide();
    STIR.undo(p);
    if (!STIR.needsMixing(p)) { mixDone(); return; }
    renderPalette();
    wake();
    if (!wasLoose) KIDS.speak(t("stir"));
  }

  function clearPalette() {
    palettes[mode] = STIR.createMix();
    putKnifeDown();
    KIDS.stopSpeech();
    renderPalette();
    if (mode === "challenge" && !matched) nudgeHint();
  }

  function describe(p) {
    if (STIR.needsMixing(p)) return { text: t("stir"), quiet: false, named: null };
    const rgb = MIX.mixRecipe(p.recipe);
    if (!rgb) return { text: t("squeeze"), quiet: true, named: null };
    const found = MIX.nearestNamed(rgb);
    if (found.distance <= MIX.MATCH_DISTANCE) return { text: colorName(found.named), quiet: false, named: found.named };
    if (found.distance <= MIX.NEAR_DISTANCE) return { text: t("almost", { name: colorName(found.named) }), quiet: false, named: null };
    return { text: t("mystery"), quiet: false, named: null };
  }

  // Most of the paint is blended (or none is left, after the last undo): name the color and judge
  // it. The paint stays as streaky as the child left it.
  function mixDone() {
    const rgb = MIX.mixRecipe(palette().recipe);
    const info = renderPalette();
    wake();
    if (!rgb) { KIDS.stopSpeech(); return; }

    if (mode === "challenge" && !matched && MIX.distance(rgb, level().target.rgb) <= MIX.MATCH_DISTANCE) {
      completeLevel();
      return;
    }
    if (info.named && discover(info.named)) {
      KIDS.toast("⭐ " + t("newColor", { name: colorName(info.named) }));
      burstFromPalette([hex(info.named.rgb)], 12);
      KIDS.speak(t("newColor", { name: colorName(info.named) }), 150);
      return;
    }
    KIDS.speak(info.text);
  }

  // The mix button promised one even color: a palette that is left or disturbed meanwhile gets it at
  // once, and its name when the child sees it.
  function finishMix(p) {
    if (!Object.values(palettes).includes(p)) return; // emptied, or a new level
    const wasLoose = STIR.needsMixing(p);
    STIR.evenOut(p);
    if (wasLoose) unnamed.add(p);
    nameFinished();
  }

  function nameFinished() {
    if (mode === "book" || document.hidden || !unnamed.delete(palette())) return;
    mixDone();
  }

  function discover(named) {
    if (save.discovered.includes(named.id)) return false;
    save.discovered.push(named.id);
    persist();
    return true;
  }

  // ---- challenges ---------------------------------------------------------------------------

  function completeLevel() {
    const target = level().target;
    matched = true;
    discover(target);
    if (!isCleared(levelIndex)) {
      save.cleared.push(target.id);
      persist();
    }
    KIDS.sfx.chime();
    flashPalette("is-matched");
    const used = MIX.PIGMENTS.filter((p) => palette().recipe[p] > 0).map((p) => hex(MIX.PIGMENT_RGB[p]));
    burstFromPalette([hex(target.rgb)].concat(used), 26);
    KIDS.speak(t("great", { name: colorName(target) }), 150);
    renderChallenge();
  }

  function startLevel(i) {
    levelIndex = i;
    matched = false;
    hintShown = false;
    palettes.challenge = STIR.createMix();
    putKnifeDown();
    renderPlay();
    KIDS.speak(t("letsMake", { name: colorName(level().target) }), 200);
  }

  function nextLevel() {
    if (levelIndex < MIX.LEVELS.length - 1) {
      startLevel(levelIndex + 1);
      return;
    }
    KIDS.toast("🎉 " + t("allDone"));
    KIDS.speak(t("allDone"), 0);
  }

  function recipeSpeech(recipe) {
    const parts = MIX.PIGMENTS.filter((p) => recipe[p] > 0)
      .map((p) => KIDS.numberWord(recipe[p]) + " " + colorName(MIX.NAMED_BY_ID[p]).toLowerCase());
    return parts.join(t("and"));
  }

  function showHint() {
    hintShown = true;
    btnHint.classList.remove("is-nudging");
    renderChallenge();
    KIDS.speak(recipeSpeech(level().target.recipe), 0);
  }

  function nudgeHint() {
    if (!hintShown) btnHint.classList.add("is-nudging");
  }

  // ---- rendering ------------------------------------------------------------------------------

  function dotsInto(el, pigments) {
    el.replaceChildren(...pigments.map((p) => {
      const dot = document.createElement("span");
      dot.className = "dot" + (p === "white" ? " dot--white" : "");
      dot.style.background = hex(MIX.PIGMENT_RGB[p]);
      return dot;
    }));
  }

  function recipeSequence(recipe) {
    return MIX.PIGMENTS.flatMap((p) => Array(recipe[p]).fill(p));
  }

  function renderPalette() {
    const p = palette();
    const info = describe(p);
    // Not `disabled`: that would drop keyboard focus the moment the mix is done.
    btnMix.setAttribute("aria-disabled", String(p.even));
    armNudge();
    mixNameEl.textContent = info.text;
    mixNameEl.classList.toggle("is-quiet", info.quiet);
    dotsInto(squeezesEl, p.history);
    squeezesEl.setAttribute("aria-label", t("squeezes", { n: p.history.length }));
    btnUndo.disabled = p.history.length === 0;
    btnEmpty.disabled = p.history.length === 0;
    if (p.history.length >= MIX.MAX_DROPS - 1 && mode === "challenge" && !matched) nudgeHint();
    return info;
  }

  function renderShelf() {
    const offered = mode === "challenge" ? level().pots : MIX.PIGMENTS;
    const hinted = mode === "challenge" && hintShown && !matched
      ? MIX.PIGMENTS.filter((p) => level().target.recipe[p] > 0) : [];
    shelfEl.hidden = mode === "book";
    for (const p of MIX.PIGMENTS) {
      tubeButtons[p].hidden = !offered.includes(p);
      tubeButtons[p].classList.toggle("is-hinted", hinted.includes(p));
    }
  }

  function renderLevels() {
    const strip = $("levels");
    strip.replaceChildren(...MIX.LEVELS.map((lvl, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "level";
      btn.textContent = String(i + 1);
      const cleared = isCleared(i);
      btn.classList.toggle("is-cleared", cleared);
      btn.classList.toggle("is-current", i === levelIndex);
      if (cleared) btn.style.background = hex(lvl.target.rgb);
      btn.disabled = !isUnlocked(i);
      btn.setAttribute("aria-label", btn.disabled
        ? t("levelLocked", { n: i + 1 })
        : t("level", { n: i + 1 }) + (cleared ? ", " + colorName(lvl.target) : ""));
      if (i === levelIndex) btn.setAttribute("aria-current", "step");
      btn.addEventListener("click", () => startLevel(i));
      return btn;
    }));
    const current = strip.children[levelIndex];
    if (current && typeof current.scrollIntoView === "function") {
      current.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }

  function renderChallenge() {
    const target = level().target;
    $("targetSwatch").style.background = hex(target.rgb);
    $("targetName").textContent = colorName(target);
    const hintDots = $("hintDots");
    hintDots.hidden = !hintShown;
    if (hintShown) dotsInto(hintDots, recipeSequence(target.recipe));
    btnHint.hidden = matched || hintShown;
    btnNext.hidden = !matched && !isCleared(levelIndex);
    btnNext.classList.toggle("is-nudging", matched);
    if (matched && !STIR.needsMixing(palette())) mixNameEl.textContent = t("great", { name: colorName(target) });
    renderLevels();
    renderShelf();
    showPalette(); // the hint's dots can move the palette
  }

  function renderPlay() {
    const challenge = mode === "challenge";
    $("screenPlay").classList.toggle("is-challenge", challenge);
    $("levels").hidden = !challenge;
    $("target").hidden = !challenge;
    btnHint.classList.remove("is-nudging");
    if (challenge) {
      renderPalette();
      renderChallenge();
    } else {
      btnHint.hidden = true;
      btnNext.hidden = true;
      renderPalette();
      renderShelf();
      showPalette();
    }
  }

  function renderBook() {
    $("bookCount").textContent = t("bookCount", { n: save.discovered.length, total: MIX.NAMED.length });
    $("bookGrid").replaceChildren(...MIX.NAMED.map((named) => {
      const found = save.discovered.includes(named.id);
      const chip = document.createElement(found ? "button" : "div");
      chip.className = "chip" + (found ? "" : " chip--locked") + (named.id === "white" ? " chip--white" : "");
      const swatch = document.createElement("div");
      swatch.className = "chip-swatch";
      if (found) {
        chip.type = "button";
        swatch.style.background = hex(named.rgb);
        const name = document.createElement("span");
        name.className = "chip-name";
        name.textContent = colorName(named);
        const dots = document.createElement("div");
        dots.className = "dots";
        dotsInto(dots, recipeSequence(named.recipe));
        chip.append(swatch, name, dots);
        chip.addEventListener("click", () => {
          const isPrimary = MIX.dropCount(named.recipe) === 1;
          KIDS.speak(isPrimary ? colorName(named) : colorName(named) + ". " + recipeSpeech(named.recipe), 0);
        });
      } else {
        swatch.textContent = "?";
        chip.setAttribute("role", "img");
        chip.setAttribute("aria-label", t("notFound"));
        chip.append(swatch);
      }
      return chip;
    }));
  }

  function applyLanguage() {
    KIDS.applyText(t);
    btnUndo.setAttribute("aria-label", t("undoLabel"));
    for (const p of MIX.PIGMENTS) {
      tubeButtons[p].querySelector(".tube-name").textContent = colorName(MIX.NAMED_BY_ID[p]);
    }
    renderMode();
  }

  function renderMode() {
    document.querySelectorAll(".mode").forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.mode === mode));
    });
    $("screenPlay").hidden = mode === "book";
    $("screenBook").hidden = mode !== "book";
    if (mode === "book") {
      renderBook();
      renderShelf();
    } else {
      renderPlay();
    }
  }

  function setMode(next) {
    if (next === mode) return;
    mode = next;
    armNudge();
    KIDS.stopSpeech();
    putKnifeDown();
    renderMode();
    if (mode === "challenge" && MIX.dropCount(palette().recipe) === 0) {
      KIDS.speak(t("letsMake", { name: colorName(level().target) }), 200);
    }
    nameFinished();
  }

  // ---- the palette knife ----------------------------------------------------------------------

  // Positions are in half palettes from the palette's middle, like in js/stir.js.
  const knifeEl = $("knife");
  const knifeCtx = knifeEl.getContext("2d");
  const paintCtx = paintEl.getContext("2d");
  const boardCtx = boardEl.getContext("2d");
  const knife = { x: KNIFE_REST.x, y: KNIFE_REST.y, angle: STIR.KNIFE_ANGLE, down: false };
  let place = null; // the palette's middle and half its size, in page and in stage pixels
  let finger = null; // the pointer dragging the knife, or null
  let glide = null; // strokes the game makes itself, after a tap or the mix button
  let frame = 0;
  let lastTick = 0;
  let nudgeTimer = 0;
  let sinceLook = 0; // how far the knife stirred since the paint was last judged

  function measure() {
    const paint = paintEl.getBoundingClientRect();
    const stage = stageEl.getBoundingClientRect();
    const radius = paint.width / 2 / STIR.SPAN;
    place = {
      radius,
      x: paint.left + paint.width / 2,
      y: paint.top + paint.height / 2,
      left: paint.left + paint.width / 2 - stage.left - stageEl.clientLeft,
      top: paint.top + paint.height / 2 - stage.top - stageEl.clientTop,
    };
  }

  function fitCanvases() {
    measure();
    if (!place.radius) return;
    boardEl.width = Math.round(boardEl.clientWidth * Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    boardEl.height = boardEl.width;
    PAINT.drawPalette(boardCtx);
    paintEl.width = Math.min(MAX_PAINT_PX, boardEl.width);
    paintEl.height = paintEl.width;
    const box = PAINT.KNIFE_BOX;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const width = box.width * place.radius;
    const heightPx = box.height * place.radius;
    knifeEl.width = Math.round(width * ratio);
    knifeEl.height = Math.round(heightPx * ratio);
    knifeEl.style.width = width + "px";
    knifeEl.style.height = heightPx + "px";
    knifeEl.style.left = -box.x * place.radius + "px";
    knifeEl.style.top = -box.y * place.radius + "px";
    knifeEl.style.transformOrigin = box.x * place.radius + "px " + box.y * place.radius + "px";
  }

  function drawKnife() {
    if (!place || !place.radius) return;
    knifeEl.style.transform = "translate(" + (place.left + knife.x * place.radius) + "px, "
      + (place.top + knife.y * place.radius) + "px) rotate(" + -knife.angle + "deg)";
    PAINT.drawKnife(knifeCtx, palette());
  }

  function showPalette() {
    refit();
    fitCanvases();
    STIR.redraw(palette());
    wake();
  }

  function wake() {
    if (!frame) {
      lastTick = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  // The direction from the working edge to the handle.
  function knifeAxis() {
    const angle = knife.angle * Math.PI / 180;
    return { x: Math.sin(angle), y: Math.cos(angle) };
  }

  // Follows `to` with the time constant `lag` in seconds; returns whether it is still moving.
  function follow(to, lag, dt) {
    const step = lag > 0 ? 1 - Math.exp(-dt / lag) : 1;
    const from = { x: knife.x, y: knife.y };
    knife.x += (to.x - knife.x) * step;
    knife.y += (to.y - knife.y) * step;
    if (Math.hypot(to.x - knife.x, to.y - knife.y) < 0.004) { knife.x = to.x; knife.y = to.y; }
    const moving = knife.x !== to.x || knife.y !== to.y;
    if (knife.down) {
      knife.angle = STIR.turnKnife(knife.angle, knife.x - from.x, knife.y - from.y);
      stir(from);
    } else {
      knife.angle = moving ? knife.angle + (STIR.KNIFE_ANGLE - knife.angle) * step : STIR.KNIFE_ANGLE;
    }
    return moving;
  }

  // One loop drives knife and paint, and only while something moves.
  function tick(now) {
    frame = 0;
    if (mode === "book") return;
    const dt = lastTick ? Math.min(0.05, (now - lastTick) / 1000) : 1 / 60;
    lastTick = now;
    const still = KIDS.reducedMotion.matches;
    if (glide) stepGlide(dt);
    const p = palette();
    const lag = STIR.knifeFor(p.history.length).lag;
    let busy;
    if (finger) busy = follow(finger, still ? 0 : lag, dt);
    else if (glide) busy = follow(glide, knife.down ? 0 : 0.05, dt);
    else busy = follow(KNIFE_REST, still ? 0 : 0.09, dt);
    busy = STIR.grow(p, still ? 1 : dt / SQUEEZE_S) || busy || Boolean(glide);
    PAINT.drawPaint(paintCtx, p);
    drawKnife();
    // Ending a stroke above may have asked for the next frame already.
    if (busy && !frame) frame = requestAnimationFrame(tick);
  }

  // The knife went from one spot to where it is now: moves the paint, and looks whether it is
  // blended enough by now.
  function stir(from) {
    const p = palette();
    const inside = STIR.smear(p, from.x, from.y, knife.x, knife.y, knifeAxis());
    if (inside === 0) return 0;
    scrape(p.history.length);
    if (!STIR.needsMixing(p)) return inside;
    armNudge();
    sinceLook += inside;
    // The mix button names the color when its last stroke is done; so does a stroke that is hurried.
    if (sinceLook >= LOOK_EVERY && !(glide && (glide.toTheEnd || glide.hurried))) {
      sinceLook = 0;
      if (STIR.settle(p)) mixDone();
    }
    return inside;
  }

  function toPage(spot) {
    measure();
    return { x: place.x + spot.x * place.radius, y: place.y + spot.y * place.radius };
  }

  function toPalette(e) {
    return { x: (e.clientX - place.x) / place.radius, y: (e.clientY - place.y) / place.radius };
  }

  function grabKnife(e) {
    if (finger || e.button !== 0) return;
    e.preventDefault();
    // Quick taps: the last one's stroke still counts in full.
    if (glide && !glide.toTheEnd) finishStroke();
    endGlide();
    measure();
    const at = toPalette(e);
    finger = { id: e.pointerId, x: at.x, y: at.y, startX: e.clientX, startY: e.clientY, moved: false };
    stageEl.setPointerCapture(e.pointerId);
    knife.x = at.x;
    knife.y = at.y;
    knife.down = true;
    armNudge();
    wake();
  }

  function dragKnife(e) {
    if (!finger || e.pointerId !== finger.id) return;
    if (!finger.moved && Math.hypot(e.clientX - finger.startX, e.clientY - finger.startY) < DRAG_START_PX) return;
    finger.moved = true;
    const at = toPalette(e);
    if (Math.hypot(at.x - finger.x, at.y - finger.y) < STIR.MIN_STEP) return;
    finger.x = at.x;
    finger.y = at.y;
    wake();
  }

  function releaseKnife(e) {
    if (!finger || e.pointerId !== finger.id) return;
    const tap = e.type === "pointerup" && !finger.moved ? { x: finger.x, y: finger.y } : null;
    let done = false;
    try {
      follow(finger, 0, 0); // thick paint lags: finish the smear up to where the finger let go
      done = STIR.settle(palette());
    } finally {
      putKnifeDown(); // whatever happens, the next touch must find the knife free
    }
    if (done) mixDone();
    if (tap && palette().history.length) startGlide({ points: STIR.tapStroke(palette(), tap), seconds: TAP_STROKE_S });
  }

  // Ends whatever the knife is doing and lets it slide back.
  function putKnifeDown() {
    const cut = glide;
    finger = null;
    glide = null;
    knife.down = false;
    stopScrape();
    wake();
    if (cut && cut.toTheEnd) finishMix(cut.palette);
  }

  // ---- strokes the game makes: a tap is one stroke, the mix button goes on until it's done ----

  function endGlide() {
    if (glide) putKnifeDown();
  }

  // Runs the knife along `points` in about `seconds`; `toTheEnd` leaves all paint one color.
  function startGlide(plan) {
    const { points } = plan;
    const length = points.slice(1).reduce((sum, at, n) => sum + Math.hypot(at.x - points[n].x, at.y - points[n].y), 0);
    glide = { next: 1, x: points[0].x, y: points[0].y, speed: length / plan.seconds, points, toTheEnd: plan.toTheEnd, palette: palette() };
    knife.down = false;
    if (KIDS.reducedMotion.matches) {
      finishStroke(); // no motion, but the smear is there
    }
    wake();
  }

  // The rest of the stroke at once.
  function finishStroke() {
    glide.hurried = true;
    if (!knife.down) {
      knife.x = glide.x;
      knife.y = glide.y;
    }
    while (glide) stepGlide(0.05);
  }

  function stepGlide(dt) {
    if (!knife.down) {
      if (Math.hypot(glide.x - knife.x, glide.y - knife.y) > 0.12) return;
      knife.down = true;
    }
    const g = glide;
    let budget = g.speed * dt;
    // Point by point, so a fast stroke still goes around its corners.
    while (budget > 0 && glide === g) {
      const to = g.points[g.next];
      const dist = Math.hypot(to.x - g.x, to.y - g.y);
      const part = dist > budget ? budget / dist : 1;
      g.x += (to.x - g.x) * part;
      g.y += (to.y - g.y) * part;
      budget -= Math.max(dist, 0.001);
      if (part === 1) g.next++;
      follow(g, 0, dt);
      if (g.next === g.points.length) endStroke(g);
    }
  }

  function endStroke(g) {
    const p = palette();
    const wasLoose = STIR.needsMixing(p);
    glide = null;
    putKnifeDown();
    if (g.toTheEnd) STIR.evenOut(p);
    else STIR.settle(p);
    if (wasLoose && !STIR.needsMixing(p)) mixDone();
    else btnMix.setAttribute("aria-disabled", String(p.even));
  }

  function mixAll() {
    const p = palette();
    if (onTheWay > 0) { mixNext = p; return; }
    if (p.even || (glide && glide.toTheEnd)) return;
    putKnifeDown();
    armNudge();
    startGlide({ points: STIR.wholeStroke(p), seconds: 1.4 + 0.09 * p.history.length, toTheEnd: true });
  }

  // ---- a gentle reminder when unmixed paint is left alone ------------------------------------

  function armNudge() {
    clearTimeout(nudgeTimer);
    btnMix.classList.remove("is-nudging");
    knifeEl.classList.remove("is-nudging");
    if (mode === "book" || !STIR.needsMixing(palette())) return;
    nudgeTimer = setTimeout(() => {
      btnMix.classList.add("is-nudging");
      knifeEl.classList.add("is-nudging");
      if (!document.hidden) KIDS.speak(t("stir"), 0);
    }, NUDGE_AFTER_MS);
  }

  // Thick paint leaving the tube: two short, low sounds, softer than the "pop" elsewhere.
  function squelch() {
    KIDS.tone(210, 120, 0, 0.2, "sine", 0.2);
    KIDS.tone(330, 170, 0.12, 0.16, "sine", 0.1);
  }

  // ---- the scraping sound: soft filtered noise that dies out by itself ------------------------

  let scraper = null;

  function scrape(squeezes) {
    const ctx = KIDS.audio();
    if (!ctx) return;
    if (!scraper) {
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.value = 0.9;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      scraper = { ctx, source, filter, gain };
    }
    // Thicker paint sounds lower. Each movement fades out by itself, so silence needs no event.
    const now = ctx.currentTime;
    scraper.filter.frequency.setTargetAtTime(1500 - 75 * squeezes, now, 0.05);
    scraper.gain.gain.cancelScheduledValues(now);
    scraper.gain.gain.setTargetAtTime(0.07, now, 0.03);
    scraper.gain.gain.setTargetAtTime(0, now + 0.09, 0.05);
  }

  function stopScrape() {
    if (!scraper) return;
    const { ctx, source, gain } = scraper;
    scraper = null;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    source.stop(ctx.currentTime + 0.2);
  }

  // ---- paint tubes: tap to squeeze, or drag the tube over the palette --------------------------

  // Null beside the palette and over its thumb hole. At the rim the paint lands a bit further in.
  function spotUnder(x, y) {
    const at = { x: (x - place.x) / place.radius, y: (y - place.y) / place.radius };
    if (!STIR.onPalette(at.x, at.y)) return null;
    const pull = Math.min(1, (STIR.PAINT_AREA - 0.1) / Math.hypot(at.x, at.y));
    return { x: at.x * pull, y: at.y * pull };
  }

  function buildTube(pigment) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tube";
    btn.dataset.pigment = pigment;
    const art = makeTube(pigment);
    const holder = document.createElement("span");
    holder.className = "tube-holder";
    holder.append(art);
    const label = document.createElement("span");
    label.className = "tube-name";
    btn.append(holder, label);

    let drag = null;
    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, tube: null };
    });
    btn.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.tube) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START_PX) return;
        btn.setPointerCapture(e.pointerId);
        drag.tube = pickUpTube(pigment);
        measure();
      }
      placeTube(drag.tube, e.clientX, e.clientY);
      paletteEl.classList.toggle("is-target", Boolean(spotUnder(e.clientX, e.clientY)));
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const tube = drag.tube;
      drag = null;
      if (!tube) return; // a plain tap: the click handler squeezes
      suppressClickUntil = performance.now() + 400;
      paletteEl.classList.remove("is-target");
      const spot = e.type === "pointerup" && mode !== "book" ? spotUnder(e.clientX, e.clientY) : null;
      if (!spot || room() <= 0) {
        tube.remove();
        if (spot) paletteFull();
        return;
      }
      if (KIDS.reducedMotion.matches) tube.remove();
      else squeezeAndPutAway(tube);
      addPaint(pigment, spot);
    };
    btn.addEventListener("pointerup", endDrag);
    btn.addEventListener("pointercancel", endDrag);
    btn.addEventListener("click", () => {
      if (performance.now() < suppressClickUntil) return;
      squeezeFrom(pigment, art);
    });

    tubeButtons[pigment] = btn;
    return btn;
  }

  // ---- wiring ---------------------------------------------------------------------------------

  shelfEl.replaceChildren(...MIX.PIGMENTS.map(buildTube));

  document.querySelectorAll(".mode").forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });
  // A child also grabs the knife by its handle, which reaches off the palette.
  paletteEl.addEventListener("pointerdown", grabKnife);
  knifeEl.addEventListener("pointerdown", grabKnife);
  stageEl.addEventListener("pointermove", dragKnife);
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => stageEl.addEventListener(type, releaseKnife));
  const refit = KIDS.fitSquare($("paletteBox"), paletteEl, "--palette-size");
  const onResize = () => {
    putKnifeDown();
    if (mode !== "book") showPalette();
  };
  window.addEventListener("resize", onResize);
  // The palette also changes size when the text or the buttons under it do.
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(() => { if (mode !== "book") showPalette(); }).observe(paletteEl);
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) putKnifeDown();
    else nameFinished();
  });
  btnMix.addEventListener("click", mixAll);
  btnUndo.addEventListener("click", undoPaint);
  btnEmpty.addEventListener("click", clearPalette);
  btnHint.addEventListener("click", showHint);
  btnNext.addEventListener("click", nextLevel);
  $("btnReset").addEventListener("click", () => {
    if (!window.confirm(t("resetConfirm"))) return;
    save.discovered = [];
    save.cleared = [];
    persist();
    levelIndex = 0;
    matched = false;
    hintShown = false;
    palettes.challenge = STIR.createMix();
    renderMode();
  });

  KIDS.bindHeader();
  KIDS.onPrefs((prefs) => {
    if (!prefs.sound) stopScrape();
    applyLanguage();
  });
  applyLanguage();
})();
