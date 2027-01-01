import chess, chess.engine, json, random
random.seed(7)
eng=chess.engine.SimpleEngine.popen_uci(['node','node_modules/stockfish/bin/stockfish-19-lite-single.js'])
out=[];seen=set()
def mates(b): 
    r=[]
    for m in b.legal_moves:
        b.push(m); 
        if b.is_checkmate(): r.append(m)
        b.pop()
    return r
g=0
while len(out)<150 and g<400:
    g+=1; b=chess.Board(); eng.configure({'UCI_LimitStrength':True,'UCI_Elo':1320+random.randint(0,400)})
    for ply in range(90):
        if b.is_game_over(): break
        ms=mates(b)
        if ms and len(ms)<=4 and len(b.piece_map())<=26 and b.fen() not in seen:
            seen.add(b.fen()); out.append({'fen':b.fen(),'ans':sorted(m.uci() for m in ms),'hl':[],'n':len(ms)})
        mv=random.choice(list(b.legal_moves)) if random.random()<0.2 else eng.play(b,chess.engine.Limit(depth=random.choice([2,3,4]))).move
        b.push(mv)
json.dump(out,open('l6.json','w')); print('l6',len(out)); eng.quit(); import os; os._exit(0)
