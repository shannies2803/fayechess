/* ============ TRAINERS ============ */
(function(){
const R = window.Rules, C = window.Core; const { $, $$, pick, shuffle, today } = C;
const B = () => window.BANK;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const PN = R.PIECE_NAME;
const COACH = { faye: '\u{1F984}', philip: '\u{1F9D9}' };

/* ---------- stage: one board, one coach bubble, one row of controls ---------- */
let STAGE = null;
function stage(title, opts){
  opts = opts || {};
  const el = $('#stage'); el.innerHTML = '';
  el.innerHTML = '<div class="stagehead"><button class="back" id="stBack" aria-label="Back">\u2190</button><h2>' + esc(title) + '</h2><span class="pill small" id="stProg"></span></div>' +
    '<div class="bubble" id="stCoach"><span class="face">' + COACH[C.who()] + '</span><span class="say" id="stSay"></span></div>' +
    '<div class="boardwrap"><div id="stBoard"></div><div class="side" id="stSide"></div></div>' +
    '<div class="row" id="stCtl"></div><div class="note" id="stNote"></div>';
  $('#stBack').onclick = () => { if (STAGE && STAGE.onLeave) STAGE.onLeave(); C.SF.stopAll(); C.stopActivity(); (opts.back || window.App.home)(); };
  const board = new C.Board('#stBoard', Object.assign({ flip: false }, opts.board || {}));
  STAGE = { el, board, title, onLeave: opts.onLeave || null };
  C.startActivity(opts.activity || 'train');
  return STAGE;
}
function say(html, cls){ const c = $('#stCoach'); if (!c) return; c.className = 'bubble ' + (cls || ''); $('#stSay').innerHTML = html; const live = $('#live'); if (live){ live.textContent = ''; setTimeout(() => { const e = $('#stSay'); if (e) live.textContent = e.textContent; }, 20); } }
function ctl(buttons){ const c = $('#stCtl'); if (!c) return; c.innerHTML = ''; for (const b of buttons){ if (!b) continue; const el = document.createElement('button'); el.className = 'pill ' + (b.cls || ''); el.innerHTML = b.html; el.onclick = b.on; if (b.id) el.id = b.id; c.appendChild(el); } }
function prog(t){ const p = $('#stProg'); if (p) p.textContent = t || ''; }
function note(html){ const n = $('#stNote'); if (n) n.innerHTML = html || ''; }
function side(html){ const s = $('#stSide'); if (s) s.innerHTML = html || ''; }
function confetti(){ const c = document.createElement('div'); c.className = 'confetti'; for (let i = 0; i < 18; i++){ const s = document.createElement('i'); s.style.left = Math.random() * 100 + '%'; s.style.animationDelay = Math.random() * .4 + 's'; s.style.background = pick(['#FFC93C', '#3FBF7F', '#4EA8DE', '#FF7A45', '#9B6BD6']); c.appendChild(s); } document.body.appendChild(c); setTimeout(() => c.remove(), 1600); }
const PRAISE = ['Yes!', 'Brilliant!', 'That\u2019s it!', 'Super!', 'Exactly right!', 'Nice spotting!', 'You saw it!'];
const NUDGE = ['Not that one. Look again.', 'Hmm, careful. Try again.', 'Nearly. Check the board once more.', 'Not quite. What is attacked?'];

/* ---------- a generic move puzzle: find a move from an accepted set ---------- */
/* p: {fen, accept:[uci]|fn(uci,g)->bool|string(uci list), reply:[uci...] (opponent replies for multi-move), line:[uci...], why, prompt, assist:{hl:[sq], dots:bool, bad:[sq]}, skill, key, kind, orient, onDone(ok, {tries})} */
function movePuzzle(p){
  const S = STAGE; const g = new R.Chess(p.fen); const us = g.turn;
  S.board.opt.dots = !!(p.assist && p.assist.dots); S.board.opt.frozen = false; S.board.opt.onTap = null;
  S.board.setFlip(p.orient ? p.orient === 'b' : us === 'b'); S.board.load(p.fen);
  if (p.assist && p.assist.hl) p.assist.hl.forEach(s => S.board.addMark(s, 'danger'));
  if (p.assist && p.assist.bad) p.assist.bad.forEach(s => S.board.addMark(s, 'bad'));
  say((p.prompt || (us === 'w' ? 'White' : 'Black') + ' to move. Find the best move.'));
  let tries = 0, done = false, lineIdx = 0; const line = p.line || null;
  const accept = uci => { if (typeof p.accept === 'function') return p.accept(uci, S.board.g); const arr = Array.isArray(p.accept) ? p.accept : (p.accept || '').split(/\s+/); return arr.includes(uci) || arr.includes(uci.slice(0, 4)); };
  S.board.opt.onMove = async m => {
    if (done) return;
    const uci = m.uci;
    let ok;
    if (line){ ok = uci === line[lineIdx] || uci.slice(0, 4) === line[lineIdx].slice(0, 4) || (lineIdx === 0 && accept(uci)); }
    else ok = accept(uci);
    if (!ok && p.altCheck){ ok = await p.altCheck(uci, S.board.g); }
    if (!ok){
      tries++; S.board.undo();
      if (p.onWrong) p.onWrong(uci, tries);
      say(tries >= 2 && p.why ? '<b>' + pick(NUDGE) + '</b> ' + esc(p.why) : pick(NUDGE), 'oops');
      if (tries >= 2 && p.showAnswer !== false){ ctl([{ html: 'Show me', on: () => { const ans = line ? line[lineIdx] : (Array.isArray(p.accept) ? p.accept[0] : null); if (ans){ S.board.addMark(ans.slice(0, 2), 'good'); S.board.addMark(ans.slice(2, 4), 'good'); } } }, { html: 'Skip \u25B8', on: () => finish(false) }]); }
      return;
    }
    if (line){
      lineIdx++;
      if (lineIdx < line.length){
        const reply = line[lineIdx]; await sleep(350); S.board.playUci(reply); lineIdx++;
        if (lineIdx < line.length){ say('Good. Keep going \u2014 what now?'); return; }
      }
    }
    finish(true);
  };
  function finish(ok){
    if (done) return; done = true; S.board.opt.onMove = null; S.board.opt.frozen = true;
    const firstTry = ok && tries === 0;
    if (ok){ say('<b>' + pick(PRAISE) + '</b> ' + (p.why ? esc(p.why) : ''), 'win'); if (firstTry) confetti(); }
    else say('The answer was <b>' + esc(line ? R.sanOfUci(new R.Chess(p.fen), line[0]) : (Array.isArray(p.accept) && p.accept[0] ? R.sanOfUci(new R.Chess(p.fen), p.accept[0]) : '\u2026')) + '</b>. ' + (p.why ? esc(p.why) : ''), 'oops');
    if (p.skill) C.record(p.skill, firstTry, !!(p.assist && (p.assist.hl && p.assist.hl.length || p.assist.dots)), { kind: p.kind || 'train', key: p.key });
    if (p.key) C.markSeen(p.key); C.bump(firstTry);
    if (p.onResult) p.onResult(firstTry, { tries });
    ctl([{ html: 'Next \u25B8', cls: 'go', on: () => p.onDone(firstTry, { tries }) }]);
  }
}

/* ---------- blunder prevention trainer (Faye) ---------- */
const Q = {
  q1: { skill: 'king.safe',      title: '1. Is my king safe?' },
  q2: { skill: 'threat.last',    title: '2. What did that move threaten?' },
  q3: { skill: 'threat.hanging', title: '3. Are my pieces under attack?' },
  q4: { skill: 'safe.square',    title: '4. Is that square safe?' },
  q5: { skill: 'safe.capture',   title: '5. Can I capture safely?' }
};
function assistLevel(){ const bl = C.kid().blunder; const st = bl.stats; let n = 0, ok = 0; for (const k in st){ n += st[k].n || 0; ok += st[k].ok || 0; } const recent = bl.recent || []; const r10 = recent.slice(-10); const acc = r10.length >= 8 ? r10.filter(Boolean).length / r10.length : 0;
  if (bl.assist === 'full' && acc >= 0.8) bl.assist = 'half'; else if (bl.assist === 'half' && acc >= 0.85) bl.assist = 'none'; else if (bl.assist === 'none' && r10.length >= 10 && acc < 0.5) bl.assist = 'half';
  return bl.assist; }
function blunderResult(type, ok){ const bl = C.kid().blunder; bl.stats[type] = bl.stats[type] || { n: 0, ok: 0 }; bl.stats[type].n++; if (ok) bl.stats[type].ok++; bl.recent = (bl.recent || []).concat([!!ok]).slice(-30); C.save(); }
/* one question; returns via onDone(ok) */
function blunderQuestion(type, item, opt, onDone){
  const S = STAGE; const assist = opt.assist || 'none'; const g = new R.Chess(item.fen); const us = g.turn; const meta = Q[type];
  S.board.opt.dots = false; S.board.opt.frozen = true; S.board.opt.onMove = null;
  S.board.setFlip(us === 'b'); S.board.load(item.fen);
  if (item.last) S.board.last = { from: item.last.slice(0, 2), to: item.last.slice(2, 4) };
  const hl = assist === 'full' ? item.hl : [];
  (hl || []).forEach(s => S.board.addMark(s, 'danger')); S.board.render();
  let answered = false; const chosen = new Set(); const assisted = assist !== 'none';
  const done = ok => { if (answered) return; answered = true; S.board.opt.onTap = null; (item.hl || []).forEach(s => S.board.addMark(s, ok ? 'good' : 'danger')); say((ok ? '<b>' + pick(PRAISE) + '</b> ' : '<b>Not quite.</b> ') + esc(item.why), ok ? 'win' : 'oops'); if (ok) confetti();
    C.record(meta.skill, ok, assisted, { kind: opt.kind || 'train', key: type + ':' + item.fen }); C.markSeen(type + ':' + item.fen); blunderResult(type, ok); C.bump(ok); ctl([{ html: 'Next \u25B8', cls: 'go', on: () => onDone(ok) }]); };
  const lastSan = item.last ? (() => { try { const h = new R.Chess(item.fen); return ''; } catch(e){ return ''; } })() : '';
  if (type === 'q1'){
    say('<b>' + meta.title + '</b> Look at your king.');
    ctl([{ html: '\u2705 Safe', on: () => done(item.ans === 'safe') }, { html: '\u26A0\uFE0F In check', on: () => done(item.ans === 'check') }, { html: '\u{1F480} Mate threat', on: () => done(item.ans === 'threat') }]);
  } else if (type === 'q2' || type === 'q3'){
    say('<b>' + meta.title + '</b> ' + (type === 'q2' ? 'Your opponent just played the highlighted move. Tap every piece of yours it now attacks for free. If none, tap \u201CNothing\u201D.' : 'Tap every piece of yours that can be taken for free (or for something cheaper). If none, tap \u201CNothing\u201D.'));
    S.board.opt.onTap = alg => { if (answered) return true; const p = S.board.g.get(alg); if (!p || R.colorOf(p) !== us) return true; if (chosen.has(alg)){ chosen.delete(alg); delete S.board.marks[alg]; } else { chosen.add(alg); S.board.marks[alg] = 'pick2'; } S.board.render(); return true; };
    const check = () => { const a = new Set(item.ans); done(a.size === chosen.size && [...a].every(x => chosen.has(x))); };
    ctl([{ html: 'Nothing is attacked', on: () => { chosen.clear(); check(); } }, { html: 'Done \u2713', cls: 'go', on: check }]);
  } else if (type === 'q4'){
    S.board.addMark(item.move.slice(0, 2), 'pick'); S.board.addMark(item.move.slice(2, 4), 'target');
    say('<b>' + meta.title + '</b> You want to play <b>' + esc(item.san) + '</b>.' + (assist === 'full' && item.hl.length ? ' (The pieces that can reach it are marked.)' : ''));
    ctl([{ html: '\u2705 Safe \u2014 play it', on: () => done(item.ans === 'yes') }, { html: '\u{1F6AB} Not safe', on: () => done(item.ans === 'no') }]);
  } else if (type === 'q5'){
    say('<b>' + meta.title + '</b> Tap the capture you would make, or \u201CNo safe capture\u201D.');
    S.board.opt.frozen = false; S.board.opt.dots = assist !== 'none';
    S.board.opt.onMove = m => { if (answered) return; const ok = item.ans.includes(m.uci) || item.ans.includes(m.uci.slice(0, 4)); if (!ok) S.board.undo(); done(ok); };
    ctl([{ html: 'No safe capture', on: () => done(item.ans.length === 0) }]);
  }
}
/* a session of n questions, mixed or one type */
function blunderSession(opt){
  opt = Object.assign({ n: 8, types: ['q1', 'q2', 'q3', 'q4', 'q5'], kind: 'train', title: 'Blunder Shield' }, opt || {});
  const S = stage(opt.title, { activity: 'blunder', back: opt.back });
  const items = []; for (let i = 0; i < opt.n; i++){ const t = opt.types[i % opt.types.length]; const pool = C.unseen(B()[t], x => t + ':' + x.fen); const src = pool.length ? pool : B()[t]; items.push([t, pick(src)]); }
  let i = 0, right = 0; const assist = opt.assist || assistLevel();
  side('<div class="checklist"><b>Before every move</b><ol><li>Is my king safe?</li><li>What did that move threaten?</li><li>Are my pieces under attack?</li><li>Is my square safe?</li><li>Can I capture safely?</li></ol><p class="tiny">Help: ' + ({ full: 'highlights on', half: 'fewer hints', none: 'no hints \u2014 real mastery' }[assist]) + '</p></div>');
  const next = () => { if (i >= items.length){ finishSession(right, items.length, opt); return; } const [t, it] = items[i++]; prog((i) + ' / ' + items.length); blunderQuestion(t, it, { assist, kind: opt.kind }, ok => { if (ok) right++; next(); }); };
  next();
}
function finishSession(right, n, opt){
  say('<b>Session done: ' + right + ' / ' + n + '.</b> ' + (right >= n * 0.8 ? 'Excellent focus!' : right >= n * 0.5 ? 'Good work \u2014 keep looking before you move.' : 'Tricky set. The checklist gets easier every day.'), 'win');
  ctl([{ html: 'Done', cls: 'go', on: () => { if (opt.onDone) opt.onDone(right, n); else (opt.back || window.App.home)(); } }]);
}

/* ---------- Chess Kingdom (Faye): 10 levels, each demo -> guided -> mastery ---------- */
const KINGDOM = [
  { n: 1,  name: 'The Moving Castle',   emoji: '\u{1F3F0}', goal: 'Move every piece correctly', skills: ['moves.pawn','moves.knight','moves.bishop','moves.rook','moves.queen','moves.king'] },
  { n: 2,  name: 'Treasure Hunt',       emoji: '\u{1F48E}', goal: 'Capture undefended pieces', skills: ['capture.free'] },
  { n: 3,  name: 'The Rescue',          emoji: '\u{1F6DF}', goal: 'Rescue pieces under attack', skills: ['rescue'] },
  { n: 4,  name: 'Spy Mission',         emoji: '\u{1F575}', goal: 'See what the opponent threatens', skills: ['threat.last','threat.hanging'] },
  { n: 5,  name: 'Royal Guard',         emoji: '\u{1F6E1}', goal: 'Protect the king', skills: ['king.safe','check.escape'] },
  { n: 6,  name: 'Checkmate Tower',     emoji: '\u{1F5FC}', goal: 'Deliver checkmate in one', skills: ['mate1'] },
  { n: 7,  name: 'Fork in the Road',    emoji: '\u{1F374}', goal: 'Spot simple tactics', skills: ['fork','pin','mate2'] },
  { n: 8,  name: 'The Final Chase',     emoji: '\u{1F451}', goal: 'Basic endgame checkmates', skills: ['eg.kq','eg.kr','eg.stalemate'] },
  { n: 9,  name: 'Little Battles',      emoji: '\u2694\uFE0F', goal: 'Play simplified games', skills: ['eg.ahead','eg.promote'] },
  { n: 10, name: 'Champion\u2019s Gate', emoji: '\u{1F3C6}', goal: 'Play complete games on your own', skills: ['game.full'] }
];
function kingdomState(n){ const k = C.kid().kingdom; return k.progress[n] || (k.progress[n] = { demo: false, guided: 0, mastery: 0, masteryTries: 0, passed: false }); }
function kingdomUnlocked(n){ return n === 1 || kingdomState(n - 1).passed; }
function kingdomMap(){
  const el = $('#stage'); el.innerHTML = '<div class="stagehead"><button class="back" id="kBack">\u2190</button><h2>\u{1F3F0} Chess Kingdom</h2></div><p class="lead">Ten missions. Watch, then try with help, then prove it alone.</p><div class="worlds" id="kWorlds"></div>';
  $('#kBack').onclick = window.App.home;
  const w = $('#kWorlds');
  for (const L of KINGDOM){
    const st = kingdomState(L.n); const open = kingdomUnlocked(L.n);
    const d = document.createElement('button'); d.className = 'world ' + (open ? '' : 'locked') + (st.passed ? ' done' : '');
    d.innerHTML = '<span class="emoji">' + (open ? L.emoji : '\u{1F512}') + '</span><span class="t"><b>Level ' + L.n + ' \u00B7 ' + L.name + '</b><small>' + L.goal + '</small></span><span class="pips">' + ['demo', 'guided', 'mastery'].map(k => '<i class="' + ((k === 'demo' && st.demo) || (k === 'guided' && st.guided >= 4) || (k === 'mastery' && st.passed) ? 'on' : '') + '"></i>').join('') + '</span>';
    if (open) d.onclick = () => kingdomLevel(L.n);
    w.appendChild(d);
  }
}
function kingdomLevel(n){
  const L = KINGDOM[n - 1]; const st = kingdomState(n);
  const el = $('#stage'); el.innerHTML = '<div class="stagehead"><button class="back" id="kBack">\u2190</button><h2>' + L.emoji + ' Level ' + n + ': ' + L.name + '</h2></div><p class="lead">' + L.goal + '</p><div class="row col" id="kSteps"></div>';
  $('#kBack').onclick = kingdomMap;
  const steps = $('#kSteps');
  const mk = (html, cls, on, dis) => { const b = document.createElement('button'); b.className = 'pill big ' + cls; b.innerHTML = html; b.disabled = !!dis; b.onclick = on; steps.appendChild(b); };
  mk('\u{1F3AC} <b>Watch</b><small>See how it works' + (st.demo ? ' \u2713' : '') + '</small>', st.demo ? 'done' : '', () => kingdomDemo(n));
  mk('\u{1F91D} <b>Try with help</b><small>Hints on \u00B7 ' + Math.min(st.guided, 4) + '/4' + (st.guided >= 4 ? ' \u2713' : '') + '</small>', st.guided >= 4 ? 'done' : '', () => kingdomPlay(n, 'guided'), !st.demo && n > 1 && n < 9);
  mk('\u2B50 <b>Prove it alone</b><small>No hints \u00B7 ' + (st.passed ? 'passed \u2713' : 'need 5 of 6') + '</small>', st.passed ? 'done' : 'go', () => kingdomPlay(n, 'mastery'), st.guided < 4 && n < 9 && n > 1);
}
/* visual demonstrations: short scripted animations on the board */
async function kingdomDemo(n){
  const S = stage('Watch: Level ' + n, { back: () => kingdomLevel(n) }); S.board.opt.frozen = true; let stop = false; S.onLeave = () => stop = true;
  const play = async (fen, moves, texts) => { S.board.load(fen); for (let i = 0; i < moves.length && !stop; i++){ say(texts[i] || ''); await sleep(1500); if (stop) return; S.board.playUci(moves[i]); await sleep(900); } };
  const mark = (sqs, cls) => sqs.forEach(s => S.board.addMark(s, cls));
  const D = {
    1: async () => { S.board.load('8/8/8/8/3N4/8/8/8 w - - 0 1'); say('A <b>knight</b> jumps in an L shape: two squares one way, one square sideways. It can jump over pieces!'); mark(['b3','b5','c2','c6','e2','e6','f3','f5'], 'good'); await sleep(2600); S.board.load('8/8/8/8/3B4/8/8/8 w - - 0 1'); say('A <b>bishop</b> slides diagonally as far as it likes.'); mark(['a1','b2','c3','e5','f6','g7','h8','a7','b6','c5','e3','f2','g1'], 'good'); await sleep(2600); S.board.load('8/8/8/8/3R4/8/8/8 w - - 0 1'); say('A <b>rook</b> slides in straight lines.'); mark(['d1','d2','d3','d5','d6','d7','d8','a4','b4','c4','e4','f4','g4','h4'], 'good'); await sleep(2600); S.board.load('8/8/8/8/3Q4/8/8/8 w - - 0 1'); say('The <b>queen</b> does both: straight and diagonal.'); mark(['d1','d2','d3','d5','d6','d7','d8','a4','b4','c4','e4','f4','g4','h4','a1','b2','c3','e5','f6','g7','h8','a7','b6','c5','e3','f2','g1'], 'good'); await sleep(2600); S.board.load('8/8/8/8/3K4/8/8/8 w - - 0 1'); say('The <b>king</b> moves one square in any direction. Keep him safe!'); mark(['c3','c4','c5','d3','d5','e3','e4','e5'], 'good'); await sleep(2600); await play('8/8/8/8/8/8/3P4/8 w - - 0 1', ['d2d4'], ['A <b>pawn</b> moves forward one square \u2014 or two on its first move. It captures diagonally.']); S.board.load('8/8/8/8/2p1p3/3P4/8/8 w - - 0 1'); mark(['c4','e4'], 'danger'); say('See the pawn on d3? It can capture <b>diagonally</b> on c4 or e4, but not straight ahead.'); await sleep(2500); },
    2: async () => { S.board.load('4k3/8/8/3n4/8/8/8/4K2B w - - 0 1'); mark(['d5'], 'danger'); say('Is that knight <b>defended</b>? Look: nothing protects d5. It is <b>free</b>!'); await sleep(2200); S.board.playUci('h1d5'); say('Take it! A free piece is the best gift in chess.', 'win'); await sleep(2000); S.board.load('4k3/8/4p3/3n4/8/8/8/4K2B w - - 0 1'); mark(['d5'], 'danger'); mark(['e6'], 'good'); say('Now the pawn on e6 <b>guards</b> the knight. If the bishop takes, the pawn takes back. Not free \u2014 so count first!'); await sleep(3000); },
    3: async () => { S.board.load('4k3/8/8/8/8/5n2/8/R3K3 w - - 0 1'); mark(['f3'], 'danger'); say('Oh no \u2014 the knight on f3 attacks our rook on a1? No wait, it attacks <b>e1</b>! Check! But also: is anything of ours attacked?'); await sleep(2000); S.board.load('4k3/8/8/8/8/5n2/8/4K1R1 w - - 0 1'); mark(['g1'], 'danger'); mark(['f3'], 'pick2'); say('The knight attacks our rook on <b>g1</b>. Three ways to rescue: <b>move it</b>, <b>defend it</b>, or <b>capture the attacker</b>.'); await sleep(2800); S.board.playUci('g1g3'); say('Here the rook moves away and even attacks the knight back. Rescued!', 'win'); await sleep(2000); },
    4: async () => { S.board.load('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 3 2'); S.board.last = { from: 'g1', to: 'f3' }; S.board.render(); mark(['e5'], 'danger'); say('White just played <b>Nf3</b>. Always ask: <b>what does that move threaten?</b> The knight now attacks e5.'); await sleep(2800); S.board.playUci('b8c6'); say('Black defends the pawn with a developing move. Threat spotted, threat handled.', 'win'); await sleep(2000); },
    5: async () => { S.board.load('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2'); say('White has weakened the king with f3 and g4. Can you see the mate?'); await sleep(2000); S.board.playUci('d8h4'); mark(['h4','g3','f2','e1'], 'danger'); say('<b>Checkmate!</b> The king cannot escape. The lesson: keep the pawns in front of your king at home, and castle early.', 'oops'); await sleep(2600); S.board.load('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'); await play(S.board.g.fen(), ['g1f3','b8c6','f1c4','g8f6','e1g1'], ['Develop a knight\u2026','\u2026','\u2026a bishop\u2026','\u2026','\u2026and <b>castle</b>. The king is tucked away behind three pawns. Safe!']); },
    6: async () => { S.board.load('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'); say('Checkmate in one: the king must be in check <b>and</b> have no escape. Look at the back rank\u2026'); await sleep(2200); S.board.playUci('a1a8'); mark(['f7','g7','h7'], 'danger'); say('<b>Ra8#</b> The king\u2019s own pawns block its escape. Back-rank mate!', 'win'); await sleep(2500); },
    7: async () => { S.board.load('r3k3/8/8/8/8/8/8/3NK3 w - - 0 1'); say('A <b>fork</b>: one piece attacks two things at once.'); await sleep(1800); S.board.playUci('d1c3'); await sleep(600); S.board.playUci('e8d8'); S.board.playUci('c3b5'); await sleep(300); S.board.load('r2k4/8/8/1N6/8/8/8/4K3 w - - 0 1'); S.board.playUci('b5c7'); mark(['d8','a8'], 'danger'); say('<b>Nc7+</b> \u2014 check to the king and attack on the rook. The king must move, and the rook is lost. Forks win material.', 'win'); await sleep(2800); },
    8: async () => { await play('8/8/8/3k4/8/8/8/Q3K3 w - - 0 1', ['a1a4','d5e5','e1e2','e5d5','e2d3','d5e5','a4b5','e5f6','d3e4','f6g6','e4f4','g6h6','b5g5'], ['Queen and king together. Rule one: <b>make a box</b>. The queen a knight-jump away from the king shrinks the box.', '', 'Bring your king closer.', '', 'Closer again\u2026', '', 'Shrink the box.', '', 'King helps.', '', 'King to the edge of the box.', '', 'The king is on the edge. Now mate \u2014 and <b>never</b> take the last square away without check, or it is stalemate!']); },
    9: async () => { S.board.load('4k3/pppp1ppp/8/8/8/8/PPPP1PPP/3QK3 w - - 0 1'); say('When you are far ahead, the plan is simple: <b>keep your pieces safe, trade, push a pawn, promote</b>. No tricks needed.'); await sleep(3000); },
    10: async () => { S.board.load('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); say('A whole game, on your own. Before <b>every</b> move: king safe? threat? my pieces? my square? capture? Then play. You are ready.'); await sleep(3000); }
  };
  await D[n](); if (stop) return; kingdomState(n).demo = true; C.save();
  say('<b>Now you try!</b>', 'win'); ctl([{ html: 'Try with help \u25B8', cls: 'go', on: () => kingdomPlay(n, 'guided') }, { html: 'Back', on: () => kingdomLevel(n) }]);
}
/* one puzzle in seven is reserved for assessments and never used in training */
function allLi(){ if (!allLi.cache) allLi.cache = B().li.map((s, i) => unpackLi(s, i)); return allLi.cache; }
function liByTheme(themes, maxR, minR, assess){ return allLi().filter(p => p.assess === !!assess && p.rating <= (maxR || 9999) && p.rating >= (minR || 0) && themes.some(t => p.theme === t || p.themes.includes(t))); }
function unpackLi(s, i){ const [fen, line, rating, theme, eg, alt, themes] = s.split('|'); return { fen, line: line.split(' '), rating: +rating, theme, eg, alt, themes: themes ? themes.split(',') : [], key: 'li:' + fen, assess: (i || 0) % 7 === 0 }; }
function liLineUci(p){ const g = new R.Chess(p.fen); return p.line.map(san => { const m = g.move(san); return m ? R.uciOf(m) : null; }).filter(Boolean); }
function kingdomPlay(n, mode){
  const guided = mode === 'guided'; const st = kingdomState(n); const L = KINGDOM[n - 1];
  if (n >= 8){ // engine-opposed levels
    if (n === 8) return endgameMenu({ who: 'faye', back: () => kingdomLevel(n), ids: ['kq1','kq2','kr1','kr2','st1','st2'], onWin: () => { st.guided++; if (st.guided >= 2 && !st.passed){ st.passed = true; } C.save(); } });
    if (n === 9) return playGame({ setup: pick(['4k3/pppp1ppp/8/8/8/8/PPPP1PPP/3QK3 w - - 0 1', '4k3/pppp1ppp/8/8/8/8/PPPP1PPP/R3K2R w KQ - 0 1', 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', '3qk3/pppppppp/8/8/8/8/PPPPPPPP/3QK3 w - - 0 1']), style: 'beginner', elo: 600, assist: guided, title: 'Little Battle', back: () => kingdomLevel(n), onEnd: res => { if (res === 'win'){ st.guided++; st.mastery++; if (st.mastery >= 2) st.passed = true; } C.save(); C.record('eg.ahead', res === 'win', guided, { kind: 'game' }); } });
    if (n === 10) return playGame({ style: 'beginner', elo: 700, assist: false, title: 'Champion\u2019s Gate', back: () => kingdomLevel(n), onEnd: res => { st.mastery++; if (res === 'win') st.guided++; if (st.guided >= 2) st.passed = true; C.save(); C.record('game.full', res === 'win', false, { kind: 'game' }); } });
  }
  const S = stage((guided ? '\u{1F91D} ' : '\u2B50 ') + L.name, { back: () => kingdomLevel(n) });
  const N = guided ? 4 : 6; let i = 0, right = 0;
  const items = [];
  const bank = B();
  const pool = (arr, keyf) => { const u = C.unseen(arr, keyf); return shuffle(u.length >= N ? u : arr).slice(0, N); };
  if (n === 1){ const pieces = ['pawn','knight','bishop','rook','queen','king']; for (let k = 0; k < N; k++){ const pc = pieces[k % 6]; const opts = bank.l1.filter(x => x.piece === pc); items.push(['l1', pick(opts)]); } }
  else if (n === 2) items.push(...pool(bank.l2, x => 'l2:' + x.fen).map(x => ['l2', x]));
  else if (n === 3) items.push(...pool(bank.l3, x => 'l3:' + x.fen).map(x => ['l3', x]));
  else if (n === 4){ for (let k = 0; k < N; k++){ const t = k % 2 ? 'q2' : 'q3'; items.push([t, pick(bank[t])]); } }
  else if (n === 5){ for (let k = 0; k < N; k++){ if (k % 2){ items.push(['q1', pick(bank.q1)]); } else items.push(['l5', pick(bank.l5)]); } }
  else if (n === 6){ const li = liByTheme(['Mate in 1'], 1000); items.push(...pool(bank.l6.concat(li.map(p => ({ fen: p.fen, ans: liLineUci(p).slice(0, 1), hl: [], key: p.key }))), x => 'l6:' + x.fen).map(x => ['l6', x])); }
  else if (n === 7){ const li = liByTheme(['Fork', 'Back rank', 'Mate in 2', 'fork', 'pin'], 1050); items.push(...pool(li, p => p.key).map(p => ['li', p])); }
  const next = () => {
    if (i >= items.length){
      if (guided){ st.guided += right; } else { st.masteryTries++; if (right >= 5){ st.passed = true; } }
      C.save();
      say(right >= (guided ? 3 : 5) ? '<b>' + right + ' / ' + items.length + ' \u2014 ' + (guided ? 'great practice!' : 'Level ' + n + ' complete! \u{1F3C6}') + '</b>' : '<b>' + right + ' / ' + items.length + '.</b> ' + (guided ? 'Keep practising with help, then try alone.' : 'Not yet \u2014 practise with help once more, then come back.'), right >= 5 ? 'win' : '');
      if (!guided && right >= 5) confetti();
      ctl([{ html: 'Back to the map', cls: 'go', on: kingdomMap }, { html: 'Again', on: () => kingdomPlay(n, mode) }]); return;
    }
    const [t, it] = items[i++]; prog(i + ' / ' + items.length);
    const onDone = ok => { if (ok) right++; next(); };
    if (t === 'l1'){ // move the piece to every star
      const g = new R.Chess(it.fen); S.board.opt.frozen = false; S.board.opt.dots = guided; S.board.opt.onTap = null; S.board.setFlip(false); S.board.load(it.fen);
      const stars = new Set(it.stars); const got = new Set(); let wrong = 0;
      it.stars.forEach(s => S.board.addMark(s, 'star')); S.board.render();
      say('Move the <b>' + it.piece + '</b> to collect every \u2B50. Only real ' + it.piece + ' moves count!');
      S.board.opt.canMove = alg => alg === it.from;
      S.board.opt.onMove = m => {
        const to = m.uci.slice(2, 4);
        if (stars.has(to)){ got.add(to); say(pick(PRAISE) + ' ' + got.size + ' / ' + stars.size, 'win'); } else { wrong++; say('That is a legal ' + it.piece + ' move, but no star there. Try another square.'); }
        S.board.undo(); S.board.last = null; stars.forEach(s => { if (!got.has(s)) S.board.addMark(s, 'star'); }); S.board.render();
        if (got.size === stars.size){ S.board.opt.onMove = null; S.board.opt.canMove = null; const ok = wrong <= 1; C.record('moves.' + it.piece, ok, guided, { kind: 'train' }); C.bump(ok); say('<b>All stars collected!</b>', 'win'); confetti(); ctl([{ html: 'Next \u25B8', cls: 'go', on: () => onDone(ok) }]); }
      };
      // illegal attempts are simply not possible on the board; count taps on the wrong piece as a gentle reminder
      ctl([]);
    } else if (t === 'l2' || t === 'l3' || t === 'l5' || t === 'l6'){
      const prompts = { l2: 'Something is <b>free</b>. Take it!', l3: 'Your ' + (it.piece ? PN[new R.Chess(it.fen).get(it.piece).toLowerCase()] + ' on ' + it.piece : 'piece') + ' is in danger. <b>Rescue it!</b>', l5: '<b>Check!</b> Get your king out of danger without losing a piece.', l6: '<b>Checkmate in one.</b> Find it!' };
      const skills = { l2: 'capture.free', l3: 'rescue', l5: 'check.escape', l6: 'mate1' };
      movePuzzle({ fen: it.fen, accept: it.ans, prompt: prompts[t], why: it.why || '', assist: guided ? { hl: it.hl || [], dots: true } : null, skill: skills[t], key: t + ':' + it.fen, kind: guided ? 'train' : 'unfamiliar', onDone });
    } else if (t === 'q1' || t === 'q2' || t === 'q3'){
      blunderQuestion(t, it, { assist: guided ? 'full' : 'none' }, onDone);
    } else if (t === 'li'){
      const line = liLineUci(it); const sk = it.themes.includes('pin') ? 'pin' : (it.theme === 'Fork' || it.themes.includes('fork')) ? 'fork' : 'mate2';
      movePuzzle({ fen: it.fen, line, accept: [line[0]].concat(it.alt ? [it.alt] : []), prompt: ({ fork: 'Find the <b>fork</b>: one move, two targets.', pin: 'Find the <b>pin</b> or the winning move.', mate2: '<b>Checkmate in two.</b> First move?' })[sk], why: '', assist: guided ? { dots: true } : null, skill: sk, key: it.key, kind: guided ? 'train' : 'unfamiliar', onDone });
    }
  };
  next();
}
function kingdomWarmup(onDone){ // 3-minute visual warm-up: fast "tap the attacked piece" items
  blunderSession({ n: 6, types: ['q3', 'q1', 'q2'], title: '\u{1F440} Warm-up', assist: 'full', onDone: (r, n) => onDone && onDone(r, n) });
}

/* ---------- tactics academy (Philip) ---------- */
const THEME_SKILL = { 'Fork': 'tac.fork', 'fork': 'tac.fork', 'pin': 'tac.pin', 'skewer': 'tac.skewer', 'Discovered attack': 'tac.discovered', 'double attack': 'tac.double', 'deflection': 'tac.deflection', 'decoy': 'tac.decoy', 'removing the defender': 'tac.removedefender', 'overloading': 'tac.overload', 'Back rank': 'tac.backrank', 'zwischenzug': 'tac.zwischenzug', 'Mate in 1': 'tac.mate', 'Mate in 2': 'tac.mate', 'Mate in 3': 'tac.mate', 'mate': 'tac.mate', 'Promotion': 'tac.double', 'Quiet move': 'tac.defence', 'Capture': 'tac.double', 'Check': 'tac.double' };
const THEMES_UI = [['tac.fork','Forks',['Fork','fork']],['tac.pin','Pins',['pin']],['tac.skewer','Skewers',['skewer']],['tac.discovered','Discovered attacks',['Discovered attack']],['tac.double','Double attacks',['double attack']],['tac.deflection','Deflection',['deflection']],['tac.decoy','Decoy',['decoy']],['tac.removedefender','Removing the defender',['removing the defender']],['tac.overload','Overloading',['overloading']],['tac.backrank','Back rank',['Back rank']],['tac.zwischenzug','Zwischenzug',['zwischenzug']],['tac.mate','Mating combinations',['Mate in 2','Mate in 3','mate']],['tac.defence','Defensive tactics',['defend']],['tac.notactic','No tactic here',['notactic']],['tac.trap','The obvious move fails',['trap']]];
function internalRating(){ const r = C.kid().rating; return r.internal || (C.who() === 'philip' ? 1100 : 700); }
function updateRating(puzzleRating, ok){ const r = C.kid().rating; const cur = internalRating(); const k = r.n < 20 ? 40 : 24; const exp = 1 / (1 + Math.pow(10, (puzzleRating - cur) / 400)); r.internal = Math.round(Math.max(400, Math.min(2800, cur + k * ((ok ? 1 : 0) - exp)))); r.n++; C.save(); }
function pickPuzzles(skillId, n, opt){
  opt = opt || {}; const t = THEMES_UI.find(x => x[0] === skillId); const tags = t ? t[2] : [];
  if (tags[0] === 'defend' || tags[0] === 'notactic' || tags[0] === 'trap'){ const arr = B()[tags[0]]; const u = C.unseen(arr, x => tags[0] + ':' + x.fen); return shuffle(u.length >= n ? u : arr).slice(0, n).map(x => Object.assign({ kind: tags[0] }, x)); }
  const r = opt.rating || internalRating(); const lo = r - 150, hi = r + 200;
  let pool = liByTheme(tags, hi, lo); if (pool.length < n * 2) pool = liByTheme(tags, hi + 300, lo - 300); if (!pool.length) pool = liByTheme(tags, 9999, 0);
  const u = C.unseen(pool, p => p.key); return shuffle(u.length >= n ? u : pool).slice(0, n).map(p => Object.assign({ kind: 'li' }, p));
}
async function altCheckEngine(fen, uci){ // accept a different move if Stockfish says it is as good (same mate or within 40cp of best)
  try { const r = await C.SF.analyse(fen, { depth: 12, multipv: 4 }); const best = r.lines[0]; const mine = r.lines.find(l => l.move === uci); if (!best || !mine) return false; if (best.mate !== null) return mine.mate !== null && mine.mate > 0 && mine.mate <= best.mate; return best.cp - mine.cp <= 40 && mine.cp > 150; } catch(e){ return false; }
}
function tacticsSession(opt){
  opt = Object.assign({ n: 8, kind: 'train', title: 'Tactics' }, opt || {});
  const S = stage(opt.title, { back: opt.back });
  const items = opt.items || (opt.skills || ['tac.fork']).flatMap(s => pickPuzzles(s, Math.ceil(opt.n / (opt.skills || [1]).length)));
  let i = 0, right = 0; const list = shuffle(items).slice(0, opt.n);
  const next = () => {
    if (i >= list.length){ say('<b>' + right + ' / ' + list.length + '</b> \u00B7 internal estimate now ' + internalRating() + ' <span class="tiny">(training estimate, not an official rating)</span>', 'win'); ctl([{ html: 'Done', cls: 'go', on: () => opt.onDone ? opt.onDone(right, list.length) : (opt.back || window.App.home)() }]); return; }
    const p = list[i++]; prog(i + ' / ' + list.length);
    const onDone = ok => { if (ok) right++; next(); };
    if (p.kind === 'li'){
      const line = liLineUci(p); const sk = opt.skillFor ? opt.skillFor(p) : (THEME_SKILL[p.themes.find(t => THEME_SKILL[t]) || p.theme] || 'tac.double');
      const predict = opt.predict !== false && line.length >= 3;
      const toMove = p.fen.split(' ')[1] === 'w' ? '\u26AA White to move' : '\u26AB Black to move';
      const reveal = () => side('<div class="meta"><b>' + toMove + '</b><br><b>' + esc(p.theme) + '</b>' + (p.themes.length ? '<br><span class="tiny">' + esc(p.themes.join(', ')) + '</span>' : '') + '<br><span class="tiny">Puzzle rating ' + p.rating + '</span></div>');
      side('<div class="meta"><b>' + toMove + '</b><br><span class="tiny">Theme hidden \u2014 in a tournament nobody tells you what to look for.</span></div>');
      movePuzzle({ fen: p.fen, line, accept: [line[0]].concat(p.alt ? [p.alt] : []), prompt: (predict ? 'Find the best move. Then you will be asked for the opponent\u2019s <b>strongest reply</b>.' : toMove + '. Find the best move.'), altCheck: (u, g) => altCheckEngine(p.fen, u), skill: sk, key: p.key, kind: opt.kind, onResult: reveal, onDone: ok => { updateRating(p.rating, ok); onDone(ok); }, onWrong: () => {} , showAnswer: true });
      if (predict){ // intercept after first move: ask to predict the reply before it is played
        const orig = S.board.opt.onMove; S.board.opt.onMove = async m => {
          const first = m.uci === line[0] || m.uci.slice(0, 4) === line[0].slice(0, 4);
          if (!first){ return orig(m); }
          S.board.opt.onMove = null; S.board.opt.frozen = false; S.board.opt.dots = false;
          say('Good. Now <b>play the opponent\u2019s strongest reply</b> for them.');
          const g2 = S.board.g; const reply = line[1];
          S.board.opt.onMove = m2 => { const ok = m2.uci === reply || m2.uci.slice(0, 4) === reply.slice(0, 4); if (!ok){ S.board.undo(); say('That is not the toughest defence. The opponent would rather play <b>' + esc(R.sanOfUci(new R.Chess(S.board.g.fen()), reply)) + '</b>.', 'oops'); S.board.playUci(reply); C.record('calc.2', false, false, { kind: opt.kind }); } else { say('<b>Right, that is the best defence.</b> Now finish it.', 'win'); C.record('calc.2', true, false, { kind: opt.kind }); }
            // continue the line from ply 2 with the generic runner
            S.board.opt.onMove = async m3 => { const idx = 2; const rest = line.slice(idx); const ok3 = m3.uci === rest[0] || m3.uci.slice(0, 4) === rest[0].slice(0, 4); if (!ok3){ S.board.undo(); say('Not that. Look for the forcing move.', 'oops'); return; } for (let k = 1; k < rest.length; k++){ await sleep(350); S.board.playUci(rest[k]); if (k + 1 < rest.length){ say('Keep going.'); await new Promise(res => { S.board.opt.onMove = m4 => { const okk = m4.uci === rest[k + 1] || m4.uci.slice(0, 4) === rest[k + 1].slice(0, 4); if (!okk){ S.board.undo(); say('Not that one.', 'oops'); return; } res(); }; }); k++; } }
              S.board.opt.onMove = null; S.board.opt.frozen = true; say('<b>' + pick(PRAISE) + '</b> Line complete.', 'win'); confetti(); reveal(); C.record(sk, true, false, { kind: opt.kind, key: p.key }); C.markSeen(p.key); C.bump(true); updateRating(p.rating, true); ctl([{ html: 'Next \u25B8', cls: 'go', on: () => onDone(true) }]); };
          };
        };
      }
    } else if (p.kind === 'trap'){
      side('<div class="meta"><b>Careful!</b><br><span class="tiny">Sometimes the obvious capture is a trap.</span></div>');
      movePuzzle({ fen: p.fen, accept: p.ans.concat(p.alt || []), prompt: 'Find the best move. <b>Warning:</b> one tempting capture here loses.', why: p.why + ' Best was ' + p.bestSan + '.', altCheck: (u) => altCheckEngine(p.fen, u), skill: 'tac.trap', key: 'trap:' + p.fen, kind: opt.kind, onWrong: (u) => { if (u === p.bait) note('<b>' + esc(p.baitSan) + '?</b> The refutation: <b>' + esc(p.refute.join(' ')) + '</b>'); }, onDone });
    } else if (p.kind === 'notactic'){
      say('Is there a tactic here, or not?'); const S2 = STAGE;
      movePuzzle({ fen: p.fen, accept: p.ans, prompt: '<b>Tactic or no tactic?</b> If you see a winning check or capture, play it. If not, tap \u201CNo tactic\u201D and play a calm move.', why: p.why, altCheck: (u) => altCheckEngine(p.fen, u), skill: 'tac.notactic', key: 'notactic:' + p.fen, kind: opt.kind, onDone });
      ctl([{ html: 'No tactic \u2014 I\u2019ll improve a piece', on: () => { say('<b>Correct, no tactic.</b> Now play a quiet improving move, e.g. ' + esc(p.bestSan) + '.', 'win'); } }]);
    } else if (p.kind === 'defend'){
      side('<div class="meta"><b>Defend!</b><br><span class="tiny">Your opponent threatens something. Find the move that holds.</span></div>');
      movePuzzle({ fen: p.fen, accept: p.ans, prompt: 'Your opponent has a <b>threat</b>. Find the move that meets it.', why: p.why, altCheck: (u) => altCheckEngine(p.fen, u), skill: 'tac.defence', key: 'defend:' + p.fen, kind: opt.kind, onDone });
    }
  };
  next();
}

/* ---------- calculation laboratory (Philip): enter the whole line without moving pieces ---------- */
function calcLab(opt){
  opt = Object.assign({ n: 5, kind: 'train', title: '\u{1F9EA} Calculation Lab' }, opt || {});
  const S = stage(opt.title, { back: opt.back }); const depth = C.kid().calc.depth || 2; // in our moves
  const minPlies = depth * 2 - 1; const r = internalRating();
  let pool = allLi().filter(p => !p.assess && p.line.length >= minPlies && p.line.length <= minPlies + 2 && p.rating <= r + 250 && p.rating >= r - 250);
  if (pool.length < 10) pool = allLi().filter(p => !p.assess && p.line.length >= minPlies);
  const list = shuffle(C.unseen(pool, p => p.key)).slice(0, opt.n); let i = 0, right = 0;
  const blind = !!opt.blind;
  side('<div class="meta"><b>Depth: ' + depth + ' moves</b><br><span class="tiny">The pieces will not move. Tap from-square then to-square for each move of the line, your moves and the opponent\u2019s best replies.</span>' + (blind ? '<br><span class="tiny">Blindfold: the pieces hide after 8 seconds.</span>' : '') + '</div>');
  const next = () => {
    if (i >= list.length){ const k = C.kid(); if (right >= 4 && depth < 4){ k.calc.depth = depth + 1; } else if (right <= 1 && depth > 2){ k.calc.depth = depth - 1; } C.save(); say('<b>' + right + ' / ' + list.length + '.</b> Next time: ' + k.calc.depth + ' moves deep.', 'win'); ctl([{ html: 'Done', cls: 'go', on: () => opt.onDone ? opt.onDone(right, list.length) : (opt.back || window.App.home)() }]); return; }
    const p = list[i++]; prog(i + ' / ' + list.length); const line = liLineUci(p); const g = new R.Chess(p.fen);
    S.board.opt.frozen = true; S.board.opt.dots = false; S.board.setFlip(g.turn === 'b'); S.board.load(p.fen);
    let from = null, idx = 0; const entered = [];
    const sim = new R.Chess(p.fen);
    const skill = depth >= 4 ? 'calc.4' : depth === 3 ? 'calc.3' : 'calc.2';
    const refresh = () => note('<b>Your line:</b> ' + (entered.length ? entered.join(' ') : '\u2014') + ' <span class="tiny">(' + Math.ceil((line.length - idx) / 2) + ' of your moves to go)</span>');
    say((g.turn === 'w' ? 'White' : 'Black') + ' to play and win. <b>Calculate the whole line in your head</b>, then enter it: your move, their best reply, your move\u2026');
    refresh();
    if (blind) setTimeout(() => { if (STAGE === S && idx < line.length) S.el.querySelector('#stBoard').classList.add('blind'); }, 8000);
    S.board.opt.onTap = alg => {
      if (idx >= line.length) return true;
      if (!from){ from = alg; S.board.addMark(alg, 'pick'); return true; }
      const uci = from + alg; S.board.marks = {}; S.board.render(); const want = line[idx]; from = null;
      const m = R.moveFromUci(sim, uci);
      if (!m){ say('That is not a legal move in the position you should be imagining. Picture the board after ' + (entered.join(' ') || 'nothing') + '.', 'oops'); return true; }
      const ok = uci.slice(0, 4) === want.slice(0, 4);
      if (!ok){
        if (idx % 2 === 1){ say('The opponent has a stronger reply: <b>' + esc(R.sanOfUci(sim, want)) + '</b>. Your line is cut short.', 'oops'); }
        else say('Not the strongest. Think again: forcing moves first (checks, captures, threats).', 'oops');
        C.record(skill, false, false, { kind: opt.kind, key: p.key }); C.markSeen(p.key); C.bump(false);
        S.el.querySelector('#stBoard').classList.remove('blind');
        ctl([{ html: 'Show the line', on: () => { const h = new R.Chess(p.fen); const sans = line.map(u => { const mm = R.moveFromUci(h, u); const s = h.toSan(mm, h.moves()); h.applyMove(mm); return s; }); note('<b>The line:</b> ' + sans.join(' ')); S.board.opt.frozen = true; (async () => { for (const u of line){ await sleep(700); S.board.playUci(u); } })(); } }, { html: 'Next \u25B8', cls: 'go', on: next }]);
        idx = line.length; return true;
      }
      entered.push(sim.toSan(m, sim.moves())); sim.applyMove(m); idx++; refresh();
      if (idx >= line.length){ S.el.querySelector('#stBoard').classList.remove('blind'); say('<b>Perfect calculation.</b> Watch it play out.', 'win'); confetti(); right++; C.record(skill, true, false, { kind: opt.kind, key: p.key }); if (blind) C.record('calc.blind', true, false, { kind: opt.kind }); C.markSeen(p.key); C.bump(true); (async () => { for (const u of line){ await sleep(600); S.board.playUci(u); } })(); ctl([{ html: 'Next \u25B8', cls: 'go', on: next }]); }
      else say(idx % 2 ? 'Now the opponent\u2019s <b>best reply</b>.' : 'And your next move?');
      return true;
    };
    ctl([]);
  };
  next();
}

/* ---------- endgame academy: demonstrate technique against the engine ---------- */
function endgameMenu(opt){
  opt = opt || {}; const who = opt.who || C.who();
  const el = $('#stage'); el.innerHTML = '<div class="stagehead"><button class="back" id="eBack">\u2190</button><h2>\u{1F451} Endgame Academy</h2></div><p class="lead">You must actually win (or hold) the position against the computer. Knowing the first move is not enough.</p><div class="worlds" id="eList"></div>';
  $('#eBack').onclick = opt.back || window.App.home;
  const list = B().endgames.filter(e => e.who === who && (!opt.ids || opt.ids.includes(e.id)) && e.verified);
  for (const e of list){
    const st = C.kid().skills['eg:' + e.id]; const won = st && st.attempts.some(a => a.ok);
    const d = document.createElement('button'); d.className = 'world' + (won ? ' done' : ''); d.innerHTML = '<span class="emoji">' + ({ mate: '\u{1F3AF}', win: '\u{1F3C6}', draw: '\u{1F6E1}', 'draw-ok-win': '\u{1F9D0}' }[e.goal]) + '</span><span class="t"><b>' + esc(e.name) + '</b><small>' + ({ mate: 'Checkmate within ' + e.par + (e.par === 1 ? ' move' : ' moves'), win: 'Win within ' + e.par + (e.par === 1 ? ' move' : ' moves'), draw: 'Hold the draw for ' + e.par + (e.par === 1 ? ' move' : ' moves'), 'draw-ok-win': 'Try to promote' }[e.goal]) + (won ? ' \u00B7 done \u2713' : '') + '</small></span>';
    d.onclick = () => endgamePlay(e, opt); $('#eList').appendChild(d);
  }
}
function endgameSkill(e){ const map = { kq: 'eg.kq', kr: 'eg.kr', st: 'eg.stalemate', kp: C.who() === 'faye' ? 'eg.promote' : 'eg.kp', up: 'eg.ahead', lu: 'eg.rook', ph: 'eg.rook', re: 'eg.rook', qp: 'eg.theory', cv: 'eg.convert', df: 'eg.defend', bn: 'eg.kr' }; return map[e.id.slice(0, 2)] || 'eg.theory'; }
function endgamePlay(e, opt){
  const S = stage(e.name, { back: () => endgameMenu(opt), activity: 'endgame' }); const g0 = new R.Chess(e.fen); const us = g0.turn;
  S.board.opt.frozen = false; S.board.opt.dots = C.who() === 'faye'; S.board.setFlip(us === 'b'); S.board.load(e.fen);
  let moves = 0, over = false; const start = Date.now();
  say('<b>' + esc(e.tip) + '</b>'); side('<div class="meta"><b>Goal:</b> ' + ({ mate: 'checkmate', win: 'win', draw: 'hold the draw', 'draw-ok-win': 'promote if you can' }[e.goal]) + '<br><span class="tiny">Par: ' + e.par + (e.par === 1 ? ' move' : ' moves') + '</span><br><span id="egMoves">Moves: 0</span></div>');
  const sk = endgameSkill(e); const key = 'eg:' + e.id;
  const finish = (ok, msg) => { if (over) return; over = true; S.board.opt.onMove = null; S.board.opt.frozen = true; say(msg, ok ? 'win' : 'oops'); if (ok) confetti(); C.record(sk, ok, false, { kind: 'train', key }); C.skill(key); C.record(key, ok, false, { kind: 'train' }); C.bump(ok); if (ok && opt.onWin) opt.onWin(e); ctl([{ html: 'Again', on: () => endgamePlay(e, opt) }, { html: 'Back', cls: 'go', on: () => endgameMenu(opt) }]); };
  const check = () => {
    const g = S.board.g; $('#egMoves').textContent = 'Moves: ' + moves;
    if (g.isCheckmate()){ return finish(g.turn !== us, g.turn !== us ? '<b>Checkmate!</b> Technique proven in ' + moves + ' moves.' : '<b>You were checkmated.</b> Try again.'); }
    if (g.isStalemate()) return finish(e.goal === 'draw', e.goal === 'draw' ? '<b>Stalemate \u2014 draw held!</b>' : '<b>Stalemate!</b> The enemy king had no moves and was not in check. That is a draw, not a win. Always leave the king one square, or give check.');
    if (g.insufficientMaterial() || g.halfmove >= 100 || (g.trackReps && g.repetitionCount() >= 3)) return finish(e.goal === 'draw' || e.goal === 'draw-ok-win', e.goal === 'draw' ? '<b>Draw \u2014 held!</b>' : '<b>Draw.</b> The win slipped away. Watch the demo again and keep the king active.');
    if (e.goal === 'draw' && moves >= e.par){ const m = R.material(g, us); return finish(m >= -1 && !g.inCheck(), m >= -1 ? '<b>Held for ' + e.par + ' moves without losing material. Draw!</b>' : 'You lost material on the way. Try again.'); }
    if ((e.goal === 'mate' || e.goal === 'win') && moves >= e.par * 2) return finish(false, 'Too slow: ' + moves + ' moves and no result. Shrink the box faster, use your king.');
    if (e.goal === 'win' && moves >= e.par){ const m = R.material(g, us); if (m >= 8) return finish(true, '<b>You converted it:</b> a decisive material lead after ' + moves + ' moves.'); }
    return false;
  };
  S.board.opt.onMove = async m => {
    moves++; if (check()) return;
    S.board.opt.frozen = true;
    const g = S.board.g; let reply = null;
    try { const r = await C.SF.analyse(g.fen(), { depth: 14 }); reply = r.best; } catch(err){ reply = R.uciOf(pick(g.moves())); }
    if (over || !reply) return;
    S.board.playUci(reply); S.board.opt.frozen = false; S.board.render();
    if (g.inCheck()) say('Check! Careful.'); check();
  };
  ctl([{ html: 'Give up', on: () => finish(false, 'No worries. Watch the idea again and have another go.') }]);
}

/* ---------- play a game vs a styled opponent ---------- */
function playGame(opt){
  opt = Object.assign({ style: 'tournament', elo: null, assist: false, title: 'Play', setup: null, color: null, clock: null, source: 'academy', noAnalysisUntilEnd: false }, opt || {});
  const style = C.STYLES[opt.style] || C.STYLES.tournament; const elo = opt.elo || C.kid().opp.elo || style.elo;
  const S = stage(opt.title + ' \u00B7 ' + style.emoji + ' ' + style.name, { back: opt.back, activity: 'game', onLeave: () => { if (!over) endGame('abandon'); } });
  const g0 = new R.Chess(opt.setup || undefined); const myColor = opt.color || g0.turn; S.board.opt.frozen = false; S.board.opt.dots = !!opt.assist; S.board.setFlip(myColor === 'b'); S.board.load(g0.fen()); S.board.g.trackReps = true; S.board.g.load(S.board.g.fen());
  const sans = []; const clks = []; let over = false; const started = Date.now();
  const clock = opt.clock ? { w: opt.clock.base, b: opt.clock.base, inc: opt.clock.inc || 0, t: null, last: Date.now() } : null;
  const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const paintClock = () => { if (!clock) return; side('<div class="clock ' + (S.board.g.turn === myColor ? 'me' : '') + '"><div>' + style.emoji + ' ' + fmt(myColor === 'w' ? clock.b : clock.w) + '</div><div class="big">You ' + fmt(myColor === 'w' ? clock.w : clock.b) + '</div></div>' + (opt.checklist ? '<div class="checklist tiny"><b>Before you move</b><ol><li>King safe?</li><li>Last move threat?</li><li>My pieces?</li><li>My square?</li><li>Capture?</li></ol></div>' : '')); };
  if (clock){ clock.t = setInterval(() => { if (over) return; const now = Date.now(); const dt = (now - clock.last) / 1000; clock.last = now; clock[S.board.g.turn] -= dt; paintClock(); if (clock[S.board.g.turn] <= 0){ endGame(S.board.g.turn === myColor ? 'loss' : 'win', 'on time'); } }, 250); S.onLeave = () => { clearInterval(clock.t); if (!over) endGame('abandon'); }; }
  else if (opt.checklist) side('<div class="checklist tiny"><b>Before you move</b><ol><li>King safe?</li><li>Last move threat?</li><li>My pieces?</li><li>My square?</li><li>Capture?</li></ol></div>');
  say('You are <b>' + (myColor === 'w' ? 'White' : 'Black') + '</b> against ' + style.name + '. ' + esc(style.blurb));
  const result = () => { const g = S.board.g; if (g.isCheckmate()) return g.turn === myColor ? 'loss' : 'win'; if (g.isStalemate() || g.insufficientMaterial() || g.halfmove >= 100 || g.repetitionCount() >= 3) return 'draw'; return null; };
  function endGame(res, why){
    if (over) return; over = true; if (clock) clearInterval(clock.t); S.board.opt.onMove = null; S.board.opt.frozen = true; S.board.opt.onTap = null;
    const pgnRes = res === 'win' ? (myColor === 'w' ? '1-0' : '0-1') : res === 'loss' ? (myColor === 'w' ? '0-1' : '1-0') : res === 'draw' ? '1/2-1/2' : '*';
    const k = C.kid();
    if (sans.length >= 4){
      const headers = { Event: opt.event || 'Academy practice', Site: 'Chess Academy', Date: today().replace(/-/g, '.'), White: myColor === 'w' ? k.name : style.name, Black: myColor === 'b' ? k.name : style.name, Result: pgnRes, Opponent: style.name + ' (' + elo + ')' };
      if (opt.setup) headers.FEN = opt.setup, headers.SetUp = '1';
      const game = { id: C.uid(), date: today(), pgn: R.toPgn(headers, sans.map((s, i) => clks[i] != null ? s + ' {[%clk ' + fmt(clks[i]) + ']}' : s), pgnRes), color: myColor, result: res, source: opt.source, opp: opt.style, elo, tc: opt.clock || null, analysed: null, plies: sans.length };
      k.games.unshift(game); if (k.games.length > 200) k.games.length = 200;
      if (opt.adapt !== false && res !== 'abandon'){ const o = k.opp; o.hist = (o.hist || []).concat([res]).slice(-10); const w = o.hist.filter(x => x === 'win').length, l = o.hist.filter(x => x === 'loss').length; if (o.hist.length >= 3 && w >= l + 2) o.elo = Math.min(2400, (o.elo || elo) + 60); else if (o.hist.length >= 3 && l >= w + 2) o.elo = Math.max(400, (o.elo || elo) - 60); }
      C.save();
      say(res === 'win' ? '<b>You won!</b> ' + (why || '') : res === 'loss' ? '<b>Lost this one' + (why ? ' ' + why : '') + '.</b> Every strong player loses games. The win is in the review.' : res === 'draw' ? '<b>Draw.</b>' : 'Game stopped.', res === 'win' ? 'win' : '');
      if (res === 'win') confetti();
      ctl([{ html: '\u{1F50D} Review this game', cls: 'go', on: () => window.Analysis.analyseGame(game, { back: opt.back }) }, { html: 'Play again', on: () => playGame(opt) }, { html: 'Done', on: () => { if (opt.onEnd) opt.onEnd(res, game); (opt.back || window.App.home)(); } }]);
      if (opt.onEnd && res !== 'abandon') { const h = opt.onEnd; opt.onEnd = null; h(res, game); }
    } else { say('Game stopped early \u2014 not saved.'); ctl([{ html: 'Back', on: opt.back || window.App.home }]); }
  }
  const myTurn = () => S.board.g.turn === myColor;
  const engineMove = async () => {
    if (over) return; S.board.opt.frozen = true;
    const g = S.board.g; const t0 = Date.now();
    const uci = await C.opponentMove(g, opt.style, elo);
    if (over) return;
    const think = Math.max(0, 500 - (Date.now() - t0)); await sleep(think);
    if (over || !uci) return;
    const san = S.board.playUci(uci); sans.push(san); if (clock){ clock[R.swap(myColor)] += clock.inc; clks.push(clock[R.swap(myColor)]); }
    S.board.opt.frozen = false; S.board.render();
    const r = result(); if (r) return endGame(r);
    if (opt.assist){ const h = R.hangingPieces(S.board.g, myColor); const thr = h.map(x => x.sq); if (thr.length) thr.forEach(s => S.board.addMark(s, 'danger')); if (S.board.g.inCheck()) say('<b>Check!</b>'); else if (thr.length) say('Careful: something of yours is attacked.'); else say('Your move. Run the checklist.'); }
  };
  S.board.opt.canMove = () => myTurn() && !over;
  S.board.opt.onMove = m => { sans.push(m.san); if (clock){ clock[myColor] += clock.inc; clks.push(clock[myColor]); } const r = result(); if (r) return endGame(r); engineMove(); };
  ctl([{ html: '\u{1F3F3}\uFE0F Resign', on: () => { if (confirm('Resign this game?')) endGame('loss', 'by resignation'); } }, { html: '\u00BD Offer draw', on: () => { const g = S.board.g; const mat = R.material(g, myColor); const pieces = Object.values(g.board).filter(Boolean).length; if (mat <= -3 || (Math.abs(mat) <= 1 && pieces <= 6) || g.halfmove >= 40){ endGame('draw', 'agreed'); } else say('Draw declined. ' + (mat > 2 ? 'You are ahead \u2014 why offer a draw? Play on!' : 'There is still play in the position.')); } }]);
  if (!myTurn()) engineMove();
}

/* ---------- opening trainers ---------- */
function openingPrinciples(opt){ // Faye: pick the principled move
  opt = opt || {}; const S = stage('\u{1F331} Opening Principles', { back: opt.back });
  const items = shuffle(B().open).slice(0, 6); let i = 0, right = 0;
  side('<div class="checklist"><b>The six rules</b><ol><li>Control the centre</li><li>Develop knights and bishops</li><li>Castle early</li><li>No early queen trips</li><li>Don\u2019t move the same piece twice</li><li>Connect the rooks</li></ol></div>');
  const next = () => { if (i >= items.length){ say('<b>' + right + ' / ' + items.length + '</b>', 'win'); ctl([{ html: 'Done', cls: 'go', on: () => opt.onDone ? opt.onDone(right, items.length) : (opt.back || window.App.home)() }]); return; }
    const it = items[i++]; prog(i + ' / ' + items.length);
    movePuzzle({ fen: it.fen, accept: it.ans, prompt: 'Play a move that follows the <b>opening rules</b>.', why: it.why, assist: { dots: true }, skill: 'open.principles', key: 'open:' + it.fen, kind: 'train', onWrong: u => { const sq = u.slice(0, 2); const g = new R.Chess(it.fen); const p = g.get(sq); if (p && p.toLowerCase() === 'q') note('\u26A0\uFE0F That is a queen trip. The queen gets chased and you lose time.'); else if (it.edge.includes(u)) note('\u26A0\uFE0F An edge pawn does nothing for the centre.'); else note('Think: centre, develop, castle.'); }, onDone: ok => { if (ok) right++; next(); } }); };
  next();
}
function repertoireMenu(opt){ // Philip: his lines, reused from Touch Move, with sparring
  opt = opt || {}; const el = $('#stage'); el.innerHTML = '<div class="stagehead"><button class="back" id="rBack">\u2190</button><h2>\u{1F4D6} Opening Repertoire</h2></div><p class="lead">Small and coherent: one line as White, one answer to 1.e4 and one to 1.d4 as Black. Learn the <b>plans</b>, then spar against realistic deviations.</p><div class="worlds" id="rList"></div><p class="tiny">Full annotated lessons for every line are in <a href="../philip/#v-openings">Touch Move \u2192 Openings</a>.</p>';
  $('#rBack').onclick = opt.back || window.App.home;
  const rep = C.kid().prefs.rep || { white: 'italian', e4: 'scandi', d4: 'qgd' };
  for (const o of window.OPENINGS){ const chosen = Object.values(rep).includes(o.id); const d = document.createElement('button'); d.className = 'world' + (chosen ? ' done' : ''); d.innerHTML = '<span class="emoji">' + (o.side === 'White' ? '\u2654' : '\u265A') + '</span><span class="t"><b>' + esc(o.name) + '</b><small>' + esc(o.side) + ' \u00B7 ' + o.moves.length + ' moves' + (chosen ? ' \u00B7 in my repertoire' : '') + '</small></span>'; d.onclick = () => openingStudy(o, opt); $('#rList').appendChild(d); }
}
function openingStudy(o, opt){
  const S = stage(o.name, { back: () => repertoireMenu(opt) }); S.board.opt.frozen = true; S.board.load(undefined);
  const me = o.side === 'White' ? 'w' : 'b'; S.board.setFlip(me === 'b'); let ply = 0;
  const g = () => S.board.g;
  const paint = () => { const m = o.moves[ply - 1]; say(ply ? '<b>' + (ply % 2 ? Math.ceil(ply / 2) + '. ' : Math.ceil(ply / 2) + '\u2026 ') + esc(m.san) + '</b> ' + esc(m.note) : esc(o.blurb)); prog(ply + ' / ' + o.moves.length); };
  side('<div class="meta"><b>Plans</b><ul>' + o.ideas.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul><b>Watch out</b><p>' + esc(o.watch) + '</p></div>');
  paint();
  const fwd = () => { if (ply >= o.moves.length) return; const m = g().move(o.moves[ply].san); if (!m) return; S.board.last = { from: R.sqToAlg(m.from), to: R.sqToAlg(m.to) }; S.board.render(); ply++; paint(); };
  const back = () => { if (!ply) return; S.board.undo(); ply--; paint(); };
  ctl([{ html: '\u25C0', on: back }, { html: 'Next \u25B6', cls: 'go', on: fwd }, { html: '\u2694\uFE0F Spar this line', on: () => openingSpar(o, opt) }, { html: (Object.values(C.kid().prefs.rep || {}).includes(o.id) ? '\u2713 In repertoire' : '+ Add to my repertoire'), on: () => { const k = C.kid(); k.prefs.rep = k.prefs.rep || { white: 'italian', e4: 'scandi', d4: 'qgd' }; const slot = o.side === 'White' ? 'white' : (o.moves[0].san === 'e4' ? 'e4' : 'd4'); k.prefs.rep[slot] = o.id; C.save(); openingStudy(o, opt); } }]);
}
/* sparring: the engine follows the book line most of the time, but deviates with a plausible alternative; the student must answer sensibly (within 50cp of best) */
function openingSpar(o, opt){
  const me = o.side === 'White' ? 'w' : 'b';
  const S = stage('Spar: ' + o.name, { back: () => openingStudy(o, opt), activity: 'opening' });
  S.board.opt.frozen = false; S.board.opt.dots = false; S.board.load(undefined); S.board.setFlip(me === 'b');
  let ply = 0, deviated = false, errors = 0, over = false; const limit = Math.max(o.moves.length, 16);
  say('Play your line. The computer will sometimes leave the book \u2014 then <b>think</b>, don\u2019t recite.');
  const g = () => S.board.g;
  const finish = () => { over = true; S.board.opt.onMove = null; S.board.opt.frozen = true; const ok = errors <= 1; say(ok ? '<b>Opening handled well</b> (' + errors + ' slip' + (errors === 1 ? '' : 's') + ').' + (deviated ? ' You dealt with a deviation.' : '') : '<b>' + errors + ' slips.</b> Review the plans and try again.', ok ? 'win' : 'oops'); C.record('open.rep', ok, false, { kind: 'train', key: 'spar:' + o.id }); if (deviated) C.record('open.plans', errors <= 1, false, { kind: 'train' }); C.bump(ok); ctl([{ html: 'Play on from here', on: () => playGame({ setup: g().fen(), color: me, style: 'tournament', title: 'From the opening', back: () => repertoireMenu(opt) }) }, { html: 'Again', on: () => openingSpar(o, opt) }, { html: 'Done', cls: 'go', on: () => repertoireMenu(opt) }]); };
  const engineTurn = async () => {
    if (over) return; S.board.opt.frozen = true;
    let uci = null; const book = o.moves[ply];
    if (book && !deviated && Math.random() < 0.75){ const m = g().move(book.san); if (m){ uci = R.uciOf(m); g().undoMove(); } }
    if (!uci){ deviated = true; try { const r = await C.SF.analyse(g().fen(), { depth: 10, multipv: 4 }); const cands = r.lines.filter(l => r.lines[0].cp - l.cp <= 60); uci = pick(cands).move; } catch(e){ uci = R.uciOf(pick(g().moves())); } if (book) note('\u26A0\uFE0F <b>Out of book.</b> The computer did not play ' + esc(book.san) + '. Use the plans, not memory.'); }
    S.board.playUci(uci); ply++; S.board.opt.frozen = false; S.board.render();
    if (ply >= limit) finish();
  };
  S.board.opt.onMove = async m => {
    const before = new R.Chess(g().fen()); before.undoMove();
    const book = o.moves[ply];
    if (book && !deviated && m.san.replace(/[+#]/g, '') === book.san.replace(/[+#]/g, '')){ say('<b>' + esc(m.san) + '</b> \u2014 book. ' + esc(book.note)); }
    else { // judge with the engine
      try { const r = await C.SF.analyse(before.fen(), { depth: 11, multipv: 5 }); const mine = r.lines.find(l => l.move === m.uci); const best = r.lines[0]; const drop = mine ? best.cp - mine.cp : 150;
        if (drop > 50){ errors++; say('<b>' + esc(m.san) + '</b> loses some ground. Better was <b>' + esc(R.sanOfUci(before, best.move)) + '</b>: ' + (book && !deviated ? 'the book move ' + esc(book.san) + '. ' + esc(book.note) : 'it follows the plan \u2014 ' + esc(pick(o.ideas))), 'oops'); }
        else say('<b>' + esc(m.san) + '</b> \u2014 ' + (book && !deviated ? 'not the book move, but perfectly good.' : 'good, principled chess.'), 'win');
      } catch(e){}
    }
    ply++; if (ply >= limit){ finish(); return; }
    engineTurn();
  };
  if (me === 'b') engineTurn();
}

window.Trainers = { current: () => STAGE, stage, say, ctl, prog, note, side, movePuzzle, blunderQuestion, blunderSession, assistLevel, kingdomMap, kingdomLevel, kingdomPlay, kingdomWarmup, KINGDOM, kingdomState, tacticsSession, pickPuzzles, THEMES_UI, THEME_SKILL, unpackLi, liLineUci, liByTheme, internalRating, updateRating, calcLab, endgameMenu, endgamePlay, playGame, openingPrinciples, repertoireMenu, openingStudy, openingSpar, confetti, esc, altCheckEngine };
})();
