// Tombol Ajaib controller: wires the big buttons to the garden through js/buttons.js, shows the
// goal in Tebak and Berantai, and keeps the stars earned. Speech, sound and the header toggles
// come from shared/kids/kids.js.
(function () {
  "use strict";
  const KIDS = window.KIDS;
  const MB = window.MAGIC_BUTTONS;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "magic-buttons.v1";
  const PEEK_MS = 1000;
  const NEXT_ROUND_MS = 2200;
  const STAR_ROW_MAX = 10;

  const STRINGS = {
    id: {
      title: "Tombol Ajaib",
      modes: "Mode permainan",
      modeFree: "Bebas",
      modeGuess: "Tebak",
      modeChain: "Berantai",
      scene: "Rumah dan kebun",
      buttons: "Tombol",
      listen: "Dengar",
      shuffle: "Tukar",
      tryButtons: "Tekan tombolnya!",
      great: "Hebat!",
      stars: "{n} bintang",
      triangle: "tombol segitiga",
      circle: "tombol lingkaran",
      square: "tombol kotak",
      star: "tombol bintang",
      "lamp.on": "Lampu menyala!",
      "lamp.off": "Lampu mati.",
      "lamp.goal": "Nyalakan lampu!",
      "door.on": "Pintu terbuka!",
      "door.off": "Pintu tertutup.",
      "door.goal": "Buka pintunya!",
      "rain.on": "Hujan turun!",
      "rain.off": "Hujan berhenti.",
      "rain.goal": "Turunkan hujan!",
      "chicken.on": "Ayam keluar!",
      "chicken.off": "Ayam masuk rumah.",
      "chicken.goal": "Buat ayam keluar!",
      "chicken.blocked": "Ayam mengintip dari jendela. Pintunya tertutup!",
      "flower.on": "Bunga mekar!",
      "flower.off": "Bunga kuncup.",
      "flower.goal": "Buat bunga mekar!",
      "flower.blocked": "Bunganya haus, belum mau mekar.",
      "cat.on": "Kucing bangun!",
      "cat.off": "Kucing tidur.",
      "cat.goal": "Bangunkan kucing!",
      "cat.blocked": "Kucing masih tidur nyenyak.",
    },
    en: {
      title: "Magic Buttons",
      modes: "Game mode",
      modeFree: "Free play",
      modeGuess: "Guess",
      modeChain: "Chain",
      scene: "House and garden",
      buttons: "Buttons",
      listen: "Listen",
      shuffle: "Swap",
      tryButtons: "Press the buttons!",
      great: "Well done!",
      stars: "{n} stars",
      triangle: "triangle button",
      circle: "circle button",
      square: "square button",
      star: "star button",
      "lamp.on": "The light is on!",
      "lamp.off": "The light is off.",
      "lamp.goal": "Turn on the light!",
      "door.on": "The door is open!",
      "door.off": "The door is shut.",
      "door.goal": "Open the door!",
      "rain.on": "It's raining!",
      "rain.off": "The rain stopped.",
      "rain.goal": "Make it rain!",
      "chicken.on": "The chicken came out!",
      "chicken.off": "The chicken went inside.",
      "chicken.goal": "Get the chicken out!",
      "chicken.blocked": "The chicken peeks out of the window. The door is shut!",
      "flower.on": "The flower opened!",
      "flower.off": "The flower closed.",
      "flower.goal": "Make the flower open!",
      "flower.blocked": "The flower is thirsty and stays shut.",
      "cat.on": "The cat woke up!",
      "cat.off": "The cat is asleep.",
      "cat.goal": "Wake up the cat!",
      "cat.blocked": "The cat is still fast asleep.",
    },
  };
  const t = KIDS.translator(STRINGS);

  // ---- saved progress ----------------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY);
    const count = (n) => (Number.isInteger(n) && n > 0 ? n : 0);
    const stars = data && data.stars ? data.stars : {};
    return { stars: { guess: count(stars.guess), chain: count(stars.chain) } };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- sounds: one short motif per happening, played upwards for on, down for off ---------

  const MOTIFS = {
    lamp: [988, 1319],
    door: [220, 330],
    rain: [1568, 1175, 1397, 1047],
    chicken: [523, 523, 784],
    flower: [659, 784, 988],
    cat: [440, 660, 494],
  };

  function playMotif(id, on) {
    const notes = on ? MOTIFS[id] : MOTIFS[id].slice().reverse().map((f) => f * 0.75);
    notes.forEach((f, i) => KIDS.tone(f, f * (on ? 1.02 : 0.98), i * 0.11, 0.18, "triangle", 0.16));
  }

  // ---- state ----------------------------------------------------------------------

  let mode = "free";
  let round = null;
  let state = null;
  let misses = 0;
  let solved = false;
  let pendingTimer = null;
  const peekTimers = {};

  const sceneEl = $("scene");
  const goalEl = $("goal");
  const panelEl = $("panel");
  const buttonEls = Array.from(panelEl.querySelectorAll(".magic"));

  function later(fn, ms) {
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(fn, ms);
  }

  function newRound() {
    clearTimeout(pendingTimer);
    // A peek still showing from the last round would reveal the new round's state.
    for (const id of Object.keys(peekTimers)) {
      clearTimeout(peekTimers[id]);
      delete peekTimers[id];
      sceneEl.classList.remove("is-peek-" + id);
    }
    const stars = mode === "free" ? 0 : save.stars[mode];
    round = MB.makeRound(MB.levelFor(mode, stars));
    state = Object.assign({}, round.state);
    misses = 0;
    solved = false;
    render();
    goalEl.classList.remove("is-done");
    if (round.goal) {
      KIDS.flashClass(goalEl, "is-new");
      speakGoal(300);
    } else {
      KIDS.speak(t("tryButtons"), 300);
    }
  }

  function speakGoal(delay) {
    if (round.goal) KIDS.speak(t(round.goal.id + ".goal"), delay);
  }

  function press(index, btn) {
    if (solved) return;
    KIDS.flashClass(btn, "is-pressed");
    const hintBefore = MB.nextButton(round, state);
    const out = MB.press(round, state, index);
    if (out.blockedBy) {
      KIDS.sfx.boop();
      peek(out.event);
      KIDS.speak(t(out.event + ".blocked"), 0);
    } else {
      state = out.state;
      playMotif(out.fired.id, out.fired.state);
      renderScene();
      KIDS.speak(t(out.fired.id + "." + (out.fired.state ? "on" : "off")), 0);
    }
    if (!round.goal) return;
    if (MB.isGoal(round, state)) {
      goalReached();
      return;
    }
    // A press that isn't the next step toward the goal counts as a miss; three bring the hint.
    if (index !== hintBefore) misses++;
    renderHint();
  }

  function peek(id) {
    const cls = "is-peek-" + id;
    clearTimeout(peekTimers[id]);
    sceneEl.classList.remove(cls);
    void sceneEl.getBoundingClientRect();
    sceneEl.classList.add(cls);
    peekTimers[id] = setTimeout(() => sceneEl.classList.remove(cls), PEEK_MS);
  }

  function goalReached() {
    solved = true;
    save.stars[mode]++;
    persist();
    renderHint();
    renderStars();
    goalEl.classList.add("is-done");
    KIDS.sfx.chime();
    KIDS.burst(KIDS.centerOf(goalEl), ["#e2232b", "#1c5cc8", "#f2b705", "#1f8a4c"], 22);
    KIDS.speak(t(round.goal.id + ".on") + " " + t("great"), 700);
    later(newRound, NEXT_ROUND_MS);
  }

  // ---- rendering ------------------------------------------------------------------------

  function renderScene() {
    for (const e of MB.EVENTS) sceneEl.classList.toggle("is-" + e.id, Boolean(state[e.id]));
  }

  // The buttons in play, in this round's order; the rest are hidden.
  function renderButtons() {
    const inPlay = round.buttons.map((b) => buttonEls.find((el) => el.dataset.shape === b.shape));
    buttonEls.forEach((el) => { el.hidden = !inPlay.includes(el); });
    panelEl.replaceChildren(...inPlay, ...buttonEls.filter((el) => !inPlay.includes(el)));
    inPlay.forEach((el, i) => {
      el.dataset.index = String(i);
      el.setAttribute("aria-label", t(round.buttons[i].shape));
    });
  }

  function renderGoal() {
    goalEl.hidden = !round.goal;
    goalEl.querySelectorAll(".goal-icon").forEach((icon) => {
      icon.hidden = !round.goal || icon.dataset.event !== round.goal.id;
    });
    if (round.goal) goalEl.setAttribute("aria-label", t(round.goal.id + ".goal"));
  }

  function renderHint() {
    const hinted = !solved && misses >= MB.HINT_AFTER_MISSES ? MB.nextButton(round, state) : -1;
    buttonEls.forEach((el) => el.classList.toggle("is-hinted", !el.hidden && Number(el.dataset.index) === hinted));
  }

  function renderStars() {
    const el = $("stars");
    if (mode === "free") {
      el.textContent = "";
      el.removeAttribute("aria-label");
      return;
    }
    const n = save.stars[mode];
    el.textContent = "⭐".repeat(Math.min(n, STAR_ROW_MAX)) + (n > STAR_ROW_MAX ? "+" : "");
    el.setAttribute("aria-label", t("stars", { n }));
  }

  function render() {
    renderScene();
    renderButtons();
    renderGoal();
    renderHint();
    renderStars();
    $("btnListen").hidden = mode === "free";
    $("btnShuffle").hidden = mode !== "free";
  }

  function setMode(next) {
    mode = next;
    document.querySelectorAll(".mode").forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.mode === mode));
    });
    newRound();
  }

  // ---- wiring ---------------------------------------------------------------------------

  buttonEls.forEach((el) => {
    el.addEventListener("click", () => press(Number(el.dataset.index), el));
  });
  document.querySelectorAll(".mode").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.mode !== mode) setMode(tab.dataset.mode);
    });
  });
  $("btnListen").addEventListener("click", () => speakGoal(0));
  $("btnShuffle").addEventListener("click", newRound);

  KIDS.bindHeader();
  KIDS.onPrefs(() => {
    KIDS.applyText(t);
    render();
  });
  KIDS.applyText(t);
  newRound();
})();
