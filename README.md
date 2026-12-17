# Mini Games

A small collection of static, no-build browser games, deployed together on
GitHub Pages. Nothing to install — every game is plain HTML/CSS/JS with no
bundler and no server of its own. Online play goes through the small relay in
[relay/](relay/README.md).

**[Play now →](https://almang45.github.io/mini-games/)**

## Games

Grouped the same way as the hub page: add a new game to the group it belongs
to, both here and in `index.html`.

### Mahjong

| | |
|---|---|
| **[Mahjong Table](mahjong-table/)** | Traditional, competitive 4-player mahjong — Japanese Riichi or Chinese Classical rules, 1 human vs 3 AI or full local hot-seat. Also has a "what would you discard?" trainer and a Riichi scoring quiz. |
| **[Mahjong Solitaire](mahjong-solitaire/)** | Classic single-player tile-matching puzzle. |
| **[Shisen-Sho](shisen-sho/)** | Mahjong tile-matching on a flat board. Pairs are removed when a path with at most two turns joins them. |

### Cards

| | |
|---|---|
| **[Card Table](card-games/)** | Sixteen card games in one shared table shell — Hearts, Spades, Oh Hell, Euchre, Crazy Eights, Color Clash, President, Big Two, Gin Rummy, Cribbage, Chinese Poker, Texas Hold'em, Blackjack, Bust Seven, Property Deal, Last Fuse. Any mix of human and AI seats, or everyone on one device. |
| **[Klondike Solitaire](klondike-solitaire/)** | Classic single-player card game — build runs, fill the four foundations. |
| **[FreeCell](freecell/)** | Classic FreeCell solitaire with Microsoft-numbered, shareable deals and a solver-backed hint. |
| **[Spider Solitaire](spider-solitaire/)** | Two-deck Spider with 1, 2 or 4 suits. |

### Board games

| | |
|---|---|
| **[Reversi](reversi/)** | Reversi/Othello against a three-level AI, or two players on one device. |
| **[Connect Four](connect-four/)** | Connect Four against a three-level AI, two players on one device, or online across two devices. |
| **[Checkers](checkers/)** | English draughts with compulsory captures and multi-jumps, against a three-level AI or two players on one device. |
| **[Backgammon](backgammon/)** | Backgammon with gammons, backgammons and a running match score (no doubling cube), against a three-level AI or two players on one device. |
| **[Dots and Boxes](dots-boxes/)** | Dots and Boxes on 3x3 to 6x6 boards, against a three-level AI (Hard plays chain control and the double-cross), two players on one device, or two to four players online across devices. |
| **[Mancala](mancala/)** | Kalah-rules Mancala against a three-level AI, or two players on one device. |
| **[Ludo](ludo/)** | Ludo for 2-4 players on the classic cross board, against an AI on two levels, with everyone on one device, or online across up to four devices. |
| **[Word Grid](word-grid/)** | A two-player crossword tile game on a 15x15 board with the public-domain ENABLE word list, against an AI (Easy or Normal) or a friend. |

### Kids

| | |
|---|---|
| **[Color Fusion](color-fusion/)** | Paint-mixing toy for young kids — pour primaries, white and black into a bowl, hear the color named in Indonesian or English, fill a book of 28 colors. |
| **[Buku Mewarnai](coloring-book/)** | Coloring book — tap a region to fill it with one of 14 crayons, fifteen pictures from a fish to a ringed planet, undo, and save the page as a PNG. |
| **[Kolintang Warna](kolintang/)** | Rainbow kolintang (Minahasa wooden xylophone) — play freely, follow glowing bars through five public-domain songs, or copy a tune it plays. |
| **[Kartu Memori](memory-cards/)** | Memory game — find the pairs among colors, animals or numerals and dots, on boards from 4 to 16 cards, with every card named aloud. |
| **[Jejak Huruf dan Angka](tracing/)** | Tracing game — follow A to Z, a to z and 0 to 9 stroke by stroke in the order they are taught, with a word for every letter and a count for every number. |
| **[Lanjutkan Pola](patterns/)** | Pattern game — thread the bead that comes next onto a string, twelve levels from AB to ABAC in colors and shapes, read aloud in Indonesian or English. |
| **[Tombol Ajaib](magic-buttons/)** | Cause-and-effect toy — big buttons switch the light, door, rain, chicken, flower and cat in a garden; free play, guess the shuffled button, or find a two- or three-step chain. |
| **[Robot Menari](robot-dance/)** | Move-sequence toy — build a dance from four moves, each with its own note; copy a teacher robot, then wrap the moves in a repeat block for dances that go round again. |
| **[Resep Kue](recipe/)** | Step-order toy — cook five simple recipes by tapping the steps in order, from a dotted picture recipe or on your own, where more than one order can be right. |
| **[Antar Pulang](go-home/)** | First coding toy — arrows bring a chick home: one arrow at a time, then a program run step by step, then finding the wrong arrow; twelve levels on 3x3 and 4x4 grids. |
| **[Kereta Warna](color-train/)** | Sequence toy — copy a sample train car by car, then rebuild one from memory after it rolls into a tunnel; ten levels, with cargo and a pattern per color so it plays in grayscale. |
| **[Sortir Mainan](toy-sort/)** | Sorting toy — put each toy in the basket that fits its picture, from animals and vehicles to color AND shape, and two levels where the rule is a secret to find. |

Five games play the rules of well-known commercial games under generic
names, and reuse none of their names, card text or artwork:

| Here | Rules of |
|---|---|
| Bust Seven | Flip 7 |
| Color Clash | Uno |
| Last Fuse | Exploding Kittens |
| Property Deal | Monopoly Deal (cards renamed too: Set Grab, Block, Steal, Swap, Bonus Draw, Station) |
| Word Grid | Scrabble (own premium-square layout; public-domain word list) |

Each game folder is self-contained (its own README and CSS/JS) and can be
opened directly via its own `index.html` without the others. Mahjong
Solitaire and Klondike Solitaire are the exception worth calling out: both
are simple enough to ship as a single file, so their READMEs are a few
lines and neither has a separate test suite (see
[mahjong-solitaire/README.md](mahjong-solitaire/README.md) and
[klondike-solitaire/README.md](klondike-solitaire/README.md)).

A `shared/` folder at the repo root holds the handful of things that really
are identical across projects (the color palette + base styles in
`shared/theme.css`, one DOM-shim primitive reused by both test suites, and
`shared/js/test/net-fakes.js`, the relay stand-ins the online games' tests share)
— everything else stays local to its own game on purpose, since each game's
UI is independent by design. The exception is `shared/net/`, the online layer
(relay client, turn sync, lobby panel): it is game-agnostic on purpose so
every game that goes online shares one tested protocol implementation
(Connect Four, Ludo and Dots and Boxes use it today). `shared/favicon.svg` (a generic dice icon)
backs only the top-level hub page; each game has its own favicon (PNG or
SVG) representing that specific game, also used as its icon on the hub.

Mahjong Table, Mahjong Solitaire and Shisen-Sho all render real tile artwork from
`shared/assets/tiles/` rather than relying on the Unicode Mahjong Tile
characters' inconsistent font support across platforms. Those SVGs are
CC BY-SA 4.0 (not this repo's own MIT code license) — see
[shared/assets/tiles/CREDITS.md](shared/assets/tiles/CREDITS.md) for the
source and required attribution.

Word Grid's word list is ENABLE, which its authors placed in the public
domain (not a licensed tournament list); see
[word-grid/CREDITS.md](word-grid/CREDITS.md) for the source, its checksum,
and how to rebuild `word-grid/js/words.js`.

## Local development

No build step. Open any game's `index.html` directly in a browser, or serve
the whole thing locally:

```
npx http-server .
```

Each project's own test suite runs directly under Node, no browser required.
The `|| exit 1` matters here: a plain `for` loop's exit code is just the
*last* file's, so without it a failing test in the middle of the run would
go unnoticed.

```
for f in */js/test/*.test.js; do node "$f" || exit 1; done
```

The same loop runs in GitHub Actions (`.github/workflows/tests.yml`) on every
pull request and on pushes to `main`. A new game's tests are picked up
automatically as long as they live in `<game>/js/test/`.

## Offline play

Every page loads `shared/register-sw.js`, which registers the root `sw.js`
service worker. The worker is network first: online, you always get the
latest deploy. Each file that loads is also copied into the browser's cache,
so any page you have opened once still works with no connection. Tile faces
are the exception to "only what loaded": the first tile fetched caches the
whole `shared/assets/tiles/` set, which `shared/js/test/sw.test.js` keeps in
step with the list in `sw.js`. Word Grid's word list (`word-grid/js/words.js`,
about 1.8 MB, ~450 KB compressed) is an ordinary script, so it is cached the
first time the game is opened like any other file.
`manifest.webmanifest` (icons in `shared/icon-*.png`, rendered from
`shared/icon.svg`) lets browsers install the site as an app. Service workers
only run over http(s), so opening files straight from disk works as before,
just without the offline cache.

## Phone back button

On phones and tablets (`(hover: none) and (pointer: coarse)`), every page also
loads `shared/back-guard.js`, so the back button and back swipe stay on the
page: leaving takes the page's own links, such as "← Semua Game". A browser
can't truly disable back, so after the first tap the page keeps one extra
history entry on top; when back steps off it, `history.forward()` steps
straight back on. The page's own `popstate`/`hashchange` listeners never see
either step, and the URL and state the page set on that entry (Freecell's
`#deal`, the online games' `?room=`) stay as they were. In-page `#links` still
work. The script loads in `<head>` without `defer` so its listeners run first,
and `shared/js/test/back-guard.test.js` covers it.

Limits: before the first tap back still works, because Chrome's back button
skips history entries pushed without a user gesture; and a second back press
that lands before the first one's `forward()` can still leave the page. A
desktop browser's back button is not affected. New pages add the same
`<script>` tag next to `register-sw.js`.

## Online play

Connect Four (two devices), Ludo and Dots and Boxes (up to four, with the
host's AI in any empty seat) can be played online: one player hosts a room and shares its
five-character code or link, the others join. The pages stay static; the
devices talk through a small relay, a Cloudflare Worker with one Durable
Object per room, in [`relay/`](relay/). The relay only hands out seats and
forwards messages. The rules still run in the browser, and the host's copy of
the game is the one that counts when the devices disagree.

The browser side lives in `shared/net/`: `relay-client.js` (rooms, reconnects,
heartbeat), `turn-sync.js` (moves, resync, recovery after a reload),
`lobby.js` and `net.css` (the Online panel). Every other mode keeps working
offline and without the relay. To develop against a local relay, run
`npx wrangler dev` in `relay/` and open a page on `localhost:8080` with
`?relay=http://127.0.0.1:8787`; see [relay/README.md](relay/README.md).

## Deployment

This repo is deployed via GitHub Pages, serving directly from the root of
`main`. There is no build step for the site. `.github/workflows/tests.yml`
runs the tests; `.github/workflows/relay.yml` checks the relay on pull
requests and deploys it to Cloudflare when `relay/` changes on `main`.

## License

[MIT](LICENSE).

## History

This repo's git history starts at the commit that combined the three
projects — that's not lost history, though: none of the three existed as
their own git repos beforehand, so there was nothing to carry over.
