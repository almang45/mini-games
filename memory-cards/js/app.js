// Kartu Memori controller: deals a board from js/memory.js for the chosen theme and size,
// turns cards on tap, and keeps each board's best score. Colors and their names come from
// color-fusion/js/mix.js; speech, sound and the header toggles from shared/kids/kids.js.
(function () {
  "use strict";
  const MIX = window.MIX;
  const KIDS = window.KIDS;
  const M = window.MEMORY;
  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "memory-cards.v1";
  const MISS_MS = 1300;
  const CARD_ASPECT = 0.78;

  const STRINGS = {
    id: {
      title: "Kartu Memori",
      themes: "Jenis kartu",
      themeColors: "Warna",
      themeAnimals: "Hewan",
      themeNumbers: "Angka",
      sizes: "Jumlah kartu",
      size: "{n} kartu",
      start: "Cari pasangannya!",
      found: "{found} dari {pairs} pasangan",
      cardDown: "Kartu {n}, tertutup",
      cardUp: "Kartu {n}: {name}",
      pair: "Sama!",
      won: "Hebat! Semua pasangan ketemu!",
      moves: "{n} langkah",
      record: "Rekor baru!",
      again: "Main lagi",
    },
    en: {
      title: "Memory Cards",
      themes: "Card set",
      themeColors: "Colors",
      themeAnimals: "Animals",
      themeNumbers: "Numbers",
      sizes: "Number of cards",
      size: "{n} cards",
      start: "Find the pairs!",
      found: "{found} of {pairs} pairs",
      cardDown: "Card {n}, face down",
      cardUp: "Card {n}: {name}",
      pair: "A pair!",
      won: "You found every pair!",
      moves: "{n} moves",
      record: "New record!",
      again: "Play again",
    },
  };
  const t = KIDS.translator(STRINGS);

  // ---- themes ---------------------------------------------------------------------

  const ANIMALS = {
    cat: { emoji: "🐱", id: "Kucing", en: "Cat" },
    dog: { emoji: "🐶", id: "Anjing", en: "Dog" },
    elephant: { emoji: "🐘", id: "Gajah", en: "Elephant" },
    fish: { emoji: "🐟", id: "Ikan", en: "Fish" },
    chicken: { emoji: "🐔", id: "Ayam", en: "Chicken" },
    butterfly: { emoji: "🦋", id: "Kupu-kupu", en: "Butterfly" },
    turtle: { emoji: "🐢", id: "Kura-kura", en: "Turtle" },
    monkey: { emoji: "🐒", id: "Monyet", en: "Monkey" },
    lion: { emoji: "🦁", id: "Singa", en: "Lion" },
    cow: { emoji: "🐄", id: "Sapi", en: "Cow" },
    frog: { emoji: "🐸", id: "Katak", en: "Frog" },
    rabbit: { emoji: "🐰", id: "Kelinci", en: "Rabbit" },
  };

  // Cells of a 3×3 grid, dice-style, for one to eight dots.
  const DOT_CELLS = [null, [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8], [0, 2, 3, 4, 5, 6, 8], [0, 1, 2, 3, 5, 6, 7, 8]];

  const BLOB_PATH = "M50 7C64 7 71 18 83 22C96 27 95 44 91 55C87 67 94 81 80 88C66 95 57 86 45 90C31 95 15 89 11 74C7 62 14 53 9 41C5 27 17 14 30 10C38 8 43 7 50 7Z";

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  const THEMES = {
    colors: {
      faces: ["red", "yellow", "blue", "green", "orange", "purple", "pink", "brown", "indigo", "black"],
      name: (face) => MIX.NAMED_BY_ID[face].name[KIDS.prefs.lang],
      draw(front, face, side) {
        const NS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("class", "face-blob");
        svg.setAttribute("aria-hidden", "true");
        const clipId = "mc-blob-" + face + "-" + (side || 0);
        // Distinct inner pattern per color so pairs stay distinguishable in grayscale without reading.
        const dark = face === "yellow" || face === "pink" || face === "orange";
        const pColor = dark ? "rgba(34,50,75,0.24)" : "rgba(255,255,255,0.38)";
        const patterns = {
          red: '<path d="M-10 35 L35 -10 M-10 60 L60 -10 M-10 85 L85 -10 M5 105 L105 5 M30 105 L105 30 M55 105 L105 55" stroke="' + pColor + '" stroke-width="6"/>',
          yellow: '<g fill="' + pColor + '"><circle cx="28" cy="28" r="5.5"/><circle cx="54" cy="26" r="5.5"/><circle cx="76" cy="36" r="5.5"/><circle cx="30" cy="54" r="5.5"/><circle cx="56" cy="52" r="5.5"/><circle cx="78" cy="62" r="5.5"/><circle cx="32" cy="78" r="5.5"/><circle cx="60" cy="76" r="5.5"/></g>',
          blue: '<path d="M5 30 Q20 20 35 30 T65 30 T95 30 M5 52 Q20 42 35 52 T65 52 T95 52 M5 74 Q20 64 35 74 T65 74 T95 74" fill="none" stroke="' + pColor + '" stroke-width="5.5" stroke-linecap="round"/>',
          green: '<path d="M26 5 V95 M44 5 V95 M62 5 V95 M80 5 V95" stroke="' + pColor + '" stroke-width="6"/>',
          orange: '<path d="M5 32 L22 20 L39 32 L56 20 L73 32 L90 20 M5 56 L22 44 L39 56 L56 44 L73 56 L90 44 M5 80 L22 68 L39 80 L56 68 L73 80 L90 68" fill="none" stroke="' + pColor + '" stroke-width="5" stroke-linejoin="round"/>',
          purple: '<path d="M5 28 H95 M5 52 H95 M5 76 H95 M28 5 V95 M52 5 V95 M76 5 V95" stroke="' + pColor + '" stroke-width="4"/>',
          pink: '<g fill="none" stroke="' + pColor + '" stroke-width="4"><circle cx="32" cy="32" r="8"/><circle cx="66" cy="34" r="8"/><circle cx="48" cy="58" r="8"/><circle cx="26" cy="74" r="8"/><circle cx="72" cy="72" r="8"/></g>',
          brown: '<path d="M5 28 H95 M5 52 H95 M5 76 H95" stroke="' + pColor + '" stroke-width="7" stroke-dasharray="14 10" stroke-linecap="round"/>',
          indigo: '<g stroke="' + pColor + '" stroke-width="4.5" stroke-linecap="round"><path d="M30 24 V38 M23 31 H37"/><path d="M68 28 V42 M61 35 H75"/><path d="M48 50 V64 M41 57 H55"/><path d="M28 70 V84 M21 77 H35"/><path d="M72 68 V82 M65 75 H79"/></g>',
          black: '<g fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="4.5"><circle cx="50" cy="50" r="14"/><circle cx="50" cy="50" r="28"/><circle cx="50" cy="50" r="42"/></g>',
        };
        svg.innerHTML =
          '<defs><clipPath id="' + clipId + '"><path d="' + BLOB_PATH + '"/></clipPath></defs>' +
          '<path d="' + BLOB_PATH + '" fill="' + MIX.toHex(MIX.NAMED_BY_ID[face].rgb) + '"/>' +
          '<g clip-path="url(#' + clipId + ')">' + (patterns[face] || "") + '</g>' +
          '<path d="M26 24 Q36 16 48 16" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="4.5" stroke-linecap="round"/>' +
          '<path d="' + BLOB_PATH + '" fill="none" stroke="#22324b" stroke-width="4.5" stroke-linejoin="round"/>';
        front.append(svg, el("span", "face-name", this.name(face)));
      },
    },
    animals: {
      faces: Object.keys(ANIMALS),
      name: (face) => ANIMALS[face][KIDS.prefs.lang],
      draw(front, face) {
        // Storybook vector faces on a 100x100 box with #22324b outlines matching the coding toys.
        const ink = 'stroke="#22324b" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"';
        const vectors = {
          cat: '<polygon points="24,42 18,12 42,26" fill="#f5a623" ' + ink + '/><polygon points="76,42 82,12 58,26" fill="#f5a623" ' + ink + '/><polygon points="26,34 23,20 36,28" fill="#f8c3c3"/><polygon points="74,34 77,20 64,28" fill="#f8c3c3"/><circle cx="50" cy="55" r="31" fill="#f5a623" ' + ink + '/><circle cx="38" cy="50" r="4.5" fill="#22324b"/><circle cx="62" cy="50" r="4.5" fill="#22324b"/><circle cx="36.6" cy="48.5" r="1.5" fill="#fff"/><circle cx="60.6" cy="48.5" r="1.5" fill="#fff"/><polygon points="50,57 45,62 55,62" fill="#e03a32" stroke="#22324b" stroke-width="2" stroke-linejoin="round"/><path d="M44,67 Q50,72 56,67" fill="none" stroke="#22324b" stroke-width="3" stroke-linecap="round"/><line x1="16" y1="56" x2="32" y2="58" stroke="#22324b" stroke-width="2.5" stroke-linecap="round"/><line x1="16" y1="64" x2="32" y2="62" stroke="#22324b" stroke-width="2.5" stroke-linecap="round"/><line x1="84" y1="56" x2="68" y2="58" stroke="#22324b" stroke-width="2.5" stroke-linecap="round"/><line x1="84" y1="64" x2="68" y2="62" stroke="#22324b" stroke-width="2.5" stroke-linecap="round"/>',
          dog: '<ellipse cx="20" cy="48" rx="9" ry="20" fill="#8c5828" transform="rotate(-15 20 48)" ' + ink + '/><ellipse cx="80" cy="48" rx="9" ry="20" fill="#8c5828" transform="rotate(15 80 48)" ' + ink + '/><circle cx="50" cy="54" r="31" fill="#d99b56" ' + ink + '/><ellipse cx="50" cy="63" rx="16" ry="12" fill="#fff4dc" stroke="#22324b" stroke-width="2.5"/><circle cx="38" cy="47" r="4.5" fill="#22324b"/><circle cx="62" cy="47" r="4.5" fill="#22324b"/><circle cx="36.6" cy="45.5" r="1.5" fill="#fff"/><circle cx="60.6" cy="45.5" r="1.5" fill="#fff"/><ellipse cx="50" cy="58" rx="6" ry="4.5" fill="#22324b"/><path d="M44,66 Q50,71 56,66" fill="none" stroke="#22324b" stroke-width="3" stroke-linecap="round"/>',
          elephant: '<ellipse cx="21" cy="48" rx="16" ry="22" fill="#7c93a8" ' + ink + '/><ellipse cx="79" cy="48" rx="16" ry="22" fill="#7c93a8" ' + ink + '/><circle cx="50" cy="50" r="28" fill="#99afc2" ' + ink + '/><ellipse cx="38" cy="68" rx="3.5" ry="9" fill="#fff4dc" transform="rotate(-24 38 68)" stroke="#22324b" stroke-width="2.5"/><ellipse cx="62" cy="68" rx="3.5" ry="9" fill="#fff4dc" transform="rotate(24 62 68)" stroke="#22324b" stroke-width="2.5"/><path d="M44,54 Q42,80 57,80 Q63,80 63,74 Q63,69 56,69 Q52,69 52,54" fill="#99afc2" ' + ink + '/><circle cx="38" cy="45" r="4.2" fill="#22324b"/><circle cx="62" cy="45" r="4.2" fill="#22324b"/><circle cx="36.7" cy="43.7" r="1.4" fill="#fff"/><circle cx="60.7" cy="43.7" r="1.4" fill="#fff"/>',
          fish: '<polygon points="68,50 92,30 86,50 92,70" fill="#e03a32" ' + ink + '/><polygon points="36,30 56,18 54,32" fill="#f6c318" ' + ink + '/><polygon points="38,70 54,80 52,68" fill="#f6c318" ' + ink + '/><ellipse cx="44" cy="50" rx="30" ry="22" fill="#f29b4b" ' + ink + '/><path d="M46,32 Q54,50 46,68" fill="none" stroke="#22324b" stroke-width="3" stroke-linecap="round"/><circle cx="29" cy="45" r="5.5" fill="#fff" stroke="#22324b" stroke-width="2.5"/><circle cx="29.5" cy="45" r="2.8" fill="#22324b"/><path d="M22,56 Q27,60 32,57" fill="none" stroke="#22324b" stroke-width="2.6" stroke-linecap="round"/>',
          chicken: '<path d="M40,26 C38,16 47,15 49,22 C52,13 61,15 59,24 C65,19 71,26 64,31 Z" fill="#e03a32" ' + ink + '/><circle cx="50" cy="56" r="29" fill="#fff4dc" ' + ink + '/><ellipse cx="52" cy="68" rx="4.5" ry="7.5" fill="#e03a32" stroke="#22324b" stroke-width="2.5"/><polygon points="52,48 72,56 52,63" fill="#f6c318" ' + ink + '/><circle cx="40" cy="49" r="4.5" fill="#22324b"/><circle cx="38.6" cy="47.6" r="1.5" fill="#fff"/><circle cx="33" cy="58" r="5" fill="#f48fb1" opacity="0.55"/>',
          butterfly: '<path d="M46,43 Q18,16 12,36 Q8,52 46,54 Z" fill="#8b4bc4" ' + ink + '/><path d="M46,56 Q16,58 18,76 Q24,88 46,67 Z" fill="#e85b8a" ' + ink + '/><path d="M54,43 Q82,16 88,36 Q92,52 54,54 Z" fill="#8b4bc4" ' + ink + '/><path d="M54,56 Q84,58 82,76 Q76,88 54,67 Z" fill="#e85b8a" ' + ink + '/><circle cx="28" cy="39" r="6" fill="#f6c318" stroke="#22324b" stroke-width="2.5"/><circle cx="72" cy="39" r="6" fill="#f6c318" stroke="#22324b" stroke-width="2.5"/><path d="M47,30 Q42,16 34,14 M53,30 Q58,16 66,14" fill="none" stroke="#22324b" stroke-width="3" stroke-linecap="round"/><ellipse cx="50" cy="53" rx="5.5" ry="24" fill="#22324b"/>',
          turtle: '<ellipse cx="22" cy="42" rx="7" ry="13" fill="#7dc26b" transform="rotate(-40 22 42)" ' + ink + '/><ellipse cx="78" cy="42" rx="7" ry="13" fill="#7dc26b" transform="rotate(40 78 42)" ' + ink + '/><ellipse cx="26" cy="72" rx="6.5" ry="11" fill="#7dc26b" transform="rotate(-30 26 72)" ' + ink + '/><ellipse cx="74" cy="72" rx="6.5" ry="11" fill="#7dc26b" transform="rotate(30 74 72)" ' + ink + '/><ellipse cx="50" cy="24" rx="11" ry="13" fill="#7dc26b" ' + ink + '/><ellipse cx="50" cy="56" rx="28" ry="24" fill="#1f8a4c" ' + ink + '/><polygon points="50,42 63,50 63,62 50,70 37,62 37,50" fill="#7dc26b" stroke="#22324b" stroke-width="2.5" stroke-linejoin="round"/><circle cx="45.5" cy="21" r="2.8" fill="#22324b"/><circle cx="54.5" cy="21" r="2.8" fill="#22324b"/>',
          monkey: '<circle cx="20" cy="46" r="11" fill="#9c6334" ' + ink + '/><circle cx="20" cy="46" r="6" fill="#f5d7b5"/><circle cx="80" cy="46" r="11" fill="#9c6334" ' + ink + '/><circle cx="80" cy="46" r="6" fill="#f5d7b5"/><circle cx="50" cy="53" r="30" fill="#9c6334" ' + ink + '/><ellipse cx="50" cy="60" rx="21" ry="17" fill="#f5d7b5"/><ellipse cx="41" cy="45" rx="10" ry="12" fill="#f5d7b5"/><ellipse cx="59" cy="45" rx="10" ry="12" fill="#f5d7b5"/><circle cx="41" cy="45" r="4.2" fill="#22324b"/><circle cx="59" cy="45" r="4.2" fill="#22324b"/><circle cx="39.7" cy="43.7" r="1.4" fill="#fff"/><circle cx="57.7" cy="43.7" r="1.4" fill="#fff"/><ellipse cx="50" cy="58" rx="4.5" ry="2.8" fill="#22324b"/><path d="M41,66 Q50,73 59,66" fill="none" stroke="#22324b" stroke-width="3" stroke-linecap="round"/>',
          lion: '<circle cx="50" cy="52" r="36" fill="#c96b24" ' + ink + '/><circle cx="31" cy="29" r="8" fill="#f6c318" ' + ink + '/><circle cx="69" cy="29" r="8" fill="#f6c318" ' + ink + '/><circle cx="50" cy="53" r="25" fill="#f6c318" ' + ink + '/><circle cx="40" cy="48" r="4.2" fill="#22324b"/><circle cx="60" cy="48" r="4.2" fill="#22324b"/><circle cx="38.7" cy="46.7" r="1.4" fill="#fff"/><circle cx="58.7" cy="46.7" r="1.4" fill="#fff"/><ellipse cx="45" cy="63" rx="6" ry="4.5" fill="#fff4dc"/><ellipse cx="55" cy="63" rx="6" ry="4.5" fill="#fff4dc"/><polygon points="50,55 44,61 56,61" fill="#22324b"/><path d="M45,65 Q50,70 55,65" fill="none" stroke="#22324b" stroke-width="2.8" stroke-linecap="round"/>',
          cow: '<path d="M28,28 Q22,13 16,18 Q18,30 31,34 Z" fill="#c98245" ' + ink + '/><path d="M72,28 Q78,13 84,18 Q82,30 69,34 Z" fill="#c98245" ' + ink + '/><ellipse cx="19" cy="44" rx="12" ry="7" fill="#fff" transform="rotate(-15 19 44)" ' + ink + '/><ellipse cx="81" cy="44" rx="12" ry="7" fill="#fff" transform="rotate(15 81 44)" ' + ink + '/><circle cx="50" cy="54" r="30" fill="#fff" ' + ink + '/><circle cx="35" cy="39" r="9.5" fill="#22324b"/><circle cx="67" cy="46" r="7.5" fill="#22324b"/><ellipse cx="50" cy="66" rx="19" ry="12" fill="#f7b2be" stroke="#22324b" stroke-width="3"/><circle cx="38" cy="47" r="4" fill="#22324b"/><circle cx="62" cy="47" r="4" fill="#22324b"/><circle cx="43" cy="65" r="3" fill="#22324b"/><circle cx="57" cy="65" r="3" fill="#22324b"/>',
          frog: '<circle cx="31" cy="31" r="14" fill="#52b858" ' + ink + '/><circle cx="69" cy="31" r="14" fill="#52b858" ' + ink + '/><ellipse cx="50" cy="58" rx="33" ry="27" fill="#52b858" ' + ink + '/><circle cx="31" cy="31" r="9" fill="#fff" stroke="#22324b" stroke-width="2.5"/><circle cx="69" cy="31" r="9" fill="#fff" stroke="#22324b" stroke-width="2.5"/><circle cx="33" cy="31" r="4.5" fill="#22324b"/><circle cx="67" cy="31" r="4.5" fill="#22324b"/><circle cx="31.5" cy="29.5" r="1.5" fill="#fff"/><circle cx="65.5" cy="29.5" r="1.5" fill="#fff"/><circle cx="26" cy="60" r="6" fill="#f48fb1" opacity="0.65"/><circle cx="74" cy="60" r="6" fill="#f48fb1" opacity="0.65"/><path d="M33,61 Q50,74 67,61" fill="none" stroke="#22324b" stroke-width="3.5" stroke-linecap="round"/>',
          rabbit: '<ellipse cx="38" cy="26" rx="8" ry="20" fill="#fff" ' + ink + '/><ellipse cx="38" cy="27" rx="4" ry="13" fill="#f7b2be"/><ellipse cx="62" cy="26" rx="8" ry="20" fill="#fff" ' + ink + '/><ellipse cx="62" cy="27" rx="4" ry="13" fill="#f7b2be"/><circle cx="50" cy="58" r="28" fill="#fff" ' + ink + '/><circle cx="39" cy="53" r="4" fill="#22324b"/><circle cx="61" cy="53" r="4" fill="#22324b"/><circle cx="37.7" cy="51.7" r="1.4" fill="#fff"/><circle cx="59.7" cy="51.7" r="1.4" fill="#fff"/><polygon points="50,59 45.5,64 54.5,64" fill="#e85b8a" stroke="#22324b" stroke-width="2" stroke-linejoin="round"/><path d="M44,68 Q50,73 56,68" fill="none" stroke="#22324b" stroke-width="2.8" stroke-linecap="round"/><circle cx="31" cy="62" r="5" fill="#f7b2be" opacity="0.65"/><circle cx="69" cy="62" r="5" fill="#f7b2be" opacity="0.65"/>',
        };
        let art;
        if (vectors[face]) {
          art = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          art.setAttribute("viewBox", "0 0 100 100");
          art.setAttribute("class", "face-animal");
          art.innerHTML = vectors[face];
        } else {
          // A new animal without a vector still gets a face: its emoji, plus a log line to fix it.
          console.warn(JSON.stringify({ level: "warn", app: "kids-games", event: "memory.animal-vector-missing", face }));
          art = el("span", "face-emoji", ANIMALS[face].emoji);
        }
        art.setAttribute("aria-hidden", "true");
        front.append(art, el("span", "face-name", this.name(face)));
      },
    },
    // One card of each pair shows the numeral, the other that many dots.
    numbers: {
      faces: [1, 2, 3, 4, 5, 6, 7, 8],
      name: (face) => KIDS.numberWord(face),
      draw(front, face, side) {
        if (side === 0) {
          front.append(el("span", "face-digit", String(face)));
          return;
        }
        const dots = el("span", "face-dots");
        const cells = new Set(DOT_CELLS[face]);
        for (let i = 0; i < 9; i++) {
          const dot = el("span");
          if (!cells.has(i)) dot.style.visibility = "hidden";
          dots.append(dot);
        }
        front.append(dots);
      },
    },
  };

  // ---- saved settings and records --------------------------------------------------

  function loadSave() {
    const data = KIDS.load(STORE_KEY) || {};
    const best = {};
    if (data.best && typeof data.best === "object") {
      for (const [key, moves] of Object.entries(data.best)) {
        if (Number.isInteger(moves) && moves > 0) best[key] = moves;
      }
    }
    return {
      theme: THEMES[data.theme] ? data.theme : "colors",
      size: M.SIZES.includes(data.size) ? data.size : 6,
      best,
    };
  }

  const save = loadSave();
  const persist = () => KIDS.save(STORE_KEY, save);

  // ---- state ----------------------------------------------------------------------

  let game = null;
  let missTimer = null;
  let winTimer = null;
  let cardEls = [];

  const boardEl = $("board");
  const cardsEl = $("cards");
  const btnAgain = $("btnAgain");
  const theme = () => THEMES[save.theme];

  function faceName(index) {
    return theme().name(game.cards[index].face);
  }

  // ---- play ---------------------------------------------------------------------------

  function newGame() {
    clearTimeout(missTimer);
    clearTimeout(winTimer);
    game = M.createGame(theme().faces, save.size);
    buildCards();
    renderControls();
    KIDS.speak(t("start"), 300);
  }

  function hideNow() {
    clearTimeout(missTimer);
    game = M.hide(game);
    updateCards();
  }

  function tap(index) {
    // An impatient second guess turns the last two back over straight away.
    if (game.open.length === 2) hideNow();
    const step = M.flip(game, index);
    if (step.result === "ignored") return;
    game = step.game;
    updateCards();
    const name = faceName(index);
    if (step.result === "first") {
      KIDS.sfx.tap();
      KIDS.speak(name, 0);
    } else if (step.result === "miss") {
      KIDS.sfx.tap();
      KIDS.speak(name, 0);
      missTimer = setTimeout(hideNow, MISS_MS);
    } else {
      KIDS.sfx.chime();
      KIDS.speak(name + "! " + t("pair"), 0);
      if (M.isWon(game)) winTimer = setTimeout(win, 450);
    }
  }

  function win() {
    const key = save.theme + "-" + save.size;
    const record = !save.best[key] || game.moves < save.best[key];
    if (record) {
      save.best[key] = game.moves;
      persist();
    }
    KIDS.sfx.fanfare();
    const colors = ["#e2232b", "#ffd200", "#1c5cc8", "#1a9e4c", "#3e3b8f"];
    KIDS.burst(KIDS.centerOf(boardEl), colors, 30);
    const moves = t("moves", { n: game.moves });
    KIDS.toast("🎉 " + moves + (record ? ". " + t("record") : ""));
    KIDS.speak(t("won") + (record ? " " + t("record") : ""), 300);
    renderStatus();
  }

  // ---- rendering ------------------------------------------------------------------------

  function buildCards() {
    cardEls = game.cards.map((card, i) => {
      const btn = el("button", "card");
      btn.type = "button";
      const inner = el("span", "card-inner");
      const front = el("span", "card-front");
      theme().draw(front, card.face, card.side);
      inner.append(el("span", "card-back"), front);
      btn.append(inner);
      btn.addEventListener("click", () => tap(i));
      return btn;
    });
    cardsEl.replaceChildren(...cardEls);
    fitCards();
    updateCards();
  }

  function updateCards() {
    cardEls.forEach((btn, i) => {
      const up = M.isFaceUp(game, i);
      btn.classList.toggle("is-up", up);
      btn.classList.toggle("is-matched", game.cards[i].matched);
      btn.setAttribute("aria-label", up ? t("cardUp", { n: i + 1, name: faceName(i) }) : t("cardDown", { n: i + 1 }));
    });
    renderStatus();
  }

  // Re-labels the faces in place after a language switch, keeping which cards are up.
  function relabelCards() {
    cardEls.forEach((btn, i) => {
      const name = btn.querySelector(".face-name");
      if (name) name.textContent = faceName(i);
    });
    updateCards();
  }

  function fitCards() {
    const box = boardEl.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(cardsEl).columnGap) || 0;
    const grid = M.bestGrid(game.cards.length, box.width, box.height, CARD_ASPECT, gap);
    cardsEl.style.setProperty("--cols", String(grid.cols));
    cardsEl.style.setProperty("--card-w", grid.cardW + "px");
    cardsEl.style.setProperty("--card-h", grid.cardH + "px");
  }

  function renderStatus() {
    $("found").textContent = t("found", { found: game.found, pairs: game.pairs });
    const won = M.isWon(game);
    btnAgain.hidden = !won;
    btnAgain.classList.toggle("is-nudging", won);
  }

  function renderControls() {
    document.querySelectorAll(".mode").forEach((tab) => {
      tab.setAttribute("aria-selected", String(tab.dataset.theme === save.theme));
    });
    $("sizes").replaceChildren(...M.SIZES.map((size) => {
      const btn = el("button", "step", String(size));
      btn.type = "button";
      btn.classList.toggle("is-current", size === save.size);
      btn.setAttribute("aria-label", t("size", { n: size }));
      btn.setAttribute("aria-pressed", String(size === save.size));
      btn.addEventListener("click", () => {
        if (size === save.size) return;
        save.size = size;
        persist();
        newGame();
      });
      return btn;
    }));
  }

  // ---- wiring ---------------------------------------------------------------------------

  document.querySelectorAll(".mode").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.theme === save.theme) return;
      save.theme = tab.dataset.theme;
      persist();
      newGame();
    });
  });
  btnAgain.addEventListener("click", newGame);

  if (typeof ResizeObserver === "function") {
    new ResizeObserver(fitCards).observe(boardEl);
  } else {
    window.addEventListener("resize", fitCards);
  }

  KIDS.bindHeader();
  KIDS.onPrefs(() => {
    KIDS.applyText(t);
    renderControls();
    relabelCards();
  });
  KIDS.applyText(t);
  newGame();
})();
