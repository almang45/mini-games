# Kereta Warna (Color Train)

A sequence-copying toy for kids aged 3 to 5, part of epic #27. It's static HTML/CSS/JS with no
build step and no server: open `index.html` directly in a browser.

A sample train waits on the top track. The kid builds the same train on the track below by
tapping cars in the tray **in order**: the right car rolls in behind the engine and its color
is said aloud, a wrong one wobbles and stays in the tray. A finished train sounds its horn and
pulls out. Unlike *Lanjutkan Pola*, the order is free and doesn't repeat: no car sits right
behind its twin and no train is an AB-AB pattern.

## Modes

| Mode | Age | Play |
|---|---|---|
| 👁️ **Tiru** (copy) | 3–4 | The sample train stays in view. |
| 🧠 **Ingat** (remember) | 5 | The sample is shown and read out, then rolls into a tunnel. The kid builds it from memory. 👀 **Intip** (peek) shows it once more, once per round. Opens after six copy levels are cleared. |

## Levels

Three trains clear a level; each mode keeps its own cleared levels.

| | Cars | Colors | Cargo |
|---|---|---|---|
| 1 | 2 | 2 | |
| 2 | 3 | 2 | |
| 3 | 3 | 3 | |
| 4 | 4 | 3 | |
| 5 | 4 | 4 | |
| 6 | 3 | 2 | ball, box or triangle |
| 7 | 4 | 2 | ball, box or triangle |
| 8 | 4 | 3 | ball, box or triangle |
| 9 | 5 | 4 | |
| 10 | 5 | 3 | ball, box or triangle |

From level 6 some cars share a color and differ only by what they carry, and the tray's decoy
may be a train color with other cargo. The tray always holds every car the train uses plus one
decoy. After two misses at the same place, the right car bounces with a ring.

## Colors

Colors and their names come from Color Fusion's `js/mix.js`, with the same look-alike rule as
*Lanjutkan Pola*: blue, indigo and purple never share a train or a tray, nor do orange and
pink; the tests check every other pair is far enough apart in OKLab. Each color also has its
own pattern on the car (stripes one way or another, dots, checks, rings, a band), so every
level plays in grayscale.

Cleared levels are saved in `localStorage` (`color-train.v1`). The language and sound toggles
are shared with the other Kids games.

## Art

Visual direction: **Warm Storybook Flat** (Direction A, chosen for epic #27) — flat rounded shapes,
consistent `--ink` (`#22324b`) outlines, top-left 45° lighting, and grayscale-safe patterns and
cargo shapes so every level plays without relying on color alone.

- `assets/backdrop.webp` (1024×576, static countryside railway station & meadow backdrop) —
  AI-generated (Antigravity generate_image), 2026-12-07. Prompt: *"16:9 landscape scenic background
  illustration for a preschool train-building game in Warm Storybook Flat style: soft rounded shapes,
  deep-navy outlines (#22324b), top-left 45-degree lighting, light-blue sky with two fluffy white
  clouds and upper-left sun, pastel green rolling hills, small cozy cream-and-terracotta countryside
  station canopy with honey-wood posts on the far left, rounded trees and bushes, and an uncluttered
  light-green meadow foreground with two parallel pale warm-sand ground strips; no trains, tracks,
  tunnels, characters, or text."*
- Locomotive (`#locoArt` template, intentionally without a face), stone tunnel portal (`.tunnel`),
  UI button glyphs (copy eye, listen speaker, peek eyes), cargo shapes (`assets/cargo-ball.svg`,
  `assets/cargo-box.svg`, `assets/cargo-triangle.svg`), wooden-sleeper rail tile (`assets/rail.svg`),
  steam puff (`assets/smoke.svg`), hint badge (`assets/hint-star.svg`), and `favicon.svg` —
  hand-written SVGs styled via `css/style.css`.
- Train cars are `.car[data-color][data-cargo]` with `--car-color` set by `app.js`, rendered with
  CSS-variable fills, high-contrast per-color patterns, wheels, and SVG cargo shapes.

## Project layout

```
index.html             page shell: top bar, mode tabs, level strip, framed station scene, tray
css/style.css          Warm Storybook Flat styling, car patterns, tunnel & states (shared: ../shared/kids/kids.css)
assets/backdrop.webp   countryside station & meadow backdrop (16:9)
assets/*.svg           hand-written SVGs: cargo (ball, box, triangle), rail tile, smoke puff, hint star
favicon.svg            Warm Storybook Flat locomotive pulling red and yellow cars
js/train.js            pure rules: levels, random trains and trays, checking a car (no DOM)
js/app.js              controller: rendering, the car flight, the tunnel, speech, saving
js/test/train.test.js  plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
