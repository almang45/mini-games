// Resep Kue controller: lays out a recipe's step cards, checks each tap against js/recipe.js,
// shows the dish's layers as steps get done, and saves finished recipes per mode. Speech, sound
// and the header toggles come from shared/kids/kids.js.
(function () {
  "use strict";
  const KIDS = window.KIDS;
  const R = window.RECIPE;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "recipe.v1";
  const NEXT_RECIPE_MS = 2600;

  // Placeholder icons for the design pass: one picture per recipe and per step.
  const RECIPE_ICONS = { "bread-jam": "🍞", "iced-tea": "🧋", "orange-juice": "🍊", "fried-banana": "🍌", cake: "🎂" };
  const STEP_ICONS = {
    bread: "🍞", jam: "🍓",
    glass: "🥛", tea: "🫖", ice: "🧊",
    cut: "🔪", squeeze: "✊", pour: "🫗",
    peel: "🍌", batter: "🥣", fry: "🍳",
    flour: "🌾", egg: "🥚", mix: "🥄", bake: "🔥",
  };

  const STRINGS = {
    id: {
      title: "Resep Kue",
      modes: "Mode permainan",
      modeFollow: "Ikuti Resep",
      modeFree: "Masak Sendiri",
      recipes: "Resep",
      listen: "Dengar",
      tray: "Kartu langkah",
      recipeCard: "Kartu resep: {steps}",
      promptFollow: "Ayo buat {recipe}! Ikuti kartu resep.",
      promptFree: "Ayo buat {recipe}! Mana yang duluan?",
      nextIs: "Berikutnya: {step}.",
      lookCard: "Lihat resepnya. {need} dulu.",
      firstThen: "{need} dulu, baru {step}.",
      adult: "Minta bantuan orang dewasa, ya!",
      ready: "{recipe} siap!",
      allDone: "Semua resep selesai!",
      great: "Hebat!",
      dish: "{recipe}: {done} dari {total} langkah",
      "bread-jam": "roti selai", "iced-tea": "es teh", "orange-juice": "jus jeruk", "fried-banana": "pisang goreng", cake: "kue",
      bread: "ambil roti", jam: "oles selai",
      glass: "ambil gelas", tea: "tuang teh", ice: "masukkan es",
      cut: "potong jeruk", squeeze: "peras jeruk", pour: "tuang ke gelas",
      peel: "kupas pisang", batter: "celup ke tepung", fry: "goreng",
      flour: "masukkan tepung", egg: "masukkan telur", mix: "aduk", bake: "panggang",
    },
    en: {
      title: "Little Recipes",
      modes: "Game mode",
      modeFollow: "Follow the Recipe",
      modeFree: "Cook It Yourself",
      recipes: "Recipes",
      listen: "Listen",
      tray: "Step cards",
      recipeCard: "Recipe card: {steps}",
      promptFollow: "Let's make {recipe}! Follow the recipe card.",
      promptFree: "Let's make {recipe}! What comes first?",
      nextIs: "Next: {step}.",
      lookCard: "Look at the recipe. {need} first.",
      firstThen: "{need} first, then {step}.",
      adult: "Ask a grown-up to help!",
      ready: "The {recipe} is ready!",
      allDone: "Every recipe is done!",
      great: "Well done!",
      dish: "{recipe}: {done} of {total} steps",
      "bread-jam": "jam bread", "iced-tea": "iced tea", "orange-juice": "orange juice", "fried-banana": "fried banana", cake: "cake",
      bread: "take the bread", jam: "spread the jam",
      glass: "get a glass", tea: "pour the tea", ice: "add the ice",
      cut: "cut the orange", squeeze: "squeeze the orange", pour: "pour it in the glass",
      peel: "peel the banana", batter: "dip it in batter", fry: "fry it",
      flour: "add the flour", egg: "add the egg", mix: "stir it", bake: "bake it",
    },
  };
  const t = KIDS.translator(STRINGS);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---- saved progress ----------------------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY) || {};
    const ids = new Set(R.RECIPES.map((r) => r.id));
    const list = (v) => (Array.isArray(v) ? v.filter((id) => ids.has(id)) : []);
    return { follow: list(data.follow), free: list(data.free) };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- state ------------------------------------------------------------------------------

  let mode = "follow";
  let recipeIndex = firstOpen();
  let state = R.newState();
  let tray = [];
  let misses = 0;
  let busy = false;
  let roundId = 0;
  const timers = new Set();

  const recipe = () => R.RECIPES[recipeIndex];
  const isDoneIn = (m, i) => save[m].includes(R.RECIPES[i].id);

  function firstOpen() {
    const i = R.RECIPES.findIndex((r) => !save[mode].includes(r.id));
    return i === -1 ? 0 : i;
  }

  function later(fn, ms) {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  }

  function prompt() {
    const name = t(recipe().id);
    if (mode === "free") return t("promptFree", { recipe: name });
    const next = R.expected(recipe(), state, mode)[0];
    return t("promptFollow", { recipe: name }) + (next ? " " + t("nextIs", { step: t(next) }) : "");
  }

  // ---- play ---------------------------------------------------------------------------------

  function startRecipe(i) {
    timers.forEach(clearTimeout);
    timers.clear();
    roundId++;
    recipeIndex = i;
    state = R.newState();
    tray = R.makeTray(recipe());
    misses = 0;
    busy = false;
    render();
    KIDS.speak(prompt(), 250);
  }

  function setMode(next) {
    mode = next;
    startRecipe(firstOpen());
  }

  function tap(id, btn) {
    if (busy) return;
    const res = R.play(recipe(), state, id, mode);
    if (res.result === "wrong") {
      misses++;
      KIDS.sfx.boop();
      KIDS.flashClass(btn, "is-wrong");
      KIDS.flashClass($("dish"), "is-wrong");
      oops(id);
      const need = cap(t(res.need));
      KIDS.speak(mode === "follow" ? t("lookCard", { need }) : t("firstThen", { need, step: t(id) }), 0);
      if (misses >= R.HINT_AFTER_MISSES) markHint(res.need);
      return;
    }
    state = res.state;
    misses = 0;
    const hot = R.stepOf(recipe(), id).hot;
    renderCard();
    renderDish(true);
    renderTray();
    if (res.result === "done") {
      finish(id, hot);
      return;
    }
    KIDS.sfx.pop();
    let said = cap(t(id)) + ".";
    if (hot) {
      said += " " + t("adult");
      KIDS.toast("✋ " + t("adult"));
    }
    if (mode === "follow") said += " " + t("nextIs", { step: t(R.expected(recipe(), state, mode)[0]) });
    KIDS.speak(said, 0);
  }

  function finish(lastStep, hot) {
    busy = true;
    const r = recipe();
    const wasNew = !save[mode].includes(r.id);
    if (wasNew) {
      save[mode].push(r.id);
      persist();
    }
    renderStrip();
    KIDS.flashClass($("dish"), "is-done");
    KIDS.sfx.fanfare();
    KIDS.burst(KIDS.centerOf($("dish")), ["#c8202f", "#ffb21e", "#2f9e44", "#6aa7e0", "#fbd3e0"], 26);
    const ready = t("ready", { recipe: t(r.id) });
    KIDS.toast((hot ? "✋ " : "⭐ ") + ready);
    KIDS.speak(cap(t(lastStep)) + ". " + (hot ? t("adult") + " " : "") + t("great") + " " + cap(ready), 0);
    const allDone = R.RECIPES.every((x) => save[mode].includes(x.id));
    // Celebrate the recipe that completes the set, in whatever order the kid played them.
    if (allDone && wasNew) later(() => KIDS.toast("🎉 " + t("allDone")), 1400);
    const id = roundId;
    later(() => {
      if (id !== roundId) return;
      const open = R.RECIPES.findIndex((x, i) => i > recipeIndex && !save[mode].includes(x.id));
      startRecipe(open !== -1 ? open : (recipeIndex + 1) % R.RECIPES.length);
    }, NEXT_RECIPE_MS);
  }

  // A step tapped too early may have a funny "oops" layer, like jam on an empty plate.
  function oops(id) {
    const layer = $("dish").querySelector('[data-oops="' + id + '"]');
    if (!layer) return;
    layer.classList.remove("is-oops");
    void layer.getBoundingClientRect();
    layer.classList.add("is-oops");
    layer.addEventListener("animationend", () => layer.classList.remove("is-oops"), { once: true });
  }

  function markHint(id) {
    Array.from($("tray").children).forEach((el) => el.classList.toggle("is-hinted", el.dataset.step === id));
  }

  // ---- rendering ----------------------------------------------------------------------------

  function renderModes() {
    document.querySelectorAll(".mode").forEach((tab) => tab.setAttribute("aria-selected", String(tab.dataset.mode === mode)));
    $("board").classList.toggle("is-free", mode === "free");
    $("recipeCard").hidden = mode === "free";
  }

  function renderStrip() {
    const strip = $("recipes");
    strip.replaceChildren(...R.RECIPES.map((r, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "step";
      btn.textContent = RECIPE_ICONS[r.id];
      btn.classList.toggle("is-done", isDoneIn(mode, i));
      btn.classList.toggle("is-current", i === recipeIndex);
      btn.setAttribute("aria-label", cap(t(r.id)));
      if (i === recipeIndex) btn.setAttribute("aria-current", "step");
      btn.addEventListener("click", () => startRecipe(i));
      return btn;
    }));
  }

  function renderCard() {
    const card = $("recipeCard");
    const next = R.expected(recipe(), state, "follow")[0];
    card.replaceChildren(...recipe().steps.map((s, i) => {
      const li = document.createElement("li");
      li.className = "slot";
      li.classList.toggle("is-done", state.done.includes(s.id));
      li.classList.toggle("is-next", mode === "follow" && s.id === next);
      const dots = document.createElement("span");
      dots.className = "slot-dots";
      dots.textContent = "•".repeat(i + 1);
      const icon = document.createElement("span");
      icon.className = "slot-icon";
      icon.textContent = STEP_ICONS[s.id];
      li.append(dots, icon);
      return li;
    }));
    card.setAttribute("aria-label", t("recipeCard", { steps: recipe().steps.map((s) => t(s.id)).join(", ") }));
  }

  function renderDish(stepped) {
    const dish = $("dish");
    if (!dish.firstElementChild || dish.dataset.recipe !== recipe().id) {
      dish.replaceChildren($("dish-" + recipe().id).content.firstElementChild.cloneNode(true));
      dish.dataset.recipe = recipe().id;
    }
    dish.querySelectorAll(".layer").forEach((layer) => {
      const shown = (!layer.dataset.step || state.done.includes(layer.dataset.step))
        && (!layer.dataset.until || !state.done.includes(layer.dataset.until))
        && !layer.dataset.oops;
      layer.classList.toggle("is-on", shown);
    });
    if (stepped) KIDS.flashClass(dish, "is-step");
    dish.setAttribute("aria-label", t("dish", { recipe: cap(t(recipe().id)), done: state.done.length, total: recipe().steps.length }));
    $("goal").textContent = RECIPE_ICONS[recipe().id];
  }

  function renderTray() {
    $("tray").replaceChildren(...tray.map((id) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "step-card";
      btn.dataset.step = id;
      btn.textContent = STEP_ICONS[id];
      const used = state.done.includes(id);
      btn.classList.toggle("is-used", used);
      btn.disabled = used;
      if (R.stepOf(recipe(), id).hot) {
        const badge = document.createElement("span");
        badge.className = "hot-badge";
        badge.textContent = "✋";
        badge.setAttribute("aria-hidden", "true");
        btn.append(badge);
      }
      btn.setAttribute("aria-label", cap(t(id)) + (R.stepOf(recipe(), id).hot ? ". " + t("adult") : ""));
      btn.addEventListener("click", () => tap(id, btn));
      return btn;
    }));
  }

  function render() {
    renderModes();
    renderStrip();
    renderCard();
    renderDish(false);
    renderTray();
  }

  // ---- wiring ---------------------------------------------------------------------------------

  document.querySelectorAll(".mode").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.mode !== mode) setMode(tab.dataset.mode);
    });
  });
  $("btnListen").addEventListener("click", () => KIDS.speak(prompt(), 0));

  KIDS.bindHeader();
  KIDS.onPrefs(() => {
    KIDS.applyText(t);
    render();
  });
  KIDS.applyText(t);
  startRecipe(recipeIndex);
})();
