// Sortir Mainan controller: deals a round from js/sort.js, shows one toy at a time, checks the
// basket a kid taps, reveals hidden rules after a run of right answers, and saves cleared
// levels. Color names come from color-fusion/js/mix.js; speech, sound and the header toggles
// from shared/kids/kids.js.
(function () {
  "use strict";
  const MIX = window.MIX;
  const KIDS = window.KIDS;
  const S = window.TOY_SORT;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "toy-sort.v1";
  const FLIGHT_MS = 420;
  const NEXT_TOY_MS = 350;
  const NEXT_LEVEL_MS = 2200;

  const STRINGS = {
    id: {
      title: "Sortir Mainan",
      levels: "Tingkat",
      level: "Tingkat {n}",
      levelLocked: "Tingkat {n}, belum terbuka",
      listen: "Dengar",
      baskets: "Keranjang",
      prompt: "Masukkan ke keranjang yang cocok!",
      promptSecret: "Aturannya rahasia. Coba tebak!",
      found: "Ketemu aturannya!",
      notHere: "Bukan di sini.",
      basket: "Keranjang {rule}",
      basketSecret: "Keranjang rahasia",
      and: "{a} dan {b}",
      else: "lainnya",
      toy: "Mainan: {name}",
      levelDone: "Tingkat {n} selesai!",
      allDone: "Semua tingkat selesai!",
      great: "Hebat!",
      // A toy is said kind first in Indonesian: "balok segitiga merah besar".
      toyOrder: "kind shape color size",
      ball: "bola", block: "balok", doll: "boneka", car: "mobil", boat: "kapal", plane: "pesawat", cat: "kucing", fish: "ikan", duck: "bebek",
      animal: "hewan", vehicle: "kendaraan",
      round: "bulat", square: "kotak", triangle: "segitiga",
      big: "besar", small: "kecil",
    },
    en: {
      title: "Toy Sort",
      levels: "Levels",
      level: "Level {n}",
      levelLocked: "Level {n}, still locked",
      listen: "Listen",
      baskets: "Baskets",
      prompt: "Put it in the basket that fits!",
      promptSecret: "The rule is a secret. Can you guess it?",
      found: "You found the rule!",
      notHere: "Not this one.",
      basket: "{rule} basket",
      basketSecret: "Secret basket",
      and: "{a} and {b}",
      else: "everything else",
      toy: "Toy: {name}",
      levelDone: "Level {n} done!",
      allDone: "Every level done!",
      great: "Well done!",
      toyOrder: "size color shape kind",
      ball: "ball", block: "block", doll: "doll", car: "car", boat: "boat", plane: "plane", cat: "cat", fish: "fish", duck: "duck",
      animal: "animals", vehicle: "vehicles",
      round: "round", square: "square", triangle: "triangle",
      big: "big", small: "small",
    },
  };
  const t = KIDS.translator(STRINGS);

  // ---- saved progress ----------------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY);
    const ids = new Set(S.LEVELS.map((l) => l.id));
    return { cleared: data && Array.isArray(data.cleared) ? data.cleared.filter((id) => ids.has(id)) : [] };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- state ----------------------------------------------------------------------

  let levelIndex = firstOpenLevel();
  let round = null;
  let toyIndex = 0;
  let misses = 0;
  let streak = 0;
  let revealed = true;
  let busy = false;
  let roundId = 0;
  let flight = null;
  const timers = new Set();

  const spotEl = $("toySpot");
  const basketsEl = $("baskets");

  const level = () => S.LEVELS[levelIndex];
  const toy = () => round.toys[toyIndex];
  const isCleared = (i) => save.cleared.includes(S.LEVELS[i].id);
  const isUnlocked = (i) => i === 0 || isCleared(i) || isCleared(i - 1);

  function firstOpenLevel() {
    const i = S.LEVELS.findIndex((l) => !save.cleared.includes(l.id));
    return i === -1 ? 0 : i;
  }

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }

  const colorName = (id) => MIX.NAMED_BY_ID[id].name[KIDS.prefs.lang].toLowerCase();

  // Says only what matters: shape for blocks, size when the level sorts by size.
  function toyName(item) {
    const parts = {
      kind: t(item.kind),
      shape: item.kind === "block" ? t(item.shape) : "",
      color: colorName(item.color),
      size: level().type === "size" ? t(item.size) : "",
    };
    return t("toyOrder").split(" ").map((p) => parts[p]).filter(Boolean).join(" ");
  }

  function condText(c) {
    return c.attr === "color" ? colorName(c.value) : t(c.value);
  }

  function ruleText(r) {
    if (r.else) return t("else");
    if (r.all.length === 2) return t("and", { a: condText(r.all[0]), b: condText(r.all[1]) });
    return condText(r.all[0]);
  }

  // ---- drawing ------------------------------------------------------------------------

  function cloneArt(id) {
    return $(id).content.firstElementChild.cloneNode(true);
  }

  function toyEl(item) {
    const el = document.createElement("div");
    el.className = "toy";
    el.dataset.kind = item.kind;
    el.dataset.color = item.color;
    el.dataset.size = item.size;
    if (item.shape) el.dataset.shape = item.shape;
    el.append(cloneArt("toy-" + item.kind));
    return el;
  }

  // One badge part per condition: a pattern swatch for a color, an outline for a shape, a big
  // or small square for a size, a little toy for a kind or group.
  function badgePart(c) {
    const part = document.createElement("span");
    part.className = "badge-part";
    if (c.attr === "color") {
      part.dataset.color = c.value;
      part.append(cloneArt("badge-color"));
    } else if (c.attr === "shape") {
      part.dataset.shape = c.value;
      part.append(cloneArt("badge-shape"));
    } else if (c.attr === "size") {
      part.dataset.size = c.value;
      part.append(cloneArt("badge-size"));
    } else {
      const kind = c.attr === "group" ? (c.value === "animal" ? "cat" : "car") : c.value;
      part.classList.add("toy");
      part.dataset.kind = kind;
      part.append(cloneArt("toy-" + kind));
    }
    return part;
  }

  function badgeEl(r) {
    const badge = document.createElement("span");
    badge.className = "badge";
    if (r.else) {
      const part = document.createElement("span");
      part.className = "badge-part";
      part.append(cloneArt("badge-else"));
      badge.append(part);
    } else {
      r.all.forEach((c, i) => {
        if (i > 0) {
          const plus = document.createElement("span");
          plus.className = "badge-and";
          plus.textContent = "+";
          badge.append(plus);
        }
        badge.append(badgePart(c));
      });
      badge.classList.toggle("is-and", r.all.length > 1);
    }
    badge.classList.toggle("is-secret", !revealed);
    return badge;
  }

  function fly(fromEl, toEl, item, done) {
    if (KIDS.reducedMotion.matches) { done(); return; }
    const from = fromEl.getBoundingClientRect();
    const to = toEl.getBoundingClientRect();
    const ghost = document.createElement("div");
    ghost.className = "flying";
    ghost.style.left = from.left + "px";
    ghost.style.top = from.top + "px";
    ghost.style.width = from.width + "px";
    ghost.style.height = from.height + "px";
    ghost.append(toyEl(item));
    document.body.appendChild(ghost);
    if (typeof ghost.animate !== "function") { ghost.remove(); done(); return; }
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + to.height / 2 - (from.top + from.height / 2);
    const anim = ghost.animate([
      { transform: "translate(0, 0) scale(1)" },
      { transform: "translate(" + dx * 0.5 + "px, " + (dy * 0.5 - 70) + "px) scale(0.7)", offset: 0.5 },
      { transform: "translate(" + dx + "px, " + dy + "px) scale(0.3)" },
    ], { duration: FLIGHT_MS, easing: "cubic-bezier(.4,0,.6,1)" });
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

  function promptText() {
    return revealed ? t("prompt") : t("promptSecret");
  }

  function startLevel(i) {
    timers.forEach(clearTimeout);
    timers.clear();
    roundId++;
    if (flight) flight.cancel();
    levelIndex = i;
    round = S.makeRound(level());
    toyIndex = 0;
    misses = 0;
    streak = 0;
    revealed = !level().secret;
    busy = false;
    render();
    KIDS.speak(promptText() + " " + toyName(toy()), 250);
  }

  function choose(index, btn) {
    if (busy) return;
    const item = toy();
    if (S.sort(round, item, index) === "wrong") {
      misses++;
      streak = 0;
      KIDS.sfx.boop();
      KIDS.flashClass(btn, "is-wrong");
      KIDS.flashClass(spotEl.firstElementChild, "is-bounced");
      KIDS.speak(t("notHere"), 0);
      if (misses >= S.HINT_AFTER_MISSES) markHint();
      return;
    }
    busy = true;
    streak++;
    const id = roundId;
    fly(spotEl.firstElementChild, btn.querySelector(".basket-body"), item, () => {
      if (id !== roundId) return;
      KIDS.sfx.pop();
      KIDS.flashClass(btn, "is-right");
      toyIndex++;
      misses = 0;
      let said = toyName(item);
      if (!revealed && streak >= S.REVEAL_AFTER) {
        revealed = true;
        said += ". " + t("found");
        KIDS.sfx.chime();
        renderBaskets(true);
      }
      renderProgress();
      if (toyIndex >= round.toys.length) {
        spotEl.replaceChildren();
        // One utterance: a later speak() would cancel the toy's name and the "found" line.
        const end = /[.!?]$/.test(said) ? " " : ". ";
        KIDS.speak(said + end + t("great") + " " + t("levelDone", { n: levelIndex + 1 }), 0);
        later(levelDone, 700);
        return;
      }
      KIDS.speak(said, 0);
      later(() => {
        if (id !== roundId) return;
        busy = false;
        renderToy();
        renderHint();
      }, NEXT_TOY_MS);
    });
  }

  function levelDone() {
    if (!isCleared(levelIndex)) {
      save.cleared.push(level().id);
      persist();
    }
    if (!revealed) {
      revealed = true;
      renderBaskets(true);
    }
    renderLevels();
    const done = t("levelDone", { n: levelIndex + 1 });
    KIDS.sfx.fanfare();
    KIDS.burst(KIDS.centerOf(basketsEl), S.COLORS.map((id) => MIX.toHex(MIX.NAMED_BY_ID[id].rgb)), 24);
    const last = levelIndex === S.LEVELS.length - 1;
    // One toast: a second one in the same tick would replace the first before it paints.
    KIDS.toast(last ? "🎉 " + done + " " + t("allDone") : "⭐ " + done);
    later(() => startLevel(last ? levelIndex : levelIndex + 1), NEXT_LEVEL_MS);
  }

  // ---- rendering ------------------------------------------------------------------------

  function renderLevels() {
    const strip = $("levels");
    strip.replaceChildren(...S.LEVELS.map((_, i) => {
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

  function renderToy() {
    if (toyIndex >= round.toys.length) {
      spotEl.replaceChildren();
      return;
    }
    const el = toyEl(toy());
    el.classList.add("is-new");
    spotEl.replaceChildren(el);
    spotEl.setAttribute("aria-label", t("toy", { name: toyName(toy()) }));
  }

  function renderBaskets(justRevealed) {
    basketsEl.replaceChildren(...round.baskets.map((r, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "basket";
      const badge = badgeEl(r);
      if (justRevealed) badge.classList.add("is-revealed");
      const body = document.createElement("span");
      body.className = "basket-body";
      btn.append(badge, body);
      btn.setAttribute("aria-label", revealed ? t("basket", { rule: ruleText(r) }) : t("basketSecret"));
      btn.addEventListener("click", () => choose(i, btn));
      return btn;
    }));
  }

  function renderProgress() {
    $("progress").replaceChildren(...round.toys.map((_, i) => {
      const dot = document.createElement("span");
      dot.className = "progress-dot" + (i < toyIndex ? " is-done" : "");
      return dot;
    }));
  }

  function markHint() {
    const right = S.basketFor(round.baskets, toy());
    Array.from(basketsEl.children).forEach((el, i) => el.classList.toggle("is-hinted", i === right));
  }

  function renderHint() {
    if (misses >= S.HINT_AFTER_MISSES) markHint();
    else Array.from(basketsEl.children).forEach((el) => el.classList.remove("is-hinted"));
  }

  function render() {
    renderLevels();
    renderToy();
    renderBaskets(false);
    renderProgress();
    renderHint();
  }

  // ---- wiring ---------------------------------------------------------------------------

  $("btnListen").addEventListener("click", () => {
    if (toyIndex < round.toys.length) KIDS.speak(promptText() + " " + toyName(toy()), 0);
  });

  KIDS.bindHeader();
  KIDS.onPrefs(() => {
    KIDS.applyText(t);
    render();
  });
  KIDS.applyText(t);
  startLevel(levelIndex);
})();
