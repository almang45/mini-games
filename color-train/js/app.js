// Kereta Warna controller: deals rounds from js/train.js, couples the cars a kid taps behind
// the engine, hides the sample train in the memory mode, and saves cleared levels. Colors and
// their names come from color-fusion/js/mix.js; speech, sound and the header toggles from
// shared/kids/kids.js.
(function () {
  "use strict";
  const MIX = window.MIX;
  const KIDS = window.KIDS;
  const T = window.COLOR_TRAIN;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "color-train.v1";
  const FLIGHT_MS = 380;
  const SHOW_MS_PER_CAR = 900;
  const SHOW_MS_EXTRA = 1400;
  const PEEK_MS = 1600;
  const LEAVE_MS = 1500;
  const NEXT_LEVEL_MS = 2200;

  const STRINGS = {
    id: {
      title: "Kereta Warna",
      modes: "Mode permainan",
      modeCopy: "Tiru",
      modeRemember: "Ingat",
      rememberLocked: "Ingat, terbuka setelah tingkat {n}",
      levels: "Tingkat",
      level: "Tingkat {n}",
      levelLocked: "Tingkat {n}, belum terbuka",
      listen: "Dengar",
      peek: "Intip",
      tray: "Gerbong",
      promptCopy: "Buat kereta yang sama!",
      promptRemember: "Ingat keretanya!",
      promptBuild: "Sekarang buat keretanya!",
      sample: "Kereta contoh: {cars}",
      sampleHidden: "Kereta contoh masuk terowongan",
      build: "Keretamu: {cars}",
      empty: "kosong",
      tryAgain: "Coba lagi",
      great: "Hebat! Tuut tuut!",
      levelDone: "Tingkat {n} selesai!",
      allDone: "Semua tingkat selesai!",
      withCargo: "{color} bawa {cargo}",
      ball: "bola",
      box: "kotak",
      triangle: "segitiga",
    },
    en: {
      title: "Color Train",
      modes: "Game mode",
      modeCopy: "Copy",
      modeRemember: "Remember",
      rememberLocked: "Remember, opens after level {n}",
      levels: "Levels",
      level: "Level {n}",
      levelLocked: "Level {n}, still locked",
      listen: "Listen",
      peek: "Peek",
      tray: "Cars",
      promptCopy: "Build the same train!",
      promptRemember: "Remember the train!",
      promptBuild: "Now build the train!",
      sample: "Sample train: {cars}",
      sampleHidden: "The sample train is in the tunnel",
      build: "Your train: {cars}",
      empty: "empty",
      tryAgain: "Try again",
      great: "Well done! Choo choo!",
      levelDone: "Level {n} done!",
      allDone: "Every level done!",
      withCargo: "{color} with a {cargo}",
      ball: "ball",
      box: "box",
      triangle: "triangle",
    },
  };
  const t = KIDS.translator(STRINGS);

  // ---- saved progress ----------------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY);
    const ids = new Set(T.LEVELS.map((l) => l.id));
    const list = (v) => (Array.isArray(v) ? v.filter((id) => ids.has(id)) : []);
    return { copy: list(data && data.copy), remember: list(data && data.remember) };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- state ----------------------------------------------------------------------

  let mode = "copy";
  let levelIndex = firstOpenLevel();
  let roundNo = 0;
  let round = null;
  let place = 0;
  let misses = 0;
  let busy = false;
  let hidden = false;
  let peeked = false;
  let roundId = 0;
  let flight = null;
  const timers = new Set();

  const boardEl = $("board");
  const yardEl = $("yard");
  const targetEl = $("target");
  const buildEl = $("build");
  const trayEl = $("tray");

  const level = () => T.LEVELS[levelIndex];
  const cleared = () => save[mode];
  const isCleared = (i) => cleared().includes(T.LEVELS[i].id);
  const isUnlocked = (i) => i === 0 || isCleared(i) || isCleared(i - 1);
  const rememberOpen = () => save.copy.length >= T.REMEMBER_AFTER;
  const colorHex = (id) => MIX.toHex(MIX.NAMED_BY_ID[id].rgb);

  function firstOpenLevel() {
    const i = T.LEVELS.findIndex((l) => !save[mode].includes(l.id));
    return i === -1 ? 0 : i;
  }

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }

  function cancelTimers() {
    timers.forEach(clearTimeout);
    timers.clear();
  }

  function carName(car) {
    const color = MIX.NAMED_BY_ID[car.color].name[KIDS.prefs.lang].toLowerCase();
    return car.cargo ? t("withCargo", { color, cargo: t(car.cargo) }) : color;
  }

  // ---- drawing ------------------------------------------------------------------------

  function carEl(car) {
    const el = document.createElement("div");
    el.className = "car";
    el.dataset.color = car.color;
    if (car.cargo) el.dataset.cargo = car.cargo;
    el.style.setProperty("--car-color", colorHex(car.color));
    const cargo = document.createElement("span");
    cargo.className = "cargo";
    el.append(cargo);
    return el;
  }

  function locoEl() {
    return $("locoArt").content.firstElementChild.cloneNode(true);
  }

  function fly(fromEl, toEl, car, done) {
    if (KIDS.reducedMotion.matches) { done(); return; }
    const from = fromEl.getBoundingClientRect();
    const to = toEl.getBoundingClientRect();
    const ghost = document.createElement("div");
    ghost.className = "flying";
    ghost.style.left = from.left + "px";
    ghost.style.top = from.top + "px";
    ghost.style.setProperty("--car", from.width + "px");
    ghost.append(carEl(car));
    document.body.appendChild(ghost);
    if (typeof ghost.animate !== "function") { ghost.remove(); done(); return; }
    const dx = to.left - from.left;
    const dy = to.top - from.top;
    const scale = to.width / from.width;
    const anim = ghost.animate([
      { transform: "translate(0, 0) scale(1)" },
      { transform: "translate(" + dx * 0.5 + "px, " + (dy * 0.5 - 50) + "px) scale(" + (1 + scale) / 2 + ")", offset: 0.5 },
      { transform: "translate(" + dx + "px, " + dy + "px) scale(" + scale + ")" },
    ], { duration: FLIGHT_MS, easing: "cubic-bezier(.4,0,.6,1)" });
    ghost.style.transformOrigin = "top left";
    flight = anim;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      if (flight === anim) flight = null;
      ghost.remove();
      done();
    };
    anim.addEventListener("finish", finish);
    anim.addEventListener("cancel", finish);
  }

  // ---- play -------------------------------------------------------------------------

  function speakTrain(delay) {
    KIDS.speak(round.target.map(carName).join(", "), delay);
  }

  function startLevel(i) {
    levelIndex = i;
    roundNo = 0;
    newRound();
  }

  function newRound() {
    cancelTimers();
    roundId++;
    if (flight) flight.cancel();
    round = T.makeRound(level());
    place = 0;
    misses = 0;
    peeked = false;
    hidden = false;
    busy = mode === "remember";
    targetEl.classList.remove("is-leaving");
    buildEl.classList.remove("is-leaving");
    render();
    if (mode === "copy") {
      KIDS.speak(t("promptCopy") + " " + round.target.map(carName).join(", "), 250);
      return;
    }
    // Memory: the sample is shown and read out, then rolls into the tunnel.
    KIDS.speak(t("promptRemember") + " " + round.target.map(carName).join(", "), 250);
    const id = roundId;
    later(() => {
      if (id !== roundId) return;
      hidden = true;
      busy = false;
      render();
      KIDS.speak(t("promptBuild"), 300);
    }, SHOW_MS_PER_CAR * round.target.length + SHOW_MS_EXTRA);
  }

  function choose(car, btn) {
    if (busy) return;
    const verdict = T.check(round, place, car);
    if (verdict === "wrong") {
      misses++;
      KIDS.sfx.boop();
      KIDS.flashClass(btn, "is-wrong");
      KIDS.speak(t("tryAgain"), 0);
      if (misses >= T.HINT_AFTER_MISSES) markHint();
      return;
    }
    busy = true;
    const slot = buildEl.querySelector(".slot.is-current");
    const id = roundId;
    fly(btn.querySelector(".car"), slot, car, () => {
      if (id !== roundId) return;
      place++;
      misses = 0;
      KIDS.sfx.pop();
      render(true);
      if (verdict === "done") {
        trainDone();
        return;
      }
      busy = false;
      KIDS.speak(carName(car), 0);
    });
  }

  function horn() {
    KIDS.tone(392, 392, 0, 0.28, "square", 0.07);
    KIDS.tone(494, 494, 0, 0.28, "square", 0.05);
    KIDS.tone(392, 392, 0.36, 0.42, "square", 0.07);
    KIDS.tone(494, 494, 0.36, 0.42, "square", 0.05);
  }

  function trainDone() {
    roundNo++;
    hidden = false;
    renderTarget();
    horn();
    KIDS.burst(KIDS.centerOf(buildEl), round.target.map((c) => colorHex(c.color)), 22);
    KIDS.speak(t("great"), 300);
    if (!KIDS.reducedMotion.matches) buildEl.classList.add("is-leaving");
    renderRounds();
    // Save now, not after the train leaves, so closing the page meanwhile keeps the clear.
    if (roundNo >= T.ROUNDS_PER_LEVEL && !isCleared(levelIndex)) {
      cleared().push(level().id);
      persist();
    }
    const id = roundId;
    later(() => {
      if (id !== roundId) return;
      if (roundNo < T.ROUNDS_PER_LEVEL) {
        newRound();
        return;
      }
      levelDone();
    }, LEAVE_MS);
  }

  function levelDone() {
    renderLevels();
    renderModes();
    const done = t("levelDone", { n: levelIndex + 1 });
    KIDS.sfx.fanfare();
    const last = levelIndex === T.LEVELS.length - 1;
    // One toast: a second one in the same tick would replace the first before it paints.
    KIDS.toast(last ? "🎉 " + done + " " + t("allDone") : "⭐ " + done);
    KIDS.speak(done, 0);
    later(() => startLevel(last ? levelIndex : levelIndex + 1), NEXT_LEVEL_MS);
  }

  function peek() {
    if (mode !== "remember" || !hidden || peeked) return;
    peeked = true;
    hidden = false;
    $("btnPeek").disabled = true;
    renderTarget();
    speakTrain(0);
    const id = roundId;
    later(() => {
      if (id !== roundId || place >= round.target.length) return;
      hidden = true;
      // The tray too: a re-render during the peek (language or sound toggle) disabled it.
      renderTarget();
      renderTray();
    }, PEEK_MS);
  }

  function setMode(next) {
    if (next === "remember" && !rememberOpen()) return;
    mode = next;
    levelIndex = firstOpenLevel();
    boardEl.classList.toggle("is-remember", mode === "remember");
    renderModes();
    startLevel(levelIndex);
  }

  // ---- rendering ------------------------------------------------------------------------

  function renderModes() {
    document.querySelectorAll(".mode").forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.mode === mode));
      if (tab.dataset.mode === "remember") {
        tab.disabled = !rememberOpen();
        tab.querySelector(".mode-lock").textContent = rememberOpen() ? "🧠" : "🔒";
        if (!rememberOpen()) tab.setAttribute("aria-label", t("rememberLocked", { n: T.REMEMBER_AFTER }));
        else tab.removeAttribute("aria-label");
      }
    });
  }

  function renderLevels() {
    const strip = $("levels");
    strip.replaceChildren(...T.LEVELS.map((_, i) => {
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

  function renderTarget() {
    targetEl.replaceChildren(locoEl(), ...round.target.map(carEl));
    yardEl.classList.toggle("is-hidden", hidden);
    targetEl.setAttribute("aria-label", hidden ? t("sampleHidden") : t("sample", { cars: round.target.map(carName).join(", ") }));
  }

  function renderBuild(justFilled) {
    buildEl.replaceChildren(locoEl(), ...round.target.map((car, i) => {
      if (i < place) {
        const el = carEl(car);
        if (justFilled && i === place - 1) el.classList.add("is-new");
        return el;
      }
      const slot = document.createElement("div");
      slot.className = "slot" + (i === place ? " is-current" : "");
      slot.textContent = "?";
      return slot;
    }));
    const names = round.target.map((car, i) => (i < place ? carName(car) : t("empty")));
    buildEl.setAttribute("aria-label", t("build", { cars: names.join(", ") }));
  }

  function renderRounds() {
    $("rounds").replaceChildren(...Array.from({ length: T.ROUNDS_PER_LEVEL }, (_, i) => {
      const dot = document.createElement("span");
      dot.className = "round-dot" + (i < roundNo ? " is-done" : "");
      return dot;
    }));
  }

  function renderTray() {
    const want = place < round.target.length && misses >= T.HINT_AFTER_MISSES ? round.target[place] : null;
    trayEl.replaceChildren(...round.tray.map((car) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "choice" + (want && T.sameCar(car, want) ? " is-hinted" : "");
      btn.disabled = mode === "remember" && !hidden && place === 0;
      btn.setAttribute("aria-label", carName(car));
      btn.append(carEl(car));
      btn.addEventListener("click", () => choose(car, btn));
      return btn;
    }));
  }

  // Marks the right car in place, so the car just tapped keeps its wobble.
  function markHint() {
    const want = round.target[place];
    trayEl.querySelectorAll(".choice").forEach((btn, i) => btn.classList.toggle("is-hinted", T.sameCar(round.tray[i], want)));
  }

  function render(justFilled) {
    renderTarget();
    renderBuild(justFilled);
    renderRounds();
    if (!justFilled) {
      renderTray();
      renderLevels();
      renderModes();
    } else {
      trayEl.querySelectorAll(".choice").forEach((btn) => btn.classList.remove("is-hinted"));
    }
    $("btnPeek").hidden = mode !== "remember";
    $("btnPeek").disabled = peeked || !hidden;
  }

  // ---- wiring ---------------------------------------------------------------------------

  document.querySelectorAll(".mode").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.mode !== mode) setMode(tab.dataset.mode);
    });
  });
  $("btnListen").addEventListener("click", () => {
    if (mode === "remember" && hidden) KIDS.speak(t("promptBuild"), 0);
    else speakTrain(0);
  });
  $("btnPeek").addEventListener("click", peek);

  KIDS.bindHeader();
  KIDS.onPrefs(() => {
    KIDS.applyText(t);
    render();
  });
  KIDS.applyText(t);
  startLevel(levelIndex);
})();
