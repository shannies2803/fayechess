// Node tests for the Academy: rules engine perft, every bank item re-verified against the rules,
// PGN parsing, mastery/retention engine, styled opponents. Run: node academy_test.js
const path = require('path'); const fs = require('fs');
const A = f => path.join(__dirname, '..', 'academy', f);
let pass = 0, fail = 0; const ok = (c, m) => { if (c){ pass++; } else { fail++; console.log('  FAIL ' + m); } };
// --- minimal browser shim ---
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.window = global; global.document = { addEventListener(){}, querySelector(){ return null; }, querySelectorAll(){ return []; }, hidden: false, body: { contains(){ return false; } } };
global.navigator = {}; global.location = { protocol: 'file:' }; global.Worker = function(){ throw new Error('no worker in node'); };
require(A('data/bank.js')); require(A('data/openings.js')); require(A('rules.js')); require(A('core.js'));
const R = window.Rules, C = window.Core, BANK = window.BANK;

// 1. perft (published node counts)
console.log('perft');
const PERFT = [['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 3, 8902], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238], ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467], ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379], ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89890]];
function perft(g, d){ if (!d) return 1; let n = 0; for (const m of g.moves()){ g.applyMove(m); n += perft(g, d - 1); g.undoMove(); } return n; }
for (const [fen, d, exp] of PERFT){ const n = perft(new R.Chess(fen), d); ok(n === exp, 'perft ' + fen.slice(0, 20) + ' d' + d + ' = ' + n + ' expected ' + exp); }

// 2. banks
console.log('banks');
const legalUci = g => new Set(g.moves().map(R.uciOf));
const validFen = fen => { const g = new R.Chess(fen); return g.findKing('w') >= 0 && g.findKing('b') >= 0 && !g.inCheck(R.swap(g.turn)); };
for (const t of ['q1', 'q2', 'q3', 'q4', 'q5']) for (const it of BANK[t]){ ok(validFen(it.fen), t + ' fen ' + it.fen); const g = new R.Chess(it.fen);
  if (t === 'q1'){ const chk = g.inCheck(); ok((it.ans === 'check') === chk, 'q1 check label ' + it.fen); if (it.ans === 'threat') ok(R.mateThreat(g).length > 0, 'q1 mate threat real ' + it.fen); if (it.ans === 'safe') ok(!chk && R.mateThreat(g).length === 0, 'q1 safe really safe ' + it.fen); }
  if (t === 'q3'){ const h = R.hangingPieces(g, g.turn).map(x => x.sq).sort(); ok(JSON.stringify(h) === JSON.stringify(it.ans.slice().sort()), 'q3 hanging set matches rules ' + it.fen + ' ' + h + ' vs ' + it.ans); }
  if (t === 'q2'){ const h = new Set(R.hangingPieces(g, g.turn).map(x => x.sq)); ok(it.ans.every(s => h.has(s)), 'q2 answers are hanging ' + it.fen); }
  if (t === 'q4') ok(legalUci(g).has(it.move), 'q4 move legal ' + it.fen);
  if (t === 'q5'){ const L = legalUci(g); ok(it.ans.every(u => L.has(u)), 'q5 answers legal ' + it.fen); for (const u of it.ans){ const m = R.moveFromUci(g, u); ok(!!(m.captured || m.ep), 'q5 answer is a capture ' + u); } }
}
for (const it of BANK.l1){ const g = new R.Chess(it.fen); const tos = new Set(g.moves().filter(m => R.sqToAlg(m.from) === it.from).map(m => R.sqToAlg(m.to))); ok(it.stars.every(s => tos.has(s)) && it.all.every(s => tos.has(s)) && tos.size === it.all.length, 'l1 stars = legal moves ' + it.fen); ok(g.get(it.from) && R.PIECE_NAME[g.get(it.from).toLowerCase()] === it.piece, 'l1 piece name ' + it.fen); }
for (const it of BANK.l2){ const g = new R.Chess(it.fen); const m = R.moveFromUci(g, it.ans[0]); ok(m && m.captured && R.attackersOf(g, R.sqToAlg(m.to), R.swap(g.turn)).length === 0, 'l2 free capture ' + it.fen); }
for (const it of BANK.l3){ const g = new R.Chess(it.fen); const L = legalUci(g); ok(it.ans.length && it.ans.every(u => L.has(u)), 'l3 answers legal ' + it.fen); ok(R.hangingPieces(g, g.turn).length === 1 && R.hangingPieces(g, g.turn)[0].sq === it.piece, 'l3 exactly one hanging piece ' + it.fen); for (const u of it.ans){ const m = R.moveFromUci(g, u); g.applyMove(m); ok(R.hangingPieces(g, R.swap(g.turn)).length === 0, 'l3 answer rescues ' + u + ' ' + it.fen); g.undoMove(); } }
for (const it of BANK.l5){ const g = new R.Chess(it.fen); ok(g.inCheck(), 'l5 in check ' + it.fen); const L = legalUci(g); ok(it.ans.length && it.ans.every(u => L.has(u)), 'l5 answers legal ' + it.fen); }
for (const it of BANK.l6){ const g = new R.Chess(it.fen); const mates = new Set(R.matingMoves(g).map(R.uciOf)); ok(it.ans.length === mates.size && it.ans.every(u => mates.has(u)), 'l6 all mates in one listed ' + it.fen + ' ' + it.ans + ' vs ' + [...mates]); }
for (const t of ['trap', 'notactic', 'defend', 'open']) for (const it of BANK[t]){ const g = new R.Chess(it.fen); const L = legalUci(g); ok(validFen(it.fen) && it.ans.length && it.ans.every(u => L.has(u)), t + ' answers legal ' + it.fen); if (t === 'trap') ok(L.has(it.bait) && !it.ans.includes(it.bait), 'trap bait legal and not the answer ' + it.fen); if (t === 'notactic'){ for (const u of it.ans){ const m = R.moveFromUci(g, u); g.applyMove(m); const chk = g.inCheck(); g.undoMove(); ok(!m.captured && !chk, 'notactic answer is quiet ' + u); } } }
let liBad = 0, liAlt = 0, themed = 0;
for (const s of BANK.li){ const [fen, line, rating, theme, eg, alt, themes] = s.split('|'); const g = new R.Chess(fen); let good = validFen(fen); for (const san of line.split(' ')){ if (!g.move(san)){ good = false; break; } } if (!good) liBad++; if (alt){ liAlt++; ok(legalUci(new R.Chess(fen)).has(alt), 'li alt legal ' + fen); } if (themes) themed++; }
ok(liBad === 0, 'all Lichess lines replay legally (' + liBad + ' bad)'); console.log('  li puzzles', BANK.li.length, 'with alternative solutions', liAlt, 'with extra themes', themed);
for (const e of BANK.endgames){ ok(validFen(e.fen) && e.verified, 'endgame verified ' + e.id); }
ok(window.OPENINGS.length === 21 && window.OPENINGS.every(o => { const g = new R.Chess(); return o.moves.every(m => g.move(m.san)); }), 'repertoire lines replay legally');

// 3. PGN
console.log('pgn');
const games = R.parsePgn('[Event "A"]\n[White "Philip"]\n[Black "X"]\n[Result "1-0"]\n\n1. e4 {[%clk 0:10:00]} e5 {[%clk 0:09:58]} 2. Nf3 (2. Nc3 Nf6) Nc6 3. Bb5 {comment} a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 1-0\n\n[Event "B"]\n[Result "0-1"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6 0-1');
ok(games.length === 2 && games[0].moves.length === 16 && games[0].moves[0].clk === 600 && games[0].moves[1].clk === 598 && games[1].moves.length === 6, 'two games parsed, variations skipped, clocks read');
ok(games[0].moves[8].san === 'O-O' && games[0].moves[15].san === 'O-O', 'castling parsed both sides');
const pgn = R.toPgn({ Event: 'x' }, games[0].moves.map(m => m.san), '1-0'); ok(R.parsePgn(pgn)[0].moves.length === 16, 'toPgn round trip');
const h = R.hangingPieces(new R.Chess('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'), 'b'); ok(h.length === 1 && h[0].sq === 'e5' && !h[0].defended, 'hangingPieces: e5 undefended after Nf3');
ok(R.mateThreat(new R.Chess('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2')).length === 0 && R.matingMoves(new R.Chess('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2')).length === 1, 'fool\'s mate: Qh4# is the only mate');

// 4. mastery engine
console.log('mastery');
C.load(); C.setActive('faye');
for (let i = 0; i < 5; i++) C.record('mate1', true, false, { kind: 'train' });
let s = C.skill('mate1'); ok(s.stage === 1 && s.due === C.addDays(C.today(), 1), 'five independent correct -> learned, retest due tomorrow');
for (let i = 0; i < 5; i++) C.record('fork', true, true, { kind: 'train' }); ok(C.skill('fork').stage === 0, 'assisted answers do not count toward mastery');
s.due = C.today(); C.record('mate1', true, false, { kind: 'retest' }); ok(C.skill('mate1').stage === 2 && C.skill('mate1').due === C.addDays(C.today(), 3), 'passed retest -> next retest in 3 days');
s = C.skill('mate1'); s.due = C.today(); C.record('mate1', false, false, { kind: 'retest' }); ok(s.stage === 1 && s.due === C.addDays(C.today(), 1), 'failed retest -> back a stage, due tomorrow');
for (let st = s.stage; st <= 5; st++){ s.due = C.today(); C.record('mate1', true, false, { kind: 'unfamiliar' }); } ok(!!s.mastered && s.due === null, 'passes through 1/3/7/14/30 -> mastered (' + s.stage + ')');
for (let i = 0; i < 10; i++) C.record('mate1', false, false, { kind: 'train' }); ok(!s.mastered && s.stage === 0 && s.reopened >= 1, 'performance collapse reopens the skill');
ok(C.skillStatus('fork').accA === 100 && C.skillStatus('fork').acc === null, 'assisted vs independent accuracy kept apart');
// 5. bootcamp
C.root().parent.tournament = { date: C.addDays(C.today(), 20), rounds: 5, base: 900, inc: 0 }; let bc = C.bootcamp(); ok(bc.weekNo === 6 && bc.daysLeft === 20 && !bc.taper && bc.phase[2] === 'Apply', 'bootcamp week from the real date: ' + bc.weekNo);
C.root().parent.tournament.date = C.addDays(C.today(), 2); bc = C.bootcamp(); ok(bc.taper && bc.weekNo === 8, 'taper in the last three days');
C.root().parent.tournament.date = C.addDays(C.today(), 70); ok(C.bootcamp().before, 'before the bootcamp window');
// 6. styled opponent choice with fake multipv lines
const g = new R.Chess('r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3');
const lines = g.moves().slice(0, 8).map((m, i) => ({ move: R.uciOf(m), cp: 30 - i * 15, mate: null, pv: [R.uciOf(m)] }));
const L = legalUci(g); let allLegal = true; for (const st of Object.keys(C.STYLES)) for (let i = 0; i < 20; i++){ const u = C.chooseStyled(g, lines, st, C.STYLES[st].elo); if (!L.has(u)) allLegal = false; }
ok(allLegal, 'styled choice always legal'); const strong = new Set(); for (let i = 0; i < 40; i++) strong.add(C.chooseStyled(g, lines, 'tournament', 2200)); ok(strong.size <= 2, 'a strong opponent sticks to the top moves (' + strong.size + ' distinct)'); const weak = new Set(); for (let i = 0; i < 60; i++) weak.add(C.chooseStyled(g, lines, 'beginner', 600)); ok(weak.size >= 3, 'a beginner varies plausibly (' + weak.size + ' distinct)');
// 7. missions
const m = C.missionToday(); ok(!m.done, 'mission starts undone'); C.MISSION.faye.forEach(p => C.missionDone(p.id, { right: 1, n: 1 })); ok(C.missionToday().done && C.missionStreakInfo().last7 === 1, 'mission completes when all parts are done');
ok(C.missionStreakInfo().streak === 1, 'streak counts today');
{ const k = C.kid(); const key = d => { const x = new Date(); x.setDate(x.getDate() - d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  k.missions[key(1)] = { done: true, parts: {} }; k.missions[key(2)] = { done: true, parts: {} }; ok(C.missionStreakInfo().streak === 3, 'streak counts consecutive days back from today');
  delete k.missions[key(1)]; ok(C.missionStreakInfo().streak === 1 && C.missionStreakInfo().total === 2, 'a missed day breaks the streak');
  delete k.missions[C.today ? C.today() : key(0)]; delete k.missions[key(0)]; ok(C.missionStreakInfo().streak === 0, 'no mission today or yesterday means no streak');
  k.missions[key(1)] = { done: true, parts: {} }; ok(C.missionStreakInfo().streak === 2, 'yesterday\u2019s mission keeps the streak alive until today is done'); }
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
