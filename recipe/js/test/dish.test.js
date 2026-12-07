const assert = require("assert");
const fs = require("fs");
const path = require("path");
const R = require("../recipe.js");

// app.js shows and hides dish layers by matching their data-step / data-until / data-oops
// values against step ids, and a mismatch fails silently, so the markup is checked here.
let passed = 0;
function ok(label, cond, extra) {
  if (!cond) console.error("FAIL:", label, extra !== undefined ? JSON.stringify(extra) : "");
  assert.ok(cond, label);
  passed++;
}

const html = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
const templates = new Map();
for (const m of html.matchAll(/<template id="dish-([a-z-]+)">([\s\S]*?)<\/template>/g)) templates.set(m[1], m[2]);

ok("one dish template per recipe", templates.size === R.RECIPES.length, [...templates.keys()]);
for (const recipe of R.RECIPES) {
  const body = templates.get(recipe.id);
  ok(recipe.id + ": has a dish template", body !== undefined);
  const ids = recipe.steps.map((s) => s.id);
  const refs = [...body.matchAll(/data-(step|until|oops)="([^"]*)"/g)];
  ok(recipe.id + ": template has layers", refs.length > 0);
  for (const [, attr, value] of refs) ok(recipe.id + ": data-" + attr + "=\"" + value + "\" is a step", ids.includes(value), ids);
  for (const id of ids) ok(recipe.id + ": step " + id + " changes the dish", refs.some(([, attr, value]) => attr !== "oops" && value === id));
}

console.log("dish.test.js: " + passed + " assertions passed");
