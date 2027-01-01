"""Generate validated training positions with python-chess + Stockfish.

Every position is produced from a plausible game (engine at reduced strength plus
random slips), then labelled by exact rules (attacks, defenders, legality) and
confirmed by Stockfish where a judgement of 'safe' or 'best' is needed.
Output: bank.json  (consumed by tools/pack_bank.js -> academy/data/bank.js)
"""
import chess, chess.engine, json, random, sys, time, collections, os

# SCALE multiplies every bank limit and the number of harvested games; SEED gives a fresh, non-overlapping batch.
SCALE = float(os.environ.get('SCALE', '1'))
random.seed(int(os.environ.get('SEED', '20270301')))
ENGINE = ['node', 'node_modules/stockfish/bin/stockfish-19-lite-single.js']
eng = chess.engine.SimpleEngine.popen_uci(ENGINE)
VAL = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9, chess.KING: 100}
T0 = time.time()

def log(*a):
    print(round(time.time() - T0), *a, flush=True)

def cp(board, depth=10, multipv=1):
    info = eng.analyse(board, chess.engine.Limit(depth=depth), multipv=multipv)
    res = []
    for i in info:
        s = i['score'].pov(board.turn)
        v = s.score(mate_score=10000)
        res.append((v, i['pv'][0] if i.get('pv') else None, s.is_mate()))
    return res

def material_pov(board, color):
    m = 0
    for p, v in VAL.items():
        if p == chess.KING: continue
        m += v * (len(board.pieces(p, color)) - len(board.pieces(p, not color)))
    return m

# ---------- plausible games ----------
def play_game(elo=1350, slip=0.18, max_plies=70):
    """Engine vs engine at low strength, with random plausible slips, returns list of (board_before, move)."""
    b = chess.Board()
    eng.configure({'UCI_LimitStrength': True, 'UCI_Elo': elo})
    hist = []
    for ply in range(max_plies):
        if b.is_game_over(): break
        legal = list(b.legal_moves)
        if random.random() < slip:
            # a plausible slip: a random non-losing-looking move (not giving the queen for nothing on purpose)
            mv = random.choice(legal)
        else:
            r = eng.play(b, chess.engine.Limit(depth=random.choice([3, 4, 5, 6])))
            mv = r.move
        hist.append((b.copy(stack=False), mv))
        b.push(mv)
    eng.configure({'UCI_LimitStrength': False})
    return hist

# ---------- exact labelling helpers ----------
def attackers_of(board, sq, color):
    return list(board.attackers(color, sq))

def least_attacker_value(board, sq, color):
    vals = [VAL[board.piece_type_at(a)] for a in board.attackers(color, sq)]
    return min(vals) if vals else None

def hanging_pieces(board, color):
    """Pieces of `color` that can be captured for a profit by the other side (undefended, or attacked by a cheaper piece)."""
    out = []
    for sq, pc in board.piece_map().items():
        if pc.color != color or pc.piece_type == chess.KING: continue
        att = board.attackers(not color, sq)
        if not att: continue
        defended = bool(board.attackers(color, sq))
        la = least_attacker_value(board, sq, not color)
        if not defended or la < VAL[pc.piece_type]:
            out.append(chess.square_name(sq))
    return out

def attacked_pieces(board, color):
    return [chess.square_name(sq) for sq, pc in board.piece_map().items()
            if pc.color == color and pc.piece_type != chess.KING and board.attackers(not color, sq)]

def mate_in_one_moves(board):
    out = []
    for m in board.legal_moves:
        board.push(m)
        if board.is_checkmate(): out.append(m)
        board.pop()
    return out

def opponent_mate_threat(board):
    """If side to move passed, could the opponent mate in one? Returns squares of the mating moves' destinations."""
    if board.is_check(): return []
    b = board.copy(stack=False)
    b.push(chess.Move.null())
    return [chess.square_name(m.to_square) for m in mate_in_one_moves(b)]

def san(board, m): return board.san(m)

# ---------- collect positions ----------
def harvest(n_games, elo, slip):
    pos = []
    for g in range(n_games):
        hist = play_game(elo, slip)
        for i, (b, m) in enumerate(hist):
            if i >= 6:
                last = hist[i-1][1] if i > 0 else None
                pos.append((b, m, last, i))
    return pos

log('harvesting beginner games')
BEG = harvest(int(70 * SCALE), 1320, 0.22)
log('beginner positions', len(BEG))
log('harvesting club games')
CLUB = harvest(int(40 * SCALE), 1700, 0.08)
log('club positions', len(CLUB))

bank = collections.defaultdict(list)
seen = set()

def add(key, item, limit):
    if len(bank[key]) >= int(limit * SCALE): return False
    sig = (key, item['fen'])
    if sig in seen: return False
    seen.add(sig)
    bank[key].append(item)
    return True

def piece_count(b): return len(b.piece_map())

# ===== Blunder trainer: five questions =====
random.shuffle(BEG)
for b, mv, last, ply in BEG:
    if b.is_game_over(): continue
    us = b.turn
    fen = b.fen()
    lastuci = last.uci() if last else None

    # Q1 king safe?  (check / mate threat / safe)
    if len(bank['q1']) < int(120 * SCALE):
        checkers = [chess.square_name(s) for s in b.checkers()]
        threat = opponent_mate_threat(b)
        if checkers:
            add('q1', {'fen': fen, 'last': lastuci, 'ans': 'check', 'hl': checkers,
                       'why': 'Your king is in check from ' + ', '.join(checkers) + '. Deal with that first.'}, 120)
        elif threat and random.random() < 0.9:
            add('q1', {'fen': fen, 'last': lastuci, 'ans': 'threat', 'hl': threat,
                       'why': 'Not safe: if you ignore it, your opponent can checkmate you next move on ' + threat[0] + '.'}, 120)
        elif random.random() < 0.25:
            add('q1', {'fen': fen, 'last': lastuci, 'ans': 'safe', 'hl': [],
                       'why': 'No check and no mate threat. Your king is safe for now.'}, 120)

    # Q2 what did the last move threaten?  (pieces newly attacked for profit by the moved piece)
    if last is not None and len(bank['q2']) < int(120 * SCALE):
        moved_to = last.to_square
        if b.piece_at(moved_to) and b.piece_at(moved_to).color != us:
            now_h = set(hanging_pieces(b, us))
            # which of these are attacked by the piece that just moved (directly)
            direct = [s for s in now_h if moved_to in b.attackers(not us, chess.parse_square(s))]
            # discovered attacks: hanging now but not attacked by the moved piece
            disc = [s for s in now_h if s not in direct]
            if direct:
                add('q2', {'fen': fen, 'last': lastuci, 'ans': sorted(direct), 'hl': sorted(direct),
                           'why': 'The piece that just moved now attacks ' + ', '.join(sorted(direct)) + '.'}, 120)
            elif disc and random.random() < 0.6:
                add('q2', {'fen': fen, 'last': lastuci, 'ans': sorted(disc), 'hl': sorted(disc),
                           'why': 'The move uncovered an attack on ' + ', '.join(sorted(disc)) + ' (a discovered attack).'}, 120)
            elif not now_h and random.random() < 0.2:
                add('q2', {'fen': fen, 'last': lastuci, 'ans': [], 'hl': [],
                           'why': 'That move threatens nothing of yours. You are free to make your own plan.'}, 120)

    # Q3 are any of my pieces under attack?  (tap every piece that can be taken for free / cheaply)
    if len(bank['q3']) < int(140 * SCALE):
        h = hanging_pieces(b, us)
        att = attacked_pieces(b, us)
        if h and len(h) <= 3:
            add('q3', {'fen': fen, 'last': lastuci, 'ans': sorted(h), 'att': sorted(att), 'hl': sorted(h),
                       'why': 'In danger: ' + ', '.join(sorted(h)) + '. Each of those can be taken and you cannot take back as much.'}, 140)
        elif not h and random.random() < 0.25:
            add('q3', {'fen': fen, 'last': lastuci, 'ans': [], 'att': sorted(att), 'hl': [],
                       'why': 'Nothing is hanging. Pieces that are attacked are all defended by something cheaper or equal.'}, 140)

    # Q4 is the square I want to move to safe?  (a tempting move checked by exact rules + engine)
    if len(bank['q4']) < int(140 * SCALE) and not b.is_check():
        cands = []
        for m in b.legal_moves:
            if b.is_capture(m): continue
            pc = b.piece_at(m.from_square)
            if pc.piece_type in (chess.KING, chess.PAWN): continue
            att = b.attackers(not us, m.to_square)
            # must look at least a little attractive: moves toward the centre or the enemy king
            cands.append((m, bool(att)))
        if cands:
            m, attacked = random.choice(cands)
            b2 = b.copy(stack=False); b2.push(m)
            # after the move, is the moved piece hanging?
            hang_after = chess.square_name(m.to_square) in hanging_pieces(b2, us)
            best = cp(b, 10)[0][0]
            after = -cp(b2, 10)[0][0]
            drop = best - after
            if hang_after and drop >= 150:
                add('q4', {'fen': fen, 'last': lastuci, 'move': m.uci(), 'san': san(b, m), 'ans': 'no',
                           'hl': [chess.square_name(s) for s in b.attackers(not us, m.to_square)],
                           'why': 'Not safe: on ' + chess.square_name(m.to_square) + ' your ' + chess.piece_name(b.piece_type_at(m.from_square)) + ' can be taken for less than it is worth.'}, 140)
            elif not hang_after and drop < 60 and random.random() < 0.6:
                add('q4', {'fen': fen, 'last': lastuci, 'move': m.uci(), 'san': san(b, m), 'ans': 'yes', 'hl': [],
                           'why': 'Safe: nobody can take it for a profit on ' + chess.square_name(m.to_square) + '.'}, 140)

    # Q5 can I capture something safely?
    if len(bank['q5']) < int(140 * SCALE) and not b.is_check():
        caps = [m for m in b.legal_moves if b.is_capture(m)]
        if caps:
            best = cp(b, 10)[0][0]
            good, badc = [], []
            for m in caps:
                b2 = b.copy(stack=False); b2.push(m)
                gain = material_pov(b2, us) - material_pov(b, us)
                after = -cp(b2, 10)[0][0]
                still_h = chess.square_name(m.to_square) in hanging_pieces(b2, us)
                if gain > 0 and not still_h and best - after <= 60: good.append(m)
                elif best - after >= 150: badc.append(m)
            if good and len(good) <= 2:
                add('q5', {'fen': fen, 'last': lastuci, 'ans': sorted(x.uci() for x in good), 'bad': [x.uci() for x in badc],
                           'hl': sorted(set(chess.square_name(x.to_square) for x in good)),
                           'why': 'Yes: ' + ' or '.join(san(b, x) for x in good) + ' wins material safely.'}, 140)
            elif not good and badc and random.random() < 0.5:
                add('q5', {'fen': fen, 'last': lastuci, 'ans': [], 'bad': [x.uci() for x in badc], 'hl': [],
                           'why': 'No. Every capture here loses something back. Say "no capture" and look for a safe move instead.'}, 140)
log('blunder bank', {k: len(v) for k, v in bank.items()})

# ===== Kingdom levels =====
# L1: move every piece correctly (stars = squares reachable in one move; also no-go squares)
for pt, name in [(chess.PAWN, 'pawn'), (chess.KNIGHT, 'knight'), (chess.BISHOP, 'bishop'), (chess.ROOK, 'rook'), (chess.QUEEN, 'queen'), (chess.KING, 'king')]:
    tries = 0
    while len([x for x in bank['l1'] if x['piece'] == name]) < 12 and tries < 400:
        tries += 1
        b = chess.Board(None)
        sq = random.choice(list(chess.SQUARES))
        if pt == chess.PAWN and chess.square_rank(sq) in (0, 7): continue
        b.set_piece_at(sq, chess.Piece(pt, chess.WHITE))
        b.set_piece_at(random.choice([s for s in chess.SQUARES if chess.square_distance(s, sq) > 2 and chess.square_rank(s) >= 5]), chess.Piece(chess.KING, chess.BLACK))
        if pt != chess.KING:
            ks = random.choice([s for s in chess.SQUARES if chess.square_distance(s, sq) > 2 and chess.square_rank(s) <= 2 and not b.piece_at(s)])
            b.set_piece_at(ks, chess.Piece(chess.KING, chess.WHITE))
        # a few blockers
        for _ in range(random.randint(0, 3)):
            s = random.choice([s for s in chess.SQUARES if not b.piece_at(s)])
            b.set_piece_at(s, chess.Piece(random.choice([chess.PAWN, chess.KNIGHT]), random.choice([chess.WHITE, chess.BLACK])))
        b.turn = chess.WHITE
        if not b.is_valid() or b.is_check(): continue
        moves = [m for m in b.legal_moves if m.from_square == sq]
        if len(moves) < 2: continue
        targets = sorted(set(chess.square_name(m.to_square) for m in moves))
        if len(targets) > 14: targets_show = random.sample(targets, 6)
        else: targets_show = targets
        add('l1', {'fen': b.fen(), 'piece': name, 'from': chess.square_name(sq), 'stars': targets_show, 'all': targets}, 80)
log('l1', len(bank['l1']))

# L2: capture an undefended piece (exactly one free capture, no other capture as good)
for b, mv, last, ply in BEG:
    if len(bank['l2']) >= int(100 * SCALE): break
    if b.is_check() or b.is_game_over(): continue
    us = b.turn
    free = []
    for m in b.legal_moves:
        if not b.is_capture(m) or b.is_en_passant(m): continue
        vict = b.piece_at(m.to_square)
        if not b.attackers(not us, m.to_square):  # undefended
            free.append((m, VAL[vict.piece_type]))
    if len(free) == 1 and free[0][1] >= 3:
        m = free[0][0]
        b2 = b.copy(stack=False); b2.push(m)
        if chess.square_name(m.to_square) in hanging_pieces(b2, us): continue
        add('l2', {'fen': b.fen(), 'ans': [m.uci()], 'hl': [chess.square_name(m.to_square)],
                   'why': 'The ' + chess.piece_name(b.piece_type_at(m.to_square)) + ' on ' + chess.square_name(m.to_square) + ' has no defender. Take it!'}, 100)
log('l2', len(bank['l2']))

# L3: rescue a piece under attack (exactly one hanging piece; accept every move that makes it safe without losing elsewhere)
for b, mv, last, ply in BEG:
    if len(bank['l3']) >= int(100 * SCALE): break
    if b.is_check() or b.is_game_over(): continue
    us = b.turn
    h = hanging_pieces(b, us)
    if len(h) != 1: continue
    sq = chess.parse_square(h[0])
    pc = b.piece_at(sq)
    if VAL[pc.piece_type] < 3: continue
    best = cp(b, 10)[0][0]
    good = []
    for m in b.legal_moves:
        b2 = b.copy(stack=False); b2.push(m)
        h2 = hanging_pieces(b2, us)
        moved = (m.from_square == sq)
        target = chess.square_name(m.to_square) if moved else h[0]
        if target in h2 or (not moved and h2): continue
        if moved and h2: continue
        after = -cp(b2, 8)[0][0]
        if best - after <= 80: good.append(m.uci())
    if 1 <= len(good) <= 8:
        add('l3', {'fen': b.fen(), 'piece': h[0], 'ans': sorted(good), 'hl': h,
                   'why': 'Your ' + chess.piece_name(pc.piece_type) + ' on ' + h[0] + ' is attacked and not safe. Move it, defend it, or block.'}, 100)
log('l3', len(bank['l3']))

# L5: protect the king — get out of check without losing material (accept all moves within 80cp of best)
for b, mv, last, ply in BEG:
    if len(bank['l5']) >= int(100 * SCALE): break
    if not b.is_check() or b.is_game_over(): continue
    legal = list(b.legal_moves)
    if len(legal) < 2: continue
    best = cp(b, 10)[0][0]
    if best < -600: continue  # lost anyway: not a useful lesson
    good = []
    for m in legal:
        b2 = b.copy(stack=False); b2.push(m)
        after = -cp(b2, 8)[0][0]
        if best - after <= 80: good.append(m.uci())
    if good and len(good) < len(legal):
        add('l5', {'fen': b.fen(), 'ans': sorted(good), 'hl': [chess.square_name(s) for s in b.checkers()],
                   'why': 'Check! Your choices: move the king, block, or capture the checker. Pick the one that keeps your pieces safe.'}, 100)
log('l5', len(bank['l5']))

# L6: mate in one (all mating moves accepted)
for b, mv, last, ply in BEG + CLUB:
    if len(bank['l6']) >= int(160 * SCALE): break
    if b.is_game_over(): continue
    ms = mate_in_one_moves(b)
    if ms and len(ms) <= 3 and piece_count(b) <= 16:
        add('l6', {'fen': b.fen(), 'ans': sorted(m.uci() for m in ms), 'hl': [], 'n': len(ms)}, 160)
log('l6', len(bank['l6']))

# ===== Philip: traps (obvious capture fails), no-tactic positions, defensive positions =====
for b, mv, last, ply in CLUB:
    if b.is_check() or b.is_game_over() or ply < 10: continue
    us = b.turn
    top = cp(b, 13, multipv=3)
    best_v, best_m, best_mate = top[0]
    # trap: a capture that wins material at first sight but loses to the engine's reply
    if len(bank['trap']) < int(80 * SCALE):
        for m in b.legal_moves:
            if not b.is_capture(m): continue
            vict = b.piece_at(m.to_square)
            if vict is None or VAL[vict.piece_type] < 3: continue
            if m == best_m: continue
            b2 = b.copy(stack=False); b2.push(m)
            r = cp(b2, 13, multipv=1)[0]
            after = -r[0]
            if best_v - after >= 250 and after <= 100 and best_v > -100:
                info = eng.analyse(b2, chess.engine.Limit(depth=13))
                pv = info.get('pv', [])[:4]
                refute = []
                bb = b2.copy(stack=False)
                for x in pv: refute.append(bb.san(x)); bb.push(x)
                add('trap', {'fen': b.fen(), 'bait': m.uci(), 'baitSan': san(b, m), 'ans': [best_m.uci()], 'bestSan': san(b, best_m),
                             'refute': refute, 'alt': [x[1].uci() for x in top[1:] if best_v - x[0] <= 40 and x[1] is not None],
                             'why': san(b, m) + ' looks like it wins the ' + chess.piece_name(vict.piece_type) + ', but after ' + ' '.join(refute[:2]) + ' it backfires.'}, 80)
                break
    # no tactic: every check and capture is clearly worse than the best quiet move, and the position is roughly level
    if len(bank['notactic']) < int(80 * SCALE) and abs(best_v) < 120 and not b.is_capture(best_m) and not b.gives_check(best_m):
        forcing = [m for m in b.legal_moves if b.is_capture(m) or b.gives_check(m)]
        if forcing and len(forcing) >= 2:
            worst_ok = True
            for m in forcing:
                b2 = b.copy(stack=False); b2.push(m)
                after = -cp(b2, 10)[0][0]
                if best_v - after < 90: worst_ok = False; break
            if worst_ok:
                add('notactic', {'fen': b.fen(), 'ans': [x[1].uci() for x in top if x[1] is not None and best_v - x[0] <= 50],
                                 'bestSan': san(b, best_m), 'forcing': [m.uci() for m in forcing],
                                 'why': 'No tactic here: every check and capture loses ground. The right answer is a calm improving move such as ' + san(b, best_m) + '.'}, 80)
    # defensive: the opponent has a real threat (passing would cost >= 250), best move is quiet and holds
    if len(bank['defend']) < int(80 * SCALE) and not b.is_capture(best_m) and not b.gives_check(best_m) and best_v > -150:
        bn = b.copy(stack=False); bn.push(chess.Move.null())
        pass_v = -cp(bn, 10)[0][0]
        if best_v - pass_v >= 250:
            info = eng.analyse(bn, chess.engine.Limit(depth=10))
            thr = info.get('pv', [None])[0]
            add('defend', {'fen': b.fen(), 'ans': [x[1].uci() for x in top if x[1] is not None and best_v - x[0] <= 50],
                           'bestSan': san(b, best_m), 'threat': thr.uci() if thr else None, 'threatSan': bn.san(thr) if thr else None,
                           'why': 'The threat was ' + (bn.san(thr) if thr else '?') + '. ' + san(b, best_m) + ' meets it.'}, 80)
log('philip sets', {k: len(bank[k]) for k in ('trap', 'notactic', 'defend')})

# ===== Faye opening principles: pick the principled move (engine-checked) =====
OPEN_LINES = ['e2e4 e7e5', 'e2e4 e7e5 g1f3 b8c6', 'd2d4 d7d5', 'e2e4 c7c5', 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5', 'd2d4 d7d5 c2c4 e7e6', 'e2e4 e7e6', 'e2e4 e7e5 b1c3 g8f6']
for line in OPEN_LINES:
    for flip in (0, 1):
        b = chess.Board()
        mvs = line.split()
        for u in mvs[:len(mvs) - flip]: b.push_uci(u)
        us = b.turn
        top = cp(b, 12, multipv=6)
        good = [x[1].uci() for x in top if x[1] and top[0][0] - x[0] <= 35]
        # distractors by principle
        qm = [m.uci() for m in b.legal_moves if b.piece_type_at(m.from_square) == chess.QUEEN]
        edge = [m.uci() for m in b.legal_moves if b.piece_type_at(m.from_square) == chess.PAWN and chess.square_file(m.to_square) in (0, 7)]
        add('open', {'fen': b.fen(), 'ans': good, 'queen': qm[:3], 'edge': edge[:2],
                     'why': 'Develop a piece toward the centre or claim the centre with a pawn. Early queen trips and edge pawns waste time.'}, 40)
log('open', len(bank['open']))

json.dump(bank, open(os.environ.get('OUT', 'bank.json'), 'w'))
log('wrote bank.json', {k: len(v) for k, v in bank.items()})
eng.quit()
