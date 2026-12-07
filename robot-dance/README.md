# Robot Menari (Robot Dance)

A move-sequence toy for kids aged 4 to 5, part of epic #27. It's static HTML/CSS/JS with no
build step and no server: open `index.html` directly in a browser.

The kid builds a dance from four moves (jump, clap, spin, arms up) by tapping move
tiles into a row of slots, then presses Play and the robot dances it beat by beat. Every move has
its own note, so a dance is also a short tune. Tapping a slot takes that move out again; Undo
removes the last one.

## Modes

| Mode | Age | Play |
|---|---|---|
| **Bebas** (free) | 4–5 | Up to four slots and the repeat button. No wrong answers. |
| **Tiru** (copy) | 4–5 | The teacher robot (star antenna and bowtie) shows a dance; Watch shows it again. The kid builds the same dance, and both robots dance it side by side. Six levels: 2, 2, 3, 3, 4, 4 moves. |
| **Ulangi** (repeat) | 5 | The teacher's dance repeats (AB AB, AB AB AB, ABC ABC, ABC ABC ABC) but there are only as many slots as the repeating part. The kid **has to** wrap the slots in the repeat block: Repeat cycles ×1, ×2 (••), ×3 (•••). Four levels. |

When the dances don't match, the slots that dance a different move get a dashed outline and a
**?** badge; if every slot is right but the dance is too short or too long, the first empty
slot or the repeat badge gets the **?**. After two tries the marked slots (or the repeat
button) bounce. No lose state.

Cleared levels are saved per mode in `localStorage` (`robot-dance.v1`). The language and sound
toggles are shared with the other Kids games.

## Engine

`js/dance.js` is pure (no DOM): `program(moves, times)`, `expand(program)` unrolls the repeat,
`compare(program, target)` returns `{ match, diffAt, tooShort, tooLong }` where `diffAt` lists
**program slots**, not steps of the unrolled dance. The tests check expand for ×2/×3, that no
program fitting a repeat level's slots matches without the loop, that every level has an
answer within its slots, and brute-force `compare` over every program for a level.

## Art

Visual direction: **Warm Storybook Flat** (Concept A, chosen for epic #27) — rounded storybook
shapes, consistent `--ink` (`#22324b`) outlines, top-left 45° highlights, and high-contrast
move tiles (`#ffffff` glyphs on red/blue/green, `#22324b` on yellow) so every move, robot, and
slot state reads in grayscale.

- `assets/stage-backdrop.webp` (1024×576, 29 KB, puppet-theater dance stage backdrop) —
  AI-generated (Antigravity generate_image), 2026-12-07. Prompt: *"16:9 horizontal illustration
  for a preschool kids' robot dance game stage backdrop in Warm Storybook Flat style: flat, cozy
  preschool storybook illustration with soft rounded shapes and consistent deep-navy outlines
  (#22324b), soft top-left 45-degree lighting, subtle flat shading; warm cream backdrop wall
  (#fff4dc) with gentle vertical stripes (#f7e6c4), cozy scalloped terracotta-red theater
  curtains (#d45d43) framing only the far left and far right edges, festive bunting pennant
  triangles across the top in tomato red (#e03a32), sun yellow (#f6c318), bright blue (#226bd6),
  and leaf green (#1f8a4c), two soft translucent pale-yellow spotlight beams, warm honey-wood
  (#c98245) stage floor along the bottom with wooden plank lines and lighter front lip; no
  characters, robots, text, or UI."*
- `assets/robot-kid-idle.webp`, `assets/robot-kid-jump.webp`, `assets/robot-kid-clap.webp`,
  `assets/robot-kid-spin.webp`, `assets/robot-kid-arms.webp` (384×384 transparent WebP sprites,
  14–17 KB each) — AI-generated (Antigravity generate_image), 2026-12-07. Prompt: *"Clean
  character sprite sheet for a preschool kids' robot dance game in Warm Storybook Flat style on
  pure solid flat white background (#FFFFFF), 3×2 grid, unbroken deep-navy (#22324b) outer
  outlines, no shadows/cards/text: original cute friendly blue-and-orange toy Kid Robot with
  cream face screen, red ball antenna, white chest rhythm dial, orange mittens and boots across
  5 poses (idle, joyful star jump, clapping hands with yellow sparks, 3/4 spinning twirl, arms
  raised high in Y pose with yellow sparkle stars)."*
- `assets/robot-teacher-idle.webp`, `assets/robot-teacher-jump.webp`,
  `assets/robot-teacher-clap.webp`, `assets/robot-teacher-spin.webp`,
  `assets/robot-teacher-arms.webp` (384×384 transparent WebP sprites, 12–17 KB each) —
  AI-generated (Antigravity generate_image), 2026-12-07. Prompt: *"Clean character sprite sheet
  for a preschool kids' robot dance game in Warm Storybook Flat style on pure solid flat white
  background (#FFFFFF), 3×2 grid, unbroken deep-navy (#22324b) outer outlines, no
  shadows/cards/text: original friendly taller adult-proportioned sun-yellow dance instructor
  Teacher Robot with slimmer articulated limbs, cream face screen, round navy teacher glasses,
  white 5-pointed star antenna, terracotta-red bow tie, chest star emblem, terracotta gloves
  and boots across 5 poses (standing idle, joyful star jump, clapping hands with yellow sparks,
  graceful 3/4 spinning twirl, arms raised high in Y pose with yellow sparkle stars)."*
- `assets/move-jump.svg`, `assets/move-clap.svg`, `assets/move-spin.svg`, `assets/move-arms.svg`
  — hand-written SVGs (`viewBox="0 0 64 64"`) for the four dance move icons, also mirrored
  inline in the tray `.move-tile` buttons.
- Control button icons, mode tab icons, and `favicon.svg` — hand-written SVGs styled via CSS
  variables in `css/style.css`. Teacher and kid robots differ by silhouette (star antenna,
  bowtie, and chest star vs. ball antenna and rhythm dial) as well as color. Each pose swaps
  directly to a still sprite, so with `prefers-reduced-motion` the robot switches pose clearly
  without extra motion.

## Project layout

```
index.html                  page shell: top bar, mode tabs, level strip, robots, program, tray
css/style.css               Warm Storybook Flat styling, robot pose swaps, and slot states
favicon.svg                 dancing blue toy robot icon
assets/stage-backdrop.webp  puppet-theater stage backdrop (16:9)
assets/robot-kid-*.webp     Kid Robot transparent pose sprites (idle, jump, clap, spin, arms)
assets/robot-teacher-*.webp Teacher Robot transparent pose sprites (idle, jump, clap, spin, arms)
assets/move-*.svg           hand-written move icons (jump, clap, spin, arms)
js/dance.js                 pure rules: programs, expanding loops, comparing, levels and dances (no DOM)
js/app.js                   controller: building the program, the beat, notes, marks, saving
js/test/dance.test.js       plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
