// Antar Pulang controller: draws the level from js/route.js, moves the chick for the arrows the
// kid taps (at once, or as a program run slot by slot), and walks the "find the bug" levels.
// Speech, sound and the header toggles come from shared/kids/kids.js.
(function () {
  "use strict";
  const KIDS = window.KIDS;
  const R = window.GO_HOME;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "go-home.v1";
  const STEP_MS = 480;
  const FAIL_SHOW_MS = 1300;
  const NEXT_LEVEL_MS = 2400;

  const STRINGS = {
    id: {
      title: "Antar Pulang",
      levels: "Tingkat",
      level: "Tingkat {n}",
      levelLocked: "Tingkat {n}, belum terbuka",
      program: "Program",
      arrows: "Panah",
      up: "atas",
      down: "bawah",
      left: "kiri",
      right: "kanan",
      run: "Jalankan",
      undo: "Hapus panah terakhir",
      reset: "Ulang dari awal",
      slotEmpty: "Kotak {n}, kosong",
      slotArrow: "Kotak {n}, {dir}",
      grid: "Anak ayam di kolom {x} baris {y}. Induk ayam di kolom {hx} baris {hy}.",
      promptDirect: "Antar anak ayam ke induknya!",
      promptPlan: "Susun panahnya, lalu tekan main!",
      promptDebug: "Ada panah yang salah. Ketuk yang salah!",
      pickArrow: "Pilih panah yang benar!",
      looksRight: "Yang ini sudah benar.",
      bump: "Aduh, tidak bisa lewat!",
      short: "Belum sampai. Tambah panahnya!",
      full: "Kotaknya sudah penuh.",
      home: "Sampai di rumah!",
      levelDone: "Tingkat {n} selesai!",
      allDone: "Semua tingkat selesai!",
    },
    en: {
      title: "Take Me Home",
      levels: "Levels",
      level: "Level {n}",
      levelLocked: "Level {n}, still locked",
      program: "Program",
      arrows: "Arrows",
      up: "up",
      down: "down",
      left: "left",
      right: "right",
      run: "Run",
      undo: "Remove the last arrow",
      reset: "Start over",
      slotEmpty: "Box {n}, empty",
      slotArrow: "Box {n}, {dir}",
      grid: "The chick is in column {x}, row {y}. The hen is in column {hx}, row {hy}.",
      promptDirect: "Take the chick to the hen!",
      promptPlan: "Line up the arrows, then press play!",
      promptDebug: "One arrow is wrong. Tap the wrong one!",
      pickArrow: "Pick the right arrow!",
      looksRight: "That one is right.",
      bump: "Oops, can't go there!",
      short: "Not there yet. Add more arrows!",
      full: "The boxes are full.",
      home: "Home at last!",
      levelDone: "Level {n} done!",
      allDone: "Every level done!",
    },
  };
  const t = KIDS.translator(STRINGS);

  // One note per direction, so a program run also sounds like a little tune.
  const NOTES = { up: 784, right: 659, down: 523, left: 587 };

  // ---- saved progress ----------------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY);
    const ids = new Set(R.LEVELS.map((l) => l.id));
    return { cleared: data && Array.isArray(data.cleared) ? data.cleared.filter((id) => ids.has(id)) : [] };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- state ----------------------------------------------------------------------

  let levelIndex = firstOpenLevel();
  let pos = null;
  let program = [];
  let selected = -1; // debug: the slot picked for a swap
  let fails = 0;
  let misses = 0; // debug: correct slots tapped as if they were the bug
  let busy = false;
  // Slot markers set by a run, kept so renderProgram can redraw them.
  let slotMarks = { "is-error": -1, "is-active": -1 };
  let runToken = 0;
  const timers = new Set();

  const gridEl = $("grid");
  const chickEl = $("chick");
  const programEl = $("program");
  const arrowEls = Array.from(document.querySelectorAll(".arrow"));

  const level = () => R.LEVELS[levelIndex];
  const isCleared = (i) => save.cleared.includes(R.LEVELS[i].id);
  const isUnlocked = (i) => i === 0 || isCleared(i) || isCleared(i - 1);

  function firstOpenLevel() {
    const i = R.LEVELS.findIndex((l) => !save.cleared.includes(l.id));
    return i === -1 ? 0 : i;
  }

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }

  function cancelTimers() {
    timers.forEach(clearTimeout);
    timers.clear();
    runToken++;
  }

  function promptText() {
    const mode = level().mode;
    if (mode === "direct") return t("promptDirect");
    if (mode === "plan") return t("promptPlan");
    return selected >= 0 ? t("pickArrow") : t("promptDebug");
  }

  // ---- play -------------------------------------------------------------------------

  function startLevel(i) {
    cancelTimers();
    levelIndex = i;
    pos = level().start;
    program = level().mode === "debug" ? level().program.slice() : [];
    selected = -1;
    fails = 0;
    misses = 0;
    busy = false;
    slotMarks = { "is-error": -1, "is-active": -1 };
    gridEl.classList.remove("is-done");
    chickEl.classList.remove("is-happy", "is-confused");
    render();
    KIDS.speak(promptText(), 300);
  }

  function tapArrow(dir, btn) {
    if (busy || !btn) return;
    const mode = level().mode;
    if (mode === "direct") moveNow(dir);
    else if (mode === "plan") addArrow(dir);
    else if (selected >= 0) swapArrow(dir);
    else hintBug();
  }

  function moveNow(dir) {
    KIDS.tone(NOTES[dir], NOTES[dir], 0, 0.18, "triangle", 0.16);
    const out = R.step(level(), pos, dir);
    if (out.outcome === "edge" || out.outcome === "blocked") {
      fails++;
      KIDS.flashClass(chickEl, "is-confused");
      KIDS.speak(t("bump"), 0);
      renderHint();
      return;
    }
    pos = out.pos;
    renderChick();
    KIDS.speak(t(dir) + "!", 0);
    if (out.outcome === "home") levelWon();
    else renderHint();
  }

  function addArrow(dir) {
    if (program.length >= level().slots) {
      KIDS.flashClass(programEl, "is-wrong");
      KIDS.speak(t("full"), 0);
      return;
    }
    program.push(dir);
    KIDS.tone(NOTES[dir], NOTES[dir], 0, 0.14, "triangle", 0.14);
    KIDS.speak(t(dir), 0);
    renderProgram();
    renderHint();
  }

  function undo() {
    if (busy || level().mode !== "plan" || !program.length) return;
    program.pop();
    KIDS.sfx.tap();
    renderProgram();
    renderHint();
  }

  function reset() {
    if (busy) return;
    if (level().mode === "plan") program = [];
    pos = level().start;
    KIDS.sfx.tap();
    render();
  }

  function pickSlot(index, el) {
    if (busy) return;
    if (index !== level().bug) {
      misses++;
      KIDS.speak(t("looksRight"), 0);
      // renderProgram replaces the slots, so wobble and focus the new one, not `el`.
      renderProgram();
      const slot = programEl.children[index];
      KIDS.flashClass(slot, "is-wrong");
      slot.focus();
      return;
    }
    selected = index;
    KIDS.sfx.tap();
    renderProgram();
    renderHint();
    renderPrompt();
    KIDS.speak(t("pickArrow"), 0);
  }

  function hintBug() {
    // An arrow tapped before a slot is picked: point back at the program.
    KIDS.speak(t("promptDebug"), 0);
    KIDS.flashClass(programEl, "is-wrong");
  }

  function swapArrow(dir) {
    program = R.swap(program, selected, dir);
    selected = -1;
    KIDS.tone(NOTES[dir], NOTES[dir], 0, 0.14, "triangle", 0.14);
    renderProgram();
    renderPrompt();
    runProgram();
  }

  // Plays the run trace slot by slot, then shows how it ended.
  function runProgram() {
    if (busy) return;
    if (level().mode === "plan" && !program.length) {
      KIDS.speak(t("promptPlan"), 0);
      return;
    }
    busy = true;
    renderButtons();
    renderHint();
    pos = level().start;
    renderChick();
    const result = R.run(program, level());
    const token = ++runToken;
    result.trace.forEach((entry, i) => {
      later(() => {
        if (token !== runToken) return;
        const dir = program[entry.blockIndex];
        markSlot("is-active", entry.blockIndex);
        KIDS.tone(NOTES[dir], NOTES[dir], 0, 0.2, "triangle", 0.16);
        pos = entry.pos;
        renderChick();
      }, STEP_MS * (i + 1));
    });
    later(() => {
      if (token !== runToken) return;
      markSlot("is-active", -1);
      if (result.outcome === "home") levelWon();
      else runFailed(result);
    }, STEP_MS * (result.trace.length + 1));
  }

  function runFailed(result) {
    fails++;
    KIDS.flashClass(chickEl, "is-confused");
    // A program that ran out shows the first empty slot, or the last one when every slot is full.
    const at = result.failAt !== null ? result.failAt : Math.min(program.length, level().slots - 1);
    markSlot("is-error", at);
    KIDS.sfx.boop();
    KIDS.speak(result.outcome === "short" ? t("short") : t("bump"), 0);
    const token = runToken;
    later(() => {
      if (token !== runToken) return;
      markSlot("is-error", -1);
      pos = level().start;
      busy = false;
      renderChick();
      renderButtons();
      renderHint();
    }, FAIL_SHOW_MS);
  }

  function levelWon() {
    busy = true;
    renderButtons();
    renderHint();
    gridEl.classList.add("is-done");
    chickEl.classList.add("is-happy");
    KIDS.sfx.fanfare();
    KIDS.burst(KIDS.centerOf(gridEl), ["#f2b705", "#e2232b", "#1c5cc8", "#1f8a4c"], 26);
    if (!isCleared(levelIndex)) {
      save.cleared.push(level().id);
      persist();
    }
    const done = t("levelDone", { n: levelIndex + 1 });
    const last = levelIndex === R.LEVELS.length - 1;
    // One toast: a second one in the same tick would replace the first before it paints.
    KIDS.toast(last ? "🎉 " + done + " " + t("allDone") : "⭐ " + done);
    KIDS.speak(t("home") + " " + done, 200);
    renderLevels();
    later(() => startLevel(last ? levelIndex : levelIndex + 1), NEXT_LEVEL_MS);
  }

  // ---- rendering ------------------------------------------------------------------------

  function renderLevels() {
    const strip = $("levels");
    strip.replaceChildren(...R.LEVELS.map((_, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "step";
      btn.textContent = String(i + 1);
      btn.classList.toggle("is-done", isCleared(i));
      btn.classList.toggle("is-current", i === levelIndex);
      btn.disabled = !isUnlocked(i);
      btn.setAttribute("aria-label", btn.disabled ? t("levelLocked", { n: i + 1 }) : t("level", { n: i + 1 }));
      if (i === levelIndex) btn.setAttribute("aria-current", "step");
      btn.addEventListener("click", () => startLevel(i));
      return btn;
    }));
    const current = strip.children[levelIndex];
    if (current && typeof current.scrollIntoView === "function") current.scrollIntoView({ block: "nearest", inline: "center" });
  }

  function renderPrompt() {
    $("prompt").dataset.mode = level().mode;
    $("promptText").textContent = promptText();
  }

  function renderGrid() {
    const lv = level();
    gridEl.style.setProperty("--size", String(lv.size));
    const cells = [];
    for (let y = 0; y < lv.size; y++) {
      for (let x = 0; x < lv.size; x++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        if (R.isRock(lv, { x, y })) cell.classList.add("is-rock");
        if (R.same(lv.home, { x, y })) cell.classList.add("is-home");
        cells.push(cell);
      }
    }
    gridEl.replaceChildren(...cells, chickEl);
  }

  function renderChick() {
    chickEl.style.setProperty("--x", String(pos.x));
    chickEl.style.setProperty("--y", String(pos.y));
    const lv = level();
    gridEl.setAttribute("aria-label", t("grid", { x: pos.x + 1, y: pos.y + 1, hx: lv.home.x + 1, hy: lv.home.y + 1 }));
  }

  // Slots copy the arrow art from the pad, so a redrawn arrow shows up in both places.
  function arrowArt(dir) {
    return arrowEls.find((el) => el.dataset.dir === dir).querySelector("svg").cloneNode(true);
  }

  function renderProgram() {
    const lv = level();
    programEl.hidden = lv.mode === "direct";
    if (lv.mode === "direct") return;
    const hinted = lv.mode === "debug" && selected < 0 && misses >= R.HINT_AFTER_FAILS ? lv.bug : -1;
    programEl.replaceChildren(...Array.from({ length: lv.slots }, (_, i) => {
      const debug = lv.mode === "debug";
      const el = document.createElement(debug ? "button" : "div");
      if (debug) {
        el.type = "button";
        el.addEventListener("click", () => pickSlot(i, el));
      }
      el.className = "slot";
      const dir = program[i];
      if (dir) {
        el.classList.add("is-filled");
        el.append(arrowArt(dir));
      }
      el.classList.toggle("is-selected", i === selected);
      el.classList.toggle("is-hinted", i === hinted);
      // A re-render mid-run (language or sound toggle) keeps the run's markers.
      for (const cls of Object.keys(slotMarks)) el.classList.toggle(cls, i === slotMarks[cls]);
      el.setAttribute("aria-label", dir ? t("slotArrow", { n: i + 1, dir: t(dir) }) : t("slotEmpty", { n: i + 1 }));
      return el;
    }));
  }

  function markSlot(cls, index) {
    slotMarks[cls] = index;
    Array.from(programEl.children).forEach((el, i) => el.classList.toggle(cls, i === index));
  }

  // After two failed tries: the right next arrow bounces, or ↩️ does when a wrong arrow has to
  // come off first. In the bug levels a tap on a right slot counts instead (see renderProgram).
  function renderHint() {
    const lv = level();
    let arrow = null;
    let undoHint = false;
    if (fails >= R.HINT_AFTER_FAILS && !busy) {
      if (lv.mode === "direct") arrow = R.nextMove(lv, pos);
      else if (lv.mode === "plan") {
        const h = R.hint(lv, program);
        if (h.at < program.length) undoHint = true;
        else arrow = h.dir;
      }
    }
    if (lv.mode === "debug" && selected >= 0 && fails >= R.HINT_AFTER_FAILS && !busy) arrow = R.fixFor(lv, program, selected);
    arrowEls.forEach((el) => el.classList.toggle("is-hinted", el.dataset.dir === arrow));
    $("btnUndo").classList.toggle("is-hinted", undoHint);
  }

  function renderButtons() {
    const mode = level().mode;
    $("controls").hidden = mode === "direct";
    $("btnUndo").hidden = mode !== "plan";
    $("btnReset").hidden = mode !== "plan";
    $("btnRun").disabled = busy;
    arrowEls.forEach((el) => { el.disabled = busy; });
  }

  function render() {
    renderLevels();
    renderPrompt();
    renderGrid();
    renderChick();
    renderProgram();
    renderButtons();
    renderHint();
  }

  // ---- wiring ---------------------------------------------------------------------------

  arrowEls.forEach((el) => el.addEventListener("click", () => tapArrow(el.dataset.dir, el)));
  $("btnRun").addEventListener("click", runProgram);
  $("btnUndo").addEventListener("click", undo);
  $("btnReset").addEventListener("click", reset);
  document.addEventListener("keydown", (e) => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.key];
    if (!dir) return;
    e.preventDefault();
    tapArrow(dir, arrowEls.find((el) => el.dataset.dir === dir));
  });

  KIDS.fitSquare($("field"), gridEl, "--board");
  KIDS.bindHeader();
  KIDS.onPrefs(() => {
    KIDS.applyText(t);
    render();
  });
  KIDS.applyText(t);
  startLevel(levelIndex);
})();
