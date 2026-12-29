// Color Fusion controller: wires the colors (js/mix.js), the mixing progress (js/stir.js) and
// the drawn paint and knife (js/paint.js) to the bowl, the pots, the three modes and saved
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
  const FLIGHT_MS = 420;
  const DRAG_START_PX = 10;
  const FLASH_MS = 1400;
  const NUDGE_AFTER_MS = 5000;
  const TAP_STROKE_S = 0.4;
  // Where the resting knife's blade lies, in bowl radii from the middle of the bowl.
  const KNIFE_REST = { x: 0.94, y: 0.66 };
  const KNIFE_ANGLE = -38;
  const MAX_PIXEL_RATIO = 2;

  const STRINGS = {
    id: {
      modes: "Mode permainan",
      modeFree: "Bebas",
      modeChallenge: "Tantangan",
      modeBook: "Buku Warna",
      pour: "Tuang cat ke mangkuk",
      stir: "Ayo aduk catnya!",
      mix: "Aduk",
      almost: "Hampir {name}",
      mystery: "Warna ajaib!",
      full: "Mangkuknya penuh!",
      undo: "Ups",
      undoLabel: "Ambil tetes terakhir",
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
      drops: "{n} tetes di mangkuk",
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
      pour: "Pour some paint in the bowl",
      stir: "Mix the paint!",
      mix: "Mix",
      almost: "Almost {name}",
      mystery: "A magic color!",
      full: "The bowl is full!",
      undo: "Oops",
      undoLabel: "Take back the last drop",
      empty: "Empty bowl",
      hint: "Hint",
      next: "Next",
      makeThis: "Make this color",
      letsMake: "Can you make {name}?",
      great: "You did it! {name}!",
      newColor: "New color! {name}",
      allDone: "Every challenge done!",
      level: "Challenge {n}",
      levelLocked: "Challenge {n}, still locked",
      drops: "{n} drops in the bowl",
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

  const newBowl = () => Object.assign(STIR.createBowl(), { paint: PAINT.createPaint() });

  // Free play and challenges each keep their own bowl, so peeking at the other tab
  // doesn't throw away a mix, finished or not.
  const bowls = { free: newBowl(), challenge: newBowl() };
  let mode = "free";
  let levelIndex = firstOpenLevel();
  let matched = false;
  let hintShown = false;
  let inFlight = 0;
  let suppressClickUntil = 0;

  const bowlEl = $("bowl");
  const paintEl = $("paint");
  const stageEl = $("stage");
  const mixNameEl = $("mixName");
  const dropsEl = $("drops");
  const shelfEl = $("shelf");
  const btnMix = $("btnMix");
  const btnUndo = $("btnUndo");
  const btnEmpty = $("btnEmpty");
  const btnHint = $("btnHint");
  const btnNext = $("btnNext");
  const potButtons = {};

  const bowl = () => bowls[mode];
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

  function makeDroplet(pigment) {
    const drop = document.createElement("div");
    drop.className = "droplet" + (pigment === "white" ? " droplet--white" : "");
    drop.style.background = hex(MIX.PIGMENT_RGB[pigment]);
    document.body.appendChild(drop);
    return drop;
  }

  function placeDroplet(drop, x, y) {
    drop.style.left = x + "px";
    drop.style.top = y + "px";
  }

  function flyToBowl(pigment, fromEl, done) {
    if (KIDS.reducedMotion.matches) { done(); return; }
    const from = KIDS.centerOf(fromEl);
    const to = KIDS.centerOf(bowlEl);
    const drop = makeDroplet(pigment);
    placeDroplet(drop, from.x, from.y);
    if (typeof drop.animate !== "function") { drop.remove(); done(); return; }
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const anim = drop.animate([
      { transform: "translate(0, 0) scale(0.6)" },
      { transform: "translate(" + dx * 0.5 + "px, " + (dy * 0.5 - 70) + "px) scale(1)", offset: 0.5 },
      { transform: "translate(" + dx + "px, " + dy + "px) scale(0.7)" },
    ], { duration: FLIGHT_MS, easing: "cubic-bezier(.4,0,.7,1)" });
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      drop.remove();
      done();
    };
    anim.addEventListener("finish", finish);
    anim.addEventListener("cancel", finish);
  }

  // KIDS.flashClass waits for an animation to end, which never happens under reduced motion;
  // there the class shows a still ring instead, so it is timed here.
  const flashTimers = {};
  function flashBowl(cls) {
    clearTimeout(flashTimers[cls]);
    bowlEl.classList.remove(cls);
    void bowlEl.offsetWidth; // restart the animation if it's still running
    bowlEl.classList.add(cls);
    flashTimers[cls] = setTimeout(() => bowlEl.classList.remove(cls), FLASH_MS);
  }

  const burstFromBowl = (colors, count) => KIDS.burst(KIDS.centerOf(bowlEl), colors, count);

  // ---- mixing ---------------------------------------------------------------------------

  function room() {
    return MIX.MAX_DROPS - MIX.dropCount(bowl().recipe) - inFlight;
  }

  function bowlFull() {
    KIDS.sfx.boop();
    flashBowl("is-full");
    KIDS.toast(t("full"));
    KIDS.speak(t("full"), 0);
  }

  function pourFromPot(pigment, potEl) {
    if (room() <= 0) { bowlFull(); return; }
    inFlight++;
    const target = bowl();
    flyToBowl(pigment, potEl, () => {
      inFlight--;
      // The kid may have switched tabs, emptied the bowl or started a level mid-flight; that
      // drop belongs to the bowl it left for.
      if (target === bowl()) addDrop(pigment);
    });
  }

  function addDrop(pigment) {
    const b = bowl();
    const wasLoose = STIR.needsMixing(b);
    if (!STIR.add(b, pigment)) { bowlFull(); return; }
    KIDS.sfx.pop();
    endGlide();
    b.paint.drop(pigment, b.recipe);
    if (STIR.isMixed(b)) { mixDone(); return; }
    renderBowl();
    wake();
    if (!wasLoose) KIDS.speak(t("stir"));
  }

  function undoDrop() {
    const b = bowl();
    const wasMixed = STIR.isMixed(b);
    const pigment = STIR.undo(b);
    if (!pigment) return;
    endGlide();
    if (!wasMixed) b.paint.takeBack(pigment, b.recipe);
    if (!STIR.needsMixing(b)) { mixDone(); return; }
    renderBowl();
    wake();
  }

  function emptyBowl() {
    bowls[mode] = newBowl();
    putKnifeDown();
    KIDS.stopSpeech();
    renderBowl();
    if (mode === "challenge" && !matched) nudgeHint();
  }

  function describe(b) {
    if (STIR.needsMixing(b)) return { text: t("stir"), quiet: false, named: null };
    const rgb = MIX.mixRecipe(b.recipe);
    if (!rgb) return { text: t("pour"), quiet: true, named: null };
    const found = MIX.nearestNamed(rgb);
    if (found.distance <= MIX.MATCH_DISTANCE) return { text: colorName(found.named), quiet: false, named: found.named };
    if (found.distance <= MIX.NEAR_DISTANCE) return { text: t("almost", { name: colorName(found.named) }), quiet: false, named: null };
    return { text: t("mystery"), quiet: false, named: null };
  }

  // The bowl holds one blended color (or nothing, after the last undo): name it and judge it.
  function mixDone() {
    const rgb = MIX.mixRecipe(bowl().recipe);
    bowl().paint.settle(bowl().recipe);
    const info = renderBowl();
    wake();
    if (!rgb) { KIDS.stopSpeech(); return; }

    if (mode === "challenge" && !matched && MIX.distance(rgb, level().target.rgb) <= MIX.MATCH_DISTANCE) {
      completeLevel();
      return;
    }
    if (info.named && discover(info.named)) {
      KIDS.toast("⭐ " + t("newColor", { name: colorName(info.named) }));
      burstFromBowl([hex(info.named.rgb)], 12);
      KIDS.speak(t("newColor", { name: colorName(info.named) }), 150);
      return;
    }
    KIDS.speak(info.text);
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
    flashBowl("is-matched");
    const used = MIX.PIGMENTS.filter((p) => bowl().recipe[p] > 0).map((p) => hex(MIX.PIGMENT_RGB[p]));
    burstFromBowl([hex(target.rgb)].concat(used), 26);
    KIDS.speak(t("great", { name: colorName(target) }), 150);
    renderChallenge();
  }

  function startLevel(i) {
    levelIndex = i;
    matched = false;
    hintShown = false;
    bowls.challenge = newBowl();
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

  function renderBowl() {
    const b = bowl();
    const info = describe(b);
    // Not `disabled`: that would drop keyboard focus the moment the mix is done.
    btnMix.setAttribute("aria-disabled", String(!STIR.needsMixing(b)));
    armNudge();
    mixNameEl.textContent = info.text;
    mixNameEl.classList.toggle("is-quiet", info.quiet);
    dotsInto(dropsEl, b.history);
    dropsEl.setAttribute("aria-label", t("drops", { n: b.history.length }));
    btnUndo.disabled = b.history.length === 0;
    btnEmpty.disabled = b.history.length === 0;
    if (b.history.length >= MIX.MAX_DROPS - 1 && mode === "challenge" && !matched) nudgeHint();
    return info;
  }

  function renderShelf() {
    const pots = mode === "challenge" ? level().pots : MIX.PIGMENTS;
    const hinted = mode === "challenge" && hintShown && !matched
      ? MIX.PIGMENTS.filter((p) => level().target.recipe[p] > 0) : [];
    shelfEl.hidden = mode === "book";
    for (const p of MIX.PIGMENTS) {
      potButtons[p].hidden = !pots.includes(p);
      potButtons[p].classList.toggle("is-hinted", hinted.includes(p));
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
    if (matched && !STIR.needsMixing(bowl())) mixNameEl.textContent = t("great", { name: colorName(target) });
    renderLevels();
    renderShelf();
    showBowlPaint(); // the hint's dots can move the bowl
  }

  function renderPlay() {
    const challenge = mode === "challenge";
    $("screenPlay").classList.toggle("is-challenge", challenge);
    $("levels").hidden = !challenge;
    $("target").hidden = !challenge;
    btnHint.classList.remove("is-nudging");
    if (challenge) {
      renderBowl();
      renderChallenge();
    } else {
      btnHint.hidden = true;
      btnNext.hidden = true;
      renderBowl();
      renderShelf();
      showBowlPaint();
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
      potButtons[p].querySelector(".pot-name").textContent = colorName(MIX.NAMED_BY_ID[p]);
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
    KIDS.stopSpeech();
    putKnifeDown();
    renderMode();
    if (mode === "challenge" && MIX.dropCount(bowl().recipe) === 0) {
      KIDS.speak(t("letsMake", { name: colorName(level().target) }), 200);
    }
  }

  // ---- the palette knife ----------------------------------------------------------------------

  // Positions are in bowl radii from the middle of the paint, like in js/stir.js.
  const knifeEl = $("knife");
  const knifeCtx = knifeEl.getContext("2d");
  const paintCtx = paintEl.getContext("2d");
  const knife = { x: KNIFE_REST.x, y: KNIFE_REST.y, tilt: 0, press: 0, down: false };
  let place = null; // the paint's middle and radius, in page and in stage pixels
  let finger = null; // the pointer dragging the knife, or null
  let glide = null; // strokes the game makes itself, after a tap or the mix button
  let frame = 0;
  let lastTick = 0;
  let nudgeTimer = 0;

  function measure() {
    const paint = paintEl.getBoundingClientRect();
    const stage = stageEl.getBoundingClientRect();
    const radius = paint.width / 2;
    place = {
      radius,
      x: paint.left + radius,
      y: paint.top + radius,
      left: paint.left + radius - stage.left - stageEl.clientLeft,
      top: paint.top + radius - stage.top - stageEl.clientTop,
    };
  }

  function fitKnife() {
    measure();
    if (!place.radius) return;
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
    const b = bowl();
    knifeEl.style.transform = "translate(" + (place.left + knife.x * place.radius) + "px, "
      + (place.top + knife.y * place.radius) + "px) rotate(" + (KNIFE_ANGLE + knife.tilt) + "deg) scaleY(" + (1 - knife.press * 0.1) + ")";
    PAINT.drawKnife(knifeCtx, knifeEl.width / PAINT.KNIFE_BOX.width, STIR.knifeFor(b.history.length),
      b.paint.bladeColors(9), b.paint.coat());
  }

  function showBowlPaint() {
    fitKnife();
    bowl().paint.redraw();
    wake();
  }

  function wake() {
    if (!frame) {
      lastTick = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  // Follows `to` with the time constant `lag` in seconds; returns whether it is still moving.
  function follow(to, lag, dt) {
    const step = lag > 0 ? 1 - Math.exp(-dt / lag) : 1;
    const from = { x: knife.x, y: knife.y };
    knife.x += (to.x - knife.x) * step;
    knife.y += (to.y - knife.y) * step;
    if (Math.hypot(to.x - knife.x, to.y - knife.y) < 0.004) { knife.x = to.x; knife.y = to.y; }
    const dx = knife.x - from.x;
    const dy = knife.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (knife.down) {
      const b = bowl();
      b.paint.smear(from.x, from.y, knife.x, knife.y, STIR.knifeFor(b.history.length), STIR.progress(b));
      if (dist > 0.003) {
        const lean = 1 - Math.exp(-dt / 0.07);
        knife.tilt += (dx / dist * 26 - knife.tilt) * lean;
        knife.press += (Math.abs(dy) / dist - knife.press) * lean;
      }
    } else {
      knife.tilt *= 1 - step;
      knife.press *= 1 - step;
    }
    const moving = knife.x !== to.x || knife.y !== to.y;
    if (!moving && !knife.down) { knife.tilt = 0; knife.press = 0; }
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
    const b = bowl();
    const lag = STIR.knifeFor(b.history.length).lag;
    let busy;
    if (finger) busy = follow(finger, still ? 0 : lag, dt);
    else if (glide) busy = follow(glide, knife.down ? lag * 0.4 : 0.05, dt);
    else busy = follow(KNIFE_REST, still ? 0 : 0.09, dt);
    busy = b.paint.tick(still ? Infinity : dt, STIR.progress(b), Boolean(finger || glide)) || busy || Boolean(glide);
    b.paint.draw(paintCtx);
    drawKnife();
    if (busy) frame = requestAnimationFrame(tick);
  }

  // Every way of stirring ends up here: moves the finger and counts the distance.
  function strokeTo(from, to) {
    const b = bowl();
    const wasLoose = STIR.needsMixing(b);
    const inside = STIR.stroke(b, from.x, from.y, to.x, to.y);
    if (inside > 0) scrape(b.history.length);
    if (wasLoose) {
      if (STIR.isMixed(b)) mixDone();
      else if (inside > 0) armNudge();
    }
  }

  function toBowl(e) {
    return { x: (e.clientX - place.x) / place.radius, y: (e.clientY - place.y) / place.radius };
  }

  function grabKnife(e) {
    if (finger || e.button !== 0) return;
    e.preventDefault();
    endGlide();
    measure();
    const at = toBowl(e);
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
    const at = toBowl(e);
    if (Math.hypot(at.x - finger.x, at.y - finger.y) < STIR.MIN_STEP) return;
    const from = { x: finger.x, y: finger.y };
    finger.x = at.x;
    finger.y = at.y;
    strokeTo(from, at);
    wake();
  }

  function releaseKnife(e) {
    if (!finger || e.pointerId !== finger.id) return;
    const tap = e.type === "pointerup" && !finger.moved ? { x: finger.x, y: finger.y } : null;
    follow(finger, 0, 0); // thick paint lags: finish the smear up to where the finger let go
    putKnifeDown();
    if (tap) strokeOnTap(tap);
  }

  // Ends whatever the knife is doing, without finishing any mixing, and lets it slide back.
  function putKnifeDown() {
    finger = null;
    glide = null;
    knife.down = false;
    stopScrape();
    wake();
  }

  // ---- strokes the game makes: a tap is one stroke, the mix button goes on until it's done ----

  function endGlide() {
    if (glide) putKnifeDown();
  }

  function startGlide(path, speed, length) {
    const at = path(0);
    glide = { path, speed, left: length, u: 0, x: at.x, y: at.y };
    knife.down = false;
    if (KIDS.reducedMotion.matches) {
      // The whole stroke at once: no motion, but the smear is there.
      knife.x = at.x;
      knife.y = at.y;
      knife.down = true;
      while (glide) { stepGlide(0.03); if (glide) follow(glide, 0, 0.03); }
    }
    wake();
  }

  function stepGlide(dt) {
    if (!knife.down) {
      if (Math.hypot(glide.x - knife.x, glide.y - knife.y) > 0.12) return;
      knife.down = true;
    }
    const g = glide;
    let budget = Math.min(g.left, g.speed * dt);
    // Small pieces, so a fast swirl stays round and is measured along its curve.
    while (budget > 1e-6 && glide === g) {
      const at = g.path(g.u + 0.04);
      const from = { x: g.x, y: g.y };
      const dist = Math.hypot(at.x - from.x, at.y - from.y);
      g.u += 0.04;
      g.x = at.x;
      g.y = at.y;
      g.left -= dist;
      budget -= dist;
      strokeTo(from, at);
      if (g.left <= 1e-6 || (g.untilMixed && !STIR.needsMixing(bowl()))) putKnifeDown();
    }
  }

  // Through the tapped spot and across the middle, turning back at the edge of the paint.
  function strokeOnTap(tap) {
    const b = bowl();
    if (!b.history.length) return;
    const edge = STIR.paintRadius(b.history.length) * 0.85;
    const far = Math.hypot(tap.x, tap.y);
    const dir = far > 0.05 ? { x: -tap.x / far, y: -tap.y / far } : { x: 0.8, y: -0.6 };
    const start = Math.min(far, edge);
    const path = (u) => {
      // Distance from the tapped side, folded back and forth between the two edges.
      const along = (edge - start + u) % (4 * edge);
      const at = along <= 2 * edge ? edge - along : along - 3 * edge;
      return { x: -dir.x * at, y: -dir.y * at };
    };
    startGlide(path, STIR.STROKE / TAP_STROKE_S, STIR.STROKE);
  }

  function mixAll() {
    const b = bowl();
    if (!STIR.needsMixing(b) || glide && glide.untilMixed) return;
    putKnifeDown();
    if (KIDS.reducedMotion.matches) {
      STIR.finish(b);
      mixDone();
      return;
    }
    const size = STIR.paintRadius(b.history.length) * 0.72;
    const swirl = (u) => ({
      x: Math.cos(u * 2.6) * size * (0.62 + 0.38 * Math.sin(u * 1.1)),
      y: Math.sin(u * 2.6) * size * (0.62 + 0.38 * Math.sin(u * 1.1)),
    });
    const work = STIR.neededWork(b) * (1 - STIR.progress(b));
    startGlide(swirl, work / (0.8 + 0.07 * b.history.length), Infinity);
    glide.untilMixed = true;
    armNudge();
  }

  // ---- a gentle reminder when unmixed paint is left alone ------------------------------------

  function armNudge() {
    clearTimeout(nudgeTimer);
    btnMix.classList.remove("is-nudging");
    knifeEl.classList.remove("is-nudging");
    if (mode === "book" || !STIR.needsMixing(bowl())) return;
    nudgeTimer = setTimeout(() => {
      btnMix.classList.add("is-nudging");
      knifeEl.classList.add("is-nudging");
      if (!document.hidden) KIDS.speak(t("stir"), 0);
    }, NUDGE_AFTER_MS);
  }

  // ---- the scraping sound: soft filtered noise that dies out by itself ------------------------

  let scraper = null;

  function scrape(drops) {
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
    scraper.filter.frequency.setTargetAtTime(1500 - 75 * drops, now, 0.05);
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

  // ---- paint pots: tap to pour, or drag a drop onto the bowl ------------------------------------

  function overBowl(x, y) {
    const c = KIDS.centerOf(bowlEl);
    return Math.hypot(x - c.x, y - c.y) <= bowlEl.getBoundingClientRect().width / 2;
  }

  function buildPot(pigment) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pot";
    btn.dataset.pigment = pigment;
    btn.style.setProperty("--pigment", hex(MIX.PIGMENT_RGB[pigment]));
    const jar = document.createElement("span");
    jar.className = "jar";
    jar.setAttribute("aria-hidden", "true");
    const lid = document.createElement("span");
    lid.className = "jar-lid";
    const body = document.createElement("span");
    body.className = "jar-body";
    jar.append(lid, body);
    const label = document.createElement("span");
    label.className = "pot-name";
    btn.append(jar, label);

    let drag = null;
    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ghost: null };
    });
    btn.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.ghost) {
        if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG_START_PX) return;
        btn.setPointerCapture(e.pointerId);
        drag.ghost = makeDroplet(pigment);
      }
      placeDroplet(drag.ghost, e.clientX, e.clientY - 28);
      bowlEl.classList.toggle("is-drop-target", overBowl(e.clientX, e.clientY));
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const ghost = drag.ghost;
      drag = null;
      if (!ghost) return; // a plain tap: the click handler pours
      suppressClickUntil = performance.now() + 400;
      ghost.remove();
      bowlEl.classList.remove("is-drop-target");
      if (e.type === "pointerup" && overBowl(e.clientX, e.clientY)) {
        if (room() <= 0) bowlFull(); else addDrop(pigment);
      }
    };
    btn.addEventListener("pointerup", endDrag);
    btn.addEventListener("pointercancel", endDrag);
    btn.addEventListener("click", () => {
      if (performance.now() < suppressClickUntil) return;
      pourFromPot(pigment, jar);
    });

    potButtons[pigment] = btn;
    return btn;
  }

  // ---- wiring ---------------------------------------------------------------------------------

  shelfEl.replaceChildren(...MIX.PIGMENTS.map(buildPot));

  document.querySelectorAll(".mode").forEach((tab) => {
    tab.addEventListener("click", () => setMode(tab.dataset.mode));
  });
  paintEl.width = PAINT.GRID;
  paintEl.height = PAINT.GRID;
  // A child also grabs the knife by its handle, which reaches out of the bowl.
  bowlEl.addEventListener("pointerdown", grabKnife);
  knifeEl.addEventListener("pointerdown", grabKnife);
  stageEl.addEventListener("pointermove", dragKnife);
  ["pointerup", "pointercancel", "lostpointercapture"].forEach((type) => stageEl.addEventListener(type, releaseKnife));
  window.addEventListener("resize", () => {
    putKnifeDown();
    if (mode !== "book") showBowlPaint();
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) putKnifeDown(); });
  btnMix.addEventListener("click", mixAll);
  btnUndo.addEventListener("click", undoDrop);
  btnEmpty.addEventListener("click", emptyBowl);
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
    bowls.challenge = newBowl();
    renderMode();
  });

  KIDS.bindHeader();
  KIDS.onPrefs((prefs) => {
    if (!prefs.sound) stopScrape();
    applyLanguage();
  });
  applyLanguage();
})();
