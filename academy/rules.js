/* ============ RULES ENGINE ============
   Copied verbatim from the two existing pages (Knight School / Touch Move).
   Proven: tools/perft_test.js replays the six standard perft positions
   (start, Kiwipete, positions 3-6) and matches the published node counts, which
   exercises castling, en passant, promotion, pins and check evasion. */
(function(){
const WHITE = 'w', BLACK = 'b';

const KNIGHT_OFFSETS = [33, 31, 18, 14, -33, -31, -18, -14];
const BISHOP_OFFSETS = [17, 15, -15, -17];
const ROOK_OFFSETS = [16, 1, -1, -16];
const KING_OFFSETS = [17, 16, 15, 1, -1, -15, -16, -17];

const FILES = 'abcdefgh';

function sqToAlg(sq) {
  return FILES[sq & 15] + (1 + (sq >> 4));
}
function algToSq(alg) {
  const f = FILES.indexOf(alg[0]);
  const r = parseInt(alg[1], 10) - 1;
  if (f < 0 || r < 0 || r > 7) return -1;
  return r * 16 + f;
}
function onBoard(sq) { return (sq & 0x88) === 0; }
function colorOf(piece) {
  if (!piece) return null;
  return piece === piece.toUpperCase() ? WHITE : BLACK;
}
function swap(c) { return c === WHITE ? BLACK : WHITE; }

class Chess {
  constructor(fen) {
    this.load(fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  }

  load(fen) {
    this.board = new Array(128).fill(null);
    const parts = fen.trim().split(/\s+/);
    const rows = parts[0].split('/');
    for (let r = 0; r < 8; r++) {
      const rank = 7 - r;               // FEN starts at rank 8
      let file = 0;
      for (const ch of rows[r]) {
        if (/[1-8]/.test(ch)) { file += parseInt(ch, 10); }
        else { this.board[rank * 16 + file] = ch; file++; }
      }
    }
    this.turn = parts[1] === 'b' ? BLACK : WHITE;
    const c = parts[2] || '-';
    this.castling = {
      K: c.includes('K'), Q: c.includes('Q'),
      k: c.includes('k'), q: c.includes('q')
    };
    this.ep = (parts[3] && parts[3] !== '-') ? algToSq(parts[3]) : null;
    this.halfmove = parseInt(parts[4] || '0', 10);
    this.fullmove = parseInt(parts[5] || '1', 10);
    this.history = [];
    // Repetition tracking is opt-in: the search makes millions of moves and
    // must not pay for hashing positions it will never claim a draw in.
    this.trackReps = this.trackReps || false;
    this.repMap = new Map();
    if (this.trackReps) this.repMap.set(this.repKey(), 1);
  }

  fen() {
    let out = '';
    for (let rank = 7; rank >= 0; rank--) {
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const p = this.board[rank * 16 + file];
        if (!p) { empty++; }
        else { if (empty) { out += empty; empty = 0; } out += p; }
      }
      if (empty) out += empty;
      if (rank > 0) out += '/';
    }
    let cast = (this.castling.K ? 'K' : '') + (this.castling.Q ? 'Q' : '') +
               (this.castling.k ? 'k' : '') + (this.castling.q ? 'q' : '');
    if (!cast) cast = '-';
    return [out, this.turn, cast, this.ep !== null ? sqToAlg(this.ep) : '-',
            this.halfmove, this.fullmove].join(' ');
  }

  findKing(color) {
    const target = color === WHITE ? 'K' : 'k';
    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      if (this.board[sq] === target) return sq;
    }
    return -1;
  }

  /* Is `sq` attacked by any piece of color `by`? */
  isAttacked(sq, by) {
    // Pawns
    const pawnDir = by === WHITE ? -1 : 1;   // look backwards from sq
    const pawn = by === WHITE ? 'P' : 'p';
    for (const d of [15, 17]) {
      const from = sq + pawnDir * d;
      if (onBoard(from) && this.board[from] === pawn) return true;
    }
    // Knights
    const knight = by === WHITE ? 'N' : 'n';
    for (const o of KNIGHT_OFFSETS) {
      const from = sq + o;
      if (onBoard(from) && this.board[from] === knight) return true;
    }
    // King
    const king = by === WHITE ? 'K' : 'k';
    for (const o of KING_OFFSETS) {
      const from = sq + o;
      if (onBoard(from) && this.board[from] === king) return true;
    }
    // Sliders
    const straight = by === WHITE ? ['R', 'Q'] : ['r', 'q'];
    const diagonal = by === WHITE ? ['B', 'Q'] : ['b', 'q'];
    for (const [offsets, set] of [[ROOK_OFFSETS, straight], [BISHOP_OFFSETS, diagonal]]) {
      for (const o of offsets) {
        let s = sq + o;
        while (onBoard(s)) {
          const p = this.board[s];
          if (p) { if (set.includes(p)) return true; break; }
          s += o;
        }
      }
    }
    return false;
  }

  inCheck(color) {
    color = color || this.turn;
    const k = this.findKing(color);
    if (k < 0) return false;
    return this.isAttacked(k, swap(color));
  }

  /* All pseudo-legal moves for side to move */
  generatePseudo() {
    const moves = [];
    const us = this.turn, them = swap(this.turn);

    const push = (from, to, flags, promotion) => {
      moves.push({
        from, to,
        piece: this.board[from],
        captured: flags && flags.ep ? (us === WHITE ? 'p' : 'P') : this.board[to],
        promotion: promotion || null,
        ep: !!(flags && flags.ep),
        castle: (flags && flags.castle) || null
      });
    };

    for (let sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = this.board[sq];
      if (!p || colorOf(p) !== us) continue;
      const type = p.toUpperCase();

      if (type === 'P') {
        const dir = us === WHITE ? 16 : -16;
        const startRank = us === WHITE ? 1 : 6;
        const promoRank = us === WHITE ? 7 : 0;
        const one = sq + dir;
        if (onBoard(one) && !this.board[one]) {
          if ((one >> 4) === promoRank) {
            for (const pr of ['q', 'r', 'b', 'n']) push(sq, one, null, pr);
          } else {
            push(sq, one, null);
            const two = sq + dir * 2;
            if ((sq >> 4) === startRank && !this.board[two]) push(sq, two, null);
          }
        }
        for (const d of [dir - 1, dir + 1]) {
          const to = sq + d;
          if (!onBoard(to)) continue;
          const target = this.board[to];
          if (target && colorOf(target) === them) {
            if ((to >> 4) === promoRank) {
              for (const pr of ['q', 'r', 'b', 'n']) push(sq, to, null, pr);
            } else push(sq, to, null);
          } else if (!target && this.ep !== null && to === this.ep) {
            push(sq, to, { ep: true });
          }
        }
      } else if (type === 'N' || type === 'K') {
        const offsets = type === 'N' ? KNIGHT_OFFSETS : KING_OFFSETS;
        for (const o of offsets) {
          const to = sq + o;
          if (!onBoard(to)) continue;
          const target = this.board[to];
          if (target && colorOf(target) === us) continue;
          push(sq, to, null);
        }
      } else {
        const offsets = type === 'B' ? BISHOP_OFFSETS
                      : type === 'R' ? ROOK_OFFSETS
                      : BISHOP_OFFSETS.concat(ROOK_OFFSETS);
        for (const o of offsets) {
          let to = sq + o;
          while (onBoard(to)) {
            const target = this.board[to];
            if (!target) { push(sq, to, null); }
            else { if (colorOf(target) === them) push(sq, to, null); break; }
            to += o;
          }
        }
      }
    }

    // Castling
    const kingSq = us === WHITE ? algToSq('e1') : algToSq('e8');
    const kingPiece = us === WHITE ? 'K' : 'k';
    if (this.board[kingSq] === kingPiece && !this.isAttacked(kingSq, them)) {
      const short = us === WHITE ? this.castling.K : this.castling.k;
      const long = us === WHITE ? this.castling.Q : this.castling.q;
      const rookPiece = us === WHITE ? 'R' : 'r';
      if (short && !this.board[kingSq + 1] && !this.board[kingSq + 2] &&
          this.board[kingSq + 3] === rookPiece &&
          !this.isAttacked(kingSq + 1, them) && !this.isAttacked(kingSq + 2, them)) {
        push(kingSq, kingSq + 2, { castle: 'k' });
      }
      if (long && !this.board[kingSq - 1] && !this.board[kingSq - 2] && !this.board[kingSq - 3] &&
          this.board[kingSq - 4] === rookPiece &&
          !this.isAttacked(kingSq - 1, them) && !this.isAttacked(kingSq - 2, them)) {
        push(kingSq, kingSq - 2, { castle: 'q' });
      }
    }
    return moves;
  }

  moves() {
    const us = this.turn, them = swap(us);
    const legal = [];
    let king = this.findKing(us);
    for (const m of this.generatePseudo()) {
      this.applyMove(m);
      // the king only moves when the king itself is the moving piece
      const ksq = (m.piece === 'K' || m.piece === 'k') ? m.to : king;
      if (!this.isAttacked(ksq, them)) legal.push(m);
      this.undoMove();
    }
    return legal;
  }

  movesSan() {
    const legal = this.moves();
    for (const m of legal) m.san = this.toSan(m, legal);
    return legal;
  }

  movesFrom(alg) {
    const sq = algToSq(alg);
    return this.moves().filter(m => m.from === sq);
  }

  applyMove(m) {
    const us = colorOf(m.piece);
    this.history.push({
      move: m,
      castling: { ...this.castling },
      ep: this.ep,
      halfmove: this.halfmove,
      fullmove: this.fullmove,
      turn: this.turn
    });

    this.board[m.to] = m.promotion
      ? (us === WHITE ? m.promotion.toUpperCase() : m.promotion)
      : m.piece;
    this.board[m.from] = null;

    if (m.ep) {
      const capSq = us === WHITE ? m.to - 16 : m.to + 16;
      this.board[capSq] = null;
    }
    if (m.castle === 'k') {
      this.board[m.to - 1] = this.board[m.to + 1];
      this.board[m.to + 1] = null;
    } else if (m.castle === 'q') {
      this.board[m.to + 1] = this.board[m.to - 2];
      this.board[m.to - 2] = null;
    }

    // Castling rights
    const type = m.piece.toUpperCase();
    if (type === 'K') {
      if (us === WHITE) { this.castling.K = this.castling.Q = false; }
      else { this.castling.k = this.castling.q = false; }
    }
    const corners = { [algToSq('a1')]: 'Q', [algToSq('h1')]: 'K',
                      [algToSq('a8')]: 'q', [algToSq('h8')]: 'k' };
    if (corners[m.from]) this.castling[corners[m.from]] = false;
    if (corners[m.to]) this.castling[corners[m.to]] = false;

    // En passant target
    if (type === 'P' && Math.abs(m.to - m.from) === 32) {
      this.ep = (m.from + m.to) / 2;
    } else this.ep = null;

    this.halfmove = (type === 'P' || m.captured) ? 0 : this.halfmove + 1;
    if (this.turn === BLACK) this.fullmove++;
    this.turn = swap(this.turn);

    if (this.trackReps){
      const k = this.repKey();
      this.repMap.set(k, (this.repMap.get(k) || 0) + 1);
    }
  }

  /* position identity for repetition: placement, side, castling rights, en passant */
  repKey(){
    return this.fen().split(' ').slice(0, 4).join(' ');
  }

  repetitionCount(){
    return this.repMap.get(this.repKey()) || 0;
  }

  /* FIDE dead position: no legal sequence can produce mate.
     Note K+2N vs K is NOT included — mate is possible there, just not forcible. */
  insufficientMaterial(){
    const pieces = [];
    for (let sq = 0; sq < 128; sq++){
      if (sq & 0x88){ sq += 7; continue; }
      const p = this.board[sq];
      if (!p) continue;
      const t = p.toLowerCase();
      if (t === 'k') continue;
      if (t === 'p' || t === 'r' || t === 'q') return false;   // mate always possible
      pieces.push({ t, white: p === p.toUpperCase(), light: ((sq >> 4) + (sq & 15)) % 2 === 1 });
    }
    if (pieces.length === 0) return true;                       // bare kings
    if (pieces.length === 1) return true;                       // king and one minor
    if (pieces.length === 2 && pieces.every(p=>p.t === 'b') &&
        pieces[0].white !== pieces[1].white &&
        pieces[0].light === pieces[1].light) return true;        // bishops, same colour squares
    return false;
  }

  undoMove() {
    const st = this.history.pop();
    if (!st) return null;
    if (this.trackReps){
      const k = this.repKey();
      const n = (this.repMap.get(k) || 1) - 1;
      if (n > 0) this.repMap.set(k, n); else this.repMap.delete(k);
    }
    const m = st.move;
    const us = colorOf(m.piece);

    this.board[m.from] = m.piece;
    this.board[m.to] = null;

    if (m.ep) {
      const capSq = us === WHITE ? m.to - 16 : m.to + 16;
      this.board[capSq] = us === WHITE ? 'p' : 'P';
    } else if (m.captured) {
      this.board[m.to] = m.captured;
    }

    if (m.castle === 'k') {
      this.board[m.to + 1] = this.board[m.to - 1];
      this.board[m.to - 1] = null;
    } else if (m.castle === 'q') {
      this.board[m.to - 2] = this.board[m.to + 1];
      this.board[m.to + 1] = null;
    }

    this.castling = st.castling;
    this.ep = st.ep;
    this.halfmove = st.halfmove;
    this.fullmove = st.fullmove;
    this.turn = st.turn;
    return m;
  }

  /* Standard Algebraic Notation for a move, given the full legal list */
  toSan(m, legalList) {
    if (m.castle === 'k') return this.withCheck(m, 'O-O');
    if (m.castle === 'q') return this.withCheck(m, 'O-O-O');
    const type = m.piece.toUpperCase();
    let san = '';
    if (type === 'P') {
      if (m.captured) san += FILES[m.from & 15] + 'x';
      san += sqToAlg(m.to);
      if (m.promotion) san += '=' + m.promotion.toUpperCase();
    } else {
      san += type;
      const rivals = (legalList || this.moves()).filter(o =>
        o !== m && o.piece === m.piece && o.to === m.to && o.from !== m.from);
      if (rivals.length) {
        const sameFile = rivals.some(o => (o.from & 15) === (m.from & 15));
        const sameRank = rivals.some(o => (o.from >> 4) === (m.from >> 4));
        if (!sameFile) san += FILES[m.from & 15];
        else if (!sameRank) san += String(1 + (m.from >> 4));
        else san += sqToAlg(m.from);
      }
      if (m.captured) san += 'x';
      san += sqToAlg(m.to);
    }
    return this.withCheck(m, san);
  }

  withCheck(m, san) {
    this.applyMove(m);
    const opp = this.turn;
    let suffix = '';
    if (this.inCheck(opp)) {
      suffix = this.moves().length === 0 ? '#' : '+';
    }
    this.undoMove();
    return san + suffix;
  }

  /* Play a move given SAN, {from,to,promotion}, or a move object. Returns move or null. */
  move(input) {
    const legal = this.movesSan();
    let found = null;
    if (typeof input === 'string') {
      const clean = input.replace(/[+#!?]/g, '').replace(/0/g, 'O');
      found = legal.find(m => m.san.replace(/[+#!?]/g, '') === clean) || null;
    } else if (input && input.from) {
      const from = typeof input.from === 'string' ? algToSq(input.from) : input.from;
      const to = typeof input.to === 'string' ? algToSq(input.to) : input.to;
      const cands = legal.filter(m => m.from === from && m.to === to);
      found = cands.find(m => !input.promotion || m.promotion === input.promotion) || cands[0] || null;
    }
    if (!found) return null;
    const san = found.san;
    this.applyMove(found);
    return { ...found, san };
  }

  undo() { return this.undoMove(); }

  get(alg) { return this.board[algToSq(alg)] || null; }

  isCheckmate() { return this.inCheck() && this.moves().length === 0; }
  isStalemate() { return !this.inCheck() && this.moves().length === 0; }
  isGameOver() {
    return this.moves().length === 0 || this.halfmove >= 100 || this.insufficientMaterial();
  }
}




/* ---------- helpers built on the engine (exact rules, no guessing) ---------- */
const PV = { p:1, n:3, b:3, r:5, q:9, k:100 };
const PIECE_NAME = { p:'pawn', n:'knight', b:'bishop', r:'rook', q:'queen', k:'king' };

/* squares (algebraic) of all pieces of `color` that attack `alg` */
function attackersOf(g, alg, color){
  const target = algToSq(alg); const out = [];
  for (let sq = 0; sq < 128; sq++){
    if (sq & 0x88){ sq += 7; continue; }
    const p = g.board[sq]; if (!p || colorOf(p) !== color) continue;
    if (pieceAttacks(g, sq, target)) out.push(sqToAlg(sq));
  }
  return out;
}
function pieceAttacks(g, from, to){
  const p = g.board[from]; const t = p.toLowerCase(); const us = colorOf(p);
  const d = to - from;
  if (t === 'p'){ const dir = us === WHITE ? 16 : -16; return d === dir + 1 || d === dir - 1; }
  if (t === 'n') return KNIGHT_OFFSETS.includes(d);
  if (t === 'k') return KING_OFFSETS.includes(d);
  const dirs = t === 'b' ? BISHOP_OFFSETS : t === 'r' ? ROOK_OFFSETS : BISHOP_OFFSETS.concat(ROOK_OFFSETS);
  for (const o of dirs){
    let s = from + o;
    while (onBoard(s)){ if (s === to) return true; if (g.board[s]) break; s += o; }
  }
  return false;
}
/* pieces of `color` that can be taken for a profit: undefended, or attacked by something cheaper */
function hangingPieces(g, color){
  const out = [];
  for (let sq = 0; sq < 128; sq++){
    if (sq & 0x88){ sq += 7; continue; }
    const p = g.board[sq]; if (!p || colorOf(p) !== color) continue;
    const t = p.toLowerCase(); if (t === 'k') continue;
    const alg = sqToAlg(sq);
    const att = attackersOf(g, alg, swap(color)); if (!att.length) continue;
    const def = attackersOf(g, alg, color);
    const cheapest = Math.min(...att.map(a => PV[g.board[algToSq(a)].toLowerCase()]));
    if (!def.length || cheapest < PV[t]) out.push({ sq:alg, piece:t, by:att, defended:def.length > 0 });
  }
  return out;
}
function attackedPieces(g, color){
  const out = [];
  for (let sq = 0; sq < 128; sq++){
    if (sq & 0x88){ sq += 7; continue; }
    const p = g.board[sq]; if (!p || colorOf(p) !== color || p.toLowerCase() === 'k') continue;
    const alg = sqToAlg(sq); const att = attackersOf(g, alg, swap(color));
    if (att.length) out.push({ sq:alg, piece:p.toLowerCase(), by:att });
  }
  return out;
}
function checkersOf(g){
  const k = g.findKing(g.turn); if (k < 0) return [];
  return attackersOf(g, sqToAlg(k), swap(g.turn));
}
function matingMoves(g){
  const out = [];
  for (const m of g.moves()){ g.applyMove(m); if (g.isCheckmate()) out.push(m); g.undoMove(); }
  return out;
}
/* if the side to move passed, could the opponent mate in one? */
function mateThreat(g){
  if (g.inCheck()) return [];
  const f = g.fen().split(' '); f[1] = f[1] === 'w' ? 'b' : 'w'; f[3] = '-';
  const h = new Chess(f.join(' '));
  if (h.inCheck()) return [];     // passing is not legal there; treat as no quiet threat
  return matingMoves(h).map(m => sqToAlg(m.to));
}
function material(g, color){
  let m = 0;
  for (let sq = 0; sq < 128; sq++){
    if (sq & 0x88){ sq += 7; continue; }
    const p = g.board[sq]; if (!p) continue; const t = p.toLowerCase(); if (t === 'k') continue;
    m += (colorOf(p) === color ? 1 : -1) * PV[t];
  }
  return m;
}
function uciOf(m){ return sqToAlg(m.from) + sqToAlg(m.to) + (m.promotion || ''); }
function moveFromUci(g, uci){
  const legal = g.moves();
  return legal.find(m => uciOf(m) === uci) || legal.find(m => uciOf(m).slice(0,4) === uci.slice(0,4)) || null;
}
function sanOfUci(g, uci){ const m = moveFromUci(g, uci); return m ? g.toSan(m, g.moves()) : uci; }
function phaseOf(g){
  let np = 0, minor = 0;
  for (let sq = 0; sq < 128; sq++){ if (sq & 0x88){ sq += 7; continue; } const p = g.board[sq]; if (!p) continue; const t = p.toLowerCase(); if (t === 'k' || t === 'p') continue; np += PV[t]; }
  if (np <= 13) return 'endgame';
  if (g.fullmove <= 10) return 'opening';
  return 'middlegame';
}

/* ---------- PGN ---------- */
/* Parses one or more games. Keeps headers, SAN moves, and %clk comments (Chess.com / Lichess exports). */
function parsePgn(text){
  const games = []; const chunks = text.replace(/\r/g, '').split(/\n\s*\n(?=\[)/);
  // chunks may contain header block + movetext separated by a blank line; re-join pairs
  let i = 0; const blocks = [];
  const lines = text.replace(/\r/g, '').split('\n');
  let cur = { headers:{}, text:'' }, inMoves = false;
  for (const ln of lines){
    const h = ln.match(/^\[(\w+)\s+"(.*)"\]\s*$/);
    if (h){
      if (inMoves){ blocks.push(cur); cur = { headers:{}, text:'' }; inMoves = false; }
      cur.headers[h[1]] = h[2];
    } else if (ln.trim()){ cur.text += ' ' + ln; inMoves = true; }
  }
  if (cur.text.trim() || Object.keys(cur.headers).length) blocks.push(cur);
  for (const b of blocks){
    const g = new Chess(b.headers.FEN || undefined);
    const moves = []; let tok = b.text; let depth = 0; let clk = null; let bad = null;
    // strip variations, keep comments to read clocks
    const re = /\{([^}]*)\}|\(|\)|\$\d+|(\d+)\.(\.\.)?|([^\s(){}]+)/g; let m;
    while ((m = re.exec(tok))){
      if (m[0] === '('){ depth++; continue; } if (m[0] === ')'){ depth--; continue; } if (depth > 0) continue;
      if (m[1] !== undefined){ const c = m[1].match(/%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)/); if (c && moves.length) moves[moves.length-1].clk = (+c[1])*3600 + (+c[2])*60 + parseFloat(c[3]); continue; }
      if (m[2] !== undefined) continue;
      const s = m[4]; if (!s) continue;
      if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(s)){ b.headers.Result = b.headers.Result || s; break; }
      const mv = g.move(s);
      if (!mv){ bad = s; break; }
      moves.push({ san: mv.san, uci: uciOf(mv), fen: g.fen() });
    }
    games.push({ headers: b.headers, moves, bad, result: b.headers.Result || '*' });
  }
  return games.filter(x => x.moves.length);
}
function toPgn(headers, sans, result){
  let s = ''; for (const k in headers) s += '[' + k + ' "' + headers[k] + '"]\n'; s += '\n';
  sans.forEach((m, i) => { if (i % 2 === 0) s += (i/2 + 1) + '. '; s += m + ' '; });
  return s + (result || '*') + '\n';
}

window.Rules = { Chess, WHITE, BLACK, sqToAlg, algToSq, colorOf, swap, PV, PIECE_NAME, attackersOf, hangingPieces, attackedPieces, checkersOf, matingMoves, mateThreat, material, uciOf, moveFromUci, sanOfUci, phaseOf, parsePgn, toPgn };
})();
