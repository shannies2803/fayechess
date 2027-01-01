import chess, chess.engine, json, sys, time
rows=json.load(open('li_packed.json'))
eng=chess.engine.SimpleEngine.popen_uci(['node','node_modules/stockfish/bin/stockfish-19-lite-single.js'])
out=[];bad=0;t0=time.time()
for k,s in enumerate(rows):
    fen,line,rating,theme,eg=s.split('|')
    b=chess.Board(fen); moves=line.split()
    ok=True
    try:
        for m in moves: b.push_san(m)
    except Exception as e: ok=False
    b=chess.Board(fen)
    info=eng.analyse(b, chess.engine.Limit(depth=12), multipv=2)
    best=[(b.san(i['pv'][0]), i['score'].pov(b.turn)) for i in info]
    sol=moves[0].replace('+','').replace('#','')
    bestsan=[x[0].replace('+','').replace('#','') for x in best]
    s1=best[0][1]; alt=None; status='ok'
    if ok and sol!=bestsan[0]:
        # is solution among top2 and roughly equal? else flag
        if len(best)>1 and sol==bestsan[1] and (best[1][1].is_mate() or (s1.score() is not None and best[1][1].score() is not None and s1.score()-best[1][1].score()<80)):
            status='ok'
        else: status='engine-disagrees'
    if ok and len(best)>1 and sol==bestsan[0]:
        s2=best[1][1]
        if (s2.is_mate() and s2.mate()>0 and s1.is_mate()) or (s1.score() is not None and s2.score() is not None and s2.score()>=300 and s1.score()-s2.score()<60):
            alt=best[1][0]
    if not ok: status='illegal'
    if status!='ok': bad+=1
    out.append({'fen':fen,'line':moves,'rating':int(rating),'theme':theme,'eg':eg,'status':status,'alt':alt,'eval':str(s1)})
    if k%200==0: print(k, round(time.time()-t0), 'bad', bad, flush=True)
json.dump(out,open('li_validated.json','w'))
print('done',len(out),'bad',bad)
eng.quit()
