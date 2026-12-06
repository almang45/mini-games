const assert = require("assert");
const S = require("../sort.js");
const MIX = require("../../../color-fusion/js/mix.js");

let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

// Small seeded generator so every run checks the same rounds.
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

(function paletteIsDistinct() {
  for (const c of S.COLORS) ok(c + " is a Color Fusion color", Boolean(MIX.NAMED_BY_ID[c]));
  for (let i = 0; i < S.COLORS.length; i++) for (let j = i + 1; j < S.COLORS.length; j++) {
    const d = MIX.distance(MIX.NAMED_BY_ID[S.COLORS[i]].rgb, MIX.NAMED_BY_ID[S.COLORS[j]].rgb);
    ok(S.COLORS[i] + " and " + S.COLORS[j] + " are far apart", d >= 0.15, d.toFixed(3));
  }
})();

(function toys() {
  ok("a ball is always round", S.makeToy("ball", "red", "square", "big").shape === "round");
  ok("a block takes the shape it's given", S.makeToy("block", "red", "triangle", "big").shape === "triangle");
  ok("a cat has no shape", S.makeToy("cat", "red", "square", "big").shape === null);
  ok("a cat is an animal", S.makeToy("cat", "red", null, "big").group === "animal");
  let threw = false;
  try { S.makeToy("rocket", "red", null, "big"); } catch (err) { threw = true; }
  ok("unknown kind is an error", threw);
})();

(function levelsFollowTheIssue() {
  ok("ten levels", S.LEVELS.length === 10);
  const types = S.LEVELS.map((l) => l.type + (l.secret ? "?" : "")).join(",");
  ok("level order", types === "group,kind,color,color,shape,size,and,and,color?,shape?", types);
  ok("two secret levels at the end", S.LEVELS.slice(8).every((l) => l.secret));
})();

(function everyToyFitsExactlyOneBasket() {
  for (const level of S.LEVELS) {
    for (let seed = 1; seed <= 200; seed++) {
      const round = S.makeRound(level, seeded(seed * 41 + level.id.length));
      const label = level.id + " seed " + seed;
      ok(label + ": six toys", round.toys.length === S.TOYS_PER_ROUND);
      ok(label + ": two or three baskets", round.baskets.length >= 2 && round.baskets.length <= 3);
      ok(label + ": at most one else basket", round.baskets.filter((b) => b.else).length <= 1);
      // Every toy the level can deal, not only this round's, fits exactly one basket.
      for (const toy of round.space) {
        const hits = round.baskets.filter((b) => S.matches(b, toy)).length;
        const hasElse = round.baskets.some((b) => b.else);
        ok(label + ": a toy meets at most one rule", hits <= 1);
        ok(label + ": a toy always has a basket", hits === 1 || hasElse);
      }
      const counts = round.baskets.map((_, i) => round.toys.filter((toy) => S.basketFor(round.baskets, toy) === i).length);
      ok(label + ": every basket gets at least one toy", counts.every((n) => n >= 1), counts);
      for (const toy of round.toys) {
        const right = S.basketFor(round.baskets, toy);
        ok(label + ": sort accepts the right basket", S.sort(round, toy, right) === "ok");
        for (let b = 0; b < round.baskets.length; b++) if (b !== right) ok(label + ": sort refuses the others", S.sort(round, toy, b) === "wrong");
      }
      ok(label + ": never the same toy twice in a row", round.toys.every((toy, i) => i === 0 || JSON.stringify(toy) !== JSON.stringify(round.toys[i - 1])));
      if (level.type === "and") {
        const [c1, c2] = round.baskets[0].all;
        const elseIndex = round.baskets.length - 1;
        const near = (attr, value) => round.toys.some((toy) => S.basketFor(round.baskets, toy) === elseIndex && toy[attr] === value);
        ok(label + ": an AND rule has two conditions", round.baskets[0].all.length === 2 && c1.attr !== c2.attr);
        ok(label + ": a near miss on color", near(c1.attr, c1.value));
        ok(label + ": a near miss on shape", near(c2.attr, c2.value));
      }
      if (level.type === "color") {
        ok(label + ": color baskets use different colors", new Set(round.baskets.map((b) => b.all[0].value)).size === round.baskets.length);
      }
    }
  }
})();

(function secretRuleCanBeGuessed() {
  for (const level of S.LEVELS.filter((l) => l.secret)) {
    for (let seed = 1; seed <= 200; seed++) {
      const round = S.makeRound(level, seeded(seed));
      // The kid sees every basket's rule in action before the round ends, and a run of
      // REVEAL_AFTER right answers fits in the round.
      const seen = new Set(round.toys.map((toy) => S.basketFor(round.baskets, toy)));
      ok(level.id + " seed " + seed + ": every basket gets an example", seen.size === round.baskets.length);
      ok(level.id + ": reveal fits in a round", S.REVEAL_AFTER < S.TOYS_PER_ROUND);
    }
  }
})();

(function sortGuards() {
  const round = S.makeRound(S.LEVELS[0], seeded(3));
  let threw = false;
  try { S.sort(round, round.toys[0], 5); } catch (err) { threw = true; }
  ok("a missing basket is an error", threw);
})();

(function patternFillsMatchMix() {
  // The colored-pattern fills in index.html must be the same colors MIX names, or the toy a kid
  // hears called "green" is drawn in a different green from Color Fusion's.
  const html = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "index.html"), "utf8");
  for (const id of S.COLORS) {
    const m = html.match(new RegExp('<pattern id="pat-' + id + '"[^>]*>\\s*<rect[^>]*fill="(#[0-9a-f]{6})"'));
    ok("pattern for " + id + " exists", m !== null);
    ok("pattern for " + id + " uses MIX's color", m[1] === MIX.toHex(MIX.NAMED_BY_ID[id].rgb), m && m[1]);
  }
})();

console.log("sort.test.js: " + passed + " assertions passed");
