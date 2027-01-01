# Chess practice sites

Two chess training pages for the children. Each one is a single HTML file with
no build step and no dependencies: open it in a browser and it works, including
offline once it has loaded. Progress is kept in the browser's own storage, per
device.

| File | Who it is for | Lives at |
| --- | --- | --- |
| `index.html` | Faye — *Knight School*, ages ~7–9, complete beginner through club player | https://fayechess.netlify.app |
| `philip/index.html` | Philip — *Touch Move*, a stronger player | https://fayechess.netlify.app/philip/ |
| `academy/` | Both — *Chess Academy*: two personalised pathways (Faye's Foundation Academy, Philip's Competitive Academy), daily missions, Chess Kingdom, Blunder Shield, tactics with engine-verified puzzles, calculation lab, endgame academy vs Stockfish, game import + analysis, tournament simulator, bootcamp, parent dashboard | https://fayechess.netlify.app/academy/ |

The pages use different storage keys (`knightschool:*`, `touchmove:progress`
and `chessacademy:v1`), so sharing one domain does not mix up their progress.
The Academy reads the other two keys (read-only) for its parent dashboard.

## Chess Academy (`academy/`)

Unlike the two original pages, the Academy is a small set of files rather than
one HTML file, because it ships Stockfish:

| File | What it is |
| --- | --- |
| `index.html` | Page shell and styles (same theme as Knight School) |
| `rules.js` | The rules engine copied verbatim from the two pages, plus exact helpers (attackers, hanging pieces, mate threats, PGN) |
| `core.js` | Store/profiles, Stockfish worker client, touch board, mastery + spaced-retest engine, missions, styled opponents |
| `trainers.js` | Blunder Shield, Chess Kingdom (10 levels), tactics academy, calculation lab, endgame academy, play, opening trainers |
| `analysis.js` | PGN / Chess.com / Lichess import, engine analysis with rule-based explanations, mistakes → personal puzzles |
| `program.js` | Diagnostic, daily missions, tournament simulator + etiquette, weekly assessment, parent dashboard, app shell |
| `data/bank.js` | Generated position banks (do not edit): every item verified with python-chess + Stockfish |
| `data/openings.js` | Philip's annotated repertoire, extracted from `philip/index.html` by `tools/extract_openings.js` |
| `engine/` | Stockfish 19 lite (WASM, single-threaded, GPL — see `STOCKFISH-LICENSE.txt`) |
| `sw.js` | Offline cache; bump `VERSION` when any Academy file changes |

Regenerating the banks (needs Python 3, `pip install python-chess`, and
`npm install stockfish` in a scratch folder):

```bash
python3 tools/gen/validate_li.py   # re-verify the 3,201 Lichess puzzles
python3 tools/gen/themes.py        # tag pins, skewers, deflection, zwischenzug…
python3 tools/gen/gen_bank.py      # Faye's banks, traps, no-tactic, defence
python3 tools/gen/gen_l6.py        # mate-in-one harvest
python3 tools/gen/gen_endgames.py  # endgame set, engine-verified
node tools/pack_bank.js <scratch folder>
node tools/extract_openings.js
```

## Deploying

Netlify is connected to this repository. Every push to `main` is published
automatically — there is nothing to click. `netlify.toml` holds the settings
(no build command, publish the repository root).

## Editing

Edit the HTML file directly and push. Keep each page a single file: no external
CSS, JS, images or fonts, so the pages keep working on a school iPad with no
signal.

## Checks

`tools/` holds the test suites and audits. They are not part of the site and
are not needed to deploy it.

```bash
cd tools
npm install          # jsdom, and playwright only if you want the visual audits
node gtest.js        # and g2test, g3test, g4test, newtest, revtest,
                     # looktest, clocktest, writetest, storetest, pptest,
                     # picktest, protest
node audit_new.js    # structural
node audit_expert.js # chess content is correct
node audit_gm.js     # content is worth learning
node audit_child.js  # readable and tappable for a 7-year-old (needs playwright)
node audit_pro.js    # Philip's page
node academy_test.js # Academy: perft, every bank item re-verified, PGN, mastery engine (no browser needed)
node academy_smoke.js # Academy in a real browser with the real engine (needs playwright + Chrome)
```

Every suite should finish with `0 failed`, and every audit with no gaps.
