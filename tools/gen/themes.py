import chess, json
VAL={chess.PAWN:1,chess.KNIGHT:3,chess.BISHOP:3,chess.ROOK:5,chess.QUEEN:9,chess.KING:100}
def ray_pin_skewer(b, mover_sq, color):
    """after a move by `color`'s line piece: does it pin or skewer? returns set"""
    out=set(); p=b.piece_at(mover_sq)
    if not p or p.piece_type not in (chess.BISHOP,chess.ROOK,chess.QUEEN): return out
    dirs=[]
    if p.piece_type in (chess.BISHOP,chess.QUEEN): dirs+= [(1,1),(1,-1),(-1,1),(-1,-1)]
    if p.piece_type in (chess.ROOK,chess.QUEEN): dirs+= [(1,0),(-1,0),(0,1),(0,-1)]
    f0,r0=chess.square_file(mover_sq),chess.square_rank(mover_sq)
    for df,dr in dirs:
        seenp=[]; f,r=f0+df,r0+dr
        while 0<=f<8 and 0<=r<8:
            q=b.piece_at(chess.square(f,r))
            if q:
                if q.color==color: break
                seenp.append(q)
                if len(seenp)==2: break
            f+=df; r+=dr
        if len(seenp)==2:
            a,c=VAL[seenp[0].piece_type],VAL[seenp[1].piece_type]
            if c>a: out.add('pin')
            elif a>c: out.add('skewer')
    return out
def classify(fen, line):
    b=chess.Board(fen); t=set(); us=b.turn
    m0=b.parse_san(line[0]); piece=b.piece_at(m0.from_square); cap0=b.is_capture(m0); vict=b.piece_at(m0.to_square)
    # removing the defender: first move captures a piece that defends something we take on move 3
    if cap0 and len(line)>=3:
        defended=[s for s in b.attacks(m0.to_square) if b.piece_at(s) and b.piece_at(s).color!=us]
    b.push(m0)
    # attacks created by the moved piece
    tgt=[s for s in b.attacks(m0.to_square) if b.piece_at(s) and b.piece_at(s).color!=us and VAL[b.piece_at(s).piece_type]>=3]
    if len(tgt)>=2 and piece.piece_type!=chess.KING: t.add('double attack' if piece.piece_type in (chess.QUEEN,chess.ROOK,chess.BISHOP) else 'fork')
    t|=ray_pin_skewer(b, m0.to_square, us)
    # sacrifice: our piece is captured next ply and the capturer is a cheaper piece or piece is undefended; later we win back more or mate
    if len(line)>=2:
        try:
            m1=b.parse_san(line[1])
            if b.is_capture(m1) and m1.to_square==m0.to_square:
                lost=VAL[piece.piece_type]
                b2=b.copy(); b2.push(m1)
                if len(line)>=3:
                    m2=b2.parse_san(line[2])
                    if 'Mate' in str(line) or b2.piece_at(m2.to_square) is not None and b2.is_capture(m2):
                        pass
                    # count material after full line
                bb=chess.Board(fen)
                for s in line: bb.push_san(s)
                def mat(bd,c): return sum(VAL[p.piece_type]*(1 if p.color==c else -1) for p in bd.piece_map().values() if p.piece_type!=chess.KING)
                gain=mat(bb,us)-mat(chess.Board(fen),us)
                if bb.is_checkmate() or gain>=0:
                    if lost>=3:
                        # decoy if the capturer is the king (king lured), deflection if the capturer leaves a defended piece/square
                        capr=b.piece_at(m1.from_square)
                        t.add('decoy' if capr and capr.piece_type==chess.KING else 'deflection')
                    # overloading: the capturing piece was defending another piece which we then take
                    if len(line)>=3:
                        m2=b2.parse_san(line[2])
                        if b2.is_capture(m2) and m1.from_square in [s for s in b.attackers(not us, m2.to_square)]:
                            t.add('overloading')
        except Exception: pass
    # removing the defender
    if cap0 and len(line)>=3:
        try:
            b3=chess.Board(fen); b3.push_san(line[0]); b3.push_san(line[1]); m2=b3.parse_san(line[2])
            if b3.is_capture(m2) and m2.to_square in defended: t.add('removing the defender')
        except Exception: pass
    # zwischenzug: at some point we decline an available recapture to give a check or threat first, then recapture later
    try:
        bb=chess.Board(fen)
        for i,s in enumerate(line):
            m=bb.parse_san(s)
            if i>=2 and i%2==0 and bb.move_stack:
                prev=bb.move_stack[-1]
                if bb.is_capture(prev) if False else False: pass
                # previous opponent move captured something and we do not recapture but give check
                pm=bb.peek()
                if bb.piece_at(pm.to_square) and not bb.is_capture(m) and bb.gives_check(m) and any(x.to_square==pm.to_square for x in bb.legal_moves if bb.is_capture(x)):
                    rest=line[i+1:]
                    if any(chess.square_name(pm.to_square) in r for r in rest): t.add('zwischenzug')
            bb.push(m)
    except Exception: pass
    # back rank / mate
    bb=chess.Board(fen)
    for s in line: bb.push_san(s)
    if bb.is_checkmate(): t.add('mate')
    return sorted(t)
d=json.load(open('li_validated.json'))
import collections; c=collections.Counter()
for p in d:
    try: p['themes']=classify(p['fen'],p['line'])
    except Exception as e: p['themes']=[]
    for x in p['themes']: c[x]+=1
json.dump(d,open('li_validated.json','w')); print(c)
