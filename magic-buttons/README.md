# Tombol Ajaib (Magic Buttons)

A cause-and-effect toy for kids aged 3 to 5, the first of the coding toys in epic #27. It's
static HTML/CSS/JS with no build step and no server: open `index.html` directly in a browser.

A house and garden sit above a row of big buttons, each its own shape and color (triangle,
circle, square, star), so they stay apart in grayscale too. Each button sets off one happening
in the garden: the light, the door, the rain, the chicken, the flower or the cat. Pressing again
switches it back. Every happening has its own short tune and is said aloud.

## Modes

| Mode | Age | Play |
|---|---|---|
| **Bebas** (free play) | 3 | Four buttons, no goal. **Tukar** (swap) wires them to other happenings. |
| **Tebak** (guess) | 3–4 | A goal bubble shows and says what to make happen. Which button does what is shuffled every round, so the kid finds out by trying rather than remembering. Three buttons, then four after four stars. |
| **Berantai** (chain) | 5 | Some happenings need another first: the chicken only comes out through an open door, the flower only opens in the rain, and the cat only wakes when the chicken is out. Two-step chains, then three-step ones after three stars. A happening that's held back shows why: the chicken peeks out of the window, the flower bud and the cat's "zzz" wriggle. |

There is no wrong press: every button still does its thing. After three presses that don't
lead toward the goal, the right next button pulses and gets a ring. A reached goal earns a star
and confetti, and a new round starts.

Stars per mode are saved in `localStorage` (`magic-buttons.v1`). The language and sound toggles
are shared with the other Kids games.

## Art

The scene, goal icons and buttons are placeholders for the design pass (`design/magic-buttons`).
Every state is a class on `#scene` (`is-lamp`, `is-door`, `is-rain`, `is-chicken`, `is-flower`,
`is-cat`, and `is-peek-<id>` for a moment when a rule holds one back), so new art only has to
keep those class names, the `ev-*` groups, the `.goal-icon[data-event]` spans and the
`.magic[data-shape]` buttons.

## Project layout

```
index.html              page shell: top bar, mode tabs, the garden scene, goal bubble, buttons
css/style.css           game styling and the scene's states (the shared look is ../shared/kids/kids.css)
favicon.svg             the four button shapes
js/buttons.js           pure rules: happenings and their requirements, rounds, presses, hints (no DOM)
js/app.js               controller: rendering, sounds, speech, saving
js/test/buttons.test.js plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
