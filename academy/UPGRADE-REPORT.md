# Chess Academy upgrade — report (1 Jan 2027)

Site: https://fayechess.netlify.app (repo `shannies2803/fayechess`). The upgrade adds `/academy/` and links it from both existing pages. Nothing in Knight School or Touch Move was rewritten; both keep their own progress.

## 1. Audit of the existing site

| Found | Decision |
| --- | --- |
| Two single-file pages: Knight School (Faye, 521 KB) and Touch Move (Philip, 938 KB), no build step, offline-capable | Kept as they are; Academy added beside them |
| A hand-written 0x88 rules engine (`class Chess`) inline in both pages, identical | **Proven, not replaced**: it passes all six standard perft positions (start, Kiwipete, positions 3–6: castling, en passant, promotion, pins). Copied verbatim into `academy/rules.js`; `tools/academy_test.js` keeps the perft guard |
| No Stockfish, no PGN import, no game storage, no profiles shared between the pages | Added Stockfish 19 lite (WASM, client-side, 1.8 MB), PGN/Chess.com/Lichess import, per-child store `chessacademy:v1` |
| 3,201 Lichess puzzles (CC0) with ratings and themes already in Touch Move; 21 annotated opening lines with plans | Reused: re-verified every puzzle with Stockfish (3,190 kept, 11 excluded), tagged extra themes by exact rules, extracted the repertoire |
| 12 of 13 existing test suites green (g2test broken by a jsdom API change; protest has 2 layout checks that need playwright) | Unchanged; all still pass after the edits |
| Faye rarely used Knight School (Nov 2026) | Her pathway is now mission-first: 13 minutes, three short blocks, visual, no backlog |

## 2. What was built (by the implementation priorities)

1. **Reliable engine + interactive board** — proven rules engine; Stockfish worker (non-blocking, off the UI thread); touch-friendly tap-tap board with promotion picker, flip, last-move and check marks; PGN/FEN in and out; draw rules (stalemate, 50-move, repetition, insufficient material).
2. **Diagnostic assessment** — 29 items across all 13 areas (piece movement, board vision, piece values, threats, hanging pieces, check/mate, tactics by rating band, calculation, opening principles, king safety/castling, an endgame vs the engine, time management from game clocks or answer speed, a 12-move independent segment judged by the engine). Writes the baseline every later number is compared against. No hints.
3. **Faye's Blunder Shield** — the five questions, 660 engine-verified positions (q1 120, q2 120, q3 140, q4 140, q5 140), three help levels that fade automatically (full highlights → fewer hints → none); only unassisted answers count toward mastery; pieces lost for nothing are tracked per real game.
4. **Philip's game analysis** — Stockfish per move (depth 13), explanations by exact rules (piece left hanging + what took it, missed tactic/mate, allowed mate, loosened king, opening habits: early queen, same piece twice, no castling), by phase, time management from `%clk`, rushed blunders flagged. Blunders and mistakes become personal puzzles with 1/3/7/14/30-day retests, then the same idea in unfamiliar Lichess positions. Faye gets only the top 1–3, in simple language, with a "try the better move" replay.
5. **Adaptive tactical training** — 15 themes (forks, pins, skewers, discovered/double attacks, deflection, decoy, removing the defender, overloading, back rank, zwischenzug, mates, defence, no-tactic, traps). Rating window adapts to an internal estimate (never shown as a rating). After the first move Philip must play the opponent's strongest reply. Alternative winning moves are accepted (pre-computed, plus live Stockfish check). 80 "obvious capture fails" traps with refutation lines, 80 "no tactic here" positions, 80 defensive positions.
6. **Endgame academy** — 23 engine-verified positions (Faye: Q/R mates, stalemate traps, promotion, winning when ahead; Philip: opposition, key squares, square rule, Lucena, Philidor, rook endings, Q vs pawn on the 7th, converting, defending). Must be won/held against Stockfish within par; stalemate loses.
7. **Daily missions** — one "Start Today's Chess Mission" button; Faye 3+5+5 min, Philip 5+10+10; blocks pull from due retests and weak skills first; no backlog after missed days; parent-set daily minute limit with a clear session-ending message; half-length missions in the last three days before the event.
8. **Tournament simulator** — parent enters the real date, minutes, increment, rounds and rules (nothing assumed); rounds with a real clock, alternating colours, different opponent styles, recovery prompts after a loss, draw-offer feedback, hints/takebacks/engine disabled, review only after the games; eight etiquette/rule lessons.
9. **Bootcamp** — the eight-week phases are computed from the entered competition date; shown on the mission and parent pages; taper before the event.
10. **Parent dashboard** — mission completion, active minutes, baseline, weekly check, recurring mistakes, game trend, skill mastery (independent vs with-help accuracy shown separately), readiness evidence (computed only from stored results; "not enough evidence yet" until there are ≥3 analysed games, a diagnostic and a weekly check), next actions, daily limits, backup/restore (includes the two older pages' progress), one-minute weekly report. Faye is never compared with Philip.

Also: Chess Kingdom (10 levels, each with a scripted visual demo, guided practice with help, and a 5-of-6 mastery check with no help); opponents with seven styles choosing human-like moves from Stockfish's top lines with strength-dependent slack (not random moves); Faye's opening principles trainer; Philip's repertoire study + sparring with realistic deviations judged by the engine; weekly unseen assessment from a reserved pool (1 in 7 Lichess puzzles never used in training) with stall detection after two flat weeks and specific interventions; mastery engine (5 independent correct → learned → retests at 1/3/7/14/30 days → mastered; reopened when accuracy collapses); offline service worker; installable (manifest).

## 3. Test results

- `tools/academy_test.js` (node): **3,048 passed, 0 failed** — perft on 6 positions; every bank item re-verified against the rules engine (answers legal, mates really mate, hanging sets exact, traps' bait ≠ answer, no-tactic answers quiet, L1 stars = legal moves); all 3,190 Lichess lines replay; 21 repertoire lines replay; PGN parsing with clocks and variations; mastery ladder; bootcamp dates; styled opponent legality and strength behaviour; missions.
- `tools/academy_smoke.js` (real Chrome, real engine): **45 passed, 0 failed** — Stockfish worker, all screens for both children, blunder session, Kingdom level 1, tactics with reply prediction, PGN import + analysis + personal puzzles, endgame vs engine, play vs opponent and game saving, tournament settings, weekly check, diagnostic, opening spar, parent dashboard, phone viewport (all buttons ≥ 44 px, no horizontal overflow), no console errors.
- Existing suites: unchanged (12 green; `g2test` and 2 `protest` layout checks were failing before this work).
- Offline generation: 3,201 puzzles validated by Stockfish depth 12 (11 flagged), 23 endgames verified at depth 22, all generated positions labelled by exact rules and confirmed by engine where "safe"/"best" is claimed.

## 4. Remaining limitations (honest list)

- **Content volume** (after round 2): 2,640 blunder positions, ~1,500 Kingdom positions, 960 Philip special positions (traps / no-tactic / defence), 37 endgames, 3,190 Lichess lines. Enough for several months. To add more: `SCALE=3 SEED=<new> OUT=bank3.json python3 -I tools/gen/gen_bank.py` then `node tools/merge_bank.js bank3.json` (unseen positions only are added; the test suite re-verifies every item).
- **Analysis depth** is tuned for an iPad (depth 11–13, lite network): a 40-move game takes roughly a minute; it runs in a worker and the page stays usable, but the review screen waits for it.
- **Imports**: Chess.com and Lichess are fetched client-side from their public APIs (username needed; private/anonymous games cannot be fetched). Pasted PGN works for anything else.
- **Readiness** is a rule-of-thumb from evidence, not a prediction; internal estimates are explicitly not ratings.
- **Tournament simulation** cannot reproduce a real hall; draw/claim decisions are coached through feedback on the offer button and automatic repetition/50-move detection.
- **Positional explanations** are template-based (best move + what it does); tactical and material explanations are exact.
- Not built: multiplayer, cloud sync (progress stays on the device, as on the existing pages — use Backup on the parent page), video content.

## 5. Round 2 (1 Jan 2027, afternoon)

- **Tactics (Philip)**: the theme, sub-themes and puzzle rating are hidden until the puzzle is finished — in a tournament nobody says "look for a fork". The side panel shows only who is to move; the theme is revealed with the result.
- **Home**: mission streak strip (🔥 current streak · ✅ days in the last 7 · ⭐ total) for both children, once the first mission is done.
- **Game review**: while Stockfish analyses, the board replays the game move by move with a progress bar instead of a bare percentage.
- **Parent dashboard**: proper "Restore from backup" button; reminder that progress lives on the device.
- **Content**: 4× the generated positions (see Remaining limitations); `tools/gen/gen_bank.py` now takes `SCALE`, `SEED` and `OUT`; new `tools/merge_bank.js`. Offline cache bumped to `academy-v2`.
- Tests: node suite **11,288 passed, 0 failed** (now covers the streak logic and every new position); browser smoke **45 passed, 0 failed**.

## 6. Round 3 (1 Jan 2027, evening)

- **Endgame Academy**: 23 → 37 endgames, all engine-verified. Faye: queen and rook mate-in-one, ladder mate, a third stalemate trap, promote the 7th-rank pawn, two split pawns. Philip: opposition as Black, rook-pawn corner draw, connected and protected passed pawns, converting two pawns up, two-bishops mate, queen vs rook pawn with the king close, back-rank defender counting.
- Generator `tools/gen/gen_endgames.py` takes `OUT`; the wrong-bishop draw was left out because the lite engine does not score it as a draw at depth 22.
- Tests: node **11,302 passed**, browser smoke **45 passed**.

## 7. Round 4 (1 Jan 2027, night)

- **Parent dashboard → One-page summary**: a printable weekly page per child (missions per day, active minutes, weekly check, mistakes per game, recurring themes, skills mastered, what they are working on, next actions). Opens in a new tab: iPad Share → Print / Save to Files; computer Print → Save as PDF. A Share… button uses the system share sheet where available. Nothing leaves the device unless you share it.

## 8. Deploy

Netlify publishes `main` automatically. This upgrade is on branch `chess-academy` as a pull request; merging it deploys `/academy/` and the two new links.
