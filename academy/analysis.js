/* ============ GAME ANALYSIS: import, explain, turn mistakes into training ============ */
(function(){
const R = window.Rules, C = window.Core, T = window.Trainers; const { $, pick, shuffle, today } = C; const esc = T.esc;
const PN = R.PIECE_NAME; const sleep = ms => new Promise(r => setTimeout(r, ms));
const cap = v => Math.max(-1200, Math.min(1200, v));

/* ---------- import ---------- */
function importPgnText(text, source){
  const games = R.parsePgn(text); const k = C.kid(); let added = 0; const name = k.name.toLowerCase();
  for (const g of games){
    const h = g.headers; const w = (h.White || '').toLowerCase(), b = (h.Black || '').toLowerCase();
    const user = (k.prefs.chesscom || k.prefs.lichess || '').toLowerCase();
    let color = (user && b === user) || b.includes(name) ? 'b' : 'w';
    if (user && w === user) color = 'w';
    const res = h.Result === '1/2-1/2' ? 'draw' : h.Result === '*' ? 'unknown' : ((h.Result === '1-0') === (color === 'w')) ? 'win' : 'loss';
    const id = 'imp:' + (h.Site || '') + ':' + (h.Date || '') + ':' + (h.Round || '') + ':' + g.moves.length + ':' + (h.White || '') + (h.Black || '');
    if (k.games.some(x => x.id === id)) continue;
    const date = (h.UTCDate || h.Date || today()).replace(/\./g, '-').replace(/\?/g, '0');
    const tc = h.TimeControl && /^\d+/.test(h.TimeControl) ? { base: +h.TimeControl.split('+')[0], inc: +(h.TimeControl.split('+')[1] || 0) } : null;
    k.games.unshift({ id, date, pgn: R.toPgn(h, g.moves.map(m => m.clk != null ? m.san + ' {[%clk ' + fmtClk(m.clk) + ']}' : m.san), h.Result), color, result: res, source: source || 'pgn', opp: color === 'w' ? h.Black : h.White, event: h.Event, tc, analysed: null, plies: g.moves.length, hasClock: g.moves.some(m => m.clk != null), bad: g.bad });
    added++;
  }
  if (k.games.length > 200) k.games.length = 200; C.save(); return { added, total: games.length };
}
function fmtClk(s){ const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = (s % 60); return h + ':' + String(m).padStart(2, '0') + ':' + (sec < 10 ? '0' : '') + (Number.isInteger(sec) ? sec : sec.toFixed(1)); }
async function importChesscom(user, months){
  user = user.trim().toLowerCase(); const r = await fetch('https://api.chess.com/pub/player/' + encodeURIComponent(user) + '/games/archives'); if (!r.ok) throw new Error('Chess.com did not find that username (' + r.status + ')');
  const arch = (await r.json()).archives.slice(-(months || 2)); let text = '';
  for (const a of arch){ const g = await (await fetch(a)).json(); for (const game of g.games){ if (game.pgn && game.rules === 'chess') text += game.pgn + '\n\n'; } }
  C.kid().prefs.chesscom = user; return importPgnText(text, 'chess.com');
}
async function importLichess(user, max){
  user = user.trim(); const r = await fetch('https://lichess.org/api/games/user/' + encodeURIComponent(user) + '?max=' + (max || 40) + '&clocks=true&opening=true&perfType=rapid,classical,blitz', { headers: { Accept: 'application/x-chess-pgn' } });
  if (!r.ok) throw new Error('Lichess did not find that username (' + r.status + ')');
  C.kid().prefs.lichess = user; return importPgnText(await r.text(), 'lichess');
}

/* ---------- analysis ---------- */
function openingHabits(moves, color){ // exact-rule checks on the first 12 moves of the student
  const out = []; const g = new R.Chess(); const movedPieces = {}; let queenMoves = 0, castled = false, sameTwice = 0;
  for (let i = 0; i < Math.min(moves.length, 24); i++){
    const m = g.move(moves[i].san); if (!m) break; const mine = (i % 2 === 0 ? 'w' : 'b') === color;
    if (mine){
      const p = m.piece.toLowerCase(); const fullmove = Math.floor(i / 2) + 1;
      if (p === 'q' && fullmove <= 6){ queenMoves++; if (queenMoves === 2) out.push({ ply: i, kind: 'opening', text: 'The queen came out early and moved twice before move 7. Develop knights and bishops first; the queen gets chased and you lose time.' }); }
      if (m.castle) castled = true;
      const key = p + R.sqToAlg(m.from); if (p !== 'p' && p !== 'k'){ const id = m.pieceId || (movedPieces[R.sqToAlg(m.to)] = (movedPieces[R.sqToAlg(m.from)] || key)); if (movedPieces[R.sqToAlg(m.from)] && fullmove <= 8 && !m.captured){ sameTwice++; if (sameTwice === 2) out.push({ ply: i, kind: 'opening', text: 'The same piece moved twice in the first eight moves while other pieces were still at home. Each piece once, then castle.' }); } }
    }
  }
  if (!castled && moves.length >= 24) out.push({ ply: 23, kind: 'king', text: 'The king never castled in the first 12 moves. Castling early is the simplest way to lose fewer games.' });
  return out;
}
function describeBest(g, bestUci, lines){
  const m = R.moveFromUci(g, bestUci); if (!m) return ''; const san = g.toSan(m, g.moves()); const us = g.turn;
  const l = lines && lines[0];
  if (l && l.mate !== null && l.mate > 0) return san + ' leads to checkmate in ' + l.mate + '.';
  if (m.captured){ const v = R.PV[m.captured.toLowerCase()]; const defended = R.attackersOf(g, R.sqToAlg(m.to), R.swap(us)).length; return san + ' wins the ' + PN[m.captured.toLowerCase()] + (defended ? ' (the recapture does not get enough back)' : ' for free') + '.'; }
  g.applyMove(m); const h = R.hangingPieces(g, R.swap(us)); const chk = g.inCheck(); const targets = h.map(x => PN[x.piece] + ' on ' + x.sq); g.undoMove();
  if (chk && targets.length) return san + ' gives check and attacks the ' + targets[0] + ' \u2014 a fork.';
  if (targets.length >= 2) return san + ' attacks two things at once: the ' + targets.join(' and the ') + '.';
  if (targets.length === 1) return san + ' attacks the ' + targets[0] + ', which cannot be defended properly.';
  if (chk) return san + ' is a strong check.';
  if (m.castle) return san + ' \u2014 castle first, king safety before adventures.';
  const pt = m.piece.toLowerCase(); const to = R.sqToAlg(m.to);
  const hint = { r: 'puts the rook on an open file', n: 'brings the knight to a strong central square', b: 'gives the bishop a long diagonal', q: 'centralises the queen safely', p: 'gains space / creates a passed pawn', k: 'brings the king toward the action' }[pt];
  return san + ' ' + hint + ' (' + to + ').';
}
function explain(g, played, bestUci, before, after, lines, color, ply, nextMove){
  /* g = position before the move; played = uci; before/after = eval (mover pov) */
  const us = g.turn; const g2 = new R.Chess(g.fen()); const pm = R.moveFromUci(g2, played); const san = pm ? g2.toSan(pm, g2.moves()) : played;
  const hBefore = R.hangingPieces(g, us).map(x => x.sq); g2.applyMove(pm);
  const hAfter = R.hangingPieces(g2, us); const movedTo = R.sqToAlg(pm.to); const them = R.swap(us);
  let theme = 'positional', text = '';
  const oppMate = after.mate !== null && after.mate < 0 ? -after.mate : null;
  const newHang = hAfter.filter(x => !hBefore.includes(x.sq));
  const lost = nextMove && nextMove.slice(2, 4); const takenPiece = lost ? hAfter.find(x => x.sq === lost) : null;
  const bm0 = R.moveFromUci(g, bestUci); const bestWinsBig = !!(bm0 && ((bm0.captured && R.PV[bm0.captured.toLowerCase()] >= 3) || (before.mate !== null && before.mate > 0)));
  if (oppMate && oppMate <= 3){ theme = 'king'; text = san + ' allows checkmate in ' + oppMate + '. ' + (lines && lines[0] ? 'Instead, ' + describeBest(g, bestUci, lines) : ''); }
  else if (before.mate !== null && before.mate > 0 && !(after.mate !== null && after.mate > 0)){ theme = 'missed-mate'; text = 'There was a checkmate in ' + before.mate + ' here. ' + describeBest(g, bestUci, lines); }
  else if (bestWinsBig && !takenPiece){ theme = 'missed-tactic'; text = 'You missed a tactic: ' + describeBest(g, bestUci, lines) + ' Instead ' + san + ' let it go.'; }
  else if (takenPiece){ theme = 'hanging'; text = (takenPiece.sq === movedTo ? 'The ' + PN[takenPiece.piece] + ' moved to ' + movedTo + ', a square attacked by ' + takenPiece.by.join(' and ') + ', and was taken.' : san + ' left the ' + PN[takenPiece.piece] + ' on ' + takenPiece.sq + ' unprotected, and it was taken by ' + takenPiece.by.join('/') + '.') + ' Before moving, ask: are any of my pieces under attack? Is my square safe?'; }
  else if (newHang.length){ theme = 'hanging'; const x = newHang[0]; text = san + ' leaves the ' + PN[x.piece] + ' on ' + x.sq + ' en prise (' + x.by.join(', ') + ' can take it). ' + describeBest(g, bestUci, lines); }
  else {
    const bm = R.moveFromUci(g, bestUci);
    if (bm && (bm.captured || (() => { g.applyMove(bm); const h = R.hangingPieces(g, them).length; g.undoMove(); return h >= 1; })())){ theme = 'missed-tactic'; text = 'A tactic was available: ' + describeBest(g, bestUci, lines); }
    else if (hBefore.length && hAfter.some(x => hBefore.includes(x.sq))){ theme = 'hanging'; const x = hAfter.find(y => hBefore.includes(y.sq)); text = 'Your ' + PN[x.piece] + ' on ' + x.sq + ' was already attacked and ' + san + ' did not deal with it. ' + describeBest(g, bestUci, lines); }
    else if (R.phaseOf(g) === 'endgame'){ theme = 'endgame'; text = 'Endgame technique: ' + describeBest(g, bestUci, lines) + ' Count tempi and use the king.'; }
    else if (pm.piece.toLowerCase() === 'p' && ['f', 'g', 'h', 'a', 'b', 'c'].includes(movedTo[0]) && ply > 12){ theme = 'king'; text = san + ' loosens the pawns in front of your king for no reason. ' + describeBest(g, bestUci, lines); }
    else if (R.phaseOf(g) === 'opening'){ theme = 'opening'; text = 'Opening: ' + san + ' is slow. ' + describeBest(g, bestUci, lines); }
    else { theme = 'positional'; text = 'Better was ' + describeBest(g, bestUci, lines); }
  }
  return { theme, text, san };
}
function pvSan(fen, pv, n){ const g = new R.Chess(fen); const out = []; for (const u of pv.slice(0, n || 6)){ const m = R.moveFromUci(g, u); if (!m) break; out.push(g.toSan(m, g.moves())); g.applyMove(m); } return out.join(' '); }
/* analyse one stored game; onProgress(i, n); resolves summary and stores it */
async function analyseStored(game, onProgress){
  const parsed = R.parsePgn(game.pgn)[0]; if (!parsed) throw new Error('bad pgn');
  const moves = parsed.moves; const color = game.color; const deep = C.who() === 'philip';
  const fens = [parsed.headers.FEN || new R.Chess().fen()].concat(moves.map(m => m.fen));
  const evals = []; const depth = deep ? 13 : 11;
  for (let i = 0; i < fens.length; i++){
    const g = new R.Chess(fens[i]);
    if (g.isGameOver()){ evals.push({ cp: g.isCheckmate() ? -10000 : 0, mate: g.isCheckmate() ? 0 : null, lines: [], best: null, over: true }); }
    else { try { const r = await C.SF.analyse(fens[i], { depth, multipv: deep ? 2 : 1 }); const l = r.lines[0] || { cp: 0, mate: null, pv: [] }; evals.push({ cp: l.cp, mate: l.mate, lines: r.lines, best: r.best }); } catch(e){ evals.push({ cp: 0, mate: null, lines: [], best: null, err: true }); } }
    if (onProgress) onProgress(i + 1, fens.length);
  }
  const items = []; let myMoves = 0, sumDrop = 0, blunders = 0, mistakes = 0, inacc = 0, unnecessary = 0, missed = 0; const phases = { opening: [0, 0], middlegame: [0, 0], endgame: [0, 0] };
  const times = []; let prevClk = null;
  for (let i = 0; i < moves.length; i++){
    const mover = i % 2 === 0 ? 'w' : 'b'; const mine = mover === color; const before = evals[i], after = evals[i + 1];
    const g = new R.Chess(fens[i]);
    const clk = moves[i].clk; let spent = null; if (mine && clk != null){ if (prevClk != null) spent = Math.max(0, prevClk - clk + (game.tc ? game.tc.inc : 0)); prevClk = clk; }
    if (!mine) continue; myMoves++;
    const b = before.mate !== null ? (before.mate > 0 ? 1200 : -1200) : cap(before.cp);
    const a = after.over ? (after.mate === 0 ? 1200 : 0) : (after.mate !== null ? (after.mate > 0 ? -1200 : 1200) : -cap(after.cp));
    const drop = Math.max(0, b - a); sumDrop += drop; const ph = R.phaseOf(g); phases[ph][1]++;
    const isBest = before.best && moves[i].uci.slice(0, 4) === before.best.slice(0, 4);
    let sev = null; if (!isBest){ if (drop >= 200 || (before.mate !== null && before.mate > 0 && !(after.mate !== null && after.mate < 0)) || (after.mate !== null && after.mate < 0 && before.mate === null)) sev = 'blunder'; else if (drop >= 100) sev = 'mistake'; else if (drop >= 50) sev = 'inaccuracy'; }
    if (sev){ phases[ph][0]++; if (sev === 'blunder') blunders++; else if (sev === 'mistake') mistakes++; else inacc++;
      const nxt = moves[i + 1] ? moves[i + 1].uci : null;
      const ex = explain(new R.Chess(fens[i]), moves[i].uci, before.best, { cp: before.cp, mate: before.mate }, { cp: after.cp, mate: after.mate }, before.lines, color, i, nxt);
      if (ex.theme === 'hanging') unnecessary++; if (ex.theme === 'missed-tactic' || ex.theme === 'missed-mate') missed++;
      const it = { ply: i, moveNo: Math.floor(i / 2) + 1, san: ex.san, sev, drop, theme: ex.theme, text: ex.text, fen: fens[i], best: before.best, bestSan: before.best ? R.sanOfUci(g, before.best) : null, line: before.lines[0] ? pvSan(fens[i], before.lines[0].pv, deep ? 8 : 4) : '', alt: deep && before.lines[1] && before.cp - before.lines[1].cp <= 40 ? before.lines[1].move : null, spent, clk, phase: ph };
      if (spent != null && spent < 3 && clk > 60 && sev !== 'inaccuracy') it.rushed = true;
      items.push(it); }
    if (spent != null) times.push({ ply: i, spent, clk, sev, phase: ph });
  }
  const habits = openingHabits(moves, color);
  const tm = times.length ? { n: times.length, avg: Math.round(times.reduce((a, b) => a + b.spent, 0) / times.length), rushedBlunders: items.filter(x => x.rushed).length, timeTrouble: times.some(t => t.clk < 30 && t.ply < moves.length - 6), longThinks: times.filter(t => t.spent > 60).length, endClk: times[times.length - 1].clk } : null;
  const summary = { date: today(), myMoves, avgDrop: myMoves ? Math.round(sumDrop / myMoves) : 0, blunders, mistakes, inacc, unnecessary, missed, phases, items, habits, tm, depth, result: game.result };
  game.analysed = summary;
  // personal puzzles from real mistakes (blunders and mistakes with a clear best move)
  const k = C.kid();
  for (const it of items){ if (it.sev === 'inaccuracy' || !it.best) continue; if (k.personal.some(p => p.fen === it.fen)) continue; k.personal.push({ id: C.uid(), fen: it.fen, best: it.best, alt: it.alt, played: it.san, theme: it.theme, text: it.text, from: game.id, date: today(), due: C.addDays(today(), 1), stage: 0, attempts: [] }); }
  if (k.personal.length > 120) k.personal = k.personal.slice(-120);
  const bl = k.blunder; bl.lossesPerGame = (bl.lossesPerGame || []).concat([{ date: game.date, n: unnecessary, id: game.id }]).slice(-40);
  C.save(); return summary;
}
const THEME_LABEL = { hanging: 'Piece lost for nothing', 'missed-tactic': 'Missed tactic', 'missed-mate': 'Missed checkmate', king: 'King safety', opening: 'Opening', endgame: 'Endgame', positional: 'Position / plan' };
const THEME_SKILL = { faye: { hanging: 'threat.hanging', 'missed-tactic': 'capture.free', 'missed-mate': 'mate1', king: 'king.safe', opening: 'open.principles', endgame: 'eg.ahead', positional: 'open.principles' }, philip: { hanging: 'tac.defence', 'missed-tactic': 'tac.double', 'missed-mate': 'tac.mate', king: 'king.safety', opening: 'open.rep', endgame: 'eg.convert', positional: 'open.plans' } };

/* ---------- UI ---------- */
function gamesScreen(opt){
  opt = opt || {}; const k = C.kid(); const el = $('#stage');
  el.innerHTML = '<div class="stagehead"><button class="back" id="gBack">\u2190</button><h2>\u{1F50D} My Games</h2></div>' +
    '<div class="card"><b>Add games</b><div class="row wrap"><input id="impUser" placeholder="Chess.com or Lichess username" value="' + esc(k.prefs.chesscom || k.prefs.lichess || '') + '"><button class="pill" id="impCC">Chess.com</button><button class="pill" id="impLi">Lichess</button></div>' +
    '<div class="row wrap"><input type="file" id="impFile" accept=".pgn,.txt" multiple><button class="pill" id="impPaste">Paste PGN</button></div><div class="tiny" id="impMsg">Only this child\u2019s own games, with your permission. Nothing is uploaded anywhere; analysis runs on this device.</div></div>' +
    '<div id="gList"></div>';
  $('#gBack').onclick = opt.back || window.App.home;
  const msg = t => $('#impMsg').innerHTML = t;
  $('#impCC').onclick = async () => { const u = $('#impUser').value; if (!u) return msg('Type the username first.'); msg('Fetching from Chess.com\u2026'); try { const r = await importChesscom(u, 2); msg('Imported ' + r.added + ' new game' + (r.added === 1 ? '' : 's') + ' (' + r.total + ' found).'); list(); } catch(e){ msg('Could not import: ' + esc(e.message)); } };
  $('#impLi').onclick = async () => { const u = $('#impUser').value; if (!u) return msg('Type the username first.'); msg('Fetching from Lichess\u2026'); try { const r = await importLichess(u, 40); msg('Imported ' + r.added + ' new game' + (r.added === 1 ? '' : 's') + '.'); list(); } catch(e){ msg('Could not import: ' + esc(e.message)); } };
  $('#impFile').onchange = async e => { let text = ''; for (const f of e.target.files) text += await f.text() + '\n\n'; const r = importPgnText(text, 'pgn'); msg('Imported ' + r.added + ' new game' + (r.added === 1 ? '' : 's') + '.'); list(); };
  $('#impPaste').onclick = () => { const t = prompt('Paste the PGN here'); if (!t) return; const r = importPgnText(t, 'pgn'); msg('Imported ' + r.added + ' new game' + (r.added === 1 ? '' : 's') + '.'); list(); };
  function list(){
    const L = $('#gList'); L.innerHTML = k.games.length ? '' : '<p class="lead">No games yet. Play one in the Academy, or import.</p>';
    for (const g of k.games.slice(0, 60)){
      const d = document.createElement('button'); d.className = 'world ' + (g.result === 'win' ? 'won' : g.result === 'loss' ? 'lost' : ''); const a = g.analysed;
      d.innerHTML = '<span class="emoji">' + (g.result === 'win' ? '\u{1F3C6}' : g.result === 'loss' ? '\u{1F4AA}' : g.result === 'draw' ? '\u00BD' : '\u2753') + '</span><span class="t"><b>' + esc(g.date) + ' \u00B7 ' + (g.color === 'w' ? 'White' : 'Black') + ' vs ' + esc(g.opp || '?') + '</b><small>' + esc(g.source) + ' \u00B7 ' + Math.ceil(g.plies / 2) + ' moves' + (a ? ' \u00B7 ' + a.blunders + ' blunders, ' + a.unnecessary + ' pieces lost for nothing' : ' \u00B7 not analysed yet') + '</small></span>';
      d.onclick = () => analyseGame(g, { back: () => gamesScreen(opt) }); L.appendChild(d);
    }
  }
  list();
}
async function analyseGame(game, opt){
  opt = opt || {}; const S = T.stage('Game review', { back: opt.back || (() => gamesScreen()), activity: 'analysis' }); S.board.opt.frozen = true; S.board.setFlip(game.color === 'b');
  const parsed = R.parsePgn(game.pgn)[0]; S.board.load(parsed.headers.FEN || undefined);
  if (!game.analysed){
    T.say('Analysing with Stockfish on this device\u2026 <span id="anP">0%</span><div class="anbar"><i id="anBar"></i></div><span class="tiny">Watch the game replay while the engine thinks. Every move gets checked.</span>'); T.ctl([]);
    const fensAll = [parsed.headers.FEN || new R.Chess().fen()].concat(parsed.moves.map(m => m.fen));
    try { await analyseStored(game, (i, n) => { const p = $('#anP'); if (p) p.textContent = Math.round(100 * i / n) + '%'; const b = $('#anBar'); if (b) b.style.width = Math.round(100 * i / n) + '%'; if (!STAGE_GONE(S) && fensAll[i]){ S.board.load(fensAll[i]); if (i > 0){ S.board.last = { from: parsed.moves[i - 1].uci.slice(0, 2), to: parsed.moves[i - 1].uci.slice(2, 4) }; S.board.render(); } T.prog(i ? Math.ceil(i / 2) + (i % 2 ? '. ' : '\u2026 ') + parsed.moves[i - 1].san : 'Start'); } }); } catch(e){ T.say('The engine could not analyse this game here: ' + esc(e.message), 'oops'); return; }
    if (STAGE_GONE(S)) return;
  }
  showReview(game, S, opt);
}
function STAGE_GONE(S){ return !document.body.contains(S.el) || !$('#stBoard'); }
function showReview(game, S, opt){
  const a = game.analysed; const parsed = R.parsePgn(game.pgn)[0]; const moves = parsed.moves; const fens = [parsed.headers.FEN || new R.Chess().fen()].concat(moves.map(m => m.fen));
  const faye = C.who() === 'faye';
  const items = a.items.slice().sort((x, y) => ({ blunder: 3, mistake: 2, inaccuracy: 1 }[y.sev] - { blunder: 3, mistake: 2, inaccuracy: 1 }[x.sev]) || y.drop - x.drop);
  const top = faye ? items.filter(x => x.sev !== 'inaccuracy').slice(0, 3) : items;
  let ply = 0; const show = p => { ply = Math.max(0, Math.min(moves.length, p)); S.board.load(fens[ply]); if (ply > 0) S.board.last = { from: moves[ply - 1].uci.slice(0, 2), to: moves[ply - 1].uci.slice(2, 4) }; S.board.render(); T.prog(ply ? Math.ceil(ply / 2) + (ply % 2 ? '. ' : '\u2026 ') + moves[ply - 1].san : 'Start'); };
  const head = (game.result === 'win' ? '<b>You won.</b> ' : game.result === 'loss' ? '<b>You lost.</b> ' : '<b>Draw.</b> ') + (faye ? (a.unnecessary ? 'You gave away ' + a.unnecessary + ' piece' + (a.unnecessary > 1 ? 's' : '') + ' for nothing. Let\u2019s look at the most important moment' + (top.length > 1 ? 's' : '') + '.' : a.blunders ? 'No pieces lost for free \u2014 great! One or two moments to learn from.' : 'Clean game! Nothing big to fix.') : 'Blunders ' + a.blunders + ', mistakes ' + a.mistakes + ', inaccuracies ' + a.inacc + '. Average loss per move ' + a.avgDrop + ' cp. Missed tactics: ' + a.missed + '.');
  T.say(head, game.result === 'win' ? 'win' : '');
  let html = '';
  if (!faye){ html += '<div class="meta"><b>By phase</b> ' + Object.entries(a.phases).map(([p, v]) => p + ' ' + v[0] + '/' + v[1]).join(' \u00B7 ') + (a.tm ? '<br><b>Time</b> avg ' + a.tm.avg + 's/move' + (a.tm.rushedBlunders ? ', <b>' + a.tm.rushedBlunders + ' blunder(s) played in under 3 s</b>' : '') + (a.tm.timeTrouble ? ', time trouble' : '') + (a.tm.longThinks ? ', ' + a.tm.longThinks + ' long think(s)' : '') : '<br><span class="tiny">No clock data in this game.</span>') + '</div>'; }
  if (a.habits.length) html += '<div class="meta"><b>Opening habits</b><ul>' + a.habits.map(h => '<li>' + esc(h.text) + '</li>').join('') + '</ul></div>';
  html += '<div class="mistakes">' + (top.length ? top.map((it, i) => '<button class="mist ' + it.sev + '" data-i="' + i + '"><b>' + (faye ? ['\u2460', '\u2461', '\u2462'][i] + ' ' : '') + it.moveNo + (it.ply % 2 ? '\u2026 ' : '. ') + esc(it.san) + '</b> <span class="sev">' + it.sev + '</span>' + (it.rushed ? ' <span class="sev">rushed</span>' : '') + '<br><small>' + esc(THEME_LABEL[it.theme]) + '</small></button>').join('') : '<p class="tiny">No mistakes above the threshold. Nice.</p>') + '</div>';
  T.side(html);
  T.note('');
  const openItem = i => { const it = top[i]; show(it.ply); S.board.addMark(it.fen && it.best ? it.best.slice(0, 2) : '', 'good'); if (it.best) S.board.addMark(it.best.slice(2, 4), 'good'); const g = new R.Chess(it.fen); R.hangingPieces(g, game.color).forEach(h => S.board.addMark(h.sq, 'danger'));
    T.say('<b>' + it.moveNo + (it.ply % 2 ? '\u2026 ' : '. ') + esc(it.san) + '</b> \u2014 ' + esc(it.text) + (faye ? '' : (it.line ? '<br><span class="tiny">Line: ' + esc(it.line) + '</span>' : '')), 'oops');
    T.ctl([{ html: '\u25B6 Try the better move', cls: 'go', on: () => { T.movePuzzle({ fen: it.fen, accept: [it.best].concat(it.alt ? [it.alt] : []), prompt: 'Your move here was ' + esc(it.san) + '. <b>Find the better move.</b>', why: it.text, altCheck: u => T.altCheckEngine(it.fen, u), skill: THEME_SKILL[C.who()][it.theme], key: 'own:' + it.fen, kind: 'train', onDone: () => showReview(game, S, opt) }); } }, { html: 'Back to list', on: () => showReview(game, S, opt) }]); };
  $$('.mist', S.el).forEach(b => b.onclick = () => openItem(+b.dataset.i));
  show(top.length ? top[0].ply : 0);
  T.ctl([{ html: '\u23EE', on: () => show(0) }, { html: '\u25C0', on: () => show(ply - 1) }, { html: '\u25B6', on: () => show(ply + 1) }, { html: '\u23ED', on: () => show(moves.length) }, { html: '\u{1F4CB} PGN', on: () => { navigator.clipboard && navigator.clipboard.writeText(game.pgn); T.note('<textarea class="pgn" readonly>' + esc(game.pgn) + '</textarea>'); } }]);
  if (top.length) openItem(0);
}
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));

/* ---------- personal puzzles: retest own mistakes, then the same idea in unfamiliar positions ---------- */
function duePersonal(){ const k = C.kid(); return k.personal.filter(p => p.stage < 4 && C.daysBetween(p.due, today()) >= 0); }
function personalSession(opt){
  opt = opt || {}; const due = shuffle(duePersonal()).slice(0, opt.n || 6);
  if (!due.length){ const S = T.stage('My mistakes', { back: opt.back }); T.say('Nothing due today. Play or import a game and the mistakes will come back here as puzzles.'); T.ctl([{ html: 'Done', on: opt.back || window.App.home }]); return; }
  const S = T.stage('\u{1F4DA} My own mistakes', { back: opt.back }); let i = 0, right = 0; const faye = C.who() === 'faye';
  const next = () => {
    if (i >= due.length){ T.say('<b>' + right + ' / ' + due.length + '</b>. ' + (right === due.length ? 'Those mistakes are fading.' : 'The ones you missed come back tomorrow.'), 'win'); T.ctl([{ html: 'Done', cls: 'go', on: () => opt.onDone ? opt.onDone(right, due.length) : (opt.back || window.App.home)() }]); return; }
    const p = due[i++]; T.prog(i + ' / ' + due.length);
    const unfamiliar = p.stage >= 2 && !faye; // from stage 2 the same idea is tested in a fresh Lichess puzzle instead
    if (unfamiliar){
      const sk = THEME_SKILL.philip[p.theme]; const cands = T.pickPuzzles(sk === 'tac.defence' ? 'tac.defence' : sk === 'tac.mate' ? 'tac.mate' : 'tac.double', 1);
      if (cands.length){ const q = cands[0]; const line = q.kind === 'li' ? T.liLineUci(q) : null; T.side('<div class="meta"><b>Same idea, new position</b><br><span class="tiny">From your game: ' + esc(THEME_LABEL[p.theme]) + '</span></div>');
        T.movePuzzle({ fen: q.fen, line, accept: line ? [line[0]] : q.ans, prompt: 'You missed a <b>' + esc(THEME_LABEL[p.theme].toLowerCase()) + '</b> in your own game. Find it here.', why: q.why || '', altCheck: u => T.altCheckEngine(q.fen, u), skill: sk, key: q.key || (q.kind + ':' + q.fen), kind: 'unfamiliar', onDone: ok => { bumpPersonal(p, ok); if (ok) right++; next(); } }); return; }
    }
    T.side('<div class="meta"><b>From your game on ' + esc(p.date) + '</b><br><span class="tiny">You played ' + esc(p.played) + '</span></div>');
    T.movePuzzle({ fen: p.fen, accept: [p.best].concat(p.alt ? [p.alt] : []), prompt: 'This is <b>your</b> position. Last time you played ' + esc(p.played) + '. Find the better move.', why: p.text, altCheck: u => T.altCheckEngine(p.fen, u), skill: THEME_SKILL[C.who()][p.theme], key: 'own:' + p.fen, kind: p.stage ? 'retest' : 'train', assist: faye && p.stage === 0 ? { hl: R.hangingPieces(new R.Chess(p.fen), new R.Chess(p.fen).turn).map(h => h.sq) } : null, onDone: ok => { bumpPersonal(p, ok); if (ok) right++; next(); } });
  };
  next();
}
function bumpPersonal(p, ok){ p.attempts.push({ d: today(), ok }); if (ok){ p.stage++; p.due = C.addDays(today(), [1, 3, 7, 14, 30][Math.min(p.stage, 4)]); } else { p.stage = Math.max(0, p.stage - 1); p.due = C.addDays(today(), 1); } C.save(); }

window.Analysis = { importPgnText, importChesscom, importLichess, analyseStored, analyseGame, gamesScreen, personalSession, duePersonal, THEME_LABEL, openingHabits };
})();
