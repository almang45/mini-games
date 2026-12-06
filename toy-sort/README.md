# Sortir Mainan (Toy Sort)

A sorting toy for kids aged 3 to 5, part of epic #27. It's static HTML/CSS/JS with no build
step and no server: open `index.html` directly in a browser.

One toy waits in the middle; the baskets sit along the bottom, each with a picture of its rule
on top. The kid taps the basket the toy belongs in: the toy flies in and is named aloud. A
wrong basket shakes and the toy stays put; after two misses on the same toy the right basket
bounces with a ring. Six toys clear a level and the next one opens.

## Levels

| | Rule | Baskets |
|---|---|---|
| 1 | animal or vehicle | 🐱 / 🚗 |
| 2 | ball or doll | ball / doll |
| 3 | color | 2 colors |
| 4 | color | 3 colors |
| 5 | shape (round, square, triangle blocks) | 3 shapes |
| 6 | size | big / small |
| 7 | color **and** shape | 1 rule + "everything else" |
| 8 | color **and** shape | 2 rules + "everything else" |
| 9 | 🔒 hidden color rule | 2 baskets marked **?** |
| 10 | 🔒 hidden shape rule | 3 baskets marked **?** |

The two AND levels always deal a near miss each way (right color, wrong shape, and the other
way round), and the "everything else" basket is marked with three dots. In the hidden-rule
levels the badges show only a question mark; three right answers in a row reveal them and a
"found the rule" line is spoken. Every basket gets at least one toy in every round, so a hidden
rule always has examples. The tests check that every toy a level can deal fits exactly one
basket.

## Colors

Four colors from Color Fusion's `js/mix.js` that sit far apart (red, yellow, blue, green),
named from the same table. Each also has its own texture (vertical stripes, dots, horizontal
stripes, diagonal stripes) on the toy and on the color badge, so every level plays in
grayscale. Shape and size badges are outlines only.

Cleared levels are saved in `localStorage` (`toy-sort.v1`). The language and sound toggles are
shared with the other Kids games.

## Art

Toys, badges and baskets are placeholders for the design pass (`design/toy-sort`). Each toy is
a `#toy-<kind>` template drawn in a 100×100 box; parts with class `paint` take the color
pattern from `.toy[data-color]`, a block shows one of its three shapes through
`[data-shape]`, and `.toy[data-size="small"]` is drawn smaller.

## Project layout

```
index.html            page shell: top bar, level strip, toy spot, baskets, art templates
css/style.css         game styling (the shared look is ../shared/kids/kids.css)
favicon.svg           a ball and a block over a basket
js/sort.js            pure rules: toys, levels, baskets, dealing a round, checking a basket (no DOM)
js/app.js             controller: rendering, the toy flight, hints, reveals, speech, saving
js/test/sort.test.js  plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
