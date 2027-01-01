import chess, chess.engine, json
eng=chess.engine.SimpleEngine.popen_uci(['node','node_modules/stockfish/bin/stockfish-19-lite-single.js'])
# (id, who, name, fen, goal, par moves, tip)
EG=[
 ('kq1','faye','Queen and king: box the king','8/8/8/3k4/8/8/8/Q3K3 w - - 0 1','mate',12,'Use the queen a knight-move away from the king to shrink the box. Bring your king. Never give stalemate.'),
 ('kq2','faye','Queen and king: finish it','8/8/8/8/8/2k5/8/4KQ2 w - - 0 1','mate',14,'Push the king to the edge, then mate with the king supporting.'),
 ('kr1','faye','Rook and king: the box','8/8/8/3k4/8/8/8/R3K3 w - - 0 1','mate',18,'Keep the rook far away, use your king to take the opposition, then check to push the king back.'),
 ('kr2','faye','Rook and king: on the edge','3k4/8/8/8/8/8/8/R3K3 w - - 0 1','mate',16,'Cut the king off on the last rank with your rook, then walk your king up.'),
 ('kp1','faye','Promote the pawn','8/8/8/8/3k4/8/3P4/3K4 w - - 0 1','draw-ok-win',20,'Your king must go in front of the pawn. Can you queen it? Try! (This one is a draw with best play - the lesson is to try the right idea.)'),
 ('kp2','faye','Promote the pawn (king in front)','8/8/3k4/8/3K4/8/3P4/8 w - - 0 1','win',20,'King in front of the pawn, pawn behind. Take the opposition and the pawn will queen.'),
 ('st1','faye','Avoid stalemate','7k/8/5K2/8/8/8/8/6Q1 w - - 0 1','mate',4,'Careful: do not take away all the king moves without giving check.'),
 ('st2','faye','Avoid stalemate 2','k7/2Q5/8/8/8/8/8/K7 w - - 0 1','mate',4,'The black king has no moves. Any queen move that is not check is stalemate. Find the check that mates.'),
 ('up1','faye','You are a queen up: win','4k3/pppp1ppp/8/8/8/8/PPPP1PPP/3QK3 w - - 0 1','win',40,'When you are far ahead: trade pieces, push pawns, keep your king safe.'),
 ('kp3','philip','Opposition','8/8/4k3/8/4K3/8/4P3/8 w - - 0 1','win',20,'King first, pawn second. Gain the opposition.'),
 ('kp4','philip','Key squares','8/8/8/8/8/1k6/3P4/1K6 w - - 0 1','draw',30,'Reach a key square with your king... but here Black holds. Find out why and hold the draw as Black later.'),
 ('kp5','philip','Outside passed pawn','8/5k2/8/8/P7/5K2/8/8 w - - 0 1','win',20,'Rook pawns are the hardest to queen. Count the squares (the rule of the square).'),
 ('kp6','philip','Defend: the square rule','8/8/8/8/8/4k3/P7/5K2 b - - 0 1','draw',20,'Black to move: can the king catch the pawn? Hold the draw.'),
 ('lu1','philip','Lucena: build the bridge','1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1','win',16,'Rook to the 4th rank, king out, bridge.'),
 ('ph1','philip','Philidor: hold the draw','4k3/8/8/4PK2/8/8/r7/4R3 b - - 0 1','draw',30,'Keep the rook on the third rank until the pawn advances, then check from behind.'),
 ('re1','philip','Rook ending: active rook','8/8/4k3/8/8/4K3/3R4/5r2 w - - 0 1','draw',30,'Keep your rook active; cut off the king.'),
 ('re2','philip','Rook and pawn vs rook: win','8/8/3k4/8/3PK3/8/8/r6R w - - 0 1','win',40,'Use the king to shelter the pawn; cut the black king off by a file.'),
 ('qp1','philip','Queen vs bishop pawn on the 7th','7K/6Q1/8/8/8/8/2p5/1k6 w - - 0 1','draw',20,'Knight and bishop pawns on the 7th draw! Recognise it and do not waste time.'),
 ('qp2','philip','Queen vs pawn on the 7th (win)','5K2/6Q1/8/8/8/8/3p4/3k4 w - - 0 1','win',20,'A bishop pawn? Draw. A centre pawn? Win. Use zigzag checks to approach with the king.'),
 ('cv1','philip','Convert an extra piece','4k3/pppp1ppp/8/8/8/8/PPPP1PPP/3NK3 w - - 0 1','win',60,'Up a piece: trade pieces, not pawns. Create a passed pawn.'),
 ('cv2','philip','Convert an exchange up','4k3/pppp1ppp/8/8/8/8/PPPP1PPP/3RK3 w - - 0 1','win',60,'Activate the rook on an open file; attack weak pawns.'),
 ('df1','philip','Defend a pawn down','4r1k1/5ppp/8/8/8/8/4PPPP/4R1K1 b - - 0 1','draw',50,'Keep your king active and trade pawns; fewer pawns, more draws.'),
 ('bn1','philip','Two rooks vs king','4k3/8/8/8/8/8/R7/1R2K3 w - - 0 1','mate',8,'The lawnmower: rooks on neighbouring ranks push the king.'),
 ('kq3','faye','Queen mate in one','6k1/8/6K1/8/8/8/8/Q7 w - - 0 1','mate',1,'The king is on the edge and your king guards the escape squares. One queen move ends it.'),
 ('kr3','faye','Rook mate in one','6k1/8/6K1/8/8/8/8/R7 w - - 0 1','mate',1,'Your king takes away f7, g7 and h7. Now the rook gives the back-rank mate.'),
 ('ld1','faye','Ladder mate','6k1/8/8/8/8/8/R7/1R4K1 w - - 0 1','mate',2,'Rooks climb like a ladder: one rook cuts off the 7th rank, the other checks on the 8th.'),
 ('st3','faye','Avoid stalemate 3','7k/5Q2/6K1/8/8/8/8/8 w - - 0 1','mate',1,'Several queen moves are stalemate. Only a check can be mate.'),
 ('kp7','faye','Pawn on the 7th: queen it','8/4P3/8/8/8/8/8/k3K3 w - - 0 1','win',3,'Promote, then mate with queen and king.'),
 ('kp8','faye','Two split pawns beat a king','8/8/8/4k3/8/8/3P1P2/4K3 w - - 0 1','win',30,'The king cannot stop two pawns two files apart. Push the one the king is not watching.'),
 ('kp9','philip','Opposition as Black: hold the draw','8/8/8/4k3/8/4PK2/8/8 b - - 0 1','draw',30,'Stay in front of the pawn. When the pawn reaches the 6th, take the opposition.'),
 ('rp1','philip','Rook pawn: the corner draws','7k/8/6K1/8/8/8/7P/8 b - - 0 1','draw',20,'Shuffle between g8 and h8. The rook pawn can never queen while you own the corner.'),
 ('kp10','philip','Connected passed pawns','8/8/8/3k4/8/8/3PP3/4K3 w - - 0 1','win',30,'Advance the pawns together; the king cannot take one without the other queening.'),
 ('kp11','philip','Protected passed pawn','8/8/4k3/3pP3/3P4/5K2/8/8 w - - 0 1','win',40,'The e-pawn is protected and ties the black king down. Walk your king to the queenside pawns.'),
 ('cv3','philip','Convert two pawns up','4k3/ppp2ppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1','win',60,'Create a passed pawn on the side where you are up, use the king, and keep the other side closed.'),
 ('bb1','philip','Two bishops mate','4k3/8/8/8/8/8/8/2BBK3 w - - 0 1','win',19,'The bishops work side by side to build a wall. Push the king to a corner, then mate.'),
 ('qk1','philip','Queen vs rook pawn: king is close','7Q/8/8/8/8/2K5/p7/k7 w - - 0 1','mate',1,'With your king on c3 there is no stalemate trick: b2 is covered. One queen move mates.'),
 ('bn2','philip','Back rank: count the defenders','5rk1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1','draw',20,'Not every back rank is weak: count the defenders before you sacrifice.'),
]
out=[]
for id_,who,name,fen,goal,par,tip in EG:
    b=chess.Board(fen); assert b.is_valid(), fen
    info=eng.analyse(b, chess.engine.Limit(depth=22))
    s=info['score'].pov(b.turn)
    v='M'+str(s.mate()) if s.is_mate() else str(s.score())
    ok={'mate':(s.is_mate() and s.mate()>0) or (s.score() or 0)>=500,'win':(s.is_mate() and s.mate()>0) or (s.score() or 0)>=250,'draw':not s.is_mate() and abs(s.score() or 0)<=60,'draw-ok-win':True}[goal]
    print(id_, goal, v, 'OK' if ok else 'CHECK', flush=True)
    out.append({'id':id_,'who':who,'name':name,'fen':fen,'goal':goal,'par':par,'tip':tip,'eval':v,'verified':bool(ok)})
import os
json.dump(out,open(os.environ.get('OUT','endgames.json'),'w'))
eng.quit()
import os; os._exit(0)
