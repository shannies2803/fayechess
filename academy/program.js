/* ============ PROGRAMME: diagnostics, missions, tournament simulator, weekly assessment, parent dashboard, app shell ============ */
(function(){
const R = window.Rules, C = window.Core, T = window.Trainers, A = window.Analysis; const { $, $$, pick, shuffle, today } = C; const esc = T.esc;
const B = () => window.BANK; const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- diagnostic assessment ---------- */
const AREAS = [['moves','Legal piece movement'],['vision','Board vision'],['values','Piece values'],['threat','Threat recognition'],['hanging','Hanging pieces'],['check','Check and checkmate'],['tactics','Tactical recognition'],['calc','Calculation'],['opening','Opening principles'],['king','King safety'],['endgame','Endgame technique'],['time','Time management'],['indep','Independent decision-making']];
const CASTLE_FENS = ['r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 0 5', 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R b KQkq - 0 5', 'rnbqk2r/ppp1bppp/4pn2/3p4/2PP4/2N2N2/PP2PPPP/R2QKB1R b KQkq - 0 5'];
function diagnostic(opt){
  opt = opt || {}; const who = C.who(); const faye = who === 'faye';
  const S = T.stage('\u{1F52C} Diagnostic', { back: opt.back, activity: 'assess' });
  const res = {}; const add = (area, ok, w) => { res[area] = res[area] || { n: 0, ok: 0 }; res[area].n += (w || 1); if (ok) res[area].ok += (w || 1); };
  const steps = [];
  const li = (themes, max, min, n) => shuffle(T.liByTheme(themes, max, min, true)).slice(0, n);
  // 1 moves
  for (const pc of shuffle(['knight', 'bishop', 'rook', 'queen', 'king', 'pawn']).slice(0, 3)) steps.push(['moves', pick(B().l1.filter(x => x.piece === pc))]);
  // 2 vision: name squares + which pieces attack a square
  steps.push(['vision', null]); steps.push(['vision2', null]);
  // 3 values
  steps.push(['values', null]);
  // 4-5 threats, hanging
  for (let i = 0; i < 3; i++) steps.push(['q2', pick(B().q2)]); for (let i = 0; i < 3; i++) steps.push(['q3', pick(B().q3)]);
  // 6 check & mate
  steps.push(['q1', pick(B().q1)]); steps.push(['q1', pick(B().q1)]); steps.push(['l6', pick(B().l6)]); steps.push(['l6', pick(B().l6)]);
  // 7 tactics by band
  const bands = faye ? [[600, 800], [800, 1000], [1000, 1200], [1200, 1400]] : [[900, 1100], [1100, 1300], [1300, 1500], [1500, 1800]];
  for (const [lo, hi] of bands){ const p = li(['Fork', 'Discovered attack', 'Back rank', 'Mate in 2', 'Capture', 'Check', 'Quiet move'], hi, lo, 1)[0]; if (p) steps.push(['tac', p]); }
  // 8 calculation
  for (const p of li(faye ? ['Mate in 2'] : ['Mate in 3', 'Quiet move', 'Discovered attack'], faye ? 1000 : 1700, faye ? 0 : 1000, 2)) steps.push([faye ? 'tac2' : 'calc', p]);
  // 9 opening, 10 king safety
  for (const o of shuffle(B().open).slice(0, 3)) steps.push(['open', o]);
  for (const f of shuffle(CASTLE_FENS).slice(0, 2)) steps.push(['castle', f]);
  // 11 endgame vs engine, 13 independent segment
  steps.push(['eg', B().endgames.find(e => e.id === (faye ? 'kq1' : 'kp3'))]);
  steps.push(['indep', null]);
  let i = 0; const t0 = Date.now(); let itemStart = Date.now(); const times = [];
  const next = () => {
    if (i >= steps.length) return finish();
    const [kind, it] = steps[i++]; T.prog(i + ' / ' + steps.length); itemStart = Date.now();
    const done = (area, ok, w) => { times.push({ area, ok, s: (Date.now() - itemStart) / 1000 }); add(area, ok, w); next(); };
    T.side('<div class="meta tiny">No hints in the diagnostic. It is fine not to know \u2014 that is what we are finding out.</div>');
    if (kind === 'moves'){ T.movePuzzle({ fen: it.fen, accept: it.all.map(s => it.from + s), prompt: 'Move the <b>' + it.piece + '</b> to any square it can really reach.', assist: null, showAnswer: false, onDone: ok => done('moves', ok) }); S.board.addMark(it.from, 'pick'); }
    else if (kind === 'vision'){ const g = new R.Chess(); S.board.opt.frozen = true; S.board.load('8/8/8/8/8/8/8/8 w - - 0 1'); S.board.setFlip(false); const targets = shuffle(['e4','c6','g2','b7','f5','d3','h8','a2']).slice(0, 4); let k = 0, ok = 0; const ask = () => { if (k >= 4){ done('vision', ok >= 3, 2); return; } T.say('Tap the square <b>' + targets[k] + '</b>.'); }; S.board.opt.onTap = alg => { if (k >= 4) return true; if (alg === targets[k]) ok++; k++; ask(); return true; }; ask(); T.ctl([]); }
    else if (kind === 'vision2'){ const fen = 'r1bqk2r/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6'; S.board.opt.frozen = true; S.board.load(fen); S.board.setFlip(false); const g = new R.Chess(fen); const ans = new Set(R.attackersOf(g, 'd5', 'w')); const chosen = new Set(); S.board.addMark('d5', 'target'); T.say('Tap <b>every white piece that attacks d5</b>, then Done.'); S.board.opt.onTap = alg => { if (chosen.has(alg)){ chosen.delete(alg); delete S.board.marks[alg]; } else { chosen.add(alg); S.board.marks[alg] = 'pick2'; } S.board.render(); return true; }; T.ctl([{ html: 'Done \u2713', cls: 'go', on: () => { const ok = chosen.size === ans.size && [...ans].every(x => chosen.has(x)); S.board.opt.onTap = null; done('vision', ok, 2); } }]); }
    else if (kind === 'values'){ S.board.opt.frozen = true; S.board.load('8/8/8/8/8/8/8/8 w - - 0 1'); const qs = [['Which is worth more?', ['\u265C Rook', '\u265E Knight'], 0], ['Which is worth more?', ['\u265D Bishop', '\u265F Pawn'], 0], ['A rook for a bishop and a knight: who did better?', ['Two pieces (6)', 'The rook (5)'], 0], ['Which is worth more?', ['\u265B Queen', '\u265C Rook + \u265F pawn'], 0]]; let k = 0, ok = 0; const ask = () => { if (k >= qs.length){ done('values', ok >= 3, 2); return; } const q = qs[k]; const opts = shuffle(q[1].map((t, idx) => [t, idx])); T.say('<b>' + q[0] + '</b>'); T.ctl(opts.map(([t, idx]) => ({ html: t, on: () => { if (idx === q[2]) ok++; k++; ask(); } }))); }; ask(); }
    else if (kind === 'q1' || kind === 'q2' || kind === 'q3'){ T.blunderQuestion(kind, it, { assist: 'none', kind: 'assess' }, ok => done({ q1: 'check', q2: 'threat', q3: 'hanging' }[kind], ok)); }
    else if (kind === 'l6'){ T.movePuzzle({ fen: it.fen, accept: it.ans, prompt: '<b>Checkmate in one.</b>', showAnswer: false, kind: 'assess', onDone: ok => done('check', ok) }); }
    else if (kind === 'tac' || kind === 'tac2'){ const line = T.liLineUci(it); T.movePuzzle({ fen: it.fen, line, accept: [line[0]].concat(it.alt ? [it.alt] : []), prompt: 'Find the best move.' + (kind === 'tac2' ? ' (Mate in two.)' : ''), showAnswer: false, kind: 'assess', onDone: ok => { done(kind === 'tac2' ? 'calc' : 'tactics', ok, kind === 'tac' ? 1 : 1); if (ok) T.updateRating(it.rating, true); else T.updateRating(it.rating, false); } }); }
    else if (kind === 'calc'){ // enter the first two of our moves without moving pieces
      const line = T.liLineUci(it); S.board.opt.frozen = true; S.board.load(it.fen); S.board.setFlip(new R.Chess(it.fen).turn === 'b'); let from = null, idx = 0; const sim = new R.Chess(it.fen); let okAll = true;
      T.say('<b>Calculate without moving the pieces.</b> Enter your move, the opponent\u2019s best reply, then your next move (tap from, then to).');
      S.board.opt.onTap = alg => { if (idx >= 3) return true; if (!from){ from = alg; S.board.addMark(alg, 'pick'); return true; } const uci = from + alg; from = null; S.board.marks = {}; S.board.render(); const m = R.moveFromUci(sim, uci); if (!m || uci.slice(0, 4) !== line[idx].slice(0, 4)){ okAll = false; idx = 3; S.board.opt.onTap = null; done('calc', false, 2); return true; } sim.applyMove(m); idx++; if (idx >= 3 || idx >= line.length){ S.board.opt.onTap = null; done('calc', true, 2); } else T.say(idx % 2 ? 'Now the opponent\u2019s best reply.' : 'And your next move.'); return true; }; T.ctl([]); }
    else if (kind === 'open'){ T.movePuzzle({ fen: it.fen, accept: it.ans, prompt: 'Play a good <b>opening</b> move.', showAnswer: false, kind: 'assess', onDone: ok => done('opening', ok) }); }
    else if (kind === 'castle'){ T.movePuzzle({ fen: it, accept: (u, g) => { const m = R.moveFromUci(g, u); return !!(m && m.castle); }, prompt: 'Your pieces are out. What is the <b>safest</b> move now?', showAnswer: false, kind: 'assess', onDone: ok => done('king', ok) }); }
    else if (kind === 'eg'){ egOnce(it, ok => done('endgame', ok, 3)); }
    else if (kind === 'indep'){ indepSegment(ok => done('indep', ok, 3)); }
  };
  function egOnce(e, cb){ const g0 = new R.Chess(e.fen); S.board.opt.frozen = false; S.board.opt.dots = false; S.board.setFlip(g0.turn === 'b'); S.board.load(e.fen); let moves = 0, over = false; T.say('<b>' + esc(e.name) + '.</b> ' + ({ mate: 'Checkmate the king', win: 'Win' }[e.goal] || 'Play') + ' within ' + (e.par * 2) + ' moves. No hints.'); S.board.opt.onMove = async () => { moves++; const g = S.board.g; if (g.isCheckmate()){ over = true; return cb(true); } if (g.isStalemate() || g.insufficientMaterial() || moves > e.par * 2){ over = true; return cb(false); } S.board.opt.frozen = true; let reply; try { reply = (await C.SF.analyse(g.fen(), { depth: 12 })).best; } catch(err){ reply = R.uciOf(pick(g.moves())); } if (over) return; S.board.playUci(reply); S.board.opt.frozen = false; if (g.isCheckmate()){ over = true; return cb(false); } if (e.goal === 'win' && moves >= e.par && R.material(g, g0.turn) >= 8){ over = true; return cb(true); } }; T.ctl([{ html: 'Give up', on: () => { if (!over){ over = true; cb(false); } } }]); }
  function indepSegment(cb){ // 12 of the child's moves from a sensible middlegame position; blunders counted by quick engine check
    const fen = pick(['r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7', 'rnbqkb1r/pp3ppp/4pn2/2pp4/3P4/2P1PN2/PP3PPP/RNBQKB1R w KQkq - 0 5', 'r1bqkbnr/pp1ppppp/2n5/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3']);
    const g0 = new R.Chess(fen); const me = g0.turn; S.board.opt.frozen = false; S.board.opt.dots = false; S.board.setFlip(me === 'b'); S.board.load(fen); let n = 0, bl = 0, over = false;
    T.say('<b>Play 12 moves on your own</b> from here, like a real game. No hints, no help.');
    S.board.opt.onMove = async m => { n++; S.board.opt.frozen = true; const before = new R.Chess(S.board.g.fen()); before.undoMove(); try { const r1 = await C.SF.analyse(before.fen(), { depth: 10 }); const r2 = await C.SF.analyse(S.board.g.fen(), { depth: 10 }); const drop = Math.max(0, Math.min(1200, r1.lines[0].cp) - Math.min(1200, -r2.lines[0].cp)); if (drop >= 150) bl++; } catch(e){} if (over) return; const g = S.board.g; if (g.isGameOver()){ over = true; return cb(bl <= 1); } if (n >= 12){ over = true; return cb(bl <= 1); } const reply = await C.opponentMove(g, 'tournament', C.who() === 'faye' ? 800 : 1200); if (over) return; if (reply) S.board.playUci(reply); S.board.opt.frozen = false; if (g.isGameOver()){ over = true; return cb(bl <= 1); } T.prog('Move ' + (n + 1) + ' / 12'); }; T.ctl([]); }
  function finish(){
    const k = C.kid(); const scores = {}; for (const [id] of AREAS){ const r = res[id]; scores[id] = r ? { score: Math.round(100 * r.ok / r.n), n: r.n } : { score: null, n: 0 }; }
    // time management: rushed wrong answers (under 4s) vs considered; plus clock data from games if any
    const rushed = times.filter(t => t.s < 4 && !t.ok).length; const wrongs = times.filter(t => !t.ok).length;
    const clocked = k.games.filter(g => g.analysed && g.analysed.tm); scores.time = clocked.length ? { score: Math.round(100 * (1 - clocked.reduce((a, g) => a + g.analysed.tm.rushedBlunders, 0) / Math.max(1, clocked.reduce((a, g) => a + g.analysed.blunders + g.analysed.mistakes, 0))) ), n: clocked.length, note: 'from ' + clocked.length + ' game(s) with clocks' } : { score: wrongs ? Math.round(100 * (1 - rushed / wrongs)) : null, n: wrongs, note: wrongs ? 'from how fast wrong answers were given' : 'no evidence yet' };
    const baseline = { date: today(), scores, minutes: Math.round((Date.now() - t0) / 60000), rating: T.internalRating() };
    k.baseline = baseline; k.assessHistory = (k.assessHistory || []).concat([baseline]); C.save();
    T.say('<b>Diagnostic complete</b> (' + baseline.minutes + ' min). This is the baseline everything is measured against.', 'win'); T.confetti();
    T.side('<div class="meta">' + AREAS.map(([id, n]) => '<div class="barrow"><span>' + n + '</span><i><b style="width:' + (scores[id].score || 0) + '%"></b></i><span>' + (scores[id].score === null ? '\u2014' : scores[id].score + '%') + '</span></div>').join('') + '</div>');
    T.ctl([{ html: 'Done', cls: 'go', on: opt.back || window.App.home }]);
  }
  next();
}

/* ---------- daily missions ---------- */
function missionScreen(opt){
  opt = opt || {}; const who = C.who(); const parts = C.MISSION[who]; const m = C.missionToday(); const el = $('#stage'); const bc = C.bootcamp();
  if (C.overLimit() && !m.done){ el.innerHTML = '<div class="stagehead"><button class="back" id="mBack">\u2190</button><h2>Time\u2019s up for today</h2></div><p class="lead">You\u2019ve done your chess time for today (' + C.minutesToday() + ' min). Rest your brain \u2014 the board will be here tomorrow. \u{1F31F}</p>'; $('#mBack').onclick = window.App.home; return; }
  el.innerHTML = '<div class="stagehead"><button class="back" id="mBack">\u2190</button><h2>\u{1F680} Today\u2019s Chess Mission</h2></div>' + (bc && !bc.after ? '<p class="lead">' + (bc.taper ? '\u{1F33F} Competition in ' + bc.daysLeft + ' day' + (bc.daysLeft === 1 ? '' : 's') + ': light practice only, then rest.' : bc.before ? 'Bootcamp starts ' + esc(bc.start) + '. Until then: play and enjoy.' : 'Bootcamp week ' + bc.weekNo + ' \u00B7 ' + (bc.phase ? bc.phase[2] : '') + ' \u00B7 ' + bc.daysLeft + ' days to go') + '</p>' : '') + '<div class="row col" id="mParts"></div>' + (m.done ? '<p class="lead win">\u2705 Mission complete for today. Anything more is just for fun.</p>' : '');
  $('#mBack').onclick = window.App.home;
  const P = $('#mParts'); const firstOpen = parts.find(p => !m.parts[p.id]);
  for (const p of parts){ const done = !!m.parts[p.id]; const b = document.createElement('button'); b.className = 'pill big ' + (done ? 'done' : p === firstOpen ? 'go' : ''); b.innerHTML = (done ? '\u2705 ' : '\u23F1 ') + '<b>' + p.name + '</b><small>' + (bc && bc.taper ? Math.max(2, Math.round(p.mins / 2)) : p.mins) + ' min' + (done ? ' \u00B7 done' : '') + '</small>'; b.onclick = () => runPart(p, { back: () => missionScreen(opt) }); P.appendChild(b); }
}
function runPart(p, opt){
  const bc = C.bootcamp(); const mins = bc && bc.taper ? Math.max(2, Math.round(p.mins / 2)) : p.mins; const who = C.who(); const t0 = Date.now();
  const finish = (right, n) => { const all = C.missionDone(p.id, { right, n, secs: Math.round((Date.now() - t0) / 1000) }); const el = $('#stage'); el.innerHTML = '<div class="stagehead"><h2>' + (all ? '\u{1F389} Mission complete!' : '\u2705 ' + p.name + ' done') + '</h2></div><p class="lead">' + (all ? 'That is today\u2019s essential chess. Well done \u2014 you can stop here with a clear head.' : 'Nice. ' + Math.round((Date.now() - t0) / 60000) + ' min of real work.') + '</p><div class="row col"><button class="pill big go" id="mNext">' + (all ? 'Back to home' : 'Next part \u25B8') + '</button></div>'; if (all) T.confetti(); $('#mNext').onclick = () => all ? window.App.home() : missionScreen(opt); };
  const nFor = perMin => Math.max(3, Math.round(mins * perMin));
  const weak = C.weakSkills(2).map(x => x.id); const due = C.dueRetests();
  if (p.run === 'kingdomWarmup') return T.kingdomWarmup((r, n) => finish(r, n));
  if (p.run === 'blunderMission'){ const types = due.length ? due.map(d => ({ 'king.safe': 'q1', 'threat.last': 'q2', 'threat.hanging': 'q3', 'safe.square': 'q4', 'safe.capture': 'q5' })[d]).filter(Boolean) : null; return T.blunderSession({ n: nFor(1.4), types: types && types.length ? types : undefined, kind: due.length ? 'retest' : 'train', title: '\u{1F6E1} Blunder Shield', back: opt.back, onDone: finish }); }
  if (p.run === 'kingdomMission'){ const lvl = Math.min(10, (C.kid().kingdom.level = Math.max(1, (Object.keys(C.kid().kingdom.progress).filter(n => T.kingdomState(+n).passed).map(Number).sort((a, b) => b - a)[0] || 0) + 1))); const st = T.kingdomState(lvl); if (!st.demo && lvl > 1) { T.kingdomLevel(lvl); return; } const mode = st.guided >= 4 ? 'mastery' : 'guided'; const back = () => finish(1, 1); T.kingdomPlay(lvl, mode); const b = $('#stBack'); if (b) b.onclick = () => { C.SF.stopAll(); C.stopActivity(); finish(1, 1); }; return; }
  if (p.run === 'tacticsMission'){ const skills = (due.filter(d => d.startsWith('tac.')).length ? due.filter(d => d.startsWith('tac.')) : weak.filter(w => w.startsWith('tac.'))); const chosen = skills.length ? skills : shuffle(T.THEMES_UI.map(t => t[0])).slice(0, 3); return T.tacticsSession({ n: nFor(1.2), skills: chosen, kind: due.length ? 'retest' : 'train', title: '\u26A1 Tactical retrieval', back: opt.back, onDone: finish }); }
  if (p.run === 'calcMission'){ const day = new Date().getDay(); if (day % 3 === 1) return T.openingSpar(window.OPENINGS.find(o => o.id === (C.kid().prefs.rep || {}).white) || window.OPENINGS[0], { back: opt.back, onDone: finish }); if (day % 3 === 2 && B().endgames.some(e => e.who === 'philip')) { T.endgameMenu({ back: () => finish(1, 1), onWin: () => {} }); return; } return T.calcLab({ n: nFor(0.5), blind: (C.kid().calc.depth || 2) >= 3 && Math.random() < 0.3, back: opt.back, onDone: finish }); }
  if (p.run === 'analysisMission'){ const k = C.kid(); if (A.duePersonal().length) return A.personalSession({ n: nFor(0.6), back: opt.back, onDone: finish }); const un = k.games.find(g => !g.analysed); if (un){ A.analyseGame(un, { back: () => finish(1, 1) }); return; } T.endgameMenu({ back: () => finish(1, 1) }); return; }
}

/* ---------- tournament simulator ---------- */
const ETIQUETTE = ['Shake hands before and after the game. Say "good game" whatever the result.', 'Touch-move: if you touch a piece you must move it. Adjust pieces only on your own turn by saying "j\u2019adoube" (adjust) first.', 'Press the clock with the same hand you moved with. Never let your flag fall without noticing.', 'Write every move on the scoresheet (where the rules require it). Writing is also a built-in pause to check for blunders.', 'If you think your opponent made an illegal move, stop the clock and call the arbiter. Do not argue.', 'A draw offer is made after you move and before you press the clock. Offer only when the position is really level \u2014 never when you are winning.', 'Lost a game? Breathe, walk, drink water, and let it go. The next round starts at zero.', 'No talking, no phones, no help from anyone during the game. Your decisions are yours.'];
function tournamentHome(opt){
  opt = opt || {}; const t = C.root().parent.tournament; const el = $('#stage'); const k = C.kid();
  el.innerHTML = '<div class="stagehead"><button class="back" id="tBack">\u2190</button><h2>\u{1F3C6} Tournament Simulator</h2></div>' + (t && t.date ? '<p class="lead">Real event: <b>' + esc(t.date) + '</b> \u00B7 ' + (t.base ? Math.round(t.base / 60) + ' min + ' + (t.inc || 0) + ' s' : 'time control not set') + ' \u00B7 ' + (t.rounds || '?') + ' rounds' + (t.notes ? ' \u00B7 ' + esc(t.notes) : '') + '</p>' : '<p class="lead">A parent has not entered the official event details yet (date, time control, rounds, rules). The simulator uses placeholders until then \u2014 ask a grown-up to fill them in on the Parent page.</p>') +
    '<div class="row col"><button class="pill big go" id="tStart">\u25B6 <b>Play a simulated tournament</b><small>' + (t && t.rounds ? t.rounds : 3) + ' rounds \u00B7 real clock \u00B7 no hints, no takebacks</small></button><button class="pill big" id="tRules">\u{1F4D6} <b>Tournament rules & etiquette</b><small>Eight things every player must know</small></button><button class="pill big" id="tOne">\u23F1 <b>One clock game</b><small>Practise the time control</small></button></div><div id="tHist"></div>';
  $('#tBack').onclick = opt.back || window.App.home;
  $('#tRules').onclick = () => { el.innerHTML = '<div class="stagehead"><button class="back" id="tBack2">\u2190</button><h2>Rules & etiquette</h2></div><ol class="lessons">' + ETIQUETTE.map(x => '<li>' + esc(x) + '</li>').join('') + '</ol>' + (t && t.rules ? '<div class="card"><b>This event\u2019s rules (entered by parent)</b><p>' + esc(t.rules) + '</p></div>' : ''); $('#tBack2').onclick = () => tournamentHome(opt); C.record('tourn', true, false, { kind: 'train', key: 'etiquette' }); };
  $('#tStart').onclick = () => runTournament(opt);
  $('#tOne').onclick = () => T.playGame({ style: 'tournament', clock: { base: (t && t.base) || 600, inc: (t && t.inc) || 0 }, title: 'Clock game', event: 'Clock practice', back: () => tournamentHome(opt), checklist: C.who() === 'faye' });
  const H = $('#tHist'); for (const s of k.tourn.slice(-5).reverse()){ const d = document.createElement('div'); d.className = 'card'; d.innerHTML = '<b>' + esc(s.date) + '</b> \u00B7 ' + s.rounds.map(r => r.result === 'win' ? '1' : r.result === 'draw' ? '\u00BD' : '0').join(' ') + ' = <b>' + s.score + ' / ' + s.rounds.length + '</b>' + (s.rounds.some(r => r.timeLeft != null && r.timeLeft < 20) ? ' \u00B7 \u23F1 time trouble' : ''); H.appendChild(d); }
}
function runTournament(opt){
  const t = C.root().parent.tournament || {}; const rounds = t.rounds || 3; const clock = { base: t.base || 600, inc: t.inc || 0 }; const k = C.kid();
  const sim = { date: today(), rounds: [], score: 0, tc: clock }; const styles = shuffle(['tournament', 'aggressive', 'defensive', 'tactical', 'positional', 'endgame']);
  let color = pick(['w', 'b']);
  const el = $('#stage');
  const between = (n, msg) => { el.innerHTML = '<div class="stagehead"><h2>Round ' + n + ' of ' + rounds + '</h2></div><p class="lead">' + msg + '</p><div class="row col"><button class="pill big go" id="tGo">Start round ' + n + ' as ' + (color === 'w' ? 'White' : 'Black') + '</button><button class="pill" id="tQuit">Stop the tournament</button></div>'; $('#tGo').onclick = () => play(n); $('#tQuit').onclick = () => finishT(); };
  const play = n => T.playGame({ style: n === rounds ? 'tournament' : styles[n % styles.length], elo: k.opp.elo, color, clock, title: 'Round ' + n, event: 'Simulated tournament R' + n, source: 'tournament', adapt: false, back: () => finishT(), onEnd: (res, game) => { sim.rounds.push({ n, color, result: res, opp: game && game.opp, timeLeft: null }); if (res === 'win') sim.score += 1; else if (res === 'draw') sim.score += 0.5; C.record('tourn', res !== 'loss', false, { kind: 'game' }); color = color === 'w' ? 'b' : 'w'; if (n >= rounds) setTimeout(() => finishT(), 50); else setTimeout(() => between(n + 1, res === 'loss' ? '\u{1F4A7} <b>Lost that one.</b> Drink some water, breathe out slowly, and remember: the next game starts at zero. The review can wait until the end.' : res === 'win' ? '\u{1F31F} <b>Won!</b> Stay humble and reset \u2014 the next opponent has not seen that game.' : '<b>A draw.</b> Reset and go again.'), 50); } });
  const finishT = () => { if (sim.rounds.length){ k.tourn.push(sim); C.save(); } el.innerHTML = '<div class="stagehead"><h2>Tournament over</h2></div><p class="lead">Score: <b>' + sim.score + ' / ' + sim.rounds.length + '</b>' + (sim.rounds.length < rounds ? ' (stopped early)' : '') + '.</p><p>Now is the time to review. Every game is in <b>My Games</b> with the engine\u2019s notes.</p><div class="row col"><button class="pill big go" id="tRev">\u{1F50D} Review the games</button><button class="pill" id="tHome">Home</button></div>'; $('#tRev').onclick = () => A.gamesScreen({ back: () => tournamentHome(opt) }); $('#tHome').onclick = window.App.home; };
  el.innerHTML = '<div class="stagehead"><h2>Before the first round</h2></div><ol class="lessons">' + shuffle(ETIQUETTE).slice(0, 3).map(x => '<li>' + esc(x) + '</li>').join('') + '</ol><p class="lead">During the games: <b>no hints, no takebacks, no engine, no suggestions.</b> Just you.</p><div class="row col"><button class="pill big go" id="tGo">I\u2019m ready</button></div>';
  $('#tGo').onclick = () => between(1, 'Shake hands (imaginary), set the clock, and play your best.');
}

/* ---------- weekly independent assessment ---------- */
function weekKey(d){ const x = new Date(d || today()); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return x.toISOString().slice(0, 10); }
function weeklyDue(){ const k = C.kid(); return !k.weekly.some(w => w.week === weekKey()); }
function weeklyAssessment(opt){
  opt = opt || {}; const who = C.who(); const faye = who === 'faye'; const S = T.stage('\u{1F4DD} Weekly check', { back: opt.back, activity: 'assess' });
  const r = T.internalRating(); const items = [];
  const li = (themes, max, min, n) => shuffle(T.liByTheme(themes, max, min, true).filter(p => !C.kid().seen[p.key])).slice(0, n);
  if (faye){ items.push(...['q1', 'q2', 'q3', 'q4', 'q5'].map(t => [t, pick(C.unseen(B()[t], x => t + ':' + x.fen))])); items.push(...li(['Mate in 1'], 1000, 0, 2).map(p => ['li', p, 'mate1'])); items.push(...li(['Fork', 'fork'], 1050, 0, 2).map(p => ['li', p, 'fork'])); items.push(['l5', pick(C.unseen(B().l5, x => 'l5:' + x.fen))]); }
  else { for (const [sk, , tags] of shuffle(T.THEMES_UI).slice(0, 6)){ const p = (tags[0] === 'defend' || tags[0] === 'notactic' || tags[0] === 'trap') ? Object.assign({ kind: tags[0] }, pick(B()[tags[0]])) : li(tags, r + 200, r - 200, 1).map(x => Object.assign({ kind: 'li' }, x))[0]; if (p) items.push(['pz', p, sk]); } items.push(...li(['Mate in 3', 'Quiet move'], r + 300, r - 100, 2).map(p => ['pz', Object.assign({ kind: 'li' }, p), 'calc.3'])); items.push(['defend', Object.assign({ kind: 'defend' }, pick(B().defend)), 'tac.defence']); }
  let i = 0; const results = {}; const push = (sk, ok) => { results[sk] = results[sk] || { n: 0, ok: 0 }; results[sk].n++; if (ok) results[sk].ok++; };
  T.side('<div class="meta tiny">Unseen positions, no hints, no help. This is how we know what is really learned.</div>');
  const next = () => {
    if (i >= items.length) return finish();
    const it = items[i++]; T.prog(i + ' / ' + items.length);
    if (it[0].startsWith('q')) return T.blunderQuestion(it[0], it[1], { assist: 'none', kind: 'assess' }, ok => { push({ q1: 'king.safe', q2: 'threat.last', q3: 'threat.hanging', q4: 'safe.square', q5: 'safe.capture' }[it[0]], ok); next(); });
    if (it[0] === 'l5') return T.movePuzzle({ fen: it[1].fen, accept: it[1].ans, prompt: 'Check! Get out safely.', kind: 'assess', skill: 'check.escape', key: 'l5:' + it[1].fen, showAnswer: false, onDone: ok => { push('check.escape', ok); next(); } });
    if (it[0] === 'li'){ const line = T.liLineUci(it[1]); return T.movePuzzle({ fen: it[1].fen, line, accept: [line[0]], prompt: 'Find the best move.', kind: 'assess', skill: it[2], key: it[1].key, showAnswer: false, onDone: ok => { push(it[2], ok); next(); } }); }
    if (it[0] === 'pz' || it[0] === 'defend'){ const p = it[1]; if (p.kind === 'li'){ const line = T.liLineUci(p); return T.movePuzzle({ fen: p.fen, line, accept: [line[0]].concat(p.alt ? [p.alt] : []), altCheck: u => T.altCheckEngine(p.fen, u), prompt: 'Find the best move.', kind: 'assess', skill: it[2], key: p.key, showAnswer: false, onDone: ok => { push(it[2], ok); T.updateRating(p.rating, ok); next(); } }); }
      return T.movePuzzle({ fen: p.fen, accept: p.ans, altCheck: u => T.altCheckEngine(p.fen, u), prompt: p.kind === 'defend' ? 'Your opponent threatens something. Hold the position.' : p.kind === 'trap' ? 'Find the best move (careful).' : 'Tactic or not? Play the best move.', kind: 'assess', skill: it[2], key: p.kind + ':' + p.fen, showAnswer: false, onDone: ok => { push(it[2], ok); next(); } }); }
  };
  function finish(){
    const k = C.kid(); const n = Object.values(results).reduce((a, b) => a + b.n, 0), ok = Object.values(results).reduce((a, b) => a + b.ok, 0); const score = Math.round(100 * ok / Math.max(1, n));
    const prev = k.weekly[k.weekly.length - 1]; const prev2 = k.weekly[k.weekly.length - 2];
    const games7 = k.games.filter(g => g.analysed && C.daysBetween(g.date, today()) < 7); const unnecessary = games7.length ? +(games7.reduce((a, g) => a + g.analysed.unnecessary, 0) / games7.length).toFixed(1) : null; const blunders = games7.length ? +(games7.reduce((a, g) => a + g.analysed.blunders, 0) / games7.length).toFixed(1) : null;
    const weak = Object.entries(results).filter(([, v]) => v.ok / v.n < 0.5).map(([sk]) => sk);
    const stalled = prev && prev2 && score <= prev.score && prev.score <= prev2.score;
    const rec = weak.length ? weak.map(sk => C.SKILL_NAME[sk] || sk) : [];
    const interventions = stalled ? [faye ? 'Two weeks without progress. Go back to Chess Kingdom level ' + Math.max(1, (Object.keys(k.kingdom.progress).filter(x => T.kingdomState(+x).passed).length)) + ' with help on, and keep sessions to 10 minutes.' : 'Two weeks without progress. Drop puzzle difficulty by 200 points for a week, do the calculation lab at depth 2, and review every game the same day.', 'Weakest areas this week: ' + (rec.join(', ') || 'none clear') + '. The next week\u2019s missions double those.', 'Check sleep, time of day and session length \u2014 tired practice teaches nothing.'] : [];
    const w = { week: weekKey(), date: today(), score, n, results, rating: T.internalRating(), unnecessary, blunders, games: games7.length, weak, stalled, interventions, missions: C.missionStreakInfo().last7, minutes: k.sessions.filter(s => C.daysBetween(s.date, today()) < 7).reduce((a, s) => a + s.seconds, 0) / 60 | 0 };
    k.weekly.push(w); k.focus = weak; C.save();
    T.say('<b>Weekly check: ' + score + '%</b> (' + ok + ' / ' + n + ').' + (prev ? ' Last week ' + prev.score + '%.' : '') + (weak.length ? ' Next week focuses on: ' + esc(rec.join(', ')) + '.' : ' No weak spots found at this level.'), score >= 70 ? 'win' : '');
    if (stalled) T.note('<div class="card warn"><b>Progress has stalled for two weeks.</b><ul>' + interventions.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></div>');
    T.ctl([{ html: 'Done', cls: 'go', on: opt.back || window.App.home }]);
  }
  next();
}

/* ---------- readiness (evidence only) ---------- */
function readiness(who){
  const k = C.root().kids[who]; const games = k.games.filter(g => g.analysed); const last5 = games.slice(0, 5);
  const ev = [];
  const mastered = C.SKILLS[who].filter(([id]) => k.skills[id] && k.skills[id].mastered).length; const total = C.SKILLS[who].length;
  ev.push({ k: 'Skills mastered', v: mastered + ' / ' + total, ok: mastered / total >= 0.4 });
  if (who === 'faye'){ const u = last5.length ? +(last5.reduce((a, g) => a + g.analysed.unnecessary, 0) / last5.length).toFixed(1) : null; ev.push({ k: 'Pieces lost for nothing per game (last 5)', v: u === null ? 'no analysed games yet' : u, ok: u !== null && u <= 1 }); const kg = Object.keys(k.kingdom.progress).filter(n => T.kingdomState(+n).passed).length; ev.push({ k: 'Chess Kingdom levels passed', v: kg + ' / 10', ok: kg >= 7 }); }
  else { const b = last5.length ? +(last5.reduce((a, g) => a + g.analysed.blunders, 0) / last5.length).toFixed(1) : null; ev.push({ k: 'Blunders per game (last 5)', v: b === null ? 'no analysed games yet' : b, ok: b !== null && b <= 1 }); ev.push({ k: 'Internal puzzle estimate', v: (k.rating.internal || '\u2014') + ' (training estimate, not a rating)', ok: (k.rating.internal || 0) >= 1200 }); const eg = Object.keys(k.skills).filter(x => x.startsWith('eg:') && k.skills[x].attempts.some(a => a.ok)).length; ev.push({ k: 'Endgames demonstrated', v: eg, ok: eg >= 6 }); }
  ev.push({ k: 'Full games played', v: k.games.length, ok: k.games.length >= 5 }); ev.push({ k: 'Simulated tournaments', v: k.tourn.length, ok: k.tourn.length >= 2 });
  const w = k.weekly.slice(-3); ev.push({ k: 'Weekly checks (last 3)', v: w.length ? w.map(x => x.score + '%').join(' \u2192 ') : 'none yet', ok: w.length >= 2 && w[w.length - 1].score >= 65 });
  const okN = ev.filter(e => e.ok).length; const enough = games.length >= 3 && k.weekly.length >= 1 && k.baseline;
  return { ev, label: !enough ? 'Not enough evidence yet' : okN >= ev.length - 1 ? 'On track' : okN >= Math.ceil(ev.length / 2) ? 'Getting there' : 'Needs work', enough };
}

/* ---------- parent dashboard ---------- */
function parentGate(cb){ const a = 3 + Math.floor(Math.random() * 6), b = 4 + Math.floor(Math.random() * 7); const ans = prompt('Grown-ups only: what is ' + a + ' \u00D7 ' + b + '?'); if (ans !== null && +ans === a * b) cb(); }

// One-page printable weekly summary (opens in a new tab; on iPad use Share -> Print / Save to Files, on a computer Print -> Save as PDF).
function weeklyReportHtml(){
  const root = C.root(); const bc = C.bootcamp(); const t = root.parent.tournament || {};
  const bar = (v, max, cls) => '<i class="' + cls + '" style="width:' + Math.max(2, Math.round(100 * Math.min(v, max) / (max || 1))) + '%"></i>';
  let kids = '';
  for (const who of ['faye', 'philip']){
    const k = root.kids[who]; const rd = readiness(who); const w = k.weekly[k.weekly.length - 1];
    const days7 = [...Array(7)].map((_, i) => C.addDays(today(), -6 + i));
    const mins = days7.map(d => { const x = k.sessions.find(y => y.date === d); return x ? Math.round(x.seconds / 60) : 0; });
    const done = days7.map(d => !!(k.missions[d] && k.missions[d].done));
    const g7 = k.games.filter(g => g.analysed && C.daysBetween(g.date, today()) < 7);
    const themes = {}; for (const g of k.games.filter(g => g.analysed)) for (const it of g.analysed.items) if (it.sev !== 'inaccuracy') themes[it.theme] = (themes[it.theme] || 0) + 1;
    const recurring = Object.entries(themes).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const mastered = C.SKILLS[who].filter(([id]) => k.skills[id] && k.skills[id].mastered).length; const total = C.SKILLS[who].length;
    const working = C.SKILLS[who].filter(([id]) => k.skills[id] && k.skills[id].attempts.length && !k.skills[id].mastered).map(([, n]) => n).slice(0, 6);
    const errLabel = who === 'faye' ? 'Pieces lost for nothing per game' : 'Blunders per game';
    const errAvg = g7.length ? (g7.reduce((a, g) => a + (who === 'faye' ? g.analysed.unnecessary : g.analysed.blunders), 0) / g7.length).toFixed(1) : '\u2014';
    kids += '<section class="kid"><h2>' + esc(k.name) + ' <span class="tag ' + (rd.label === 'On track' ? 'ok' : rd.label === 'Needs work' ? 'bad' : '') + '">' + esc(rd.label) + '</span></h2>' +
      '<div class="row3"><div class="stat"><b>' + done.filter(Boolean).length + '/7</b><span>missions done</span></div><div class="stat"><b>' + mins.reduce((a, b) => a + b, 0) + '</b><span>active minutes</span></div><div class="stat"><b>' + (w ? w.score + '%' : '\u2014') + '</b><span>weekly check' + (w && w.stalled ? ' (stalled)' : '') + '</span></div></div>' +
      '<div class="week">' + days7.map((d, i) => '<div class="day ' + (done[i] ? 'on' : '') + '"><em>' + 'MTWTFSS'[(new Date(d).getDay() + 6) % 7] + '</em><span>' + (mins[i] || '') + '</span></div>').join('') + '</div>' +
      '<p><b>' + errLabel + ':</b> ' + errAvg + ' (' + g7.length + ' game' + (g7.length === 1 ? '' : 's') + ' this week)</p>' +
      '<p><b>Recurring mistakes:</b> ' + (recurring.length ? recurring.map(([th, n]) => esc(A.THEME_LABEL[th] || th) + ' \u00D7' + n).join(', ') : 'no analysed games yet') + '</p>' +
      '<p><b>Skills mastered:</b> ' + mastered + ' of ' + total + '<span class="bar">' + bar(mastered, total, 'ok') + '</span></p>' +
      (working.length ? '<p><b>Working on:</b> ' + working.map(esc).join(', ') + '</p>' : '') +
      (w && w.weak.length ? '<p><b>Focus next week:</b> ' + w.weak.map(x => esc(C.SKILL_NAME[x] || x)).join(', ') + '</p>' : '') +
      '<p><b>Next actions:</b></p><ul>' + nextActions(who).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></section>';
  }
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Chess \u2014 week of ' + weekKey() + '</title><style>' +
    'body{font:15px/1.45 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#222;margin:0;padding:24px;background:#fff}h1{font-size:22px;margin:0 0 4px}.sub{color:#666;margin:0 0 18px}' +
    '.kid{border:1px solid #ddd;border-radius:12px;padding:14px 18px;margin:0 0 16px;page-break-inside:avoid}h2{font-size:19px;margin:0 0 10px}.tag{font-size:12px;border-radius:10px;padding:2px 8px;background:#eee;vertical-align:middle}.tag.ok{background:#d9f2dc}.tag.bad{background:#fde0dc}' +
    '.row3{display:flex;gap:12px;margin:0 0 10px}.stat{flex:1;background:#f6f6f6;border-radius:10px;padding:8px 10px;text-align:center}.stat b{display:block;font-size:22px}.stat span{font-size:12px;color:#666}' +
    '.week{display:flex;gap:6px;margin:0 0 10px}.day{flex:1;text-align:center;border-radius:8px;padding:6px 0;background:#f1f1f1;font-size:12px}.day.on{background:#c9ebcd}.day em{display:block;font-style:normal;font-weight:700}.day span{color:#555}' +
    'p{margin:6px 0}ul{margin:2px 0 0 18px}.bar{display:inline-block;width:140px;height:9px;background:#eee;border-radius:5px;vertical-align:middle;margin-left:8px;overflow:hidden}.bar i{display:block;height:100%;background:#5cb85c}' +
    '.print{position:fixed;right:16px;top:16px;font-size:15px;padding:8px 14px;border-radius:10px;border:1px solid #ccc;background:#fff}@media print{.print{display:none}body{padding:0}}</style></head><body>' +
    '<button class="print" onclick="window.print()">Print / Save as PDF</button><h1>\u265F\uFE0F Chess \u2014 week of ' + weekKey() + '</h1><p class="sub">' + (bc ? (bc.after ? 'The competition has passed' : bc.daysLeft + ' days to the competition' + (t.date ? ' (' + esc(t.date) + ')' : '')) + ' \u00B7 ' : '') + 'Generated ' + today() + ' on this device. Readiness is computed only from the numbers shown; puzzle estimates are not official ratings.</p>' +
    kids + '</body></html>';
}
function parentDashboard(){
  const root = C.root(); const el = $('#stage'); const t = root.parent.tournament || {};
  let html = '<div class="stagehead"><button class="back" id="pBack">\u2190</button><h2>\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466} Parent dashboard</h2></div>';
  html += '<div class="card"><b>Official competition (enter the real details \u2014 nothing is assumed)</b><div class="grid2"><label>Date <input type="date" id="pDate" value="' + esc(t.date || '') + '"></label><label>Rounds <input type="number" id="pRounds" min="1" max="11" value="' + (t.rounds || '') + '"></label><label>Minutes each <input type="number" id="pBase" min="1" value="' + (t.base ? Math.round(t.base / 60) : '') + '"></label><label>Increment (s) <input type="number" id="pInc" min="0" value="' + (t.inc != null ? t.inc : '') + '"></label></div><label>Rules & notes (scoresheet required? touch-move? arbiter?) <textarea id="pRules">' + esc(t.rules || '') + '</textarea></label><button class="pill" id="pSaveT">Save event</button> <span class="tiny" id="pTMsg"></span></div>';
  const bc = C.bootcamp();
  if (bc) html += '<div class="card"><b>Countdown:</b> ' + (bc.after ? 'the event has passed' : bc.daysLeft + ' days') + ' \u00B7 <b>Bootcamp:</b> ' + (bc.before ? 'starts ' + bc.start : bc.after ? 'finished' : 'week ' + bc.weekNo + (bc.phase ? ' \u2014 ' + bc.phase[2] + ': ' + bc.phase[3] : '')) + (bc.taper ? ' \u00B7 <b>taper: half-length missions</b>' : '') + '</div>';
  for (const who of ['faye', 'philip']){
    const k = root.kids[who]; const rd = readiness(who); const leg = C.legacySummary(who); const w = k.weekly[k.weekly.length - 1];
    const days7 = [...Array(7)].map((_, i) => C.addDays(today(), -6 + i)); const mins = days7.map(d => { const s = k.sessions.find(x => x.date === d); return s ? Math.round(s.seconds / 60) : 0; }); const done = days7.map(d => k.missions[d] && k.missions[d].done);
    const themes = {}; for (const g of k.games.filter(g => g.analysed)) for (const it of g.analysed.items) if (it.sev !== 'inaccuracy') themes[it.theme] = (themes[it.theme] || 0) + 1;
    const recurring = Object.entries(themes).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const trend = k.games.filter(g => g.analysed).slice(0, 10).reverse();
    html += '<div class="card kid"><h3>' + esc(k.name) + ' <span class="tag ' + (rd.label === 'On track' ? 'ok' : rd.label === 'Needs work' ? 'bad' : '') + '">' + rd.label + '</span></h3>' +
      '<div class="grid2"><div><b>Missions, last 7 days</b><div class="week">' + days7.map((d, i) => '<span class="' + (done[i] ? 'on' : '') + '" title="' + d + '">' + 'MTWTFSS'[(new Date(d).getDay() + 6) % 7] + '</span>').join('') + '</div></div><div><b>Active minutes</b><div class="week">' + mins.map(m => '<span class="n">' + m + '</span>').join('') + '</div></div></div>' +
      '<p><b>Baseline:</b> ' + (k.baseline ? k.baseline.date + ' \u00B7 ' + AREAS.filter(([id]) => k.baseline.scores[id] && k.baseline.scores[id].score !== null).map(([id, n]) => n + ' ' + k.baseline.scores[id].score + '%').join(', ') : 'diagnostic not done yet') + '</p>' +
      '<p><b>Weekly check:</b> ' + (w ? w.date + ' \u00B7 ' + w.score + '%' + (w.weak.length ? ' \u00B7 focus: ' + w.weak.map(s => C.SKILL_NAME[s] || s).join(', ') : '') + (w.stalled ? ' \u00B7 <b class="bad">stalled</b>' : '') : 'none yet' + (weeklyDueFor(who) ? ' (due)' : '')) + '</p>' +
      '<p><b>Recurring mistakes in games:</b> ' + (recurring.length ? recurring.map(([t, n]) => A.THEME_LABEL[t] + ' \u00D7' + n).join(', ') : 'no analysed games yet') + '</p>' +
      (trend.length ? '<p><b>Game trend</b> (oldest \u2192 newest, ' + (who === 'faye' ? 'pieces lost for nothing' : 'blunders') + ' per game): ' + trend.map(g => '<span class="dot ' + ((who === 'faye' ? g.analysed.unnecessary : g.analysed.blunders) === 0 ? 'ok' : (who === 'faye' ? g.analysed.unnecessary : g.analysed.blunders) >= 3 ? 'bad' : '') + '">' + (who === 'faye' ? g.analysed.unnecessary : g.analysed.blunders) + '</span>').join(' ') + '</p>' : '') +
      '<details><summary><b>Skill mastery</b> (' + C.SKILLS[who].filter(([id]) => k.skills[id] && k.skills[id].mastered).length + ' mastered)</summary><div class="skills">' + C.SKILLS[who].map(([id, n]) => { const s = skillStatusFor(k, id); return '<span class="sk ' + s.cls + '" title="' + s.label + '">' + esc(n) + (s.acc !== null ? ' ' + s.acc + '%' : '') + (s.accA !== null && s.accA !== undefined ? '<i> (with help ' + s.accA + '%)</i>' : '') + '</span>'; }).join('') + '</div></details>' +
      '<details><summary><b>Readiness evidence</b></summary><ul>' + rd.ev.map(e => '<li class="' + (e.ok ? 'ok' : '') + '">' + e.k + ': <b>' + e.v + '</b></li>').join('') + '</ul><p class="tiny">Readiness is only ever computed from these numbers. Internal puzzle estimates are not official ratings.</p></details>' +
      (leg ? '<p class="tiny">Also on this device from ' + leg.page + ': ' + Object.entries(leg).filter(([a]) => a !== 'page').map(([a, v]) => a + ' ' + v).join(', ') + '</p>' : '') +
      '<p><b>Next actions:</b> ' + nextActions(who).map(x => '<span class="tag">' + esc(x) + '</span>').join(' ') + '</p>' +
      '<label>Daily practice limit (minutes) <input type="number" min="5" max="180" id="lim_' + who + '" value="' + root.parent.limits[who] + '"></label></div>';
  }
  html += '<div class="card"><b>Weekly one-minute report</b><pre class="report">' + esc(weeklyReport()) + '</pre><div class="row"><button class="pill" id="pCopy">Copy text</button><button class="pill" id="pPrint">\u{1F4C4} One-page summary</button>' + (navigator.share ? '<button class="pill" id="pShare">Share\u2026</button>' : '') + '</div><p class="tiny">The one-page summary opens in a new tab: on the iPad use Share \u2192 Print or Save to Files; on a computer, Print \u2192 Save as PDF.</p></div>';
  html += '<div class="card"><b>Backup</b><div class="row"><button class="pill" id="pExp">\u2B07\uFE0F Download backup</button><label class="pill filepill" for="pImp">\u2B06\uFE0F Restore from backup</label><input type="file" id="pImp" accept=".json" class="sr"></div><p class="tiny">Includes Knight School and Touch Move progress on this device. Progress lives on this iPad only \u2014 download a backup now and then.</p></div>';
  el.innerHTML = html; $('#pBack').onclick = window.App.home;
  $('#pSaveT').onclick = () => { root.parent.tournament = { date: $('#pDate').value || null, rounds: +$('#pRounds').value || null, base: $('#pBase').value ? +$('#pBase').value * 60 : null, inc: $('#pInc').value ? +$('#pInc').value : 0, rules: $('#pRules').value }; C.save(); $('#pTMsg').textContent = 'Saved.'; setTimeout(parentDashboard, 400); };
  for (const who of ['faye', 'philip']) $('#lim_' + who).onchange = e => { root.parent.limits[who] = Math.max(5, +e.target.value || 20); C.save(); };
  $('#pCopy').onclick = () => navigator.clipboard && navigator.clipboard.writeText(weeklyReport());
  $('#pPrint').onclick = () => { const w = window.open('', '_blank'); if (!w) return alert('Please allow pop-ups for this page.'); w.document.open(); w.document.write(weeklyReportHtml()); w.document.close(); };
  if ($('#pShare')) $('#pShare').onclick = () => navigator.share({ title: 'Chess \u2014 week of ' + weekKey(), text: weeklyReport() }).catch(() => {});
  $('#pExp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([C.exportAll()], { type: 'application/json' })); a.download = 'chess-academy-backup-' + today() + '.json'; a.click(); };
  $('#pImp').onchange = async e => { const f = e.target.files[0]; if (!f) return; if (!confirm('Replace everything on this device with the backup?')) return; C.importAll(await f.text()); location.reload(); };
}
function skillStatusFor(k, id){ const s = k.skills[id]; if (!s || !s.attempts.length) return { label: 'Not started', cls: 'none', acc: null, accA: null }; const indep = s.attempts.filter(a => !a.a); const acc = indep.length ? Math.round(100 * indep.filter(a => a.ok).length / indep.length) : null; const ass = s.attempts.filter(a => a.a); const accA = ass.length ? Math.round(100 * ass.filter(a => a.ok).length / ass.length) : null; return { label: s.mastered ? 'Mastered' : s.stage > 0 ? 'Learned' : 'Learning', cls: s.mastered ? 'mastered' : s.stage > 0 ? 'learned' : 'learning', acc, accA }; }
function weeklyDueFor(who){ const k = C.root().kids[who]; return !k.weekly.some(w => w.week === weekKey()); }
function nextActions(who){ const k = C.root().kids[who]; const out = []; if (!k.baseline) out.push('Run the diagnostic'); if (weeklyDueFor(who)) out.push('Weekly check due'); if (!k.games.length) out.push('Import or play games'); const un = k.games.filter(g => !g.analysed).length; if (un) out.push('Review ' + un + ' game' + (un > 1 ? 's' : '')); const w = k.weekly[k.weekly.length - 1]; if (w && w.weak.length) out.push('Focus: ' + (C.SKILL_NAME[w.weak[0]] || w.weak[0])); const bc = C.bootcamp(); if (!bc) out.push('Enter the competition details'); if (k.tourn.length < 2 && bc && bc.weekNo >= 6) out.push('Run a tournament simulation'); return out.length ? out : ['Keep the daily mission going']; }
function weeklyReport(){ const root = C.root(); const bc = C.bootcamp(); let s = 'CHESS \u2014 week of ' + weekKey() + (bc ? ' \u00B7 ' + bc.daysLeft + ' days to the competition' : '') + '\n'; for (const who of ['faye', 'philip']){ const k = root.kids[who]; const w = k.weekly[k.weekly.length - 1]; const mins = k.sessions.filter(x => C.daysBetween(x.date, today()) < 7).reduce((a, x) => a + x.seconds, 0) / 60 | 0; const ms = C.missionStreakInfo.call(null); const done7 = Object.keys(k.missions).filter(d => k.missions[d].done && C.daysBetween(d, today()) < 7).length; const rd = readiness(who); const g7 = k.games.filter(g => g.analysed && C.daysBetween(g.date, today()) < 7); s += '\n' + k.name.toUpperCase() + ' \u2014 ' + rd.label + '\n  missions ' + done7 + '/7 \u00B7 ' + mins + ' active min \u00B7 games ' + g7.length + '\n  weekly check: ' + (w ? w.score + '%' + (w.stalled ? ' (STALLED)' : '') : 'not done') + '\n  ' + (who === 'faye' ? 'pieces lost for nothing/game: ' : 'blunders/game: ') + (g7.length ? (g7.reduce((a, g) => a + (who === 'faye' ? g.analysed.unnecessary : g.analysed.blunders), 0) / g7.length).toFixed(1) : '\u2014') + '\n  next: ' + nextActions(who).join('; ') + '\n'; } return s; }

/* ---------- app shell ---------- */
const App = {
  start(){
    C.load(); C.SF.init();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
    document.addEventListener('visibilitychange', () => { if (document.hidden) C.save(); });
    if (!C.who()) App.pickKid(); else App.home();
  },
  pickKid(){ const el = $('#stage'); el.innerHTML = '<div class="stagehead"><h2>Who is playing?</h2></div><div class="row col"><button class="pill big go" id="kFaye">\u{1F984} <b>Faye</b><small>Chess Foundation Academy</small></button><button class="pill big go" id="kPhilip">\u{1F9D9} <b>Philip</b><small>Competitive Chess Academy</small></button></div>'; $('#kFaye').onclick = () => { C.setActive('faye'); App.home(); }; $('#kPhilip').onclick = () => { C.setActive('philip'); App.home(); }; },
  home(){
    C.SF.stopAll(); C.stopActivity(); const who = C.who(); const k = C.kid(); const faye = who === 'faye'; const m = C.missionToday(); const bc = C.bootcamp(); const el = $('#stage');
    const due = C.dueRetests().length + A.duePersonal().length;
    el.innerHTML = '<div class="home"><div class="hero"><span class="face">' + (faye ? '\u{1F984}' : '\u{1F9D9}') + '</span><div><h1>' + (faye ? 'Chess Foundation Academy' : 'Competitive Chess Academy') + '</h1><p>Hi ' + esc(k.name) + '! ' + (bc && !bc.after ? (bc.taper ? 'Competition in ' + bc.daysLeft + ' days \u2014 light practice, then rest.' : bc.daysLeft + ' days to the competition.') : 'Short, sharp practice beats long sessions.') + '</p></div><button class="swap" id="swapKid" title="Switch player">\u{1F504}</button></div>' +
      '<button class="mission ' + (m.done ? 'done' : '') + '" id="goMission"><b>' + (m.done ? '\u2705 Today\u2019s mission done' : '\u25B6 Start Today\u2019s Chess Mission') + '</b><small>' + C.MISSION[who].map(p => p.name).join(' \u00B7 ') + ' \u00B7 ' + C.MISSION[who].reduce((a, p) => a + p.mins, 0) + ' min</small></button>' +
      (() => { const st = C.missionStreakInfo(); return st.total ? '<div class="streak"><span>\u{1F525} ' + (st.streak ? st.streak + '-day streak' : 'Streak: start again today') + '</span><span>\u2705 ' + st.last7 + ' of the last 7 days</span><span>\u2B50 ' + st.total + ' mission' + (st.total === 1 ? '' : 's') + ' in total</span></div>' : ''; })() +
      (due ? '<p class="lead">\u{1F504} ' + due + ' thing' + (due > 1 ? 's' : '') + ' due for a memory check \u2014 they are inside the mission.</p>' : '') +
      '<div class="tiles">' + (faye ? tile('kingdom', '\u{1F3F0}', 'Chess Kingdom', 'Level ' + Math.min(10, Object.keys(k.kingdom.progress).filter(n => T.kingdomState(+n).passed).length + 1)) + tile('blunder', '\u{1F6E1}', 'Blunder Shield', 'Look before you move') + tile('play', '\u265F\uFE0F', 'Play', 'Friendly computer opponents') + tile('endgames', '\u{1F451}', 'Endgames', 'Finish the game') + tile('open', '\u{1F331}', 'Opening rules', 'Six golden rules') + tile('games', '\u{1F50D}', 'My games', k.games.length + ' saved')
        : tile('tactics', '\u26A1', 'Tactics', 'Estimate ' + T.internalRating()) + tile('calc', '\u{1F9EA}', 'Calculation Lab', 'Depth ' + (k.calc.depth || 2)) + tile('games', '\u{1F50D}', 'My games', k.games.length + ' saved \u00B7 ' + k.games.filter(g => !g.analysed).length + ' to review') + tile('endgames', '\u{1F451}', 'Endgames', 'Prove the technique') + tile('rep', '\u{1F4D6}', 'Repertoire', 'Lines and plans') + tile('play', '\u265F\uFE0F', 'Play', 'Opponents with styles') + tile('mistakes', '\u{1F4DA}', 'My mistakes', A.duePersonal().length + ' due')) +
      tile('tourn', '\u{1F3C6}', 'Tournament', 'Simulator & rules') + tile('weekly', '\u{1F4DD}', 'Weekly check', weeklyDue() ? 'Due' : 'Done this week') + tile('diag', '\u{1F52C}', 'Diagnostic', k.baseline ? 'Baseline ' + k.baseline.date : 'Not done yet') + '</div>' +
      '<p class="tiny">Today: ' + C.minutesToday() + ' active min' + (C.root().parent.limits[who] ? ' of ' + C.root().parent.limits[who] : '') + ' \u00B7 <a href="#" id="goParent">Parent dashboard</a> \u00B7 <a href="' + (faye ? '../' : '../philip/') + '">' + (faye ? 'Knight School' : 'Touch Move') + '</a></p></div>';
    function tile(id, e, t, s){ return '<button class="tile" data-go="' + id + '"><span class="e">' + e + '</span><b>' + t + '</b><small>' + s + '</small></button>'; }
    $('#swapKid').onclick = App.pickKid; $('#goMission').onclick = () => missionScreen(); $('#goParent').onclick = e => { e.preventDefault(); parentGate(parentDashboard); };
    $$('.tile').forEach(b => b.onclick = () => App.go(b.dataset.go));
  },
  go(id){
    const back = App.home;
    ({ kingdom: () => T.kingdomMap(), blunder: () => T.blunderSession({ n: 8, back }), play: () => App.playMenu(), endgames: () => T.endgameMenu({ back }), open: () => T.openingPrinciples({ back }), games: () => A.gamesScreen({ back }), tactics: () => App.tacticsMenu(), calc: () => T.calcLab({ back, blind: false }), rep: () => T.repertoireMenu({ back }), mistakes: () => A.personalSession({ back }), tourn: () => tournamentHome({ back }), weekly: () => weeklyAssessment({ back }), diag: () => diagnostic({ back }) })[id]();
  },
  playMenu(){ const el = $('#stage'); const k = C.kid(); el.innerHTML = '<div class="stagehead"><button class="back" id="plBack">\u2190</button><h2>\u265F\uFE0F Play</h2></div><p class="lead">Pick an opponent. Strength adapts to your results (currently about ' + (k.opp.elo || 1000) + ' \u2014 an internal estimate, not a rating).</p><div class="worlds" id="plList"></div><div class="row wrap" id="plOpts"><label><input type="checkbox" id="plClock"> Use a clock (10 min)</label>' + (C.who() === 'faye' ? '<label><input type="checkbox" id="plHelp" checked> Show the checklist and danger marks</label>' : '') + '<label>Play as <select id="plColor"><option value="w">White</option><option value="b">Black</option></select></label></div>'; $('#plBack').onclick = App.home;
    for (const [id, s] of Object.entries(C.STYLES)){ if (C.who() === 'faye' && ['tactical', 'positional', 'endgame'].includes(id)) continue; const b = document.createElement('button'); b.className = 'world'; b.innerHTML = '<span class="emoji">' + s.emoji + '</span><span class="t"><b>' + s.name + '</b><small>' + esc(s.blurb) + '</small></span>'; b.onclick = () => T.playGame({ style: id, elo: id === 'beginner' ? 600 : id === 'tournament' ? k.opp.elo : s.elo, color: $('#plColor').value, clock: $('#plClock').checked ? { base: 600, inc: 0 } : null, assist: C.who() === 'faye' && $('#plHelp') && $('#plHelp').checked, checklist: C.who() === 'faye' && $('#plHelp') && $('#plHelp').checked, title: 'Play', back: App.playMenu, onEnd: (res) => C.record('game.full', res === 'win', false, { kind: 'game' }) }); $('#plList').appendChild(b); }
    if (C.who() === 'philip'){ const w = C.weakSkills(1)[0]; if (w){ const b = document.createElement('button'); b.className = 'world'; b.innerHTML = '<span class="emoji">\u{1F3AF}</span><span class="t"><b>Target my weakness</b><small>' + esc(C.SKILL_NAME[w.id]) + ' \u2014 puzzles first, then a game</small></span>'; b.onclick = () => T.tacticsSession({ n: 5, skills: [w.id], back: App.playMenu, onDone: () => T.playGame({ style: w.id.startsWith('eg') ? 'endgame' : w.id === 'tac.defence' ? 'aggressive' : 'tactical', title: 'Play', back: App.playMenu }) }); $('#plList').appendChild(b); } }
  },
  tacticsMenu(){ const el = $('#stage'); el.innerHTML = '<div class="stagehead"><button class="back" id="taBack">\u2190</button><h2>\u26A1 Tactical Academy</h2></div><p class="lead">Every puzzle is engine-verified; alternative winning moves are accepted. After your move you must find the opponent\u2019s strongest reply.</p><div class="worlds" id="taList"></div>'; $('#taBack').onclick = App.home;
    const b0 = document.createElement('button'); b0.className = 'world'; b0.innerHTML = '<span class="emoji">\u{1F3B2}</span><span class="t"><b>Mixed set at my level</b><small>Adaptive, includes traps and no-tactic positions</small></span>'; b0.onclick = () => T.tacticsSession({ n: 10, skills: shuffle(T.THEMES_UI.map(t => t[0])).slice(0, 5), back: App.tacticsMenu }); $('#taList').appendChild(b0);
    for (const [sk, name] of T.THEMES_UI){ const st = C.skillStatus(sk); const b = document.createElement('button'); b.className = 'world ' + (st.cls === 'mastered' ? 'done' : ''); b.innerHTML = '<span class="emoji">' + ({ mastered: '\u2B50', learned: '\u{1F4D8}', learning: '\u270F\uFE0F', none: '\u25CB' }[st.cls]) + '</span><span class="t"><b>' + name + '</b><small>' + st.label + (st.acc !== null ? ' \u00B7 ' + st.acc + '% (' + st.n + ')' : '') + '</small></span>'; b.onclick = () => T.tacticsSession({ n: 8, skills: [sk], back: App.tacticsMenu }); $('#taList').appendChild(b); }
  }
};
window.App = App; window.Program = { weeklyReportHtml, diagnostic, missionScreen, runPart, tournamentHome, weeklyAssessment, weeklyDue, parentDashboard, readiness, weeklyReport, AREAS, ETIQUETTE, CASTLE_FENS };
document.addEventListener('DOMContentLoaded', App.start);
})();
