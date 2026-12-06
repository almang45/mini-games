// Robot Menari controller: builds the kid's program from the move tiles, plays dances beat by
// beat (pose + tone per move), compares the kid's dance with the teacher's through
// js/dance.js, marks the slots that differ, and saves cleared levels per mode. Speech, sound
// and the header toggles come from shared/kids/kids.js.
(function () {
  "use strict";
  const KIDS = window.KIDS;
  const D = window.ROBOT_DANCE;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "robot-dance.v1";
  const BEAT_MS = 620;
  const POSE_MS = 440;
  const NEXT_LEVEL_MS = 2400;

  const ICONS = { jump: "🦘", clap: "👏", spin: "🌀", arms: "🙌" };
  // Each move has its own note and sound, so a dance is also a short tune.
  const NOTES = {
    jump: () => KIDS.tone(392, 784, 0, 0.3, "sine", 0.22),
    clap: () => { KIDS.tone(1047, 900, 0, 0.07, "square", 0.08); KIDS.tone(1047, 900, 0.1, 0.07, "square", 0.08); },
    spin: () => KIDS.tone(659, 494, 0, 0.36, "triangle", 0.2),
    arms: () => KIDS.tone(523, 523, 0, 0.32, "triangle", 0.2),
  };

  const STRINGS = {
    id: {
      title: "Robot Menari",
      modes: "Mode permainan",
      modeFree: "Bebas",
      modeCopy: "Tiru",
      modeLoop: "Ulangi",
      levels: "Tingkat",
      level: "Tingkat {n}",
      levelLocked: "Tingkat {n}, belum terbuka",
      program: "Tarianmu",
      moves: "Gerakan",
      watch: "Lihat lagi",
      loopBtn: "Ulangi",
      undo: "Hapus",
      play: "Menari",
      slotEmpty: "Kotak kosong",
      slot: "{move}, ketuk untuk hapus",
      times: "{n} kali",
      teacher: "Robot guru",
      kid: "Robotmu",
      promptFree: "Buat tarianmu sendiri, lalu tekan main!",
      promptCopy: "Lihat robot guru, lalu tirukan!",
      promptLoop: "Tariannya berulang. Pakai tombol ulangi!",
      free: "Tarian keren!",
      match: "Sama persis!",
      diff: "Hampir! Lihat yang bertanda tanya.",
      short: "Tariannya kurang panjang.",
      shortLoop: "Tariannya kurang panjang. Ulangi lagi!",
      long: "Tariannya kepanjangan.",
      levelDone: "Tingkat {n} selesai!",
      allDone: "Semua tingkat selesai!",
      jump: "lompat", clap: "tepuk tangan", spin: "putar", arms: "angkat tangan",
    },
    en: {
      title: "Robot Dance",
      modes: "Game mode",
      modeFree: "Free",
      modeCopy: "Copy",
      modeLoop: "Repeat",
      levels: "Levels",
      level: "Level {n}",
      levelLocked: "Level {n}, still locked",
      program: "Your dance",
      moves: "Moves",
      watch: "Watch again",
      loopBtn: "Repeat",
      undo: "Remove",
      play: "Dance",
      slotEmpty: "Empty slot",
      slot: "{move}, tap to remove",
      times: "{n} times",
      teacher: "Teacher robot",
      kid: "Your robot",
      promptFree: "Make your own dance, then press play!",
      promptCopy: "Watch the teacher robot, then copy it!",
      promptLoop: "The dance repeats. Use the repeat button!",
      free: "What a dance!",
      match: "Exactly the same!",
      diff: "Almost! Look at the question marks.",
      short: "The dance is too short.",
      shortLoop: "The dance is too short. Repeat it more!",
      long: "The dance is too long.",
      levelDone: "Level {n} done!",
      allDone: "Every level done!",
      jump: "jump", clap: "clap", spin: "spin", arms: "arms up",
    },
  };
  const t = KIDS.translator(STRINGS);

  // ---- saved progress ----------------------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY) || {};
    const ids = new Set(D.LEVELS.map((l) => l.id));
    const list = (v) => (Array.isArray(v) ? v.filter((id) => ids.has(id)) : []);
    return { copy: list(data.copy), loop: list(data.loop) };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- state -----------------------------------------------------------------------------

  let mode = "copy";
  let levelIndex = 0;
  let target = [];
  let moves = [];
  let times = 1;
  let fails = 0;
  let marks = { diffAt: [], tooShort: false, tooLong: false };
  let busy = false;
  let runId = 0;
  let previewId = 0;
  const timers = new Set();

  const levels = () => D.levelsFor(mode);
  const level = () => levels()[levelIndex];
  const slotCount = () => (mode === "free" ? D.MAX_SLOTS : level().slots);
  const isCleared = (i) => mode !== "free" && save[mode].includes(levels()[i].id);
  const isUnlocked = (i) => i === 0 || isCleared(i) || isCleared(i - 1);

  function firstOpen() {
    if (mode === "free") return 0;
    const i = levels().findIndex((l) => !save[mode].includes(l.id));
    return i === -1 ? 0 : i;
  }

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }

  function stopAll() {
    timers.forEach(clearTimeout);
    timers.clear();
    runId++;
    busy = false;
    pose($("teacher"), null);
    pose($("kid"), null);
  }

  // ---- dancing -----------------------------------------------------------------------------

  function pose(robot, move) {
    if (move) robot.dataset.move = move;
    else delete robot.dataset.move;
    robot.classList.toggle("is-beat", Boolean(move));
  }

  // Dances both robots beat by beat; `kidDance` may be shorter or longer than `teacherDance`.
  function dance(teacherDance, kidDance, done) {
    const id = ++runId;
    busy = true;
    renderControls();
    const beats = Math.max(teacherDance.length, kidDance.length);
    const beat = (n) => {
      if (id !== runId) return;
      // Read the slots each beat: a language or sound toggle re-renders them mid-dance.
      const slotEls = Array.from($("slots").children);
      slotEls.forEach((el) => el.classList.remove("is-active"));
      if (n >= beats) {
        pose($("teacher"), null);
        pose($("kid"), null);
        busy = false;
        renderControls();
        done();
        return;
      }
      const tm = teacherDance[n];
      const km = kidDance[n];
      pose($("teacher"), tm || null);
      pose($("kid"), km || null);
      // One note per beat: the kid's move when both dance, so a wrong move is heard too.
      if (km) NOTES[km]();
      else if (tm) NOTES[tm]();
      if (km && moves.length) {
        const el = slotEls[D.slotOf(D.program(moves, times), n)];
        if (el) el.classList.add("is-active");
      }
      later(() => {
        if (id !== runId) return;
        pose($("teacher"), null);
        pose($("kid"), null);
      }, POSE_MS);
      later(() => beat(n + 1), BEAT_MS);
    };
    beat(0);
  }

  function demo() {
    if (mode === "free") return;
    clearMarks();
    renderProgram();
    dance(target, [], () => {});
  }

  // ---- play ---------------------------------------------------------------------------------

  function prompt() {
    return mode === "free" ? t("promptFree") : mode === "copy" ? t("promptCopy") : t("promptLoop");
  }

  function startLevel(i) {
    stopAll();
    levelIndex = i;
    target = mode === "free" ? [] : D.makeTarget(level());
    moves = [];
    times = 1;
    fails = 0;
    clearMarks();
    render();
    KIDS.speak(prompt(), 250);
    // Skip the opening demo if the kid already pressed ▶: it would cut their dance off unjudged.
    if (mode !== "free") later(() => { if (!busy) demo(); }, 1400);
  }

  function setMode(next) {
    mode = next;
    startLevel(firstOpen());
  }

  function clearMarks() {
    marks = { diffAt: [], tooShort: false, tooLong: false };
  }

  function addMove(m) {
    if (busy) return;
    NOTES[m]();
    pose($("kid"), m);
    // Only the latest preview may clear the pose, and never once a dance has started.
    const preview = ++previewId;
    later(() => { if (preview === previewId && !busy) pose($("kid"), null); }, POSE_MS);
    if (moves.length >= slotCount()) {
      KIDS.flashClass($("program"), "is-wrong");
      return;
    }
    moves.push(m);
    clearMarks();
    renderProgram(moves.length - 1);
    renderControls();
  }

  function removeAt(i) {
    if (busy || i >= moves.length) return;
    KIDS.sfx.tap();
    moves.splice(i, 1);
    clearMarks();
    renderProgram();
    renderControls();
  }

  function cycleLoop() {
    if (busy) return;
    times = D.TIMES[(D.TIMES.indexOf(times) + 1) % D.TIMES.length];
    KIDS.sfx.tap();
    if (times > 1) KIDS.speak(t("times", { n: KIDS.numberWord(times) }), 0);
    clearMarks();
    renderProgram();
    renderControls();
  }

  function playProgram() {
    if (busy || !moves.length) return;
    clearMarks();
    renderProgram();
    const prog = D.program(moves, times);
    dance(mode === "free" ? [] : target, D.expand(prog), () => judge(prog));
  }

  function judge(prog) {
    if (mode === "free") {
      KIDS.flashClass($("kid"), "is-happy");
      KIDS.sfx.chime();
      KIDS.speak(t("free"), 0);
      return;
    }
    const res = D.compare(prog, target);
    if (res.match) {
      levelDone();
      return;
    }
    fails++;
    marks = { diffAt: res.diffAt, tooShort: res.tooShort, tooLong: res.tooLong };
    KIDS.flashClass($("kid"), "is-confused");
    KIDS.sfx.boop();
    let said = t("diff");
    // "Repeat it more" only once every slot is filled; with empty slots the kid needs more moves.
    const repeatMore = mode === "loop" && moves.length >= slotCount();
    if (!res.diffAt.length) said = res.tooLong ? t("long") : repeatMore ? t("shortLoop") : t("short");
    KIDS.speak(said, 0);
    renderProgram();
    renderControls();
  }

  function levelDone() {
    busy = true;
    renderControls();
    const lv = level();
    if (!save[mode].includes(lv.id)) {
      save[mode].push(lv.id);
      persist();
    }
    renderLevels();
    KIDS.flashClass($("kid"), "is-happy");
    KIDS.flashClass($("teacher"), "is-happy");
    KIDS.sfx.fanfare();
    KIDS.burst(KIDS.centerOf($("stage")), ["#e2232b", "#ffd200", "#1c5cc8", "#1a9e4c"], 24);
    const done = t("levelDone", { n: levelIndex + 1 });
    KIDS.toast("⭐ " + done);
    KIDS.speak(t("match") + " " + done, 0);
    const last = levelIndex === levels().length - 1;
    if (last) later(() => KIDS.toast("🎉 " + t("allDone")), 1400);
    const id = runId;
    later(() => {
      if (id !== runId) return;
      startLevel(last ? levelIndex : levelIndex + 1);
    }, NEXT_LEVEL_MS);
  }

  // ---- rendering ---------------------------------------------------------------------------

  function renderModes() {
    document.querySelectorAll(".mode").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.mode === mode)));
    $("board").classList.toggle("is-free", mode === "free");
    $("levels").hidden = mode === "free";
  }

  function renderLevels() {
    if (mode === "free") return;
    const strip = $("levels");
    strip.replaceChildren(...levels().map((_, i) => {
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
  }

  function renderProgram(fresh) {
    const hint = fails >= D.HINT_AFTER_FAILS;
    const slots = Array.from({ length: slotCount() }, (_, i) => {
      const m = moves[i];
      const el = document.createElement(m ? "button" : "span");
      el.className = "slot";
      if (m) {
        el.type = "button";
        el.classList.add("is-filled");
        el.textContent = ICONS[m];
        el.setAttribute("aria-label", t("slot", { move: t(m) }));
        el.addEventListener("click", () => removeAt(i));
        if (i === fresh) el.classList.add("is-new");
      } else {
        el.setAttribute("aria-label", t("slotEmpty"));
        el.setAttribute("role", "img");
      }
      const diff = marks.diffAt.includes(i);
      // Too short with every slot right: the first empty slot is what's missing.
      const missing = !m && marks.tooShort && !marks.diffAt.length && i === moves.length && (mode !== "loop" || moves.length < level().slots);
      el.classList.toggle("is-diff", diff);
      el.classList.toggle("is-missing", missing);
      el.classList.toggle("is-hinted", hint && (diff || missing));
      return el;
    });
    $("slots").replaceChildren(...slots);
    const loop = $("loop");
    loop.classList.toggle("is-on", times > 1);
    const countOff = !marks.diffAt.length && (marks.tooLong || (marks.tooShort && mode === "loop" && moves.length === level().slots));
    loop.classList.toggle("is-off-count", countOff && times > 1);
    $("loopBadge").textContent = "🔁 " + "•".repeat(times);
    $("program").setAttribute("aria-label", t("program") + (times > 1 ? ", " + t("times", { n: times }) : ""));
  }

  function renderControls() {
    const full = moves.length >= slotCount();
    document.querySelectorAll(".move-tile").forEach((btn) => {
      btn.disabled = busy;
      btn.setAttribute("aria-label", t(btn.dataset.move));
    });
    $("btnWatch").hidden = mode === "free";
    $("btnWatch").disabled = busy;
    $("btnLoop").hidden = mode === "copy";
    $("btnLoop").disabled = busy;
    $("loopDots").textContent = times > 1 ? "•".repeat(times) : "";
    $("btnUndo").disabled = busy || !moves.length;
    $("btnPlay").disabled = busy || !moves.length;
    // A hint for the repeat count: the loop button bounces when only the count is off.
    const hint = fails >= D.HINT_AFTER_FAILS && !marks.diffAt.length && mode === "loop" && full && (marks.tooShort || marks.tooLong);
    $("btnLoop").classList.toggle("is-hinted", hint);
    $("teacher").setAttribute("aria-label", t("teacher"));
    $("kid").setAttribute("aria-label", t("kid"));
  }

  function render() {
    renderModes();
    renderLevels();
    renderProgram();
    renderControls();
  }

  // ---- wiring ----------------------------------------------------------------------------------

  const robotArt = $("robotArt").content.firstElementChild;
  $("teacher").append(robotArt.cloneNode(true));
  $("kid").append(robotArt.cloneNode(true));

  document.querySelectorAll(".mode").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.mode !== mode) setMode(tab.dataset.mode);
    });
  });
  document.querySelectorAll(".move-tile").forEach((btn) => btn.addEventListener("click", () => addMove(btn.dataset.move)));
  $("btnWatch").addEventListener("click", () => { if (!busy) demo(); });
  $("btnLoop").addEventListener("click", cycleLoop);
  $("btnUndo").addEventListener("click", () => removeAt(moves.length - 1));
  $("btnPlay").addEventListener("click", playProgram);

  KIDS.bindHeader();
  KIDS.onPrefs(() => {
    KIDS.applyText(t);
    render();
  });
  KIDS.applyText(t);
  levelIndex = firstOpen();
  startLevel(levelIndex);
})();
