# Antar Pulang (Take Me Home)

A first coding toy for kids aged 3 to 5, part of epic #27. It's static HTML/CSS/JS with no
build step and no server: open `index.html` directly in a browser.

A chick is lost on a small grass grid. Arrows bring it home to the hen: first one arrow at a
time, then a whole program of arrows, then a finished program with one wrong arrow to find.
The arrows are absolute (up is always screen-up) and the chick slides without turning, since
left and right relative to a character are too hard before six.

## Levels

| | Mode | Grid | What it asks |
|---|---|---|---|
| 1–4 | ✋ **Langsung** (direct) | 3×3 | Each arrow moves the chick at once and is said aloud: one step, two straight, two with a turn, then a rock in the way. |
| 5–10 | 📋 **Rencana** (plan) | 3×3, then 4×4 | Arrows fill the slots; ▶ runs them one by one with the running slot lifted and ringed. ↩️ takes the last arrow off, 🔁 empties the program. 1, 2, 2 with a turn, 3, 3 around rocks, then 4 on a 4×4 grid. The slots are exactly as many as the shortest way home. |
| 11–12 | 🐞 **Cari Kutu** (find the bug) | 3×3, then 4×4 | A three- or four-arrow program that fails. ▶ shows where; the kid taps the wrong arrow, then picks the one that belongs there. |

When a run fails (a rock, the edge, or arrows running out before home) the chick shakes its
head, the slot that caused it blinks with a dashed outline and a ✖ badge, and the chick goes
back to the start. A soft boop plays, never a harsh "wrong" buzzer. After two failed tries
the next right arrow bounces (or ↩️ does, when a wrong arrow has to come off first). In the bug levels, tapping a
right arrow twice makes the wrong one bounce. The arrow keys work too.

Cleared levels are saved in `localStorage` (`go-home.v1`). The language and sound toggles are
shared with the other Kids games.

## Art

Visual direction: **Warm Storybook Flat** (Direction A, chosen in epic #27) — flat rounded shapes,
uniform `--ink` (`#22324b`) outlines, top-left 45° lighting, and high-contrast toy buttons
(white on blue/green, `--ink` on yellow/white) so every state reads in grayscale.

- `assets/chick-idle.webp`, `assets/chick-happy.webp`, `assets/chick-confused.webp`,
  `assets/hen-coop.webp` (320×320 transparent character & coop sprites) — AI-generated
  (Antigravity generate_image), 2026-12-07. Prompt: *"Clean 2x2 character sprite sheet for a
  preschool children's storybook game on pure solid flat white background (#FFFFFF) in Warm
  Storybook Flat style with uniform unbroken dark-navy outer outlines (#22324b) and top-left
  45-degree lighting: golden-yellow baby chick standing, golden-yellow baby chick celebrating
  with wings raised, golden-yellow baby chick gently puzzled with a small light-blue sweatdrop
  (no text or question mark), and warm cream-white mother hen in a golden straw nest inside an
  arched honey-wood (#c98245) and terracotta-roofed (#d45d43) little coop."*
- Grid tiles and obstacles (`assets/tile-grass.svg`, `assets/obstacle-rock.svg`), mode icons
  (`assets/mode-direct.svg`, `assets/mode-plan.svg`, `assets/mode-debug.svg`), program slot
  status badges (`assets/badge-play.svg`, `assets/badge-error.svg`, `assets/badge-swap.svg`),
  the 4 arrow tiles, control glyphs (▶ ↩ ↻), and `favicon.svg` — hand-written SVGs styled via
  CSS variables in `css/style.css`.

The chick is `#chick` (`is-confused`, `is-happy`), cells are `.cell` with `is-rock` / `is-home`
(styled in `css/style.css`), arrow tiles are `.arrow[data-dir]` and the program slots clone their
SVG so the same hand-written arrow adapts via CSS variables in both places. Slot states are
`is-filled`, `is-active`, `is-error`, `is-selected` and `is-hinted`, each marked by more than
color.

## Project layout

```
index.html             page shell: top bar, level strip, grid, program slots, arrow pad, controls
css/style.css          game styling (the shared look is ../shared/kids/kids.css)
assets/*.webp          transparent character and coop sprites (chick states, mother hen in coop)
assets/*.svg           hand-written grass tile, rock obstacle, mode icons, and slot status badges
favicon.svg            a chick and an arrow
js/route.js            pure rules: levels, steps, running a program, distances, hints (no DOM)
js/app.js              controller: rendering, running the program, speech, saving
js/test/route.test.js  plain Node test script
```

Run the tests from inside this folder:
`for f in js/test/*.test.js; do node "$f" || exit 1; done`
