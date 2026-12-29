/* Rules of the three games. No drawing and no computer player here. */
"use strict";
const clone=o=>JSON.parse(JSON.stringify(o));
/* a fair die: hardware-seeded randomness from the system. values that would tilt the odds are thrown away */
const diceBuf=new Uint8Array(64);let dicePos=64;
function fairDie(){for(;;){if(dicePos>=64){crypto.getRandomValues(diceBuf);dicePos=0}const v=diceBuf[dicePos++];if(v<252)return v%6+1}}
/* ---------- chess ---------- */
const col=p=>p===''?-1:(p===p.toUpperCase()?0:1);
const DIRS={n:[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],b:[[1,1],[1,-1],[-1,1],[-1,-1]],r:[[1,0],[-1,0],[0,1],[0,-1]]};
DIRS.q=DIRS.k=DIRS.b.concat(DIRS.r);
const Chess={
 init(){const b=('rnbqkbnrpppppppp'+'.'.repeat(32)+'PPPPPPPPRNBQKBNR').split('').map(c=>c==='.'?'':c);
  return{b,turn:0,c:'KQkq',ep:-1,half:0,reps:{},over:null,last:[]}},
 attacked(b,i,by){const r=i>>3,c=i&7,at=(y,x)=>y<0||y>7||x<0||x>7?null:b[y*8+x],mine=ch=>by?ch:ch.toUpperCase();
  const pr=by?r-1:r+1;if(at(pr,c-1)===mine('p')||at(pr,c+1)===mine('p'))return true;
  for(const[dy,dx]of DIRS.n)if(at(r+dy,c+dx)===mine('n'))return true;
  for(const[dy,dx]of DIRS.k)if(at(r+dy,c+dx)===mine('k'))return true;
  for(const[set,kinds]of[['b','bq'],['r','rq']])for(const[dy,dx]of DIRS[set]){let y=r+dy,x=c+dx,p;
   while((p=at(y,x))!==null){if(p){if(col(p)===by&&kinds.includes(p.toLowerCase()))return true;break}y+=dy;x+=dx}}
  return false},
 inCheck(s,side){const k=s.b.indexOf(side?'k':'K');return k>=0&&this.attacked(s.b,k,1-side)},
 pseudo(s){const out=[],b=s.b,me=s.turn;
  for(let i=0;i<64;i++){const p=b[i];if(col(p)!==me)continue;const r=i>>3,c=i&7,t=p.toLowerCase();
   const add=(to,x)=>out.push(Object.assign({f:i,t:to},x));
   if(t==='p'){const d=me?1:-1,start=me?1:6,y=r+d;if(y<0||y>7)continue;
    const pawn=(to,x)=>{if((to>>3)===(me?7:0))for(const pr of'qrbn')add(to,Object.assign({pr},x));else add(to,x)};
    if(!b[y*8+c]){pawn(y*8+c);if(r===start&&!b[(r+2*d)*8+c])add((r+2*d)*8+c,{dbl:1})}
    for(const x of[c-1,c+1]){if(x<0||x>7)continue;const to=y*8+x;if(col(b[to])===1-me)pawn(to);else if(to===s.ep)add(to,{enp:1})}
    continue}
   const slide='brq'.includes(t);
   for(const[dy,dx]of DIRS[t]){let y=r+dy,x=c+dx;while(y>=0&&y<8&&x>=0&&x<8){const to=y*8+x,o=col(b[to]);if(o===me)break;add(to);if(o>=0||!slide)break;y+=dy;x+=dx}}
   if(t==='k'){const home=me?4:60;if(i===home&&!this.attacked(b,i,1-me)){const R=me?'r':'R';
     if(s.c.includes(me?'k':'K')&&b[i+3]===R&&!b[i+1]&&!b[i+2]&&!this.attacked(b,i+1,1-me))add(i+2,{castle:[i+3,i+1]});
     if(s.c.includes(me?'q':'Q')&&b[i-4]===R&&!b[i-1]&&!b[i-2]&&!b[i-3]&&!this.attacked(b,i-1,1-me))add(i-2,{castle:[i-4,i-1]})}}
  }return out},
 apply(s,m){const b=s.b.slice(),p=b[m.f],cap=b[m.t]||m.enp;b[m.t]=p;b[m.f]='';
  if(m.enp)b[m.t+(s.turn?-8:8)]='';
  if(m.castle){b[m.castle[1]]=b[m.castle[0]];b[m.castle[0]]=''}
  if(m.pr)b[m.t]=s.turn?m.pr:m.pr.toUpperCase();
  let c=s.c;for(const[sq,l]of[[60,'KQ'],[4,'kq'],[63,'K'],[56,'Q'],[7,'k'],[0,'q']])if(m.f===sq||m.t===sq)for(const ch of l)c=c.replace(ch,'');
  return{b,turn:1-s.turn,c,ep:m.dbl?(m.f+m.t)/2:-1,half:(cap||p.toLowerCase()==='p')?0:s.half+1,reps:s.reps,over:null,last:[m.f,m.t]}},
 legal(s){return this.pseudo(s).filter(m=>!this.inCheck(this.apply(s,m),s.turn))},
 play(s,m){const n=this.apply(s,m);const key=n.b.map(x=>x||'.').join('')+n.turn+n.c+n.ep;
  n.reps=n.half?Object.assign({},s.reps):{};n.reps[key]=(n.reps[key]||0)+1;
  const rest=n.b.filter(x=>x&&x.toLowerCase()!=='k');
  if(!this.legal(n).length)n.over=this.inCheck(n,n.turn)?{w:s.turn,t:'מט'}:{w:-1,t:'פט'};
  else if(n.half>=100)n.over={w:-1,t:'חוק 50 המסעים'};
  else if(n.reps[key]>=3)n.over={w:-1,t:'חזרה משולשת'};
  else if(!rest.length||(rest.length===1&&'bn'.includes(rest[0].toLowerCase())))n.over={w:-1,t:'אין מספיק כלים למט'};
  return n}
};

/* ---------- checkers ---------- */
const Check={
 init(){const b=Array(64).fill('');for(let i=0;i<64;i++){const r=i>>3;if((r+(i&7))%2){if(r<3)b[i]='b';if(r>4)b[i]='w'}}
  return{b,turn:0,chain:-1,quiet:0,over:null,last:[]}},
 side:p=>p===''?-1:(p.toLowerCase()==='w'?0:1),
 from(s,i,o){const b=s.b,p=b[i],me=this.side(p),king=p!==p.toLowerCase(),fwd=me?1:-1,r=i>>3,c=i&7,moves=[],jumps=[];
  for(const[dy,dx]of DIRS.b){let y=r+dy,x=c+dx;const inb=()=>y>=0&&y<8&&x>=0&&x<8;
   if(king&&o.fly){while(inb()&&!b[y*8+x]){moves.push({f:i,t:y*8+x});y+=dy;x+=dx}
    if(inb()&&this.side(b[y*8+x])===1-me){const cap=y*8+x;y+=dy;x+=dx;while(inb()&&!b[y*8+x]){jumps.push({f:i,t:y*8+x,cap});y+=dy;x+=dx}}
   }else if(inb()){const j=y*8+x;
    if(!b[j]){if(king||dy===fwd)moves.push({f:i,t:j})}
    else if(this.side(b[j])===1-me&&(king||o.back||dy===fwd)){y+=dy;x+=dx;if(inb()&&!b[y*8+x])jumps.push({f:i,t:y*8+x,cap:j})}}
  }return{moves,jumps}},
 legal(s,o){if(s.chain>=0)return this.from(s,s.chain,o).jumps;
  let m=[],j=[];for(let i=0;i<64;i++)if(this.side(s.b[i])===s.turn){const x=this.from(s,i,o);m=m.concat(x.moves);j=j.concat(x.jumps)}
  return j.length?(o.force?j:j.concat(m)):m},
 play(s,m,o){const b=s.b.slice();let p=b[m.f];b[m.f]='';const jump=m.cap!==undefined;if(jump)b[m.cap]='';
  const crown=p===p.toLowerCase()&&(m.t>>3)===(s.turn?7:0);const man=p===p.toLowerCase();if(crown)p=p.toUpperCase();b[m.t]=p;
  const n={b,turn:s.turn,chain:-1,quiet:(jump||man)?0:s.quiet+1,over:null,last:(s.chain>=0?s.last:[m.f]).concat(m.t)};
  if(jump&&!crown&&this.from(n,m.t,o).jumps.length){n.chain=m.t;return n}
  n.turn=1-s.turn;
  if(!this.legal(n,o).length)n.over={w:s.turn,t:'אין ליריב מהלכים'};else if(n.quiet>=50)n.over={w:-1,t:'25 מהלכים בלי התקדמות'};
  return n}
};

/* ---------- backgammon ---------- */
const BG={
 init(){const p=Array(24).fill(0);p[23]=2;p[12]=5;p[7]=3;p[5]=5;p[0]=-2;p[11]=-5;p[16]=-3;p[18]=-5;
  return{p,bar:[0,0],off:[0,0],turn:0,dice:[],used:[],rolled:false,start:true,over:null,last:[]}},
 idx:(side,d)=>side?24-d:d-1,                 /* d = distance to bearing off, 1..24 */
 cnt(s,side,d){const v=s.p[this.idx(side,d)];return side?Math.max(0,-v):Math.max(0,v)},
 single(s,die){const me=s.turn,out=[];
  const open=d=>this.cnt(s,1-me,25-d)<2;
  if(s.bar[me]){if(open(25-die))out.push({f:25,t:25-die,die});return out}
  let high=0;for(let d=1;d<=24;d++)if(this.cnt(s,me,d))high=d;
  for(let d=1;d<=high;d++){if(!this.cnt(s,me,d))continue;const t=d-die;
   if(t>0){if(open(t))out.push({f:d,t,die})}else if(high<=6&&(t===0||d===high))out.push({f:d,t:0,die})}
  return out},
 move(s,m){const n=clone(s),me=s.turn,sg=me?-1:1;
  if(m.f===25)n.bar[me]--;else n.p[this.idx(me,m.f)]-=sg;
  if(m.t===0)n.off[me]++;else{const i=this.idx(me,m.t);if(n.p[i]===-sg){n.p[i]=0;n.bar[1-me]++}n.p[i]+=sg}
  return n},
 free(s){const left=s.dice.slice();for(const u of s.used)left.splice(left.indexOf(u),1);return left},
 /* longest number of dice still playable */
 depth(s,left,memo){if(!left.length)return 0;const key=s.p.join()+s.bar+s.off+left.join();if(key in memo)return memo[key];
  let best=0;for(const die of new Set(left)){const rest=left.slice();rest.splice(rest.indexOf(die),1);
   for(const m of this.single(s,die)){best=Math.max(best,1+this.depth(this.move(s,m),rest,memo));if(best===left.length)break}
   if(best===left.length)break}
  return memo[key]=best},
 legal(s){if(!s.rolled||s.over)return[];const left=this.free(s),memo={},need=this.depth(s,left,memo);if(!need)return[];
  let out=[];for(const die of new Set(left)){const rest=left.slice();rest.splice(rest.indexOf(die),1);
   for(const m of this.single(s,die))if(1+this.depth(this.move(s,m),rest,memo)===need)out.push(m)}
  if(need===1&&s.dice.length===2&&!s.used.length){const big=Math.max(...left);if(out.some(m=>m.die===big))out=out.filter(m=>m.die===big)}
  return out},
 /* one throw of both dice. every die is an independent draw, exactly 1/6 per face */
 roll(s){const n=clone(s),a=fairDie(),b=fairDie();n.dice=a===b?[a,a,a,a]:[a,b];return this.rolled(n)},
 /* a checker on the bar in front of six closed points: no throw can bring it in */
 shut(s,side){if(!s.bar[side])return false;for(let d=1;d<=6;d++)if(this.cnt(s,1-side,d)<2)return false;return true},
 /* turkish mars: the loser took nothing out and still has a checker on the bar or in the winner's home */
 stuck(s,l){if(s.bar[l])return true;for(let d=19;d<=24;d++)if(this.cnt(s,l,d))return true;return false},
 /* wins that a finished game is worth */
 worth(over){return over.t.startsWith('מארס טורקי')?3:over.t.startsWith('מארס')?2:1},
 rolled(n){n.used=[];n.rolled=true;n.last=[];n.roll=(n.roll||0)+1;return n},
 play(s,m){const n=this.move(s,m);n.used.push(m.die);n.last=(s.last||[]).concat(m.t?this.idx(s.turn,m.t):[]);
  if(n.off[s.turn]===15){const l=1-s.turn;n.over={w:s.turn,t:n.off[l]?'כל הכלים בחוץ':this.stuck(n,l)?'מארס טורקי!':'מארס!'}}
  return n},
 end(s){const n=clone(s);n.turn=1-n.turn;n.dice=[];n.used=[];n.rolled=false;return n},
 /* the position as the computer player sees it: [0]=off, 1..24, [25]=bar, each side in its own direction */
 sides(s,me){const a=Array(26).fill(0),b=Array(26).fill(0);for(let d=1;d<=24;d++){a[d]=this.cnt(s,me,d);b[d]=this.cnt(s,1-me,d)}
  a[0]=s.off[me];b[0]=s.off[1-me];a[25]=s.bar[me];b[25]=s.bar[1-me];return[a,b]},
 /* the single moves that lead to a chosen final position */
 pathTo(s,target){const me=s.turn,seen=new Set();
  const find=(st,path)=>{const[a,b]=this.sides(st,me),k=a.join()+'|'+b.join(),ms=this.legal(st);
   if(!ms.length)return k===target?path:null;
   const id=k+this.free(st).join();if(seen.has(id))return null;seen.add(id);
   for(const m of ms){const r=find(this.play(st,m),path.concat(m));if(r)return r}
   return null};
  return find(s,[])},
 /* two checkers from two different places that can land together on a point without one of ours. destination -> the two single moves */
 pair(s,f1,f2){const out=new Map(),left=this.free(s);if(f1===f2||left.length!==2||left[0]===left[1])return out;
  for(const a of this.legal(s)){if((a.f!==f1&&a.f!==f2)||!a.t||out.has(a.t)||this.cnt(s,s.turn,a.t))continue;
   const b=this.legal(this.play(s,a)).find(m=>m.t===a.t&&m.f===(a.f===f1?f2:f1));if(b)out.set(a.t,[a,b])}
  return out},
 /* several checkers, from any places, that can all be taken out with the dice left: the single moves, or null */
 offAll(s,list){if(!list.length)return[];for(const m of this.legal(s)){const i=m.t===0?list.indexOf(m.f):-1;if(i<0)continue;const rest=this.offAll(this.play(s,m),list.filter((_,j)=>j!==i));if(rest)return[m,...rest]}return null},
 /* every square one checker can reach with the dice left: destination -> list of single moves.
    fewest dice first; among equal paths, the one that does not hit on the way */
 reach(s,from){const out=new Map();let layer=[{st:s,at:from,path:[],hits:0}];
  while(layer.length){const next=[];
   for(const n of layer){if(n.path.length&&n.at===0)continue;
    for(const m of this.legal(n.st)){if(m.f!==n.at)continue;const st=this.play(n.st,m);
     next.push({st,at:m.t,path:n.path.concat(m),hits:n.hits+(st.bar[1-s.turn]>n.st.bar[1-s.turn]?1:0)})}}
   next.sort((a,b)=>a.hits-b.hits||a.path[0].die-b.path[0].die);
   for(const n of next)if(!out.has(n.at))out.set(n.at,n.path);
   layer=next}
  return out},
 /* doubles: n checkers (2 to 4) from the same square travel together. destination -> list of single moves */
 groupReach(s,from,n){const out=new Map();if(s.dice.length!==4||(from===25?s.bar[s.turn]:this.cnt(s,s.turn,from))<n)return out;
  let st=s,at=from,path=[];
  while(at!==0){let to;for(let k=0;k<n;k++){const m=this.legal(st).find(x=>x.f===at);if(!m)return out;st=this.play(st,m);path=path.concat(m);to=m.t}
   at=to;out.set(at,path)}
  return out}
};
if(typeof module!=='undefined')module.exports={Chess,Check,BG,fairDie,clone};
