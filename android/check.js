// opens the trial build on the emulator and plays with it through the page's debugging port
const { chromium } = require('playwright-core');
(async () => {
  const b = await chromium.connectOverCDP('http://127.0.0.1:9222'), p = b.contexts()[0].pages()[0];
  const ok = (n, v) => { console.log((v ? 'PASS ' : 'FAIL ') + n); if (!v) process.exitCode = 1; };
  await p.waitForFunction(() => typeof S !== 'undefined' && S);
  ok('shop connected', await p.evaluate(() => !!Shop && Object.keys(prices).length === 7));
  ok('fonts packed', await p.evaluate(() => document.fonts.load('16px Assistant', 'א').then(f => f.length > 0)));
  ok('skins listed', await p.evaluate(() => document.querySelectorAll('#home #skins button').length === 12));
  ok('pictures load', await p.evaluate(() => fetch('tex/s-foot.webp').then(r => r.ok)));
  ok('computer answers', await p.evaluate(async () => { UI.mode = 'ai'; const m = await ask({ game: 'ch', level: 2, s: Chess.init(), o: {} }); return !!m && worker !== false; }));
  ok('sounds load', await p.evaluate(async () => { startAudio(); for (let i = 0; i < 40 && Object.keys(bank).length < 22; i++) await new Promise(r => setTimeout(r, 200)); return Object.keys(bank).length === 22; }));
  await p.evaluate(() => tryOn('foot')); ok('trial look', await p.evaluate(() => UI.skin === 'foot' && !$('shop').hidden));
  await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
