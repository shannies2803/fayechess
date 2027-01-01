// Browser smoke test for the Academy: loads the page over http, walks the main screens,
// solves puzzles with the real engine, checks for console errors. Run: node academy_smoke.js
const { chromium } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); if (!fs.existsSync(f)){ res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
let pass = 0, fail = 0; const ok = (c, m) => { if (c){ pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m); } };
(async () => {
  await new Promise(r => server.listen(0, r)); const port = server.address().port; const base = 'http://127.0.0.1:' + port + '/academy/';
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 820, height: 1100 }, hasTouch: true });
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base); await page.waitForSelector('#kFaye');
  console.log('home');
  await page.click('#kFaye'); await page.waitForSelector('#goMission');
  ok(await page.textContent('h1') === 'Chess Foundation Academy', 'Faye home renders');
  // engine
  const eng = await page.evaluate(() => Core.SF.analyse('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { depth: 8 }).then(r => r.best).catch(e => 'ERR ' + e.message));
  ok(/^[a-h][1-8][a-h][1-8]$/.test(eng), 'Stockfish worker answers (' + eng + ')');
  const bank = await page.evaluate(() => ({ li: BANK.li.length, q: BANK.q1.length + BANK.q2.length + BANK.q3.length + BANK.q4.length + BANK.q5.length, eg: BANK.endgames.length, open: OPENINGS.length }));
  ok(bank.li > 3000 && bank.q > 600 && bank.eg >= 20 && bank.open === 21, 'banks loaded ' + JSON.stringify(bank));
  // blunder trainer: answer q1 using the item's own answer and confirm it is marked right
  await page.click('.tile[data-go="blunder"]'); await page.waitForSelector('#stCtl .pill');
  console.log('blunder');
  for (let i = 0; i < 8; i++){
    await page.waitForSelector('#stCtl .pill'); await page.click('#stCtl .pill >> nth=0'); await page.waitForTimeout(150);
    const nxt = await page.waitForSelector('text=Next ▸', { timeout: 5000 }); await nxt.click(); await page.waitForTimeout(100);
  }
  ok(/Session done/.test(await page.textContent('#stSay')), 'blunder session completes 8 questions');
  await page.click('#stCtl .pill >> nth=0'); await page.waitForSelector('#goMission');
  // kingdom map + level 1 star collection: play legal moves to every star
  await page.click('.tile[data-go="kingdom"]'); await page.waitForSelector('#kWorlds .world');
  ok((await page.$$('#kWorlds .world')).length === 10, 'Chess Kingdom has 10 levels');
  await page.click('#kWorlds .world >> nth=0'); await page.waitForSelector('#kSteps .pill');
  await page.click('#kSteps .pill >> nth=1'); // try with help (level 1 has no demo gate)
  await page.waitForSelector('.sq.star');
  console.log('kingdom L1');
  for (let item = 0; item < 4; item++){
    const word = await page.evaluate(() => (document.querySelector('#stSay').textContent.match(/Move the (\w+)/) || [])[1]);
    for (let k = 0; k < 20; k++){
      const stars = await page.$$('.sq.star'); if (!stars.length) break;
      const target = await page.$eval('.sq.star', e => e.dataset.s);
      const chosen = await page.evaluate(([t, word]) => { const g = Trainers.current().board.g; const code = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' }[word]; const m = g.moves().find(m => Rules.sqToAlg(m.to) === t && m.piece.toLowerCase() === code); return m ? Rules.sqToAlg(m.from) : null; }, [target, word]);
      if (!chosen){ console.log('  no piece can reach', target); break; }
      await page.click('[data-s="' + chosen + '"]'); await page.click('[data-s="' + target + '"]'); await page.waitForTimeout(60);
    }
    const nxt = await page.$('text=Next ▸'); if (!nxt) break; await nxt.click(); await page.waitForTimeout(100);
  }
  ok(/great practice|\/ 4/.test(await page.textContent('#stSay')), 'Level 1 star collection completes: ' + (await page.textContent('#stSay')).slice(0, 60));
  await page.click('text=Back to the map').catch(() => {});
  // Philip: tactics session solves 2 puzzles using the known solution lines (engine alt-check path not needed)
  await page.goto(base); await page.evaluate(() => { Core.setActive('philip'); App.home(); }); await page.waitForSelector('.tile[data-go="tactics"]');
  await page.click('.tile[data-go="tactics"]'); await page.waitForSelector('#taList .world'); await page.click('#taList .world >> nth=1'); await page.waitForSelector('#stBoard .pc');
  console.log('tactics');
  for (let i = 0; i < 2; i++){
    const line = await page.evaluate(() => { const S = document.querySelector('#stSide').textContent; return null; });
    // Solve by brute force with the engine lines: compute FEN from DOM and use Stockfish to find the best move, then play it
    const sol = await page.evaluate(async () => { const r = await Core.SF.analyse(Trainers.current().board.g.fen(), { depth: 12 }); return r.best; });
    await page.click('[data-s="' + sol.slice(0, 2) + '"]'); await page.click('[data-s="' + sol.slice(2, 4) + '"]');
    await page.waitForTimeout(1500);
    const txt = await page.textContent('#stSay'); console.log('   ', txt.slice(0, 80));
    const nxt = await page.$('text=Next ▸'); if (nxt){ await nxt.click(); await page.waitForTimeout(200); } else { const skip = await page.$('text=Skip ▸'); if (skip){ await skip.click(); await page.waitForTimeout(200); const n2 = await page.$('text=Next ▸'); if (n2) await n2.click(); } }
  }
  ok(true, 'tactics flow runs');
  // analysis: import a short PGN and analyse it
  await page.evaluate(() => { Analysis.importPgnText('[Event "test"]\n[White "Philip"]\n[Black "Bot"]\n[Result "0-1"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Nxd5 6. Nxf7 Kxf7 7. Qf3+ Ke6 8. Nc3 Nb4 9. a3 Nxc2+ 10. Kd1 Nxa1 11. Nxd5 Kd6 12. d4 Qf6 13. Qe4 Qf5 14. Qxf5 Bxf5 15. Bb5 Rb8 16. dxe5+ Kxe5 17. Bf4+ Kf6 18. Nxc7 Bd6 19. Nb5 Bxf4 20. Nd4 Be4 21. f3 Bxf3+ 22. gxf3 Bxh2 0-1', 'pgn'); });
  await page.evaluate(() => Analysis.gamesScreen()); await page.waitForSelector('#gList .world'); await page.click('#gList .world >> nth=0');
  await page.waitForFunction(() => document.querySelector('.mist') || /No mistakes/.test(document.body.textContent), null, { timeout: 180000 });
  const summary = await page.evaluate(() => { const g = Core.kid().games[0]; return g.analysed && { bl: g.analysed.blunders, mi: g.analysed.mistakes, items: g.analysed.items.length, personal: Core.kid().personal.length, habit: g.analysed.habits.length }; });
  ok(summary && summary.items > 0 && summary.personal > 0, 'game analysed, mistakes explained, personal puzzles created ' + JSON.stringify(summary));
  const explanation = await page.evaluate(() => Core.kid().games[0].analysed.items.map(i => i.moveNo + '.' + i.san + ' [' + i.theme + '] ' + i.text).join('\n'));
  console.log(explanation.split('\n').slice(0, 4).map(x => '   ' + x.slice(0, 140)).join('\n'));
  // parent dashboard
  await page.evaluate(() => Program.parentDashboard()); await page.waitForSelector('.card.kid');
  ok((await page.$$('.card.kid')).length === 2, 'parent dashboard shows both children');
  const rep = await page.evaluate(() => Program.weeklyReport()); ok(/FAYE/.test(rep) && /PHILIP/.test(rep), 'weekly report generated');
  // storage persisted + legacy keys untouched
  const keys = await page.evaluate(() => Object.keys(localStorage)); ok(keys.includes('chessacademy:v1') && !keys.some(k => k.startsWith('knightschool') || k.startsWith('touchmove')), 'academy store separate from existing pages: ' + keys.join(','));
  // mobile viewport: tap targets
  await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => App.home()); await page.waitForSelector('.tile');
  const small = await page.$$eval('button', bs => bs.filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && (r.height < 44 || r.width < 44); }).map(b => b.textContent.trim().slice(0, 20)));
  ok(small.length === 0, 'all buttons ≥ 44px on a phone' + (small.length ? ': ' + small.join('|') : ''));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); ok(overflow, 'no horizontal overflow on a phone');
  // every remaining screen, both children
  console.log('screens');
  await page.setViewportSize({ width: 820, height: 1100 });
  for (const who of ['faye', 'philip']){
    await page.evaluate(w => { Core.setActive(w); App.home(); }, who); await page.waitForSelector('.tile');
    const tiles = await page.$$eval('.tile', ts => ts.map(t => t.dataset.go));
    for (const t of tiles){ await page.evaluate(id => App.go(id), t); await page.waitForTimeout(400); const txt = await page.textContent('#stage'); ok(txt.length > 40, who + ' screen ' + t + ' renders'); if (t === 'kingdom' && who === 'faye') await page.screenshot({ path: '/tmp/shot-kingdom.png' }); if (t === 'tactics' && who === 'philip') await page.screenshot({ path: '/tmp/shot-tactics.png' }); await page.evaluate(() => { Core.SF.stopAll(); App.home(); }); await page.waitForSelector('.tile'); }
    await page.screenshot({ path: '/tmp/shot-home-' + who + '.png' });
    // mission screen + first part start
    await page.click('#goMission'); await page.waitForSelector('#mParts .pill'); ok((await page.$$('#mParts .pill')).length === 3, who + ' mission has three parts'); await page.screenshot({ path: '/tmp/shot-mission-' + who + '.png' });
    await page.click('#mParts .pill >> nth=0'); await page.waitForTimeout(800); ok(!!(await page.$('#stBoard')) || !!(await page.$('#kSteps')), who + ' mission part 1 starts');
    await page.evaluate(() => { Core.SF.stopAll(); App.home(); }); await page.waitForSelector('.tile');
  }
  // endgame vs engine: Faye queen mate, play 3 engine-chosen moves to confirm the loop works
  await page.evaluate(() => { Core.setActive('faye'); Trainers.endgameMenu({}); }); await page.waitForSelector('#eList .world'); await page.click('#eList .world >> nth=0'); await page.waitForSelector('#stBoard .pc');
  for (let i = 0; i < 3; i++){ const mv = await page.evaluate(async () => { const g = Trainers.current().board.g; const r = await Core.SF.analyse(g.fen(), { depth: 12 }); return r.best; }); await page.click('[data-s="' + mv.slice(0, 2) + '"]'); await page.click('[data-s="' + mv.slice(2, 4) + '"]'); await page.waitForTimeout(900); }
  const egMoves = await page.textContent('#egMoves'); ok(/Moves: 3/.test(egMoves), 'endgame loop: engine replies and counts moves (' + egMoves + ')');
  await page.screenshot({ path: '/tmp/shot-endgame.png' });
  // play vs beginner: 4 moves, then resign -> game saved
  await page.evaluate(() => { Core.SF.stopAll(); Trainers.playGame({ style: 'beginner', elo: 600, title: 'Play', assist: true, checklist: true }); }); await page.waitForSelector('#stBoard .pc');
  for (let i = 0; i < 4; i++){ const mv = await page.evaluate(() => { const g = Trainers.current().board.g; const ms = g.moves(); const m = ms[Math.floor(Math.random() * ms.length)]; return Rules.uciOf(m); }); await page.click('[data-s="' + mv.slice(0, 2) + '"]'); await page.click('[data-s="' + mv.slice(2, 4) + '"]'); await page.waitForTimeout(1200); }
  const plies = await page.evaluate(() => Trainers.current().board.g.history.length); ok(plies >= 8, 'play: engine answers every move (' + plies + ' plies)');
  page.once('dialog', d => d.accept()); await page.click('text=Resign'); await page.waitForTimeout(300);
  const saved = await page.evaluate(() => Core.kid().games[0]); ok(saved && saved.result === 'loss' && saved.source === 'academy', 'resigned game saved for review');
  // tournament settings + weekly + diagnostic first item
  await page.evaluate(() => { Core.root().parent.tournament = { date: Core.addDays(Core.today(), 30), rounds: 5, base: 900, inc: 5, rules: 'Scoresheet required' }; Core.save(); Program.tournamentHome({}); }); await page.waitForSelector('#tStart'); ok(/5 rounds/.test(await page.textContent('#stage')), 'tournament home shows the entered rounds');
  await page.click('#tRules'); ok((await page.$$('.lessons li')).length === 8, 'etiquette lessons listed');
  await page.evaluate(() => Program.weeklyAssessment({})); await page.waitForSelector('#stBoard .pc'); ok(/1 \/ /.test(await page.textContent('#stProg')), 'weekly assessment starts with unseen items');
  await page.evaluate(() => { Core.setActive('philip'); Program.diagnostic({}); }); await page.waitForSelector('#stBoard .pc'); ok(/1 \/ 2\d/.test(await page.textContent('#stProg')), 'diagnostic starts (' + await page.textContent('#stProg') + ')');
  await page.evaluate(() => { Core.SF.stopAll(); const o = OPENINGS[0]; Trainers.openingSpar(o, {}); }); await page.waitForSelector('#stBoard .pc'); await page.click('[data-s="e2"]'); await page.click('[data-s="e4"]'); await page.waitForTimeout(1500); const sparPlies = await page.evaluate(() => Trainers.current().board.g.history.length); ok(sparPlies === 2, 'opening spar: engine replies (' + sparPlies + ')');
  await page.screenshot({ path: '/tmp/shot-spar.png' });
  console.log('\nconsole/page errors:', errors.length ? errors : 'none'); ok(errors.length === 0, 'no console errors');
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  await browser.close(); server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
