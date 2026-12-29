// talks to the page inside the trial build through its debugging port
const WebSocket = require('ws');
(async () => {
  const t = (await (await fetch('http://127.0.0.1:9222/json')).json()).find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl, { perMessageDeflate: false });
  await new Promise((r, n) => { ws.on('open', r); ws.on('error', n); });
  let id = 0; const wait = new Map();
  ws.on('message', m => { const d = JSON.parse(m); if (wait.has(d.id)) wait.get(d.id)(d.result); });
  const run = js => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async()=>{${js}})()`, awaitPromise: true, returnByValue: true } })); })
    .then(r => r.exceptionDetails ? 'threw: ' + (r.exceptionDetails.exception || {}).description : r.result.value);
  const ok = async (n, js) => { const v = await run(js); console.log((v === true ? 'PASS ' : 'FAIL ') + n + (v === true ? '' : ' ' + JSON.stringify(v))); if (v !== true) process.exitCode = 1; };
  console.log(await run('return navigator.userAgent'));
  await ok('game ready', 'return !!S&&!$("home").hidden');
  await ok('shop connected', 'return !!Shop&&Object.keys(prices).length===7');
  await ok('fonts packed', 'const f=await document.fonts.load("16px Assistant","א");return f.length>0');
  await ok('skins listed', 'return document.querySelectorAll("#home #skins button").length===12');
  await ok('pictures load', 'return (await fetch("tex/s-foot.webp")).ok');
  await ok('sounds load', 'startAudio();for(let i=0;i<60&&Object.keys(bank).length<22;i++)await pause(200);return Object.keys(bank).length===22');
  await ok('computer answers in the background', 'const m=await ask({game:"ch",level:2,s:Chess.init(),o:{}});return !!m&&worker!==false&&!!worker');
  await ok('backgammon network', 'const s=BG.init();s.start=false;const[a,b]=BG.sides(s,0);return typeof await ask({game:"bg",level:3,s:{me:a,op:b,dice:[3,1]}})==="string"');
  await ok('two checkers close a point', 'const s=BG.init();s.start=false;s.turn=0;s.rolled=true;s.dice=[4,2];const c=BG.pair(s,8,6).get(4);return !!c&&BG.play(BG.play(s,c[0]),c[1]).p[3]===2');
  await ok('hand pictures packed', 'const F=TONES.flatMap((_,i)=>HANDP.map(p=>`arm-${i}-${p}`)).concat(CLOTH.map((_,i)=>"sleeve-"+i));for(const f of F){const m=new Image();m.src=`tex/${f}.webp`;await m.decode();if(m.naturalWidth!==640)return f}return F.length===23');
  await ok('hand colours kept', 'UI.game="bg";UI.hands=[[3,6],[1,1]];saveUI();menu();return !!document.querySelector("#armBox img[src*=\\"arm-3\\"]")&&document.querySelectorAll("#armBox .dots button").length===13');
  await ok('throw with the new hand', 'leaveHome();S.first=null;S.dice=[5,3];S.used=[];S.turn=0;startThrow(0);await pause(400);const n=document.querySelectorAll(".hand img").length;await pause(1900);return n===4&&!anim');
  await ok('several checkers out together', 'const s=BG.init();s.start=false;s.p=Array(24).fill(0);s.p[5]=2;s.p[4]=2;s.off=[11,0];s.p[20]=-15;s.turn=0;s.rolled=true;s.dice=[6,5];const m=BG.offAll(s,[5,6]);return !!m&&m.reduce((q,x)=>BG.play(q,x),s).off[0]===13');
  await ok('dice to the coach', 'delete S.first;S.over=null;S.start=false;S.p=Array(24).fill(0);for(let i=0;i<6;i++)S.p[i]=2;S.p[10]=3;S.p[18]=-14;S.bar=[0,1];S.off=[0,0];S.turn=0;S.rolled=true;S.dice=[1,2];S.used=[1,2];UI.mode="two";render();passTurn();await pause(300);const a=S.turn===0&&!S.rolled&&!!document.querySelector("#coach");await pause(3300);return a&&!document.querySelector("#coach")');
  await ok('opening screen: levels, hand, quiet dice switch', 'UI.game="bg";UI.mode="two";UI.real=false;home();const h=$("home"),t=[...h.querySelectorAll("button")].find(b=>b.textContent==="חזק");t.click();const a=UI.mode==="ai"&&UI.level===3&&h.querySelectorAll(".dots button").length===13;h.querySelector(".chipdice").click();const b=UI.real;h.querySelector(".chipdice").click();UI.mode="two";leaveHome();return a&&b&&!UI.real');
  await ok('tapped dice', 'load();newGame();startWith(0);UI.real=true;render();throwDice(0);const f=document.querySelectorAll("#pad .faces");f[0].children[5].click();f[1].children[4].click();document.querySelector("#pad .row button").click();const r=S.rolled&&S.dice.join()==="6,5"&&S.luck[0][1]===11;UI.real=false;newGame();return r');
  await ok('update note', 'const v=Updater.version();updateFound({code:v,what:"x"});home();const a=!document.querySelector(".newer");updateFound({code:v+1,what:"new"});const b=!!document.querySelector(".newer");return a&&b');
  await ok('update file arrives whole', 'const old=window.updateStep,l=[];window.updateStep=(n,d)=>{l.push(n);old(n,d)};Updater.get();for(let i=0;i<120&&!l.some(x=>/^ירד|לא הצליחה/.test(x));i++)await pause(500);newer=null;leaveHome();return l.some(x=>/^ירד/.test(x))||l.slice(-2).join()');
  await ok('trial look', 'tryOn("foot");return UI.skin==="foot"&&!$("shop").hidden');
  await ok('layout fits', 'await pause(500);return document.documentElement.scrollWidth<=innerWidth&&$("shop").getBoundingClientRect().bottom<=innerHeight+1');
  ws.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
