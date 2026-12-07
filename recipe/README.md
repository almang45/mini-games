# Resep Kue (Little Recipes)

A step-order toy for kids aged 4 to 5, part of epic #27. It's static HTML/CSS/JS with no build
step and no server: open `index.html` directly in a browser.

The kid makes simple food by tapping step cards from the tray **in the right order**. Each
right step adds a layer to the dish (bread on the plate, tea in the glass, batter in the bowl)
and is named aloud. A step tapped too early leaves the card in the tray, the dish wobbles,
sometimes something silly happens (jam on an empty plate, ice cubes on the table), and the
step to do first is said: "kupas pisang dulu, baru goreng". Nothing is lost. After two misses
the right card bounces with a ring. Hot steps (frying, baking) carry a ✋ badge and say "ask a
grown-up to help".

## Modes

| Mode | Age | Play |
|---|---|---|
| 📜 **Ikuti Resep** (follow the recipe) | 4 | A recipe card on top shows the steps with dots (•, ••, •••) instead of numbers; the next slot is outlined, done slots get a ✓. Only the card's order counts. |
| 🧑‍🍳 **Masak Sendiri** (cook it yourself) | 5 | No recipe card. Any order that never does a step before what it needs is right, so iced tea takes tea or ice first and the cake takes flour or egg first. |

## Recipes

| Recipe | Steps (card order) | Needs |
|---|---|---|
| 🍞 roti selai | take bread, spread jam | jam after bread |
| 🧋 es teh | get a glass, pour tea, add ice | tea and ice after the glass |
| 🍊 jus jeruk | cut, squeeze, pour | each after the one before |
| 🍌 pisang goreng | peel, dip in batter, fry ✋ | each after the one before |
| 🎂 kue | flour, egg, stir, bake ✋ | stir after flour and egg; bake after stir |

Each recipe is a DAG of prerequisites (`steps: [{ id, after: [ids], hot }]`). The tests check
every recipe is acyclic, free mode accepts every topological order and refuses each
permutation at its first broken prerequisite, follow mode wants exactly the card's order, and
the "do this first" step is always one that can be done right now.

Finished recipes are saved per mode in `localStorage` (`recipe.v1`). The language and sound
toggles are shared with the other Kids games.

## Art

Step and recipe icons are emoji placeholders, and the dishes are simple SVG templates
(`#dish-<recipe>`), all for the design pass (`design/recipe`). In a dish, layers with
`data-step` show once that step is done, layers with `data-until` hide once that step is done,
and `data-oops` layers flash when that step is tapped too early.

## Project layout

```
index.html              page shell: top bar, mode tabs, recipe strip, recipe card, dish, tray, dish art
css/style.css           game styling (the shared look is ../shared/kids/kids.css)
favicon.svg             a bowl of batter and a spoon
js/recipe.js            pure rules: recipes as DAGs, checking a step, valid orders, trays (no DOM)
js/app.js               controller: rendering, dish layers, hints, speech, saving
js/test/recipe.test.js  plain Node test script
js/test/dish.test.js    checks the dish templates' data-step/until/oops ids against the steps
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
