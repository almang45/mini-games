# Color Fusion

A paint-mixing toy for young kids. It's static HTML/CSS/JS with no build step
and no server: open `index.html` directly in a browser.

There are five tubes of oil paint: red, yellow, blue, white and black. Tap a
tube, or drag it over the palette, to squeeze out a thick dollop. The child mixes
the dollops with a palette knife. Once the paint is one color, the game says its
name aloud, in Indonesian or English, so kids who can't read yet can play too.
**Ups** takes back the last squeeze and **Kosongkan** clears the palette. The
palette holds at most 12 squeezes.

- **The palette knife:** drag it through the paint (or tap the palette for one
  stroke, or press **Aduk** to mix it all). The blade picks paint up and lays it
  down in streaks and thick ridges that blend step by step. The knife always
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

## Mixing progress

`js/stir.js` decides when a mix is done; the color itself always comes from
`js/mix.js`. Only the distance the finger moves inside the paint counts, so
holding still does nothing. A stroke is 0.8 of half the palette's width: 2 squeezes
take 2.4 strokes and 12 squeezes take 7.9. A color is named, added to the book and compared
with the challenge only once its mix is done.

- One pigment alone has nothing to blend, so it is done at once.
- Paint added to a finished mix is a new dollop on top of the old color. That
  takes about 2.5 to 3.5 strokes, however much paint is underneath.
- **Ups** takes the last squeeze out of an unfinished mix and leaves the rest as
  it is. In a finished mix the paint takes the color of the squeezes that are left.
- With "reduce motion" on, the paint still smears under the finger, but nothing
  moves by itself and **Aduk** shows the result at once.

`js/paint.js` keeps the paint in two grids: 220×220 cells for the pigments and
440×440 for the paint's thickness, which gives the ridges, highlights and shadows.
The browser scales them to the palette, so a frame costs about the same on every
screen. The ridges stay after the mix is done; only the color evens out. The
animation loop stops as soon as nothing moves.

## Project layout

```
index.html          page shell: top bar, mode tabs, palette, color book, tube shelf
css/style.css       game styling, including the landscape-phone layout
favicon.svg         three overlapping primaries with their mixes
js/mix.js           pure mixing model, named colors and levels (no DOM)
js/stir.js          pure mixing progress, knife load and palette shape (no DOM)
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
on tablets and phones in both orientations, down to 360×640 and 667×375. For
the palette knife it also covered mixing by dragging, by tapping and by keyboard,
switching tabs in the middle of a mix, reduced motion, and a cancelled touch, a
second finger, a rotation and a hidden page during a stroke.
