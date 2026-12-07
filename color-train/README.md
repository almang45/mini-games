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

The engine, cars, cargo, rails and tunnel are placeholders for the design pass
(`design/color-train`). The engine is the `#locoArt` template; cars are
`.car[data-color][data-cargo]` with `--car-color` set, and everything else about them (body,
wheels, per-color pattern, cargo shape) is in the stylesheet. Engine has no face on purpose.

## Project layout

```
index.html             page shell: top bar, mode tabs, level strip, both trains, tray
css/style.css          game styling (the shared look is ../shared/kids/kids.css)
favicon.svg            an engine pulling two cars
js/train.js            pure rules: levels, random trains and trays, checking a car (no DOM)
js/app.js              controller: rendering, the car flight, the tunnel, speech, saving
js/test/train.test.js  plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
