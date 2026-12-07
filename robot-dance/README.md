# Robot Menari (Robot Dance)

A move-sequence toy for kids aged 4 to 5, part of epic #27. It's static HTML/CSS/JS with no
build step and no server: open `index.html` directly in a browser.

The kid builds a dance from four moves (🦘 jump, 👏 clap, 🌀 spin, 🙌 arms up) by tapping move
tiles into a row of slots, then presses ▶ and the robot dances it beat by beat. Every move has
its own note, so a dance is also a short tune. Tapping a slot takes that move out again; ↩️
removes the last one.

## Modes

| Mode | Age | Play |
|---|---|---|
| 🎵 **Bebas** (free) | 4–5 | Up to four slots and the repeat button. No wrong answers. |
| 👯 **Tiru** (copy) | 4–5 | The teacher robot (star antenna) shows a dance; 👀 shows it again. The kid builds the same dance, and both robots dance it side by side. Six levels: 2, 2, 3, 3, 4, 4 moves. |
| 🔁 **Ulangi** (repeat) | 5 | The teacher's dance repeats (AB AB, AB AB AB, ABC ABC, ABC ABC ABC) but there are only as many slots as the repeating part. The kid **has to** wrap the slots in the repeat block: 🔁 cycles ×1, ×2 (••), ×3 (•••). Four levels. |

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

The robot is a placeholder SVG template (`#robotArt`) with separate head, arms and legs
(`.r-head`, `.r-arm-l`, `.r-arm-r`, `.r-leg-l`, `.r-leg-r`) posed by `.robot[data-move]`. Each
pose is a still shape, so with `prefers-reduced-motion` the robot switches pose without
moving between them. Move icons are emoji placeholders. All for the design pass
(`design/robot-dance`).

## Project layout

```
index.html             page shell: top bar, mode tabs, level strip, robots, program, tray
css/style.css          game styling and robot poses (the shared look is ../shared/kids/kids.css)
favicon.svg            a robot with its arms up
js/dance.js            pure rules: programs, expanding loops, comparing, levels and dances (no DOM)
js/app.js              controller: building the program, the beat, notes, marks, saving
js/test/dance.test.js  plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
