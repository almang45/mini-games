# Resep Kue (Little Recipes)

A step-order toy for kids aged 4 to 5, part of epic #27. It's static HTML/CSS/JS with no build
step and no server: open `index.html` directly in a browser.

The kid makes simple food by tapping step cards from the tray **in the right order**. Each
right step adds a layer to the dish (bread on the plate, tea in the glass, batter in the bowl)
and is named aloud. A step tapped too early leaves the card in the tray, the dish wobbles,
sometimes something silly happens (jam on an empty plate, ice cubes on the table), and the
step to do first is said: "kupas pisang dulu, baru goreng". Nothing is lost. After two misses
the right card bounces with a ring. Hot steps (frying, baking) carry a raised-hand badge and
say "ask a grown-up to help".

## Modes

| Mode | Age | Play |
|---|---|---|
| **Ikuti Resep** (follow the recipe) | 4 | A recipe card on top shows the steps with dots (•, ••, •••) instead of numbers; the next slot is outlined, done slots get a ✓. Only the card's order counts. |
| **Masak Sendiri** (cook it yourself) | 5 | No recipe card. Any order that never does a step before what it needs is right, so iced tea takes tea or ice first and the cake takes flour or egg first. |

## Recipes

| Recipe | Steps (card order) | Needs |
|---|---|---|
| roti selai | take bread, spread jam | jam after bread |
| es teh | get a glass, pour tea, add ice | tea and ice after the glass |
| jus jeruk | cut, squeeze, pour | each after the one before |
| pisang goreng | peel, dip in batter, fry (grown-up badge) | each after the one before |
| kue | flour, egg, stir, bake (grown-up badge) | stir after flour and egg; bake after stir |

Each recipe is a DAG of prerequisites (`steps: [{ id, after: [ids], hot }]`). The tests check
every recipe is acyclic, free mode accepts every topological order and refuses each
permutation at its first broken prerequisite, follow mode wants exactly the card's order, and
the "do this first" step is always one that can be done right now.

Finished recipes are saved per mode in `localStorage` (`recipe.v1`). The language and sound
toggles are shared with the other Kids games.

## Art

Visual direction: **Konsep A (Warm Storybook Flat)** from epic #27.

- **Hand-written SVGs** (uniform `64x64` grid and `--ink` `#22324b` outlines):
  - `favicon.svg`: mixing bowl with batter and wooden spoon, legible at 16, 32, and 192 px on light and dark tabs.
  - `assets/steps/*.svg` (15 files): step card illustrations (`bread`, `jam`, `glass`, `tea`, `ice`, `cut`, `squeeze`, `pour`, `peel`, `batter`, `fry`, `flour`, `egg`, `mix`, `bake`).
  - `assets/recipes/*.svg` (5 files): finished dish icons used in the recipe strip and goal bubble (`bread-jam`, `iced-tea`, `orange-juice`, `fried-banana`, `cake`).
  - `assets/ui/*.svg` (4 files): grown-up helping hand badge (`hand-badge`), mode icons (`mode-follow`, `mode-free`), and listen speaker (`listen`).
- **Layered dish SVG templates** (`#dish-<recipe>` in `index.html`, `200x150` viewBox): layers with `data-step` show once that step is done, layers with `data-until` hide once that step is done, and `data-oops` layers flash when that step is tapped too early.
- **Generated raster backdrop** (provenance):
  - `assets/kitchen-bg.webp` — AI-generated (Antigravity generate_image), 2026-12-07 — Prompt: "Generate a 16:9 widescreen background illustration (1024x576 or 16:9 aspect ratio) of a cozy preschool storybook kitchen countertop for a children's cooking game. Style (Warm Storybook Flat): Flat, soft rounded children's picture-book vector illustration style for ages 3-5. Uniform dark navy outlines (#22324b), gentle flat colors, soft lighting from top-left (45 degrees), subtle flat shadows, no photorealism, no 3D rendering, no noise/grain texture. Color palette: warm cream kitchen wall (#fff4dc), soft pastel sky-blue window (#cde9fb) on the upper left with a tiny sunny cloud and warm light rays, soft pale blue-gray square wall tiles along the backsplash (#e6eef1 / #d4e0e5), honey-wood floating shelf on the upper right holding a small terracotta pot with green herbs (#d45d43, #1f8a4c) and two simple rounded glass jars, and a wide, clean honey-wood kitchen countertop (#c98245 with lighter warm wood top #e3a76a) spanning the bottom 35% of the frame. Composition: The center-lower area of the wooden countertop MUST be completely empty, open, and uncluttered so a dish/plate/bowl SVG can be placed cleanly on top of it in the game UI. Keep background details pushed to the upper left and upper right corners. Strict rules: ZERO text, ZERO letters, ZERO numbers, ZERO characters/people/animals, ZERO food or plates on the counter, ZERO commercial brands or logos."

## Project layout

```
index.html              page shell: top bar, mode tabs, recipe strip, recipe card, kitchen stage, tray, layered dish SVGs
css/style.css           game styling and SVG icon mapping (the shared look is ../shared/kids/kids.css)
favicon.svg             mixing bowl with batter and wooden spoon
assets/kitchen-bg.webp  Warm Storybook Flat kitchen countertop backdrop (1024x576 WebP)
assets/steps/           15 hand-written step card SVGs
assets/recipes/         5 hand-written finished recipe SVGs
assets/ui/              4 hand-written UI/badge SVGs
js/recipe.js            pure rules: recipes as DAGs, checking a step, valid orders, trays (no DOM)
js/app.js               controller: rendering, dish layers, hints, speech, saving
js/test/recipe.test.js  plain Node test script
js/test/dish.test.js    checks the dish templates' data-step/until/oops ids against the steps
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
