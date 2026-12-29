/* The app: state, players, drawing, dice, sound, menus. Rules live in rules.js, the computer player in ai.js */
"use strict";
const $=id=>document.getElementById(id);
const GAMES={bg:'שש-בש',ch:'שחמט',ck:'דמקה'},MODES={two:'שני שחקנים',ai:'מול המחשב'},LEVELS={1:'חלש',2:'בינוני',3:'חזק',4:'אלוף'},NAMES=['לבן','שחור'];
const SKINS={salon:['מהגוני',0],emerald:['אזמרגד',0],royal:['ספיר מלכותי',0],marble:['שיש וזהב',1],ruby:['אודם',0],onyx:['אוניקס וזהב',0],
 foot:['כדורגל',0,1],bask:['כדורסל',0,1],vol:['כדורעף',0,1],ten:['טניס',0,1],base:['בייסבול',0,1],ice:['הוקי קרח',1,1]}; /* name, stone sound, sports */
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const el=(tag,cls,html)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(html!==undefined)e.innerHTML=html;return e};
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

/* ---------- shop: exists only inside the Android app, which provides window.Shop. on the web the paid skins are not shown ---------- */
const Shop=window.Shop||null,ask4=(f,d)=>{try{return JSON.parse(Shop[f]())}catch(e){return d}};
let owned=new Set(Shop?ask4('owned',[]):[]),prices=Shop?ask4('prices',{}):{},trial=null; /* trial: a locked skin being looked at */
const ALL='skins_sport',unlocked=k=>!SKINS[k][2]||owned.has('skin_'+k)||owned.has(ALL);
function tryOn(k){const back=trial?trial.back:UI.skin;trial={k,back};UI.skin=k;skin();drawer(false);if(!$('home').hidden)leaveHome();render();maybeAI();shopBar()}
function endTrial(){if(!trial)return;UI.skin=trial.back;trial=null;skin();shopBar()}
function shopBar(note){const b=$('shop');b.hidden=!trial;if(!trial)return;const p=prices['skin_'+trial.k],all=prices[ALL],r=el('div','row');
 if(p)r.append(btn('קנייה '+p,()=>Shop.buy('skin_'+trial.k),{pri:true}));if(all)r.append(btn('כל ענפי הספורט '+all,()=>Shop.buy(ALL)));
 r.append(btn('חזרה',()=>{endTrial();home()}));b.replaceChildren(el('div','say',note||(p?'תצוגה מקדימה: '+SKINS[trial.k][0]:'החנות לא זמינה כרגע')),r)}
/* a newer version: only in the app that people install from the link. the phone side looks at the site, downloads the file and opens the installer */
const Up=window.Updater||null;let newer=null,upNote='';
window.updateFound=o=>{if(!Up||!(o.code>Up.version())||store.get('tbl:later')===o.code+':'+new Date().toDateString())return;newer=o;if(!$('home').hidden)home()};
window.updateStep=(note,done)=>{upNote=done?'':note;const n=$('upnote');if(done)newer&&home();if(note&&done)setTimeout(()=>{const x=$('upnote');if(x)x.textContent=note});else if(n)n.textContent=note;const b=$('upgo');if(b)b.disabled=!done};
function updateCard(){const c=el('section','newer','<div class="t">יש עדכון חדש</div>'),w=el('p');w.textContent=newer.what||'';const n=el('div','n');n.id='upnote';n.textContent=upNote;const r=el('div','row'),go=btn('עדכן עכשיו',()=>{updateStep('מתחיל להוריד...',false);Up.get()},{pri:true,off:!!upNote});go.id='upgo';r.append(go,btn('אחר כך',()=>{store.set('tbl:later',newer.code+':'+new Date().toDateString());newer=null;home()}));c.append(w,n,r);return c}
/* called by the app when prices arrive or a purchase changes */
window.shopChanged=note=>{owned=new Set(ask4('owned',[]));prices=ask4('prices',{});if(trial&&unlocked(trial.k)){trial=null;saveUI();play('win')}skin();shopBar(note);if(!$('home').hidden)home();else render()};

/* ---------- state ---------- */
let UI={game:'bg',mode:'two',level:2,human:0,free:false,force:true,fly:true,back:false,flip:false,sound:true,vib:true,face:true,skin:'salon',throwAi:false,match:0,clock:0};
let S,hist=[],sel=null,mate=null,many=1,bunch=null,promo=null,anim=0,seen='';
let pend=null; /* chess and checkers: the position before the move, until "end turn" is pressed */
let secs=0;
const engine=()=>UI.game==='ch'?Chess:UI.game==='ck'?Check:BG;
const ckOpts=()=>({force:UI.force,fly:UI.fly,back:UI.back});
const legalNow=()=>UI.game==='ck'?Check.legal(S,ckOpts()):engine().legal(S);
const isFree=()=>UI.mode==='two'&&UI.free,isAI=side=>UI.mode==='ai'&&side!==UI.human;
const key=()=>'tbl:'+UI.game+':'+UI.mode+(isFree()?':free':'');
const saveUI=()=>store.set('tbl:ui',trial?{...UI,skin:trial.back}:UI);
const seenKey=()=>String(S.roll||0);
const flipped=()=>(UI.mode==='ai'&&UI.human===1)!==UI.flip;
const lowSide=()=>flipped()?1:0;               /* who sits at the bottom of the screen */
const faceOff=()=>UI.mode==='two'&&UI.face;    /* the players sit opposite each other */
const turnDone=()=>!!pend&&(S.turn!==pend.turn||!!S.over);
const active=()=>pend?pend.turn:S.turn;
/* backgammon: a fair draw picks who starts, and that player throws both dice and plays right away */
function draw(s){s.start=false;delete s.op;delete s.tie;s.turn=fairDie()%2;return s}
function fresh(){const s=engine().init();s.r=0;if(UI.game!=='bg')return s;draw(s);s.first={go:false,d:[0,0]};return s}
function save(){store.set(key(),pend||S);saveUI()}
function load(){stopAI();stopThrow();pend=null;sel=null;promo=null;hist=[];heard=null;S=store.get(key())||fresh();if(S.start)draw(S);S.opening=false;secs=store.get('tbl:time:'+key())||0;seen=seenKey();loadClk();render();maybeAI()}
function commit(n,record=true){if(record){hist.push(S);if(hist.length>200)hist.shift()}n.r=(S.r||0)+1;const ended=n.over&&!S.over;S=n;
 if(ended&&!isFree()&&S.over.w>=0){const sc=score();sc[S.over.w]+=UI.game==='bg'?BG.worth(S.over):1;store.set('tbl:score:'+key(),sc)}
 save();render();maybeAI()}
const score=()=>store.get('tbl:score:'+key())||[0,0];
/* backgammon series: first to 3, 5 or 7 wins. a mars counts 2, a turkish mars 3 */
const matchWon=()=>{const s=score();return UI.game==='bg'&&UI.match&&Math.max(...s)>=UI.match?(s[0]>s[1]?0:1):-1};
/* chess clock: seconds left for each side. it runs until "end turn" is pressed, starting with the first move */
let clk=null;
const hasClk=()=>UI.game==='ch'&&!isFree()&&!!UI.clock;
const saveClk=()=>store.set('tbl:clk:'+key(),clk&&{min:UI.clock,left:clk});
function resetClk(){clk=hasClk()?[UI.clock*60,UI.clock*60]:null;if(UI.game==='ch')saveClk()}
function loadClk(){const c=hasClk()&&store.get('tbl:clk:'+key());clk=c&&c.min===UI.clock?c.left:null;if(hasClk()&&!clk)resetClk()}
const mmss=t=>Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
function tickClk(){if(!clk||!hasClk()||!(pend||S.last.length))return;const side=active();clk[side]=Math.max(0,clk[side]-1);if(clk[side]%5===0)saveClk();
 const e=document.querySelector(`.time[data-side="${side}"]`);if(e){e.textContent=mmss(clk[side]);e.classList.toggle('low',clk[side]<=30)}
 if(clk[side]>0)return;stopAI();promo=null;sel=null;if(pend){S=pend;pend=null}
 const n=clone(S),only=n.b.filter(p=>p&&col(p)===1-side).length===1; /* a bare king cannot win on time */
 n.over={w:only?-1:1-side,t:'נגמר הזמן'};saveClk();commit(n,false)}
function move(n){if(!pend)pend=S;n.r=S.r;S=n;render()}
function endTurn(){if(!turnDone())return;const n=S;S=pend;pend=null;sel=null;heard=null;commit(n)}
function undo(){if(anim)return;stopAI();sel=null;promo=null;heard=null;if(pend){S=pend;pend=null;return render()}if(!hist.length)return;S=hist.pop();save();render();maybeAI()}
const canUndo=()=>!!pend||(hist.length>0&&!S.over&&!isAI(S.turn));
function newGame(){stopAI();stopThrow();if(matchWon()>=0)store.set('tbl:score:'+key(),[0,0]);resetClk();pend=null;sel=null;promo=null;hist=[];heard=null;secs=0;store.set('tbl:time:'+key(),0);const n=fresh();n.r=(S.r||0)+1;S=n;seen=seenKey();save();render();maybeAI()}
function myTurn(){return !S.over&&!turnDone()&&(isFree()||!isAI(S.turn))}

/* ---------- throwing: each player throws from his own side ---------- */
const mayThrow=side=>UI.game==='bg'&&!anim&&!isFree()&&!S.over&&!S.first&&!S.rolled&&S.turn===side;
const throwBtn=side=>mayThrow(side)&&(!isAI(side)||UI.throwAi||UI.real);
function throwDice(side){if(!mayThrow(side))return;if(UI.real)return pad(side);sel=null;hist=[];const n=BG.roll(S);
 const st=store.get('tbl:dice')||[[0,0,0,0,0,0],[0,0,0,0,0,0]],got=[n.dice[0],n.dice[1]];for(const v of got)st[side][v-1]++;store.set('tbl:dice',st);
 tally(n,side,got);commit(n,false)}
/* what each player threw in this game: throws, pips (a double counts twice), doubles */
function tally(n,side,[a,b]){const l=n.luck=n.luck||[[0,0,0],[0,0,0]];l[side][0]++;l[side][1]+=a===b?4*a:a+b;if(a===b)l[side][2]++}
/* real dice from the table at home: the player taps what came out, for himself and for the computer */
function pad(side){$('pad')?.remove();const o=el('div'),c=el('div','card','<h3>'+(isAI(side)?'הקוביות של המחשב':UI.mode==='ai'?'הקוביות שלך':'הקוביות של ה'+NAMES[side])+'</h3><p>'+(isAI(side)?'זרוק בשביל המחשב, והקש מה יצא':'זרוק על השולחן, והקש מה יצא')+'</p>'),got=[0,0];o.id='pad';if(faceOff()&&side!==lowSide())c.classList.add('turned180');
 const ok=btn('זה מה שיצא',()=>{o.remove();if(!mayThrow(side))return;sel=null;hist=[];const n=clone(S);n.dice=got[0]===got[1]?Array(4).fill(got[0]):got.slice();BG.rolled(n);tally(n,side,got);sample(any('land'),.6);buzz(15);seen=String(n.roll);commit(n,false)},{pri:true,off:true});
 [0,1].forEach(k=>{const r=el('div','faces');for(let v=1;v<7;v++){const b=btn('',()=>{got[k]=v;play('tap');r.querySelectorAll('button').forEach((x,i)=>x.setAttribute('aria-pressed',i===v-1));ok.disabled=!(got[0]&&got[1])},{pressed:false});b.setAttribute('aria-label',(k?'קובייה שנייה: ':'קובייה ראשונה: ')+v);b.innerHTML=Array.from({length:9},(_,i)=>PIPS[v].includes(i)?'<i></i>':'<span></span>').join('');r.append(b)}c.append(r)});
 const row=el('div','row');row.append(ok,btn('חזור',()=>o.remove()));c.append(row);o.append(c);$('box').append(o)}

/* ---------- the computer thinks in a worker, so the screen never freezes ---------- */
let worker=null,jobs=new Map(),jobId=0,aiTimer=0,aiRun=0,plan=null,thinking=false;
function ask(job){return new Promise((ok,no)=>{
 if(worker===null){try{worker=new Worker('ai.js');worker.onmessage=e=>{const j=jobs.get(e.data.id);jobs.delete(e.data.id);if(j)e.data.err?j.no(e.data.err):j.ok(e.data.r)};
  worker.onerror=()=>{worker=false;for(const j of jobs.values())local(j.job).then(j.ok,j.no);jobs.clear()}}catch(e){worker=false}}
 if(!worker)return local(job).then(ok,no);
 job.id=++jobId;jobs.set(job.id,{ok,no,job});worker.postMessage(job)})}
let localAI=null;
function local(job){const add=src=>new Promise((ok,no)=>{const s=el('script');s.src=src;s.onload=ok;s.onerror=no;document.head.append(s)});
 localAI=localAI||add('bgnet.js').then(()=>add('ai.js'));return localAI.then(()=>AI.think(job))}
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function stopAI(){clearTimeout(aiTimer);aiRun++;plan=null;thinking=false}
function maybeAI(){clearTimeout(aiTimer);const run=++aiRun;thinking=false;if(UI.mode!=='ai'||S.over||S.first||pend||!$('home').hidden)return;const me=1-UI.human;
 if(UI.game==='bg'&&!S.rolled){ /* its throw: by the player's button, or by itself */
  if(!UI.throwAi&&!UI.real&&S.turn===me)aiTimer=setTimeout(()=>{if(run===aiRun)anim?maybeAI():throwDice(me)},700);return}
 if(S.turn!==me)return;
 aiTimer=setTimeout(async()=>{if(run!==aiRun)return;if(anim)return maybeAI();
  try{
   if(UI.game==='bg'){if(!BG.legal(S).length)return;
    if(!plan||plan.roll!==S.roll||!plan.moves.length){const[a,b]=BG.sides(S,S.turn),t=await ask({game:'bg',level:UI.level,s:{me:a,op:b,dice:BG.free(S)}});if(run!==aiRun)return;plan={roll:S.roll,moves:BG.pathTo(S,t)||[BG.legal(S)[0]]}}
    return commit(BG.play(S,plan.moves.shift()),false)}
   thinking=true;bars();const t0=Date.now(),m=await ask({game:UI.game,level:UI.level,s:S,o:ckOpts()});if(run!==aiRun)return;
   await pause(Math.max(0,(S.chain>=0?300:650)-(Date.now()-t0)));if(run!==aiRun)return;thinking=false;
   const ms=legalNow(),x=ms.find(q=>q.f===m.f&&q.t===m.t&&(q.pr||undefined)===(m.pr||undefined))||ms[0];
   commit(UI.game==='ck'?Check.play(S,x,ckOpts()):Chess.play(S,x),false)
  }catch(e){if(run!==aiRun)return;thinking=false;const ms=legalNow();if(ms.length)commit(UI.game==='ck'?Check.play(S,ms[0],ckOpts()):engine().play(S,ms[0]),false)}
 },UI.game==='bg'?430:120)}

/* ---------- touch ---------- */
function tapSquare(i){if(!myTurn()||promo)return;
 if(isFree()){if(sel===null){if(S.b[i])sel=i}else if(sel===i)sel=null;else{const n=clone(S);n.b[i]=n.b[sel];n.b[sel]='';n.last=[sel,i];n.chain=-1;sel=null;return commit(n)}return render()}
 const ms=legalNow(),from=UI.game==='ck'&&S.chain>=0?S.chain:sel,hit=ms.filter(m=>m.f===from&&m.t===i);
 if(hit.length){sel=null;if(hit[0].pr){promo=hit;return render()}return move(UI.game==='ck'?Check.play(S,hit[0],ckOpts()):Chess.play(S,hit[0]))}
 const was=sel;sel=ms.some(m=>m.f===i)?i:null;if(sel!==null&&sel!==was)play('tap');render()}
/* backgammon targets: board index 0..23, 'bar0','bar1','off0','off1' */
function tapBG(t){if(anim)return;
 if(isFree()){
  const has=x=>x[0]==='b'?S.bar[+x[3]]>0:x[0]==='o'?S.off[+x[3]]>0:S.p[+x]!==0;
  if(sel===null){if(has(t))sel=t;return render()}
  if(sel===t){sel=null;return render()}
  const n=clone(S),owner=sel[0]==='b'||sel[0]==='o'?+sel[3]:(n.p[+sel]>0?0:1),sg=owner?-1:1;
  if((t[0]==='b'||t[0]==='o')&&+t[3]!==owner){sel=null;return render()}
  if(t[0]!=='b'&&t[0]!=='o'&&n.p[+t]*sg<0){if(Math.abs(n.p[+t])>1){sel=null;return render()}n.bar[1-owner]++;n.p[+t]=0}
  if(sel[0]==='b')n.bar[owner]--;else if(sel[0]==='o')n.off[owner]--;else n.p[+sel]-=sg;
  if(t[0]==='b')n.bar[owner]++;else if(t[0]==='o')n.off[owner]++;else n.p[+t]+=sg;
  n.over=null;sel=null;return commit(n)}
 if(!myTurn()||!S.rolled)return;
 const ms=BG.legal(S),me=S.turn,dist=x=>x==='bar'+me?25:x==='off'+me?0:/^\d+$/.test(x)?(me?24-+x:+x+1):-1;
 const n=many,m1=mate,bn=bunch;many=1;mate=null;bunch=null; /* on doubles every further tap on the stack adds a checker, up to four */
 if(sel!==null){
  /* taking out: any checkers that can all leave with this throw are picked together, and a tap on the tray takes them out */
  if(bn&&dist(t)===0){sel=null;return commit(BG.offAll(S,bn).reduce((st,m)=>BG.play(st,m),S))}
  if(m1===null&&dist(t)>0&&dist(t)<=6&&dist(sel)<=6){const all=(bn||Array(n).fill(dist(sel))).concat(dist(t));if(BG.offAll(S,all)){bunch=all;sel=t;play('tap');return render()}
   if(bn){const p=t===sel&&new Set(bn).size===2&&bn.length===2&&BG.reach(S,bn[0]).get(dist(t));sel=null;if(p)return commit(p.reduce((st,m)=>BG.play(st,m),S));return render()}}
  if(bn){sel=null;return render()}
  const both=m1!==null&&BG.pair(S,dist(m1),dist(sel)).get(dist(t));if(both){sel=null;return commit(both.reduce((st,m)=>BG.play(st,m),S))}
  if(m1!==null&&t===m1)return render(); /* a tap on one of the two lets it go */
  if(m1!==null&&t===sel){const p=BG.reach(S,dist(m1)).get(dist(t));if(p){sel=null;return commit(p.reduce((st,m)=>BG.play(st,m),S))}sel=m1;return render()}
  if(t===sel){if(n<4&&BG.groupReach(S,dist(sel),n+1).size){many=n+1;play('tap')}else sel=null;return render()}
  /* a second checker, when the two can land together on one point: both stay picked. nothing is shown before the player picks them */
  if(n===1&&dist(t)>0&&BG.pair(S,dist(sel),dist(t)).size){mate=sel;sel=t;play('tap');return render()}
  const path=(n>1?BG.groupReach(S,dist(sel),n):BG.reach(S,dist(sel))).get(dist(t));
  if(path){sel=null;return commit(path.reduce((st,m)=>BG.play(st,m),S))}}
 const was=sel;sel=ms.some(m=>m.f===dist(t))?t:null;if(sel!==null&&sel!==was)play('tap');render()}

/* ---------- chess pieces: turned-wood shapes, drawn here ---------- */
const BASE='<path d="M27 88h46c2.5 0 4-1.5 4-4s-2-4.500-5-5c-3-6-10-8-12-13H40c-2 5-9 7-12 13-3 .500-5 2.500-5 5s1.5 4 4 4Z"/><path d="M36 66h28" fill="none"/><path d="M27 79.5h46" fill="none"/>';
const SHAPE={
 p:'<path d="M43 45c0 11-4 16-8 23h30c-4-7-8-12-8-23Z"/><rect x="35" y="41" width="30" height="6.5" rx="3.2"/><circle cx="50" cy="28" r="13.5"/>'+BASE,
 r:'<path d="M37 40l-3 28h32l-3-28Z"/><path d="M29 15h10v7h6v-7h10v7h6v-7h10v17c0 3-4 5-7 8H36c-3-3-7-5-7-8Z"/><path d="M33 33h34" fill="none"/>'+BASE,
 b:'<path d="M42 48c0 9-4 14-7 20h30c-3-6-7-11-7-20Z"/><rect x="34" y="44" width="32" height="6.5" rx="3.2"/><path d="M50 15c13 9 18 19 8 29H42c-10-10-5-20 8-29Z"/><path d="M57 24l-8 12" fill="none" stroke-width="3"/><circle cx="50" cy="12" r="4.5"/>'+BASE,
 q:'<path d="M41 48c0 9-4 14-7 20h32c-3-6-7-11-7-20Z"/><rect x="32" y="44" width="36" height="6.5" rx="3.2"/><path d="M35 44L24 21l13 10 3-17 10 15 10-15 3 17 13-10-11 23Z"/><circle cx="24" cy="19" r="4"/><circle cx="40" cy="12" r="4"/><circle cx="60" cy="12" r="4"/><circle cx="76" cy="19" r="4"/>'+BASE,
 k:'<path d="M41 48c0 9-4 14-7 20h32c-3-6-7-11-7-20Z"/><rect x="32" y="44" width="36" height="6.5" rx="3.2"/><path d="M36 44l-3-11h34l-3 11Z"/><path d="M30 26L23 5l16 9L50 0l11 14 16-9-7 21Z"/><rect x="28" y="25" width="44" height="9" rx="3"/><path d="M38 29.5h.1M50 29.5h.1M62 29.5h.1" fill="none" stroke-width="4"/>'+BASE,
 n:'<path d="M33 69c-1-11 13-15 14-26-5 5-10 4-13 9-3 4-6 6-10 3-3-3-4-6-1-10 4-6 8-10 10-17 2-6 6-9 10-11l-1-8 9 6c17 1 27 15 26 33-1 9-6 13-8 21Z"/><path d="M53 17c12 6 17 17 14 31" fill="none"/><circle cx="41" cy="28.5" r="2.3" class="eye"/><path d="M27 49.5l3-2" fill="none"/>'+BASE};
const PNAME={k:'מלך',q:'מלכה',r:'צריח',b:'רץ',n:'פרש',p:'רגלי'};
const piece=(t,white,cls='piece')=>`<svg class="${cls} ${white?'w':'k'}" viewBox="0 0 100 100" aria-hidden="true"><g fill="url(#pg${white?0:1})" stroke="${white?'var(--ink)':'var(--kr)'}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">${SHAPE[t].replace('class="eye"',white?'fill="var(--ink)" stroke="none"':'fill="var(--kr)" stroke="none"')}</g></svg>`;
document.body.insertAdjacentHTML('beforeend',`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[0,1].map(i=>{const c=i?['--k2','--k1','--k2','--k3']:['--w2','--w1','--w2','--w3'];return`<linearGradient id="pg${i}" x1="0" x2="1" y1="0" y2=".15">${[0.02,.36,.62,1].map((o,j)=>`<stop offset="${o}" style="stop-color:var(${c[j]})"/>`).join('')}</linearGradient><radialGradient id="d${i}" cx=".34" cy=".28" r=".85"><stop offset="0" style="stop-color:var(${i?'--k1':'--w1'})"/><stop offset=".5" style="stop-color:var(${i?'--k2':'--w2'})"/><stop offset="1" style="stop-color:var(${i?'--k3':'--w3'})"/></radialGradient>`}).join('')}<linearGradient id="ptA" x1="0" x2="1"><stop offset="0" style="stop-color:var(--a1)"/><stop offset="1" style="stop-color:var(--a2)"/></linearGradient><linearGradient id="ptB" x1="0" x2="1"><stop offset="0" style="stop-color:var(--b1)"/><stop offset="1" style="stop-color:var(--b2)"/></linearGradient></defs></svg>`);
const CROWN='<svg viewBox="0 0 100 80" aria-hidden="true"><path d="M12 68L6 20l24 20L50 8l20 32 24-20-6 48Z" fill="var(--hl)" stroke="#3a2408" stroke-width="5" stroke-linejoin="round"/></svg>';

/* ---------- boards ---------- */
function drawGrid(){const g=el('div','grid'),ms=myTurn()&&!isFree()?legalNow():[],low=lowSide();
 const free=UI.game==='ck'&&sel===null&&S.chain<0?new Set(ms.map(m=>m.f)):new Set(); /* checkers: pieces that may move get a small bubble */
 const from=UI.game==='ck'&&S.chain>=0&&!isFree()?S.chain:sel,chk=UI.game==='ch'&&!isFree()&&Chess.inCheck(S,S.turn)?S.b.indexOf(S.turn?'k':'K'):-1;
 for(let v=0;v<64;v++){const i=flipped()?63-v:v,p=S.b[i],b=el('button'),dark=((i>>3)+(i&7))%2,to=ms.some(m=>m.f===from&&m.t===i);
  b.className='sq'+(dark?' d':'')+(S.last.includes(i)?' last':'')+(from===i&&from!==null?' sel':'')+(to?' to'+(p?' full':''):'')+(chk===i?' chk':'')+(free.has(i)?' can':'');
  b.style.backgroundPosition=(i*37%100)+'% '+(i*61%100)+'%';b.dataset.i=i;
  let label='abcdefgh'[i&7]+(8-(i>>3));
  if(p){let side,h;if(UI.game==='ch'){side=col(p);h=piece(p.toLowerCase(),!side);label+=' '+PNAME[p.toLowerCase()]+' '+NAMES[side]}
   else{side=Check.side(p);h=`<span class="disc ${side?'k':'w'}">${p!==p.toLowerCase()?CROWN:''}</span>`;label+=' '+NAMES[side]+(p!==p.toLowerCase()?' מלכה':'')}
   b.innerHTML=h;if(faceOff()&&side!==low)b.firstChild.classList.add('turned180')}
  b.setAttribute('aria-label',label);b.onclick=()=>tapSquare(i);g.append(b)}
 return g}

const W=560,CW=38,L=10,BARX=L+6*CW,BARW=36,OFFX=L+12*CW+BARW+8;let H=500,geo=null;
function drawBG(){const flip=flipped(),colX=k=>L+k*CW+(k>=6?BARW:0),ms=!anim&&!isFree()&&myTurn()&&S.rolled?BG.legal(S):[],me=S.turn;
 const name=d=>d===25?'bar'+me:d===0?'off'+me:String(BG.idx(me,d)),froms=new Set(ms.map(m=>name(m.f))),picked=ms.find(m=>name(m.f)===sel),group=sel!==null?many:1;
 const bunched=sel!==null&&bunch?bunch.map(name):null,tos=new Set(bunched?['off'+me]:picked?[...(group>1?BG.groupReach(S,picked.f,group):BG.reach(S,picked.f)).keys()].map(name):[]),pd=x=>x==='bar'+me?25:me?24-+x:+x+1,close=new Set(picked&&mate!==null?[...BG.pair(S,pd(mate),picked.f).keys()].map(name):[]);
 const ball=SKINS[UI.skin][2];
 const disc=(x,y,side,at)=>ball?`<g data-at="${at}"><ellipse cx="${x+1}" cy="${y+3.5}" rx="16.5" ry="16" fill="rgba(0,0,0,.5)"/><image href="tex/b-${UI.skin}-${side}.webp" x="${x-17}" y="${y-17}" width="34" height="34"/></g>`:`<g data-at="${at}"><ellipse cx="${x+1}" cy="${y+3.5}" rx="17" ry="16.5" fill="rgba(0,0,0,.5)"/><circle cx="${x}" cy="${y+1.4}" r="16.5" style="fill:var(${side?'--k3':'--w3'})"/><circle cx="${x}" cy="${y}" r="16.3" fill="url(#d${side})"/><circle cx="${x}" cy="${y}" r="11.5" fill="none" style="stroke:var(${side?'--kr':'--wr'})" stroke-width="1.3"/><circle cx="${x}" cy="${y}" r="7.5" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="1.2"/><path d="M${x-12} ${y-7}A14 14 0 0 1 ${x-1} ${y-14}" fill="none" stroke="#fff" stroke-opacity="${side?.35:.85}" stroke-width="1.6" stroke-linecap="round"/></g>`;
 const halo=(x,y)=>`<circle cx="${x}" cy="${y}" r="18" fill="none" style="stroke:var(--hl)" stroke-width="3.5"/>`;
 geo={}; /* where each stack stands: used to slide checkers */
 let h=`<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="לוח שש-בש"><g style="stroke:var(--g3);fill:var(--g2)"><rect x="${BARX+BARW/2-7}" y="${H*.25-16}" width="14" height="32" rx="3"/><rect x="${BARX+BARW/2-7}" y="${H*.75-16}" width="14" height="32" rx="3"/><path d="M${BARX+BARW/2} ${H*.25-16}v32M${BARX+BARW/2} ${H*.75-16}v32" stroke-opacity=".7"/></g>`;
 for(let pos=0;pos<24;pos++){const i=flip?23-pos:pos,top=pos>=12,k=top?pos-12:11-pos,x=colX(k),base=top?10:H-10,dir=top?1:-1,n=Math.abs(S.p[i]),side=S.p[i]>0?0:1,id=String(i),cx=x+CW/2;
  const at=(j,c)=>({x:cx,y:base+dir*(18+j*(c>1?Math.min(33,(H*.43-18)/(c-1)):33))});geo[id]=at;
  h+=`<g data-p="${id}" tabindex="0" role="button" aria-label="נקודה ${i+1}: ${n?n+' '+NAMES[side]:'ריקה'}"><polygon points="${x+2},${base} ${x+CW-2},${base} ${cx},${base+dir*Math.round(H*.385)}" fill="url(#${(k+(top?1:0))%2?'ptA':'ptB'})" style="stroke:var(--g2)" stroke-width="1.1" stroke-linejoin="round"/><path d="M${x+8} ${base}L${cx} ${base+dir*H*.31}L${x+CW-8} ${base}" fill="none" stroke="#fff" stroke-opacity=".13"/><rect x="${x}" y="${top?10:H/2+14}" width="${CW}" height="${H/2-24}" fill="transparent"/>`;
  for(let j=0;j<n;j++)h+=disc(at(j,n).x,at(j,n).y,side,id+':'+j);
  if(bunched?bunched.includes(id):sel===id)for(let j=n-1;j>=n-(bunched?bunched.filter(q=>q===id).length:group);j--)h+=halo(at(j,n).x,at(j,n).y);
  else if(close.size&&mate===id)h+=halo(at(n-1,n).x,at(n-1,n).y);
  else if(sel===null&&froms.has(id))h+=`<rect x="${x+7}" y="${top?2:H-7.5}" width="${CW-14}" height="5.5" rx="2.7" style="fill:var(--hl)"/>`;
  if(close.has(id)){const q=base+dir*(18+n*33);for(const s of[-8,8])h+=`<circle cx="${cx+s}" cy="${q}" r="7" style="fill:var(--hl)" fill-opacity=".9" stroke="rgba(0,0,0,.6)" stroke-width="1.5"/>`}
  else if(tos.has(id)){const q=base+dir*(18+Math.min(n*33,H*.43));h+=`<circle cx="${cx}" cy="${q}" r="11" style="fill:var(--hl)" stroke="rgba(0,0,0,.65)" stroke-width="2.5"/><circle cx="${cx}" cy="${q}" r="4" fill="rgba(0,0,0,.55)"/>`}
  h+='</g>'}
 for(const side of[0,1]){const low=side===lowSide(),id='bar'+side,n=S.bar[side],cx=BARX+BARW/2,dir=low?-1:1,at=(j,c)=>({x:cx,y:H/2+dir*(30+j*(c>1?Math.min(34,(H/2-60)/(c-1)):34))}); /* eaten checkers form a long column on the middle bar */
  geo[id]=at;h+=`<g data-p="${id}" tabindex="0" role="button" aria-label="אמצע, ${n} ${NAMES[side]}"><rect x="${BARX}" y="${low?10:H/2+10}" width="${BARW}" height="${H/2-20}" fill="transparent"/>`;
  for(let j=0;j<n;j++)h+=disc(at(j,n).x,at(j,n).y,side,id+':'+j);
  if(n&&(sel===id||(close.size&&mate===id)||(sel===null&&froms.has(id))))for(let j=n-1;j>=n-(sel===id?group:1);j--)h+=halo(at(j,n).x,at(j,n).y);
  h+='</g>';
  const oy=low?H/2+10:10,oid='off'+side,ow=W-OFFX-8;geo[oid]=()=>({x:OFFX+ow/2,y:low?H-30:30});
  h+=`<g data-p="${oid}" tabindex="0" role="button" aria-label="בחוץ, ${S.off[side]} ${NAMES[side]}"><rect x="${OFFX}" y="${oy}" width="${ow}" height="${H/2-20}" rx="6" fill="rgba(0,0,0,.5)" style="stroke:var(${tos.has(oid)?'--hl':'--g3'})" stroke-width="${tos.has(oid)?4:1}"/>`;
  for(let j=0;j<S.off[side];j++)h+=`<rect x="${OFFX+4}" y="${low?H-23-j*14.4:13+j*14.4}" width="${ow-8}" height="12" rx="3" fill="url(#d${side})" style="stroke:var(${side?'--kr':'--wr'})"/>`;
  h+='</g>'}
 const d=el('div','bgb'),pan=x=>`<div class="pan" style="left:${x/W*100}%;top:${1000/H}%;width:${600*CW/W}%;height:${(H-20)/H*100}%"></div>`;
 d.innerHTML=pan(L)+pan(BARX+BARW)+h+'</svg>';
 d.querySelectorAll('[data-p]').forEach(g=>{g.onclick=()=>tapBG(g.dataset.p);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();tapBG(g.dataset.p)}}});
 return d}

/* the board takes all the room there is, in its own proportions */
function layout(){const s=$('stage'),w=s.clientWidth,h=s.clientHeight;if(!w||!h)return;let bw,bh;
 if(UI.game==='bg'){H=Math.max(480,Math.min(740,Math.round(W*h/w)));bw=Math.min(w,h*W/H);bh=bw*H/W}else bw=bh=Math.min(w,h);
 $('box').style.width=bw+'px';$('box').style.height=bh+'px'}

/* ---------- pieces slide to their new place, and make a sound ---------- */
let heard=null;
function changed(){const bg=UI.game==='bg',was=heard,k=key();heard={k,s:S,over:!!S.over,low:lowSide()};
 if(!was||was.k!==k||was.s===S)return;const a=was.s,slides=[];let took=false,moved=false;
 if(bg){for(const side of[0,1]){const sg=side?-1:1,src=[],dst=[],cnt=(s,i)=>Math.max(0,s.p[i]*sg);
   const all=[...Array(24).keys()].map(i=>[String(i),cnt(a,i),cnt(S,i)]).concat([['bar'+side,a.bar[side],S.bar[side]],['off'+side,a.off[side],S.off[side]]]);
   for(const[id,x,y]of all){for(let j=y;j<x;j++)src.push([id,j,x]);for(let j=x;j<y;j++)dst.push([id,j,y])}
   if(S.bar[side]>a.bar[side])took=true;src.forEach((f,i)=>{if(dst[i])slides.push([f,dst[i]])})}moved=slides.length>0}
 else if(S.b.join()!==a.b.join()){const f=S.last[S.last.length-2],t=S.last[S.last.length-1];if(f!==undefined)slides.push([f,t]);moved=true;took=S.b.filter(Boolean).length<a.b.filter(Boolean).length}
 if(moved){play(took?'take':'move');if(!took)for(let i=1;i<slides.length;i++)sample(any('wood'),i*.1,.8);buzz(took?[14,40,18]:9)}
 if(!calm()&&was.low===heard.low)for(const[f,t]of slides){
  if(bg){const g=$('board').querySelector(`[data-at="${t[0]}:${t[1]}"]`);if(!g)continue;const p=geo[f[0]](f[1],f[2]),q=geo[t[0]](t[1],t[2]);g.closest('[data-p]').parentNode.append(g.closest('[data-p]'));
   g.animate([{transform:`translate(${p.x-q.x}px,${p.y-q.y}px)`},{transform:'none'}],{duration:300,easing:'cubic-bezier(.3,.1,.2,1)'})}
  else{const A=$('board').querySelector(`[data-i="${f}"]`),B=$('board').querySelector(`[data-i="${t}"]`),x=B&&B.firstElementChild;if(!x)continue;x.classList.add('mv');B.style.zIndex=9;
   const an=x.animate([{translate:`${A.offsetLeft-B.offsetLeft}px ${A.offsetTop-B.offsetTop}px`},{translate:'0px 0px'}],{duration:260,easing:'cubic-bezier(.3,.1,.2,1)'});an.onfinish=()=>{B.style.zIndex=''}}}
 if(S.over&&!was.over)setTimeout(()=>play(UI.mode==='ai'&&S.over&&S.over.w===1-UI.human?'lose':'win'),350);
 else if(UI.game==='ch'&&!isFree()&&moved&&Chess.inCheck(S,S.turn))setTimeout(()=>play('check'),120)}

/* ---------- sound ---------- */
let audio=null,bank={},started=false;const COUNT={wood:4,stone:4,'wood-take':2,'stone-take':2,land:3,shake:3};
function startAudio(){try{audio=audio||new(window.AudioContext||window.webkitAudioContext)();if(audio.state!=='running')audio.resume();if(started)return;started=true;
 const names=['win','lose','check','tap'];for(const k in COUNT)for(let i=1;i<=COUNT[k];i++)names.push(k+i);
 for(const n of names)fetch('audio/'+n+'.mp3').then(r=>r.arrayBuffer()).then(b=>new Promise((ok,no)=>audio.decodeAudioData(b,ok,no))).then(b=>{bank[n]=b}).catch(()=>{})}catch(e){}}
for(const e of['pointerdown','keydown'])document.addEventListener(e,startAudio);
document.addEventListener('visibilitychange',()=>{if(audio&&!document.hidden)audio.resume()});
function sample(n,delay=0,vol=1){if(!UI.sound||!audio||!bank[n])return;const s=audio.createBufferSource(),g=audio.createGain();s.buffer=bank[n];s.playbackRate.value=/win|lose|check/.test(n)?1:.96+Math.random()*.08;g.gain.value=vol;s.connect(g).connect(audio.destination);s.start(audio.currentTime+delay)}
const any=k=>k+(1+Math.floor(Math.random()*COUNT[k]));
function play(kind){const m=SKINS[UI.skin][1]&&UI.game!=='bg'?'stone':'wood';if(kind==='move')sample(any(m));else if(kind==='take')sample(any(m+'-take'));else sample(kind)}
const buzz=p=>{if(UI.vib&&navigator.vibrate)try{navigator.vibrate(p)}catch(e){}};

/* ---------- dice: real cubes, thrown from the side of the player who throws ---------- */
const PIPS={1:[4],2:[2,6],3:[2,4,6],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
const FACE={1:'',6:'rotateY(180deg)',3:'rotateY(90deg)',4:'rotateY(-90deg)',2:'rotateX(90deg)',5:'rotateX(-90deg)'},UP={1:[0,0],6:[0,180],3:[0,-90],4:[0,90],2:[-90,0],5:[90,0]};
function makeDie(v,size){const d=el('div','die');d.style.cssText=`width:${size}px;height:${size}px;--s:${size}px`;d.setAttribute('role','img');d.setAttribute('aria-label','קוביה '+v);
 const c=el('div','cube');for(const t of['','rotateX(90deg)','rotateY(90deg)']){const k=el('div','core');k.style.transform=t;c.append(k)}
 for(const f in FACE){const e=el('div','face',Array.from({length:9},(_,i)=>PIPS[f].includes(i)?'<i></i>':'<span></span>').join(''));if(+f===v)e.classList.add('up');e.style.transform=`${FACE[f]} translateZ(${size/2}px)`;c.append(e)}
 d.append(el('div','sh'),c);d.cube=c;d.size=size;c.style.transform=cubeAt(size,v,0,0);return d}
const cubeAt=(size,v,x,y)=>`translateZ(${-size/2}px) rotateX(${UP[v][0]+x}deg) rotateY(${UP[v][1]+y}deg)`;
const dieAt=(x,y,z,r,tilt=1,sc=1)=>`translate3d(${x}px,${y}px,${z}px) rotateX(${9*tilt}deg) rotateY(${-7*tilt}deg) rotateZ(${r}deg) scale3d(${sc},${sc},${sc})`;
function spots(side){const f=$('box'),w=f.clientWidth,h=f.clientHeight,low=side===lowSide(),size=w*.092,cx=w*(low?.693:.222);return{w,h,low,size,at:[{x:cx-size*1.2,y:h/2-size*.62,r:-13},{x:cx+size*.25,y:h/2-size*.36,r:10}]}}
/* what lies on the table: [value, side, place, spent] */
function table(){if(!S.dice.length)return[];
 const dbl=S.dice.length===4,u=(S.used||[]).slice();return[0,1].map(i=>{const v=S.dice[i];let spent;if(dbl)spent=u.length>=(i+1)*2;else{const k=u.indexOf(v);spent=k>=0;if(spent)u.splice(k,1)}
  return[v,S.turn,i,spent]})}
function drawDice(){for(const[v,side,i,spent]of table()){const q=spots(side),p=q.at[i],d=makeDie(v,q.size);d.classList.add('rest');d.style.transform=dieAt(p.x,p.y,0,p.r,0);if(spent)d.classList.add('spent');$('fx').append(d)}}
/* the throwing hand: each player's skin tone and sleeve. the sleeve is a layer of its own, the same for all three stages */
const HANDP=['cup','half','open'],TONES=[['בהיר','#e9bfa4'],['טבעי','#d9a27f'],['שזוף','#bd8156'],['חום','#8d5636'],['כהה','#5c3524']],CLOTH=[['בורדו','#7c1626'],['כחול כהה','#1f2a45'],['שחור','#1c1c20'],['אפור','#7a7d84'],['ירוק','#1f4a35'],['חום בהיר','#a67c4e'],['שמנת','#e6dcc6'],['סגול','#4c2a6b']];
const armOf=side=>{const h=(UI.hands||[])[side]||[];return[TONES[h[0]]?h[0]:1,CLOTH[h[1]]?h[1]:side]},armPic=(side,poses)=>{const[t,c]=armOf(side);return poses.map(p=>`<img src="tex/arm-${t}-${p}.webp" alt="">`).join('')+`<img src="tex/sleeve-${c}.webp" alt="">`},HAND=side=>armPic(side,HANDP);
const ready=new Map(),readyHands=()=>[0,1].forEach(i=>{const[t,c]=armOf(i);for(const f of[...HANDP.map(p=>`arm-${t}-${p}`),'sleeve-'+c])if(!ready.has(f)){const m=new Image();m.src=`tex/${f}.webp`;ready.set(f,m)}}); /* loaded before the first throw */
let armSide=0;function handBox(after=menu){const d=el('div','arm'),who=el('div','seg two'),nm=i=>UI.mode==='ai'?(isAI(i)?'המחשב':'אתה'):NAMES[i];[0,1].forEach(i=>who.append(btn(nm(i),()=>{armSide=i;after()},{pressed:armSide===i})));
 const row=el('div','armrow'),pic=el('div','armpic',armPic(armSide,['open'])),col=el('div'),pick=(title,list,k)=>{const g=el('div','dots'+(list.length===5?' five':''));list.forEach(([n,c],j)=>{const b=btn('',()=>{const h=[armOf(0),armOf(1)];h[armSide][k]=j;UI.hands=h;saveUI();readyHands();play('move');after()},{pressed:armOf(armSide)[k]===j});b.style.setProperty('--c',c);b.setAttribute('aria-label',title+': '+n);b.title=n;g.append(b)});col.append(el('div','armt',title+': <b>'+list[armOf(armSide)[k]][0]+'</b>'),g)};
 pick('גוון העור',TONES,0);pick('צבע הבגד',CLOTH,1);row.append(pic,col);d.append(who,row);return d}
function stopThrow(){anim=0;$('fx').replaceChildren()}
const THROW=1750,LAND=1150;
function startThrow(side){const f=$('fx'),{w,h,low,size,at}=spots(side);if(!w)return;const id=anim=Math.random()+1;f.replaceChildren();
 const vals=[S.dice[0],S.dice[1]];
 /* the dice lie small in the hollow of the palm and grow to their size on the board as they fly */
 const hw=w*.6,hh=hw*1.6,PX=low?.44:.56,PY=low?.475:.525,SC=.5,cx=w*(low?.6:.4),cy=low?h-w*.38:w*.38,hx=cx-hw*PX,hy=cy-hh*PY,up=low?-1:1,away=hy-up*(w*.38+hh*.5),turn=low?0:180,T=THROW,o=ms=>ms/T;
 const hand=el('div','hand',HAND(side));hand.style.width=hw+'px';hand.style.transformOrigin=`${PX*100}% ${PY*100}%`;
 const ht=(x,y,r)=>`translate(${x}px,${y}px) rotate(${turn+r}deg)`,SH=Array.from({length:8},(_,i)=>[(i%2?1:-1)*w*.03,i%2?-9:9,i%2?7:-7]),hk=[{transform:ht(hx,away,0),offset:0},{transform:ht(hx,hy,0),offset:o(170)}];
 SH.forEach(([x,y,r],i)=>hk.push({transform:ht(hx+x,hy+y,r),offset:o(230+i*78)}));
 hk.push({transform:ht(hx,hy-up*w*.06,3),offset:o(860)},{transform:ht(hx,hy+up*w*.06,-3),offset:o(960)},{transform:ht(hx,hy+up*w*.03,-2),offset:o(1060)},{transform:ht(hx,away,0),offset:o(1400)},{transform:ht(hx,away,0),offset:1});
 const px=cx-size/2,py=cy-size/2;
 vals.forEach((v,i)=>{const d=makeDie(v,size),s=at[i],a0=i?1:-1,ox=px+a0*size*.33,oy=py+a0*size*.12,lag=i*45,k=[{transform:dieAt(ox,oy+away-hy,8,a0*14,1,SC),offset:0},{transform:dieAt(ox,oy,8,a0*14,1,SC),offset:o(170)}];
  SH.forEach(([x,y],j)=>k.push({transform:dieAt(ox+x+((j+i)%2?1:-1)*size*.13,oy+y+((j+i)%2?-1:1)*size*.16,8+((j*7+i*5)%4)*4,j*(i?38:-44),1,SC),offset:o(230+j*78)}));
  const back=(s.y-py)*.16,r=s.r+(i?300:-330); /* lands short of its place, hops forward, settles */
  k.push({transform:dieAt(ox,oy-up*w*.06,8,i?280:-310,1,SC),offset:o(860)},{transform:dieAt(ox,oy+up*w*.06,14,i?290:-320,1,SC*1.06),offset:o(945)},{transform:dieAt((ox+s.x)/2,(py+s.y)/2,110,r*.98-20,1,.66),offset:o(1040+lag)},{transform:dieAt(s.x+(ox-s.x)*.14,s.y-back,0,r-12),offset:o(LAND+lag),easing:'ease-out'},
   {transform:dieAt(s.x+(ox-s.x)*.07,s.y-back*.45,46,r-6),offset:o(LAND+82+lag),easing:'ease-in'},{transform:dieAt(s.x+(ox-s.x)*.03,s.y-back*.15,0,r-2),offset:o(LAND+164+lag),easing:'ease-out'},{transform:dieAt(s.x,s.y,14,r-1),offset:o(LAND+210+lag),easing:'ease-in'},{transform:dieAt(s.x,s.y,0,r,0),offset:o(LAND+258+lag)},{transform:dieAt(s.x,s.y,0,r,0),offset:1});
  d.style.transform=dieAt(s.x,s.y,0,s.r);d.animate(k,{duration:T,fill:'both'});
  const a=i?1:-1,X=up*360*4,Y=a*360*3;
  d.cube.animate([{transform:cubeAt(size,v,X,Y),offset:0},{transform:cubeAt(size,v,X*.5,Y*.5),offset:o(860)},{transform:cubeAt(size,v,X*.12,Y*.1),offset:o(LAND+lag)},{transform:cubeAt(size,v,X*.02,Y*.015),offset:o(LAND+164+lag),easing:'ease-out'},{transform:cubeAt(size,v,0,0),offset:o(LAND+262+lag)},{transform:cubeAt(size,v,0,0),offset:1}],{duration:T,fill:'both'});
  f.append(d)});
 f.prepend(hand);hand.animate(hk,{duration:T,fill:'both'});
 /* the fingers open in three stages, each one covering the last before it goes */
 const see=(i,k)=>hand.children[i].animate(k.map(([opacity,ms])=>({opacity,offset:o(ms)})),{duration:T,fill:'both'});see(0,[[1,0],[1,890],[0,925],[0,T]]);see(1,[[0,0],[0,850],[1,885],[1,945],[0,980],[0,T]]);see(2,[[0,0],[0,905],[1,945],[1,T]]);
 sample(any('shake'),.06);sample(any('land'),LAND/1000);setTimeout(()=>{if(anim===id)buzz([16,60,10])},LAND);
 setTimeout(()=>{if(anim!==id)return;anim=0;render();maybeAI()},T+30)}

/* ---------- controls ---------- */
function btn(text,fn,{pri,off,pressed}={}){const b=el('button');b.textContent=text;b.onclick=fn;if(pri)b.className='pri';if(off)b.disabled=true;if(pressed!==undefined)b.setAttribute('aria-pressed',pressed);return b}
let armedUntil=0,armTimer=0; /* "tap again" lives outside the button, so a redraw does not forget it */
function confirmBtn(text,fn){const armed=Date.now()<armedUntil;return btn(armed?'בטוח? שוב':text,()=>{clearTimeout(armTimer);if(Date.now()<armedUntil){armedUntil=0;return fn()}armedUntil=Date.now()+3000;armTimer=setTimeout(render,3050);render()},{pri:armed})}
const VAL={p:1,n:3,b:3,r:5,q:9},FULL={p:8,n:2,b:2,r:2,q:1};
function hint(side){const on=active()===side,bg=UI.game==='bg';
 if(isFree())return'לוח חופשי';
 if(S.first)return'קובעים מי מתחיל';
 if(S.over&&!pend)return S.over.w<0?'תיקו':S.over.w===side?'ניצחון!':'';
 if(!on&&bg&&!S.over&&BG.shut(S,side))return'קוביות למאמן';
 if(!on)return isAI(side)?'רמה: '+LEVELS[UI.level]:'ממתין';
 if(anim)return'הקוביות באוויר...';
 if(isAI(side))return bg&&!S.rolled&&UI.throwAi?'תורו':thinking?'חושב...':'משחק...';
 if(bg){if(!S.rolled)return S.roll?'תורך':'אתה פותח';const left=BG.legal(S).length;if(!left)return S.used.length?'סיימת, התור עובר':'אין מהלך, התור עובר';
  if(sel!==null&&bunch)return'נבחרו '+(bunch.length===2?'שני':bunch.length===3?'שלושה':'ארבעה')+' כלים להוצאה';if(sel!==null&&mate!==null)return'נבחרו שני כלים';
  if(sel!==null&&S.dice.length===4){const more=many<4&&BG.groupReach(S,sel[0]==='b'?25:S.turn?24-+sel:+sel+1,many+1).size;if(more)return'עוד לחיצה: '+(many+1)+' כלים';if(many>1)return'נבחרו '+many+' כלים'}
  return S.dice.length===4?'דאבל! נשארו '+(4-S.used.length):'תורך לשחק'}
 if(promo)return'בחר כלי';
 if(turnDone()&&clk)return S.over?S.over.t:'שיחקת';
 if(turnDone())return S.over?S.over.t+'! לחץ סיום תור':'לחץ סיום תור';
 if(UI.game==='ch'&&Chess.inCheck(S,S.turn))return'שח! תורך';
 if(UI.game==='ck'&&S.chain>=0)return'ממשיכים לאכול';
 return'תורך'}
function took(side){ /* what this player has captured */
 if(UI.game!=='ch'||isFree())return'';let h='';const n={};for(const p of S.b)if(p)n[p]=(n[p]||0)+1;
 for(const t of'qrbnp'){const c=FULL[t]-(n[side?t.toUpperCase():t]||0);for(let i=0;i<c;i++)h+=piece(t,!!side,'')}return h?`<span class="took">${h}</span>`:''}
function bars(){const low=lowSide(),sc=score(),on=active();
 for(const[id,side]of[['barTop',1-low],['barLow',low]]){const b=$(id),mine=!S.over&&!anim&&on===side&&!isAI(side);b.className='bar'+(on===side&&!S.over&&!S.first&&!isFree()?' on':'')+(id==='barTop'&&faceOff()?' turned':'');
  b.innerHTML=`<span class="chip disc ${side?'k':'w'}"></span><div class="who"><b>${isAI(side)?'המחשב':UI.mode==='ai'?'אתה':NAMES[side]}</b>${took(side)}<div class="hint">${hint(side)}</div></div>`+(isFree()||!sc.some(Boolean)?'':`<div class="num">${sc[side]}${UI.game==='bg'&&UI.match?'/'+UI.match:''}<small>ניצחונות</small></div>`)+(clk?`<div class="time${clk[side]<=30?' low':''}" data-side="${side}">${mmss(clk[side])}</div>`:'');
  if(promo&&on===side){b.querySelectorAll('.num,.who,.time').forEach(x=>x.remove());b.classList.add('choose');for(const m of promo){const x=btn('',()=>{promo=null;move(Chess.play(S,m))});x.setAttribute('aria-label',PNAME[m.pr]);x.innerHTML=piece(m.pr,!side,'');b.append(x)}b.append(btn('✕',()=>{promo=null;render()}));continue}
  if(isFree())continue;
  if(throwBtn(side)){const t=btn(UI.real?(isAI(side)?'הקש למחשב':'הקש קוביות'):isAI(side)?'זרוק ליריב':'זרוק קוביות',()=>throwDice(side),{pri:true});t.classList.add('throw');b.classList.add('mid');t.dataset.side=side;b.append(t)}
  if((mine||(pend&&on===side))&&canUndo()){const u=btn('↶ בטל',undo);u.setAttribute('aria-label','בטל מהלך');b.append(u)}
  if(turnDone()&&on===side)b.append(btn('סיום תור',endTurn,{pri:true}));
  else if(mine&&UI.game==='bg'&&S.rolled&&!BG.legal(S).length)b.append(btn('סיום תור',passTurn,{pri:true}));
  if(b.querySelectorAll('button').length>1)b.querySelectorAll('.num').forEach(x=>x.remove())}
 $('status').textContent=S.over?'המשחק נגמר':NAMES[on]+': '+hint(on)}
/* before a backgammon game: who starts? one die each in a window of its own, or a quick draw. the higher die starts */
let firstTimer=0,spinning=-1;
function firstDie(side){const q=S.first;if(!q||!q.go||q.d[side]||spinning>=0)return;q.d[side]=fairDie();save();spinning=calm()?-1:side;sample(any('land'),.45);
 firstUI();if(spinning>=0)setTimeout(()=>{spinning=-1;if(S.first===q){buzz(12);firstUI()}},950)}
function startWith(side){const n=clone(S);delete n.first;n.turn=side;commit(n,false)}
function firstUI(){clearTimeout(firstTimer);const f=$('first'),q=UI.game==='bg'&&!isFree()&&!trial&&S.first;f.hidden=!q;if(!q){spinning=-1;return}
 if(!q.go&&UI.real){const c=el('div','card','<h3>מי מתחיל?</h3><p>כל אחד זורק קובייה אחת על השולחן. למי יצא יותר?</p>'),r=el('div','row');[0,1].forEach(i=>r.append(btn(UI.mode==='ai'?(isAI(i)?'למחשב':'לי'):'ל'+NAMES[i],()=>startWith(i),{pri:true})));c.append(r);return f.replaceChildren(c)}
 if(!q.go){const c=el('div','card','<h3>מי מתחיל?</h3><p>כל שחקן מטיל קובייה אחת, והגבוה מתחיל.</p>'),r=el('div','row');r.append(btn('הטלה',()=>{q.go=true;save();firstUI()},{pri:true}),btn('הגרלה מהירה',()=>startWith(S.turn)));c.append(r);return f.replaceChildren(c)}
 const [a,b]=q.d,done=a&&b&&spinning<0,win=done&&a!==b?(a>b?0:1):-1,low=lowSide(),size=Math.round($('box').clientWidth*.17),zones=[1-low,low].map(side=>{
  const z=el('div','zone'+(win===side?' win':'')+(side!==low&&faceOff()?' turned180':'')),v=q.d[side],name=isAI(side)?'המחשב':UI.mode==='ai'?'אתה':NAMES[side];
  z.append(el('b','',name));const s=el('div','slot');s.style.width=s.style.height=size+'px';
  if(v){const d=makeDie(v,size);s.append(d);if(spinning===side)d.cube.animate([{transform:cubeAt(size,v,1080,-720)},{transform:cubeAt(size,v,0,0)}],{duration:900,easing:'cubic-bezier(.15,.6,.3,1)'});else d.classList.add('rest')}
  z.append(s);const say=t=>z.append(el('span','say',t));
  if(!v&&!isAI(side))z.append(btn('הטל קובייה',()=>firstDie(side),{pri:true,off:spinning>=0}));
  else say(win===side?(UI.mode==='ai'&&!isAI(side)?'אתה מתחיל!':'מתחיל!'):done&&a===b?'שוויון, מטילים שוב':'');
  return z});
 f.replaceChildren(zones[0],el('div','line'),zones[1]);
 if(spinning>=0)return;const later=(ms,fn)=>{firstTimer=setTimeout(()=>{if(S.first===q)fn()},ms)};
 if(win>=0)later(1700,()=>startWith(win));else if(done)later(1500,()=>{q.d=[0,0];save();firstUI()});
 else if(UI.mode==='ai'&&q.d[UI.human]&&!q.d[1-UI.human])later(500,()=>firstDie(1-UI.human))}
function luckBox(){const l=UI.game==='bg'&&S.luck;if(!l||!l[0][0]||!l[1][0])return'';const nm=i=>UI.mode==='ai'?(isAI(i)?'המחשב':'אתה'):NAMES[i],o=UI.mode==='ai'?[UI.human,1-UI.human]:[0,1],a=o.map(i=>l[i][1]/l[i][0]),d=a[0]-a[1],who=o[d>0?0:1];
 const say=Math.abs(d)<.35?'המזל היה כמעט שווה':(Math.abs(d)<1.2?'קצת יותר מזל בקוביות: ':'יותר מזל בקוביות: ')+nm(who);
 return`<table class="luck"><tr><th>הקוביות במשחק</th><th>${nm(o[0])}</th><th>${nm(o[1])}</th></tr><tr><td>זריקות</td>${o.map(i=>`<td>${l[i][0]}</td>`).join('')}</tr><tr><td>ממוצע לזריקה</td>${a.map(v=>`<td>${v.toFixed(1)}</td>`).join('')}</tr><tr><td>דאבלים</td>${o.map(i=>`<td>${l[i][2]}</td>`).join('')}</tr></table><div class="say2">${say}</div>`}
function result(){const r=$('result');r.hidden=!S.over||isFree()||!!pend||!!anim;if(r.hidden)return;
 const w=S.over.w,fin=matchWon()>=0,t=w<0?'תיקו':(UI.mode==='ai'?(w===UI.human?'ניצחת':'המחשב ניצח'):'ה'+NAMES[w]+' ניצח')+(fin?' בסדרה!':'!'),sc=score(),worth=UI.game==='bg'?BG.worth(S.over):1,c=el('div','card',`<h3>${t}</h3><p>${S.over.t}${worth>1?' שווה '+worth+' ניצחונות':''}<br>${NAMES[0]} ${sc[0]} · ${NAMES[1]} ${sc[1]}${UI.game==='bg'&&UI.match&&!fin?'<br>משחקים עד '+UI.match:''}</p>${luckBox()}`),row=el('div','row');
 if(faceOff()&&w===1-lowSide())c.classList.add('turned180');row.append(btn(fin?'סדרה חדשה':'משחק נוסף',newGame,{pri:true}),btn('מסך ראשי',home));c.append(row);r.replaceChildren(c)}

function check(text,k){const l=el('label'),i=el('input');i.type='checkbox';i.checked=UI[k];l.append(i,text);
 i.onchange=()=>{const redo=k==='free',rule=['force','fly','back'].includes(k);if(pend&&(redo||rule))undo();stopAI();UI[k]=i.checked;saveUI();sel=null;if(redo)return load();if(rule&&S.chain>=0)S.chain=-1;render();maybeAI()};return l}
function drawer(open){$('side').classList.toggle('open',open)}
function change(k,v){if(UI[k]===v)return;stopAI();UI[k]=v;if(k!=='level')UI.flip=false;saveUI();k==='level'?(render(),maybeAI()):load()}
const seg=(map,k,after)=>Object.entries(map).map(([v,t])=>{const val=/^\d$/.test(v)?+v:v;return btn(t,()=>{change(k,val);if(after)after()},{pressed:UI[k]===val})});
const TX={salon:['mahogany','l-cream','maple'],emerald:['walnut','l-green','maple'],royal:['navy','l-navy','m-white'],marble:['m-black','m-white','m-black'],ruby:['rosso','l-wine','maple'],onyx:['ebony','l-black','l-cream']};for(const k in SKINS)if(SKINS[k][2])TX[k]=['b-'+k+'-0','s-'+k,'b-'+k+'-1'];
const LOCK='<svg class="lock" viewBox="0 0 20 20" aria-label="נעול"><path d="M6 9V6a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/><rect x="4" y="9" width="12" height="9" rx="2" fill="currentColor"/></svg>';
function skinButtons(){return Object.entries(SKINS).filter(([,s])=>!s[2]||Shop).map(([k,[t]])=>{const b=btn('',()=>{if(!unlocked(k))return tryOn(k);if(trial)endTrial();UI.skin=k;saveUI();skin();render();play('move')},{pressed:UI.skin===k});b.innerHTML=`<span class="sw">${TX[k].map(x=>`<i${SKINS[k][2]?' class="'+x[0]+'"':''} style="background-image:url(tex/${x}.webp)"></i>`).join('')}</span><span>${unlocked(k)?'':LOCK}${t}</span>`;return b})}
/* players are called by the colour of their pieces in each skin */
const TEAM={royal:['לבן','כחול'],onyx:['זהב','שחור'],bask:['כתום','שחור'],vol:['לבן','כחול'],ten:['ירוק','אדום'],base:['לבן','אדום']};
function skin(){if(!SKINS[UI.skin]||(!unlocked(UI.skin)&&!(trial&&trial.k===UI.skin)))UI.skin='salon';[NAMES[0],NAMES[1]]=TEAM[UI.skin]||['לבן','שחור'];const r=document.documentElement;r.dataset.skin=UI.skin;r.toggleAttribute('data-sport',!!SKINS[UI.skin][2])}
function stats(){const st=store.get('tbl:dice')||[[0,0,0,0,0,0],[0,0,0,0,0,0]],sum=a=>a.reduce((x,y)=>x+y,0),pc=a=>a.map(v=>`<td>${sum(a)?Math.round(v/sum(a)*100)+'%':'-'}</td>`).join('');
 const d=$('stats');d.innerHTML=`<table><tr><th></th>${[1,2,3,4,5,6].map(n=>`<th>${n}</th>`).join('')}</tr>${[0,1].map(s=>`<tr><th>${NAMES[s]}</th>${pc(st[s])}</tr>`).join('')}</table><p>${sum(st[0])+sum(st[1])} קוביות נזרקו עד עכשיו. לכל מספר סיכוי שווה של 16.7%, ואף אחד לא רואה את התוצאה מראש, גם לא המחשב.</p>`;
 d.append(btn('בדוק עכשיו 60,000 זריקות',()=>{const c=[0,0,0,0,0,0];for(let i=0;i<60000;i++)c[fairDie()-1]++;const p=el('p');p.textContent=c.map((v,i)=>(i+1)+': '+(v/600).toFixed(1)+'%').join(' · ');d.querySelectorAll('.res').forEach(x=>x.remove());p.className='res';d.append(p)}))}
/* series length and chess clock. each choice starts counting afresh, the board itself stays as it is */
const extra=()=>UI.game==='bg'?['משחקים עד כמה ניצחונות','match',{0:'חופשי',3:'3',5:'5',7:'7'}]:UI.game==='ch'?['שעון לכל שחקן, בדקות','clock',{0:'בלי',3:'3',5:'5',10:'10'}]:null;
function extraButtons(after){const[,k,m]=extra();return Object.entries(m).map(([v,t])=>btn(t,()=>{if(UI[k]!==+v){UI[k]=+v;saveUI();if(k==='match')store.set('tbl:score:'+key(),[0,0]);else resetClk()}after()},{pressed:UI[k]===+v}))}
function menu(){const x=isFree()?null:extra();$('extraBox').hidden=!x;if(x){$('extraTitle').textContent=x[0];$('extra').replaceChildren(...extraButtons(render))}
 $('games').replaceChildren(...seg(GAMES,'game',()=>drawer(false)));$('modes').replaceChildren(...seg(MODES,'mode',()=>drawer(false)));
 $('levels').replaceChildren(...levelBtns());$('skins').replaceChildren(...skinButtons());$('armBox').hidden=UI.game!=='bg';if(UI.game==='bg')$('arm').replaceChildren(handBox());
 const o=[];
 if(UI.mode==='ai'){const g=el('div','seg two');g.append(...seg({0:'אני ב'+NAMES[0],1:'אני ב'+NAMES[1]},'human'));o.push(g);if(UI.game==='bg')o.push(check('אני זורק ליריב','throwAi'))}
 else o.push(check('יושבים אחד מול השני','face'),check('לוח חופשי, בלי חוקים','free'));
 if(UI.game==='ck'&&!isFree())o.push(check('חובה לאכול','force'),check('מלכה מעופפת','fly'),check('אכילה אחורה','back'));
 o.push(check('צלילים','sound'),check('רטט','vib'),...(UI.game==='bg'&&!isFree()?[realChip(menu)]:[]),btn('אפס ניצחונות',()=>{store.set('tbl:score:'+key(),[0,0]);render()},{off:!score().some(Boolean)}),btn('מסך ראשי',()=>{drawer(false);home()}));if(Shop)o.push(btn('שחזור רכישות',()=>Shop.restore()));$('opts').replaceChildren(...o);
 $('diceBox').hidden=UI.game!=='bg';if(UI.game==='bg'&&!$('stats').querySelector('.res'))stats()}
function clock(){const m=Math.floor(secs/60)%60,h=Math.floor(secs/3600),two=n=>String(n).padStart(2,'0');$('clock').textContent=(h?h+':':'')+two(m)+':'+two(secs%60)}
setInterval(()=>{if(!S||document.hidden||S.over||(S.first&&UI.game==='bg')||!$('home').hidden)return;secs++;clock();tickClk();if(secs%5===0)store.set('tbl:time:'+key(),secs)},1000);

function render(){layout();menu();clock();$('sub').textContent=GAMES[UI.game]+' · '+(UI.mode==='ai'?'מול המחשב, '+LEVELS[UI.level]:MODES.two);
 let go=-1;if(UI.game==='bg'&&seenKey()!==seen){go=S.turn;const fresh=!S.used||!S.used.length;seen=seenKey();if(!fresh||calm()||isFree())go=-1}
 const bg=UI.game==='bg';if(go>=0)anim=anim||1;
 $('board').replaceChildren(bg?drawBG():drawGrid());changed();
 if(go>=0)startThrow(go);else if(!anim){$('fx').replaceChildren();if(bg)drawDice()}
 bars();firstUI();result();
 const a=[];if(isFree()){if(bg)a.push(btn('זרוק',()=>{const n=BG.roll(S);n.start=false;n.turn=S.turn;commit(n)},{pri:true}));else if(sel!==null)a.push(btn('הסר כלי',()=>{const n=clone(S);n.b[sel]='';n.last=[];sel=null;commit(n)}));a.push(btn('בטל',undo,{off:!hist.length}))}
 a.push(btn('סובב לוח',()=>{if(anim)return;UI.flip=!UI.flip;render()}),confirmBtn(isFree()?'מחדש':'משחק חדש',newGame));$('actions').replaceChildren(...a);
 autoEnd()}
let endTimer=0;
function passTurn(){if(anim||UI.game!=='bg'||!S.rolled||S.over||BG.legal(S).length)return;sel=null;hist=[];let n=BG.end(S);const out=n.turn;
 /* all six points are closed: the waiting player is skipped until one opens. the big sign comes once, afterwards only the words in the player's bar */
 if(BG.shut(n,out)&&!BG.shut(n,1-out)){const again=S.coach===out;n=BG.end(n);n.coach=out;commit(n,false);if(!again)coach(out)}else{delete n.coach;commit(n,false)}}
function coach(side){const b=$('box');b.querySelector('#coach')?.remove();const d=el('div','','<div class="plaque"><div class="big">קוביות למאמן!</div><div class="why">כל הבתים סגורים, '+(UI.mode==='ai'?(isAI(side)?'המחשב מחכה':'אתה מחכה'):NAMES[side]+' מחכה')+' בחוץ</div></div>');d.id='coach';d.setAttribute('role','status');
 const w=b.clientWidth*.115;[6,5].forEach((v,i)=>{const h=el('div','cd c'+i),x=makeDie(v,w);h.style.width=h.style.height=w+'px';h.append(x);d.append(h);if(!calm())x.cube.animate([{transform:cubeAt(w,v,i?900:-900,i?-720:720)},{transform:cubeAt(w,v,-14,i?-18:18)}],{duration:1150,easing:'cubic-bezier(.12,.7,.25,1)',fill:'both'})});
 b.append(d);play('check');buzz([30,50,30]);d.onclick=()=>d.remove();setTimeout(()=>{d.classList.add('go');setTimeout(()=>d.remove(),450)},2600)}
function autoEnd(){clearTimeout(endTimer);if(anim||UI.game!=='bg'||isFree()||S.over||!S.rolled||BG.legal(S).length)return;const was=S;endTimer=setTimeout(()=>{if(S===was)passTurn()},isAI(S.turn)?(S.used.length?500:1500):2000)}

/* ---------- opening screen ---------- */
const PIC={bg:()=>`<svg viewBox="0 0 100 100"><rect x="7" y="7" width="86" height="86" rx="3" style="fill:var(--b2);stroke:var(--g2)"/>${[0,1,2,3].map(i=>`<path d="M${11+i*20} 8h18l-9 46Z" fill="url(#pt${i%2?'A':'B'})" style="stroke:var(--g2)" stroke-width=".8"/>`).join('')}${[[20,83,0],[20,66,0],[80,83,1],[80,66,1],[80,49,1]].map(([x,y,s])=>`<circle cx="${x}" cy="${y}" r="9" fill="url(#d${s})" style="stroke:var(${s?'--kr':'--wr'})"/>`).join('')}<g transform="translate(37 60) rotate(-9)"><rect width="24" height="24" rx="5" fill="#fdf6e4" stroke="#b39a6b"/><g fill="#1d120c"><circle cx="6.5" cy="6.5" r="2.3"/><circle cx="17.5" cy="6.5" r="2.3"/><circle cx="12" cy="12" r="2.3"/><circle cx="6.5" cy="17.5" r="2.3"/><circle cx="17.5" cy="17.5" r="2.3"/></g></g></svg>`,
 ch:()=>`<div style="position:absolute;inset:8% 22% 4% -6%">${piece('n',false,'')}</div><div style="position:absolute;inset:14% -8% -2% 24%">${piece('k',true,'')}</div>`,
 ck:()=>`<svg viewBox="0 0 100 100">${[0,1,2,3,4,5,6,7,8].map(i=>`<rect x="${7+i%3*28.700}" y="${7+Math.floor(i/3)*28.700}" width="28.7" height="28.7" style="fill:var(${i%2?'--w3':'--k2'})"/>`).join('')}${[[21.4,21.4,1],[78.7,21.4,1],[50,50,0],[21.4,78.7,0],[78.7,78.7,0]].map(([x,y,s])=>`<circle cx="${x}" cy="${y}" r="11.5" fill="url(#d${s})" style="stroke:var(${s?'--kr':'--wr'})" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="7" fill="none" style="stroke:var(${s?'--kr':'--wr'})"/>`).join('')}</svg>`};
/* real dice: a small quiet switch, for whoever wants it */
const realChip=after=>{const b=btn('',()=>{UI.real=!UI.real;saveUI();play('tap');render();maybeAI();if(after)after()},{pressed:!!UI.real});b.className='chipdice';b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.6"/><g fill="currentColor"><circle cx="8.300" cy="8.300" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="15.700" cy="15.700" r="1.6"/></g></svg><span>'+(UI.real?'קוביות מהבית: פועל':'קוביות מהבית')+'</span>';return b};
/* choosing a level also chooses to play against the computer */
const levelBtns=after=>Object.entries(LEVELS).map(([v,t])=>btn(t,()=>{UI.level=+v;saveUI();if(UI.mode==='ai'){stopAI();render();maybeAI()}else change('mode','ai');if(after)after()},{pressed:UI.mode==='ai'&&UI.level===+v}));
function home(){endTrial();stopAI();const h=$('home');h.hidden=false;const m=el('div','hm','<h1><bdi dir="ltr">3 win 1</bdi><small>שש-בש · שחמט · דמקה</small></h1>');
 const g=el('div','gcards');for(const k in GAMES){const b=btn('',()=>{change('game',k);home()},{pressed:UI.game===k});b.innerHTML=`<span class="pic">${PIC[k]()}</span>${GAMES[k]}`;g.append(b)}
 const box=(t,items,cls)=>{const d=el('div','',`<h2>${t}</h2>`),s=el('div',cls);s.append(...items);d.append(s);return d};
 if(newer)m.append(updateCard());m.append(g,box('עם מי משחקים',seg(MODES,'mode',home),'seg two'));m.append(box('רמת המחשב',levelBtns(home),'seg two'));if(extra()&&!isFree())m.append(box(extra()[0],extraButtons(home),'seg four'));
 const sk=el('div');sk.id='skins';sk.append(...skinButtons());sk.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{if(!trial)home()}));const d=el('div','','<h2>עיצוב</h2>');d.append(sk);
 const on=(S.r||0)>0&&!S.over&&!(S.first&&UI.game==='bg'),go=btn(on?'המשך משחק':'התחל משחק',()=>{leaveHome();if(S.over)newGame();else{render();maybeAI()}},{pri:true});go.classList.add('go');m.append(d);if(UI.game==='bg'&&!isFree()){m.append(box('היד שזורקת',[handBox(()=>{menu();home()})],''),realChip(home))}m.append(go);
 if(on)m.append(btn('משחק חדש מההתחלה',()=>{leaveHome();newGame()}));
 const top=h.scrollTop;h.replaceChildren(m);h.scrollTop=top}

/* the phone's back button: closes the menu, then goes to the opening screen, and only then leaves the app */
function leaveHome(){$('home').hidden=true;keepAwake();try{if(history.state!=='in')history.pushState('in','')}catch(e){}}
window.addEventListener('popstate',()=>{if(!$('home').hidden)return;if($('side').classList.contains('open')){drawer(false);try{history.pushState('in','')}catch(e){}}else home()});
/* the screen stays on during a game */
let awake=null;async function keepAwake(){try{if(navigator.wakeLock&&!document.hidden&&(!awake||awake.released))awake=await navigator.wakeLock.request('screen')}catch(e){}}
document.addEventListener('visibilitychange',()=>{if($('home').hidden)keepAwake()});

/* ---------- start ---------- */
$('menu').onclick=()=>drawer(true);$('close').onclick=()=>drawer(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape')drawer(false)});$('main').addEventListener('click',()=>drawer(false));
Object.assign(UI,store.get('tbl:ui')||{});if(!UI.auto){UI.auto=1;UI.throwAi=false} /* once: the computer now throws its own dice */
if(!GAMES[UI.game])UI.game='bg';if(!MODES[UI.mode])UI.mode='two';if(!LEVELS[UI.level])UI.level=2;UI.flip=false;
skin();readyHands();load();home();if(Up)Up.check();
let size='';new ResizeObserver(()=>{const b=$('stage'),k=b.clientWidth+'x'+b.clientHeight;if(k===size)return;size=k;if(anim)stopThrow();render();maybeAI()}).observe($('stage'));
window.addEventListener('pagehide',()=>{store.set('tbl:time:'+key(),secs);if(clk)saveClk()});
if(!Shop&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
