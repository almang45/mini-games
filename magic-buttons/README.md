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

Visual direction: **Warm Storybook Flat** (Direction A, chosen in #26) — flat rounded shapes,
consistent `--ink` (`#22324b`) outlines, top-left 45° lighting, and high-contrast button glyphs
(white on red/blue/green, `--ink` on yellow) so every button and state reads in grayscale.

Reusable illustration assets live in `assets/` as optimized WebP files (< 200 KB each) so they
can be shared across the scene, the goal bubble, and future coding toys in epic #27:

- `assets/backdrop.webp` (1024×576, static cottage & garden backdrop) — AI-generated
  (Antigravity generate_image), 2026-12-07. Prompt: *"Full static garden & cozy cottage
  background illustration in Warm Storybook Flat style: soft rounded shapes, deep-navy outlines
  (#22324b), top-left 45-degree lighting, light-blue sky with small upper-left cloud, honey-wood
  picket fence, green lawn with stepping stones and corner bushes, empty wooden-bordered soil
  flowerbed on lower left, slight-3D cream-and-terracotta cottage on right-center with unlit
  porch lantern, open dark-interior arched doorway, and empty dark-interior side window; no
  characters, flowers, rain, UI, or text."*
- `assets/chicken-out.webp`, `assets/chicken-peek.webp`, `assets/cat-sleep.webp`,
  `assets/cat-awake.webp`, `assets/flowers-bud.webp`, `assets/flowers-bloom.webp` (reusable
  transparent character and plant sprites) — AI-generated (Antigravity generate_image),
  2026-12-07. Prompt: *"Clean reusable character & garden-prop sprite sheet on pure solid flat
  white background (#FFFFFF) in Warm Storybook Flat style with unbroken dark-navy (#22324b)
  outer outlines, 3×2 grid with no cards, shadows, or text: standing cream-white chicken,
  peeking chicken bust, curled sleeping orange tabby cat, sitting awake smiling orange tabby
  cat, cluster of 3 closed green flower buds, cluster of 3 blooming garden flowers."*
- `assets/door-closed.webp`, `assets/door-open.webp`, `assets/cloud-clear.webp`,
  `assets/cloud-rain.webp`, `assets/lamp-on.webp` (reusable transparent prop sprites for door,
  weather cloud, and lit porch lantern) — AI-generated (Antigravity generate_image), 2026-12-06,
  extracted from the approved Direction A concept sheet. Prompt: *"Warm Storybook Flat design
  asset sheet on flat #e6eef1 background with crisp white rounded cards, zero text labels:
  OFF/ON object pairs for porch lamp, arched wooden cottage door, fluffy white cloud vs blue
  raincloud with falling raindrops."*
- Ambient state overlays in `#scene` (overcast wash, side-window warm glow, text-free dream
  moon), the 4 full-shape `.magic` buttons, and `favicon.svg` — hand-written SVGs styled via
  `css/style.css`.

## Project layout

```
index.html              page shell: top bar, mode tabs, the garden scene, goal bubble, buttons
css/style.css           game styling and the scene's states (the shared look is ../shared/kids/kids.css)
assets/backdrop.webp    static cottage, fence and garden backdrop (16:9)
assets/*.webp           reusable transparent sprites (chicken, cat, flowers)
favicon.svg             the four rounded button shapes
js/buttons.js           pure rules: happenings and their requirements, rounds, presses, hints (no DOM)
js/app.js               controller: rendering, sounds, speech, saving
js/test/buttons.test.js plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
