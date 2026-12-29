# Color Fusion

A paint-mixing toy for young kids. It's static HTML/CSS/JS with no build step
and no server: open `index.html` directly in a browser.

There are five tubes of oil paint: red, yellow, blue, white and black. Tap a
tube, or drag it over the palette, to squeeze out a thick dollop. The child mixes
the dollops with a palette knife. Once most of the paint is one color, the game says its
name aloud, in Indonesian or English, so kids who can't read yet can play too.
**Ups** takes back the last squeeze and **Kosongkan** clears the palette. The
palette holds at most 12 squeezes.

- **The palette knife:** drag it through the paint (or tap the palette for one
  stroke, or press **Aduk** to mix it all). Paint mixes only where the blade goes,
  so a half-stirred palette stays marbled for as long as the child leaves it. Only
  **Aduk** evens out the whole palette. The knife always
  keeps its size; with more paint, more of it sits on the blade and the knife
  follows the finger more slowly.
- **Bebas (free play):** mix anything. A mix that lands on one of the 28
  named colors is added to the color book.
- **Tantangan (challenges):** 21 levels in four stages: secondary colors,
  tints and shades, 2:1 ratios, then three or more pigments. Each stage
  puts only the tubes it needs on the shelf. **Petunjuk** (hint) shows the
  recipe as colored dots, makes those tubes bounce, and reads the recipe
  aloud. Each level unlocks once the one before it is cleared.
- **Buku Warna (color book):** every named color found so far, with its
  recipe. Tap a color to hear its name and recipe.

Found colors and cleared levels are saved in `localStorage`. The language and
sound toggles are shared by every Kids game (`shared/kids/`), so switching to
English here switches the other Kids games too. If storage is blocked, the game still works but forgets
everything on reload. **Mulai dari awal** in the color book clears saved
progress (useful for siblings).

## Mixing model

Averaging RGB values makes blue + yellow come out grey, which contradicts
what kids learn in art class. `js/mix.js` mixes in RYB instead:

1. The hue comes from the red : yellow : blue *ratio*, scaled so the
   strongest primary is 1. It is then trilinearly interpolated inside an RYB
   color cube (corners from Gossett & Chen, *Paint Inspired Color
   Compositing*, 2004, retuned brighter). This gives red + yellow = orange,
   yellow + blue = green, red + blue = purple and all three = brown. Only
   the ratio matters, so 2 red + 2 yellow is the same orange as 1 + 1.
2. White and black then tint or shade that hue according to their share of
   all the squeezes on the palette.

A mix counts as a named color when its OKLab distance to that color is at
most `MATCH_DISTANCE` (0.03). Within `NEAR_DISTANCE` (0.07), the game shows
"Hampir …" ("Almost …"). Anything further away is a "Warna ajaib!" ("magic
color"). The test suite checks that no two named colors sit within 2×
`MATCH_DISTANCE` of each other, so a single mix can never count as two
different colors.

## Paint on the palette

`js/stir.js` keeps the amount of each pigment in 300×300 spots, and on 32 places
along the blade. The knife swaps part of the paint under its edge with what it
carries, and its flat side kneads the paint below it. Nothing else moves paint, and
no pigment appears or gets lost. Each spot shows `mixRecipe()` of what lies there,
so stirring everything well ends at the color of the whole recipe.

- A mix is done when at least 65% of the paint in sight has been stirred and looks
  like the whole recipe's color (`DONE_SHARE`, `LOOKS_LIKE`), or at least 85% goes by
  its name (`NAMED_SHARE`), and no other named color covers more of the palette. It
  is then named, added to the book and compared with the challenge, once. Streaks
  stay.
- With clumsy strokes (back and forth, any direction, circles) that takes about 4
  short strokes for 2 squeezes, 5 for 6 and 8 for 12. The test prints the range. A
  short stroke is 0.8 of half the palette's width.
- A tap drags the knife over the two places that need each other's paint most, so
  tapping always gets a mix done, even on one and the same spot. A quick next tap
  finishes the stroke of the last one at once. On paint that is even already it makes
  a short stroke around the tapped spot.
- **Aduk** keeps its promise: if the child leaves, turns the device or adds paint
  while it works, that palette is evened out at once and named when it is in sight.
  **Ups**, **Kosongkan** and a new level cancel it.
- One pigment alone has nothing to blend, so it is done at once.
- Paint added to a finished mix is a new dollop that must be stirred in.
- **Ups** lifts an untouched dollop off and uncovers what lay below. If the knife
  spread it, its pigment leaves the stirred paint, the patch shrinks and the rest
  stays marbled. The mix then counts as done only if what is left meets the rule
  above, or if the dollop was untouched and the mix was done before it.
- Paint the knife doesn't touch keeps its exact shade when the recipe changes.
- With "reduce motion" on, the paint still smears under the finger, but nothing
  moves by itself and **Aduk** shows the result at once.

`js/paint.js` draws those spots in the style of the tubes: an ink outline, flat colors
and flat steps of light and shade. It finds their borders for every pixel of the
screen, so they are as sharp as the SVG art. Only the part that changed is drawn, and
the animation loop stops as soon as nothing moves. Paint narrower than its own outline
is not drawn, so it can't become a blot of ink; its pigment stays on the palette and
still counts.

## Project layout

```
index.html          page shell: top bar, mode tabs, palette, color book, tube shelf
css/style.css       game styling, including the landscape-phone layout
favicon.svg         three overlapping primaries with their mixes
js/mix.js           pure mixing model, named colors and levels (no DOM)
js/stir.js          pure model of the paint, the knife and the palette's shape (no DOM)
js/paint.js         draws the paint, the palette and the knife on canvas
js/app.js           controller: tubes, knife (drag, tap, button), modes, saving
js/test/*.test.js   plain Node test scripts
```

The table, top bar, toggles, tabs, buttons, toast, speech and sound effects
come from `../shared/kids/kids.css` and `../shared/kids/kids.js`, shared with
the other Kids games. Several of them load `js/mix.js` too, so a color has
the same name and shade everywhere.

`js/mix.js` and `js/stir.js` use the same small UMD pattern as
`card-games/js/core/*.js`: `module.exports` under Node, `window.MIX` and
`window.STIR` in the browser.

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`

## Speech and sound

Color names are read aloud with the browser's Web Speech API, using an
`id-ID` or `en-US` voice when the device has one. iPads and Android tablets
usually have an Indonesian voice. On a desktop without one, the browser reads
the words with its default voice. Sound effects are synthesized with Web
Audio, including the soft scrape of the knife, so the game has no audio files. Both start on the first tap, because
iOS blocks audio until the user has interacted with the page. The speaker
button mutes both.

## Verification

Besides the unit tests, the UI was checked with a scripted Playwright run
against a local server. The run covered squeezing by tap and by drag (including a drag
released beside the palette), undo and clear, the 12-squeeze limit, clearing a
challenge, the hint, keeping separate palettes per tab, the color book, the
language switch and progress surviving a reload. It also confirmed that the
page fits without scrolling, and that the tube shelf never covers the palette,
on tablets and phones in both orientations, down to 360×640 and 568×320. For
the palette knife it also covered mixing by dragging, by tapping and by keyboard,
switching tabs in the middle of a mix, reduced motion, and a cancelled touch, a
second finger, a rotation and a hidden page during a stroke and during **Aduk**.
