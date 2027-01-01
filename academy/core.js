/* ============ CORE: store, engine client, board, mastery, missions ============ */
(function(){
const R = window.Rules;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const today = () => new Date().toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--){ const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- skills ---------- */
const SKILLS = {
  faye: [
    ['moves.pawn','Pawn moves'],['moves.knight','Knight moves'],['moves.bishop','Bishop moves'],['moves.rook','Rook moves'],['moves.queen','Queen moves'],['moves.king','King moves'],
    ['capture.free','Capturing free pieces'],['rescue','Rescuing attacked pieces'],['threat.last','Reading the last move'],['threat.hanging','Spotting pieces in danger'],
    ['safe.square','Safe squares'],['safe.capture','Safe captures'],['king.safe','Is my king safe?'],['check.escape','Escaping check'],
    ['mate1','Checkmate in one'],['mate2','Checkmate in two'],['fork','Basic forks'],['pin','Basic pins'],['open.principles','Opening principles'],['castle','Castling'],
    ['eg.kq','Queen mate'],['eg.kr','Rook mate'],['eg.promote','Promoting a pawn'],['eg.stalemate','Avoiding stalemate'],['eg.ahead','Winning when ahead'],['game.full','Independent games']
  ],
  philip: [
    ['tac.fork','Forks'],['tac.pin','Pins'],['tac.skewer','Skewers'],['tac.discovered','Discovered attacks'],['tac.double','Double attacks'],['tac.deflection','Deflection'],['tac.decoy','Decoy'],
    ['tac.removedefender','Removing the defender'],['tac.overload','Overloading'],['tac.backrank','Back-rank tactics'],['tac.zwischenzug','Zwischenzug'],['tac.mate','Mating combinations'],
    ['tac.defence','Defensive tactics'],['tac.notactic','Knowing when there is no tactic'],['tac.trap','When the obvious move fails'],
    ['calc.2','Calculation: 2 moves deep'],['calc.3','Calculation: 3 moves deep'],['calc.4','Calculation: 4+ moves deep'],['calc.blind','Blindfold visualisation'],
    ['open.rep','Opening repertoire'],['open.plans','Middlegame plans from the opening'],['king.safety','King safety'],['pawn.structure','Pawn structures'],
    ['eg.kp','King and pawn endings'],['eg.opposition','Opposition and key squares'],['eg.rook','Rook endings'],['eg.convert','Converting an advantage'],['eg.defend','Defending difficult positions'],['eg.theory','Theoretical positions'],
    ['time','Time management'],['game.full','Independent games'],['tourn','Tournament readiness']
  ]
};
const SKILL_NAME = {}; for (const k in SKILLS) for (const [id, n] of SKILLS[k]) SKILL_NAME[id] = n;
const RETEST_DAYS = [1, 3, 7, 14, 30];

/* ---------- store ---------- */
const KEY = 'chessacademy:v1';
const blankKid = (name) => ({
  name, created: today(), baseline: null, skills: {}, seen: {}, games: [], personal: [], sessions: [], missions: {}, weekly: [],
  rating: { internal: null, n: 0 }, kingdom: { level: 1, progress: {} },
  blunder: { assist: 'full', stats: {}, lossesPerGame: [] }, tourn: [], prefs: {}, calc: { depth: 2 }, opp: { elo: 1200 }
});
let ROOT = null;
function blankRoot(){
  return { v: 1, active: null, parent: { limits: { faye: 20, philip: 40 }, tournament: null, pin: null },
           kids: { faye: blankKid('Faye'), philip: blankKid('Philip') } };
}
function load(){
  try { const raw = localStorage.getItem(KEY); ROOT = raw ? JSON.parse(raw) : blankRoot(); } catch(e){ ROOT = blankRoot(); }
  if (!ROOT.kids) ROOT.kids = {};
  for (const k of ['faye', 'philip']) ROOT.kids[k] = Object.assign(blankKid(k === 'faye' ? 'Faye' : 'Philip'), ROOT.kids[k] || {});
  if (!ROOT.parent) ROOT.parent = blankRoot().parent;
  return ROOT;
}
let saveTimer = null;
function save(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(ROOT)); } catch(e){ console.warn('save failed', e); } }, 80);
}
function kid(){ return ROOT.kids[ROOT.active]; }
function who(){ return ROOT.active; }
function setActive(k){ ROOT.active = k; save(); }
function exportAll(){ return JSON.stringify({ academy: ROOT, knightschool: readLegacy('knightschool:players'), touchmove: readLegacy('touchmove:progress') }); }
function importAll(json){
  const d = JSON.parse(json);
  if (d.academy && d.academy.kids){ ROOT = d.academy; load(); save(); }
  if (d.knightschool) localStorage.setItem('knightschool:players', typeof d.knightschool === 'string' ? d.knightschool : JSON.stringify(d.knightschool));
  if (d.touchmove) localStorage.setItem('touchmove:progress', typeof d.touchmove === 'string' ? d.touchmove : JSON.stringify(d.touchmove));
}
function readLegacy(k){ try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch(e){ return null; } }
/* what the two existing pages already know about each child (read-only) */
function legacySummary(k){
  if (k === 'faye'){
    const ks = readLegacy('knightschool:players'); if (!ks || !ks.players) return null;
    const p = ks.players.find(x => /faye/i.test(x.name)) || ks.players[0]; if (!p) return null;
    const d = p.data || {};
    return { page: 'Knight School', stars: Object.values(d.stars || {}).reduce((a, b) => a + (+b || 0), 0), badges: (d.badges || []).length, rating: d.rating ? Math.round(d.rating) : null, ratingPlays: d.ratingPlays || 0, level: p.level };
  }
  const tm = readLegacy('touchmove:progress'); if (!tm) return null;
  return { page: 'Touch Move', puzzles: (tm.puzzles || []).length, openings: (tm.openings || []).length, endgames: (tm.endgames || []).length, lessons: (tm.lessons || []).length, games: (tm.games || []).length, rushBest: tm.rushBest || 0, level: tm.level };
}

/* ---------- mastery & retention engine ---------- */
function skill(id){ const k = kid(); return k.skills[id] || (k.skills[id] = { attempts: [], stage: 0, due: null, mastered: null, reopened: 0, applied: null }); }
/* ctx.kind: train | retest | unfamiliar | game | assess ; assisted: hints or highlights were on */
function record(id, ok, assisted, ctx){
  const s = skill(id); ctx = ctx || {};
  s.attempts.push({ t: Date.now(), d: today(), ok: !!ok, a: !!assisted, k: ctx.kind || 'train', key: ctx.key || null });
  if (s.attempts.length > 400) s.attempts = s.attempts.slice(-300);
  const indep = s.attempts.filter(a => !a.a);
  const last10 = indep.slice(-10); const acc10 = last10.length ? last10.filter(a => a.ok).length / last10.length : 0;
  if (s.stage === 0){
    const last7 = indep.filter(a => a.k === 'train' || a.k === 'unfamiliar').slice(-7);
    if (last7.length >= 5 && last7.filter(a => a.ok).length >= 5){ s.stage = 1; s.due = addDays(today(), RETEST_DAYS[0]); }
  } else if (ctx.kind === 'retest' || ctx.kind === 'unfamiliar' || ctx.kind === 'assess'){
    if (ok){
      if (s.due && daysBetween(s.due, today()) >= 0){ // a due retest passed: stage k means the retest at RETEST_DAYS[k-1] is pending
        if (s.stage < RETEST_DAYS.length){ s.stage++; s.due = addDays(today(), RETEST_DAYS[s.stage - 1]); }
        else { s.stage = RETEST_DAYS.length + 1; s.due = null; if (!s.mastered) s.mastered = today(); }
      }
    } else { s.stage = Math.max(1, s.stage - 1); s.due = addDays(today(), 1); if (s.mastered){ s.mastered = null; s.reopened++; } }
  }
  if (s.stage > 0 && last10.length >= 10 && acc10 < 0.6){ s.stage = 0; s.due = null; if (s.mastered){ s.mastered = null; } s.reopened++; }
  save();
  return s;
}
function skillStatus(id){
  const s = kid().skills[id]; if (!s || !s.attempts.length) return { label: 'Not started', cls: 'none', acc: null, n: 0 };
  const indep = s.attempts.filter(a => !a.a); const n = indep.length; const acc = n ? Math.round(100 * indep.filter(a => a.ok).length / n) : null;
  const assisted = s.attempts.filter(a => a.a); const accA = assisted.length ? Math.round(100 * assisted.filter(a => a.ok).length / assisted.length) : null;
  if (s.mastered) return { label: 'Mastered', cls: 'mastered', acc, n, accA, stage: s.stage };
  if (s.stage > 0) return { label: 'Learned · retest ' + (s.due && daysBetween(today(), s.due) <= 0 ? 'due' : s.due ? 'in ' + daysBetween(today(), s.due) + 'd' : ''), cls: 'learned', acc, n, accA, stage: s.stage, due: s.due };
  return { label: n ? 'Learning' : 'Started', cls: 'learning', acc, n, accA, stage: 0 };
}
function dueRetests(){
  const k = kid(); const out = [];
  for (const id in k.skills){ const s = k.skills[id]; if (s.stage > 0 && s.due && daysBetween(s.due, today()) >= 0 && !s.mastered) out.push(id); }
  return out;
}
function weakSkills(n){
  const k = kid(); const list = SKILLS[who()].map(([id]) => ({ id, st: skillStatus(id) })).filter(x => x.st.n >= 3 && x.st.acc !== null);
  list.sort((a, b) => a.st.acc - b.st.acc); return list.slice(0, n || 3);
}
function markSeen(key){ kid().seen[key] = today(); }
function unseen(items, keyFn){ const seen = kid().seen; return items.filter(it => !seen[keyFn(it)]); }

/* ---------- active time ---------- */
let active = { secs: 0, last: 0, type: null, timer: null };
function startActivity(type){ active.type = type; active.last = Date.now(); if (!active.timer) active.timer = setInterval(tick, 5000); }
function tick(){ if (document.hidden || !active.type) return; active.secs += 5; const s = sessionToday(); s.seconds += 5; s.by[active.type] = (s.by[active.type] || 0) + 5; if (active.secs % 60 === 0) save(); }
function stopActivity(){ active.type = null; save(); }
function sessionToday(){ const k = kid(); let s = k.sessions.find(x => x.date === today()); if (!s){ s = { date: today(), seconds: 0, by: {}, items: 0, correct: 0 }; k.sessions.push(s); } return s; }
function bump(ok){ const s = sessionToday(); s.items++; if (ok) s.correct++; }
function minutesToday(){ return Math.round(sessionToday().seconds / 60); }
function overLimit(){ const lim = ROOT.parent.limits[who()]; return lim && minutesToday() >= lim; }

/* ---------- Stockfish client ---------- */
const SF = {
  w: null, ready: false, queue: [], busy: false, cur: null, lines: [], fails: 0,
  init(){
    if (this.w || this.fails > 1) return;
    try {
      this.w = new Worker('engine/stockfish-19-lite-single.js');
      this.w.onmessage = e => this.onLine(typeof e.data === 'string' ? e.data : (e.data && e.data.data) || '');
      this.w.onerror = () => { this.fails++; try { this.w.terminate(); } catch(e){} this.w = null; this.ready = false; this.busy = false; const c = this.cur; this.cur = null; if (c) c.reject(new Error('engine failed')); const q = this.queue; this.queue = []; q.forEach(j => j.reject(new Error('engine failed'))); };
      this.send('uci');
    } catch(e){ this.fails++; }
  },
  send(s){ if (this.w) this.w.postMessage(s); },
  onLine(ln){
    if (ln === 'uciok'){ this.send('setoption name UCI_AnalyseMode value true'); this.send('isready'); return; }
    if (ln === 'readyok'){ this.ready = true; this.pump(); return; }
    const c = this.cur; if (!c) return;
    if (ln.startsWith('info ') && ln.includes(' pv ')){
      const m = ln.match(/multipv (\d+)/); const idx = m ? +m[1] - 1 : 0;
      const d = ln.match(/ depth (\d+)/); const cp = ln.match(/score cp (-?\d+)/); const mate = ln.match(/score mate (-?\d+)/);
      const pv = ln.split(' pv ')[1].trim().split(/\s+/);
      this.lines[idx] = { depth: d ? +d[1] : 0, cp: cp ? +cp[1] : (mate ? (+mate[1] > 0 ? 10000 - +mate[1] : -10000 - +mate[1]) : 0), mate: mate ? +mate[1] : null, pv, move: pv[0] };
    }
    if (ln.startsWith('bestmove')){
      const bm = ln.split(' ')[1]; const lines = this.lines.filter(Boolean).sort((a, b) => b.cp - a.cp);
      this.cur = null; this.busy = false; c.resolve({ best: bm === '(none)' ? null : bm, lines });
      this.pump();
    }
  },
  pump(){
    if (!this.ready || this.busy || !this.queue.length) return;
    const job = this.queue.shift(); this.cur = job; this.busy = true; this.lines = [];
    this.send('setoption name MultiPV value ' + (job.multipv || 1));
    if (job.elo){ this.send('setoption name UCI_LimitStrength value true'); this.send('setoption name UCI_Elo value ' + Math.max(1320, Math.min(3190, job.elo))); }
    else this.send('setoption name UCI_LimitStrength value false');
    this.send('position fen ' + job.fen);
    this.send(job.movetime ? 'go movetime ' + job.movetime : 'go depth ' + (job.depth || 10));
  },
  /* resolves {best, lines:[{cp (side to move pov), mate, pv:[uci]}]} */
  analyse(fen, opt){
    opt = opt || {}; if (!this.w && this.fails <= 3){ this.fails = Math.min(this.fails, 1); this.init(); }
    return new Promise((resolve, reject) => {
      if (!this.w) return reject(new Error('no engine'));
      const g = new R.Chess(fen); if (g.findKing('w') < 0 || g.findKing('b') < 0 || g.inCheck(R.swap(g.turn))) return reject(new Error('bad position'));
      this.queue.push(Object.assign({ fen, resolve, reject }, opt));
      this.pump();
    });
  },
  stopAll(){ this.queue = []; if (this.busy) this.send('stop'); },
  available(){ this.init(); return !!this.w; }
};

/* ---------- board ---------- */
const GLYPH = { k:'\u265A', q:'\u265B', r:'\u265C', b:'\u265D', n:'\u265E', p:'\u265F' };
function Board(el, opt){
  this.el = typeof el === 'string' ? $(el) : el; this.opt = Object.assign({ flip: false, coords: true, onMove: null, onTap: null, canMove: null, dots: true, frozen: false }, opt);
  this.g = new R.Chess(); this.sel = null; this.marks = {}; this.last = null;
  this.el.classList.add('board'); this.el.setAttribute('role', 'grid');
  this.el.innerHTML = '';
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++){
    const sq = document.createElement('div'); const alg = R.sqToAlg(r * 16 + f);
    sq.className = 'sq ' + (((r + f) % 2) ? 'l' : 'd'); sq.dataset.s = alg; sq.setAttribute('role', 'gridcell');
    if (this.opt.coords){ if (f === 0) sq.innerHTML += '<span class="co r">' + (r + 1) + '</span>'; if (r === 0) sq.innerHTML += '<span class="co f">' + 'abcdefgh'[f] + '</span>'; }
    sq.addEventListener('pointerdown', e => { e.preventDefault(); this.tap(alg); });
    this.el.appendChild(sq);
  }
  this.setFlip(this.opt.flip);
}
Board.prototype.setFlip = function(flip){ this.opt.flip = flip; this.el.classList.toggle('flip', !!flip); };
Board.prototype.load = function(fen){ this.g = new R.Chess(fen); this.sel = null; this.marks = {}; this.last = null; this.render(); };
Board.prototype.square = function(alg){ return this.el.querySelector('[data-s="' + alg + '"]'); };
Board.prototype.render = function(){
  for (const sq of this.el.children){
    const alg = sq.dataset.s; const p = this.g.get(alg);
    let pc = sq.querySelector('.pc');
    if (p){ if (!pc){ pc = document.createElement('span'); pc.className = 'pc'; sq.appendChild(pc); } pc.textContent = GLYPH[p.toLowerCase()]; pc.className = 'pc ' + (R.colorOf(p) === 'w' ? 'w' : 'b'); }
    else if (pc) pc.remove();
    sq.className = 'sq ' + sq.className.split(' ').filter(c => c === 'l' || c === 'd').join(' ');
    if (this.last && (this.last.from === alg || this.last.to === alg)) sq.classList.add('last');
    if (this.sel === alg) sq.classList.add('pick');
    const m = this.marks[alg]; if (m) sq.classList.add(m);
  }
  if (this.sel && this.opt.dots && !this.opt.frozen){
    for (const m of this.g.moves().filter(m => R.sqToAlg(m.from) === this.sel)) this.square(R.sqToAlg(m.to)).classList.add('hint');
  }
  if (this.g.inCheck()){ const k = this.g.findKing(this.g.turn); if (k >= 0) this.square(R.sqToAlg(k)).classList.add('check'); }
};
Board.prototype.mark = function(obj){ this.marks = obj || {}; this.render(); };
Board.prototype.addMark = function(alg, cls){ this.marks[alg] = cls; this.render(); };
Board.prototype.tap = function(alg){
  if (this.opt.onTap && this.opt.onTap(alg) === true) return;      // the trainer consumed the tap
  if (this.opt.frozen) return;
  const p = this.g.get(alg);
  if (this.sel){
    if (this.sel === alg){ this.sel = null; this.render(); return; }
    const legal = this.g.moves().filter(m => R.sqToAlg(m.from) === this.sel && R.sqToAlg(m.to) === alg);
    if (legal.length){
      const from = this.sel; this.sel = null;
      if (legal.length > 1 && legal[0].promotion){ this.promote(from, alg, legal); return; }
      this.doMove(legal[0]); return;
    }
  }
  if (p && R.colorOf(p) === this.g.turn && (!this.opt.canMove || this.opt.canMove(alg))) { this.sel = alg; } else this.sel = null;
  this.render();
};
Board.prototype.promote = function(from, to, legal){
  const box = document.createElement('div'); box.className = 'promo';
  for (const pr of ['q', 'r', 'b', 'n']){ const b = document.createElement('button'); b.className = 'pc ' + (this.g.turn === 'w' ? 'w' : 'b'); b.textContent = GLYPH[pr]; b.onclick = () => { box.remove(); this.doMove(legal.find(m => m.promotion === pr)); }; box.appendChild(b); }
  this.el.parentElement.appendChild(box);
};
Board.prototype.doMove = function(m){
  const san = this.g.toSan(m, this.g.moves()); this.g.applyMove(m);
  this.last = { from: R.sqToAlg(m.from), to: R.sqToAlg(m.to) }; this.sel = null; this.marks = {}; this.render();
  if (this.opt.onMove) this.opt.onMove(Object.assign({ san, uci: R.uciOf(m) }, m));
};
Board.prototype.playUci = function(uci){ const m = R.moveFromUci(this.g, uci); if (!m) return null; const san = this.g.toSan(m, this.g.moves()); this.g.applyMove(m); this.last = { from: uci.slice(0, 2), to: uci.slice(2, 4) }; this.sel = null; this.marks = {}; this.render(); return san; };
Board.prototype.undo = function(){ this.g.undoMove(); this.last = null; this.sel = null; this.render(); };

/* ---------- opponents with a style ---------- */
const STYLES = {
  beginner:   { name: 'Beginner Benny',   emoji: '\u{1F423}', elo: 600,  blurb: 'Makes the kinds of mistakes a new player makes: leaves pieces hanging, misses checks.' },
  defensive:  { name: 'Careful Carla',    emoji: '\u{1F6E1}', elo: 1000, blurb: 'Hates losing pieces. Defends everything, rarely attacks. You must create a plan.' },
  aggressive: { name: 'Attacking Alex',   emoji: '\u{1F525}', elo: 1100, blurb: 'Checks, captures and threats every move. Keep your king safe and punish over-reach.' },
  tactical:   { name: 'Tricky Tanya',     emoji: '\u{1F3AF}', elo: 1300, blurb: 'Looks for forks and pins everywhere. Ask: what does that move threaten?' },
  positional: { name: 'Patient Pavel',    emoji: '\u{1F9E9}', elo: 1300, blurb: 'Improves pieces slowly and waits for you to go wrong. Good practice for planning.' },
  endgame:    { name: 'Endgame Eva',      emoji: '\u{1F451}', elo: 1400, blurb: 'Loves to trade down and win the ending. Practise converting and defending.' },
  tournament: { name: 'Tournament Tom',   emoji: '\u{1F3C6}', elo: 1200, blurb: 'Plays like a real opponent at the event: solid, no style, no mercy. Strength follows your results.' }
};
/* pick a move from multipv lines in a human-like way for a style and target strength */
function chooseStyled(g, lines, style, elo){
  if (!lines.length) return null;
  const best = lines[0].cp; const us = g.turn;
  const feats = lines.map(l => {
    const m = R.moveFromUci(g, l.move); if (!m) return null;
    const cap = !!m.captured || !!m.ep; g.applyMove(m); const check = g.inCheck(); const hang = R.hangingPieces(g, us).length; g.undoMove();
    const toK = (() => { const k = g.findKing(R.swap(us)); if (k < 0) return 0; const a = R.algToSq(l.move.slice(2, 4)); return 8 - Math.max(Math.abs((a >> 4) - (k >> 4)), Math.abs((a & 15) - (k & 15))); })();
    return { l, cap, check, hang, toK, drop: best - l.cp };
  }).filter(Boolean);
  // how much eval a player of this strength is allowed to throw away by one move (plausible, not random)
  const slack = elo <= 700 ? 350 : elo <= 1000 ? 200 : elo <= 1300 ? 110 : elo <= 1600 ? 60 : 25;
  const temp = elo <= 700 ? 1.4 : elo <= 1000 ? 1.0 : elo <= 1300 ? 0.7 : 0.4;
  const cand = feats.filter(f => f.drop <= slack);
  const scored = cand.map(f => {
    let bonus = 0;
    if (style === 'aggressive') bonus += (f.check ? 60 : 0) + (f.cap ? 40 : 0) + f.toK * 6;
    if (style === 'defensive') bonus += (f.hang ? -120 : 30) + (f.cap ? -10 : 0) + (f.check ? -20 : 0);
    if (style === 'tactical') bonus += (f.cap ? 30 : 0) + (f.check ? 30 : 0);
    if (style === 'positional') bonus += (f.cap || f.check ? -30 : 20);
    if (style === 'endgame'){ const mat = R.material(g, us); bonus += f.cap ? (mat > 0 ? 50 : -30) : 0; }
    if (style === 'beginner') bonus += (f.hang ? 20 : 0) + (f.cap ? 50 : 0) + (f.check ? 40 : 0); // beginners grab and check
    return { f, w: Math.exp((-f.drop / 100 + bonus / 100) / temp) };
  });
  let tot = scored.reduce((a, b) => a + b.w, 0); let r = Math.random() * tot;
  for (const s of scored){ r -= s.w; if (r <= 0) return s.f.l.move; }
  return lines[0].move;
}
/* opponent move: uses Stockfish multipv; falls back to a tiny search if the engine is unavailable */
async function opponentMove(g, style, elo){
  const st = STYLES[style] || STYLES.tournament; elo = elo || st.elo;
  try {
    const r = await SF.analyse(g.fen(), { depth: elo < 900 ? 6 : elo < 1300 ? 8 : 11, multipv: 6 });
    if (!r.best) return null;
    return chooseStyled(g, r.lines, style, elo);
  } catch(e){
    const ms = g.moves(); if (!ms.length) return null;
    const caps = ms.filter(m => m.captured); return R.uciOf(pick(caps.length && Math.random() < 0.7 ? caps : ms));
  }
}

/* ---------- missions ---------- */
const MISSION = {
  faye:   [{ id: 'warm',  name: 'Visual warm-up',          mins: 3, run: 'kingdomWarmup' },
           { id: 'tac',   name: 'Foundation tactics',       mins: 5, run: 'blunderMission' },
           { id: 'adv',   name: 'Chess Kingdom adventure',  mins: 5, run: 'kingdomMission' }],
  philip: [{ id: 'ret',   name: 'Tactical retrieval',       mins: 5,  run: 'tacticsMission' },
           { id: 'calc',  name: 'Calculation / strategy',   mins: 10, run: 'calcMission' },
           { id: 'game',  name: 'Your games / endgames',    mins: 10, run: 'analysisMission' }]
};
function missionToday(){ const k = kid(); return k.missions[today()] || (k.missions[today()] = { parts: {}, done: false, seconds: 0 }); }
function missionDone(partId, stats){ const m = missionToday(); m.parts[partId] = Object.assign({ at: Date.now() }, stats || {}); const all = MISSION[who()].every(p => m.parts[p.id]); if (all && !m.done){ m.done = true; m.finished = today(); } save(); return all; }
function missionStreakInfo(){ const k = kid(); const days = Object.keys(k.missions).filter(d => k.missions[d].done).sort(); const set = new Set(days); let streak = 0; let gap = set.has(today()) ? 0 : 1; while (true){ const d = new Date(today() + 'T00:00:00'); d.setDate(d.getDate() - streak - gap); const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); if (!set.has(key)) break; streak++; } return { total: days.length, last7: days.filter(d => daysBetween(d, today()) < 7).length, streak }; }

/* ---------- bootcamp ---------- */
function bootcamp(){
  const t = ROOT.parent.tournament; if (!t || !t.date) return null;
  const left = daysBetween(today(), t.date); const start = addDays(t.date, -56);
  const weekNo = Math.floor(daysBetween(start, today()) / 7) + 1;
  const phases = [[1, 2, 'Baseline & repair', 'Diagnostic, foundations, find recurring mistakes.'], [3, 4, 'Build', 'Tactics, opening principles or repertoire, essential endgames.'], [5, 6, 'Apply', 'Independent games, personal mistake correction, clock practice.'], [7, 8, 'Simulate & settle', 'Tournament simulations, revision, confidence, readiness check.']];
  let phase = null; for (const p of phases) if (weekNo >= p[0] && weekNo <= p[1]) phase = p;
  const taper = left >= 0 && left <= 3;
  return { daysLeft: left, weekNo, phase, start, taper, before: weekNo < 1, after: left < 0 };
}

window.Core = { $, $$, today, daysBetween, addDays, pick, shuffle, uid, SKILLS, SKILL_NAME, RETEST_DAYS, load, save, kid, who, setActive, exportAll, importAll, legacySummary, readLegacy,
  skill, record, skillStatus, dueRetests, weakSkills, markSeen, unseen, startActivity, stopActivity, bump, minutesToday, overLimit, sessionToday, SF, Board, GLYPH, STYLES, chooseStyled, opponentMove, MISSION, missionToday, missionDone, missionStreakInfo, bootcamp, root: () => ROOT };
})();
