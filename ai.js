/* The computer player. Runs in a Web Worker so the board never freezes while it thinks.
   think({game,level,s,o}) -> chess: {f,t,pr}  checkers: {f,t}  backgammon: target position key
   levels: 1 weak, 2 medium, 3 strong, 4 champion */
"use strict";
(function(root){
const now=()=>Date.now(),STOP={};
const rng=(()=>{let a=0x9E3779B9;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return(t^t>>>14)|0}})();
const gauss=()=>Math.sqrt(-2*Math.log(1-Math.random()))*Math.cos(6.283185*Math.random());

/* ================= chess: alpha-beta with hash table, null move, late-move reductions, quiescence ================= */
const Chess=(()=>{
 const P=1,N=2,B=3,R=4,Q=5,K=6,LET=' PNBRQK';
 const mgv=[0,82,337,365,477,1025,0],egv=[0,94,281,297,512,936,0],PH=[0,0,1,1,2,4,0];
 /* piece-square values, seen from White, a8 first (middle game / end game) */
 const MG={
 1:[0,0,0,0,0,0,0,0,98,134,61,95,68,126,34,-11,-6,7,26,31,65,56,25,-20,-14,13,6,21,23,12,17,-23,-27,-2,-5,12,17,6,10,-25,-26,-4,-4,-10,3,3,33,-12,-35,-1,-20,-23,-15,24,38,-22,0,0,0,0,0,0,0,0],
 2:[-167,-89,-34,-49,61,-97,-15,-107,-73,-41,72,36,23,62,7,-17,-47,60,37,65,84,129,73,44,-9,17,19,53,37,69,18,22,-13,4,16,13,28,19,21,-8,-23,-9,12,10,19,17,25,-16,-29,-53,-12,-3,-1,18,-14,-19,-105,-21,-58,-33,-17,-28,-19,-23],
 3:[-29,4,-82,-37,-25,-42,7,-8,-26,16,-18,-13,30,59,18,-47,-16,37,43,40,35,50,37,-2,-4,5,19,50,37,37,7,-2,-6,13,13,26,34,12,10,4,0,15,15,15,14,27,18,10,4,15,16,0,7,21,33,1,-33,-3,-14,-21,-13,-12,-39,-21],
 4:[32,42,32,51,63,9,31,43,27,32,58,62,80,67,26,44,-5,19,26,36,17,45,61,16,-24,-11,7,26,24,35,-8,-20,-36,-26,-12,-1,9,-7,6,-23,-45,-25,-16,-17,3,0,-5,-33,-44,-16,-20,-9,-1,11,-6,-71,-19,-13,1,17,16,7,-37,-26],
 5:[-28,0,29,12,59,44,43,45,-24,-39,-5,1,-16,57,28,54,-13,-17,7,8,29,56,47,57,-27,-27,-16,-16,-1,17,-2,1,-9,-26,-9,-10,-2,-4,3,-3,-14,2,-11,-2,-5,2,14,5,-35,-8,11,2,8,15,-3,1,-1,-18,-9,10,-15,-25,-31,-50],
 6:[-65,23,16,-15,-56,-34,2,13,29,-1,-20,-7,-8,-4,-38,-29,-9,24,2,-16,-20,6,22,-22,-17,-20,-12,-27,-30,-25,-14,-36,-49,-1,-27,-39,-46,-44,-33,-51,-14,-14,-22,-46,-44,-30,-15,-27,1,7,-8,-64,-43,-16,9,8,-15,36,12,-54,8,-28,24,14]};
 const EG={
 1:[0,0,0,0,0,0,0,0,178,173,158,134,147,132,165,187,94,100,85,67,56,53,82,84,32,24,13,5,-2,4,17,17,13,9,-3,-7,-7,-8,3,-1,4,7,-6,1,0,-5,-1,-8,13,8,8,10,13,0,2,-7,0,0,0,0,0,0,0,0],
 2:[-58,-38,-13,-28,-31,-27,-63,-99,-25,-8,-25,-2,-9,-25,-24,-52,-24,-20,10,9,-1,-9,-19,-41,-17,3,22,22,22,11,8,-18,-18,-6,16,25,16,17,4,-18,-23,-3,-1,15,10,-3,-20,-22,-42,-20,-10,-5,-2,-20,-23,-44,-29,-51,-23,-15,-22,-18,-50,-64],
 3:[-14,-21,-11,-8,-7,-9,-17,-24,-8,-4,7,-12,-3,-13,-4,-14,2,-8,0,-1,-2,6,0,4,-3,9,12,9,14,10,3,2,-6,3,13,19,7,10,-3,-9,-12,-3,8,10,13,3,-7,-15,-14,-18,-7,-1,4,-9,-15,-27,-23,-9,-23,-5,-9,-16,-5,-17],
 4:[13,10,18,15,12,12,8,5,11,13,13,11,-3,3,8,3,7,7,7,5,4,-3,-5,-3,4,3,13,1,2,1,-1,2,3,5,8,4,-5,-6,-8,-11,-4,0,-5,-1,-7,-12,-8,-16,-6,-6,0,2,-9,-9,-11,-3,-9,2,3,-1,-5,-13,4,-20],
 5:[-9,22,22,27,27,19,10,20,-17,20,32,41,58,25,30,0,-20,6,9,49,47,35,19,9,3,22,24,45,57,40,57,36,-18,28,19,47,31,34,39,23,-16,-27,15,6,9,17,10,5,-22,-23,-30,-16,-16,-23,-36,-32,-33,-28,-22,-43,-5,-32,-20,-41],
 6:[-74,-35,-18,-18,-11,15,4,-17,-12,17,14,17,17,38,23,11,10,17,23,15,20,45,44,13,-8,22,24,27,26,33,26,3,-18,-4,21,24,27,23,9,-11,-19,-3,11,21,23,16,7,-9,-27,-11,4,13,14,4,-5,-17,-53,-34,-21,-11,-28,-14,-24,-43]};
 /* piece = type | colour<<3. squares are 0x88: row*16+col, row 0 = rank 8 */
 const mg=[],eg=[];
 for(let c=0;c<2;c++)for(let t=1;t<=6;t++){const a=new Int16Array(128),b=new Int16Array(128);
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){const j=(c?7-r:r)*8+f;a[r*16+f]=mgv[t]+MG[t][j];b[r*16+f]=egv[t]+EG[t][j]}
  mg[t|c<<3]=a;eg[t|c<<3]=b}
 const ZL=[],ZH=[];for(let p=0;p<16;p++){ZL[p]=Int32Array.from({length:128},rng);ZH[p]=Int32Array.from({length:128},rng)}
 const CL=Int32Array.from({length:16},rng),CH=Int32Array.from({length:16},rng),EL=Int32Array.from({length:128},rng),EH=Int32Array.from({length:128},rng),SL=rng(),SH=rng();
 const D={2:[-33,-31,-18,-14,14,18,31,33],3:[-17,-15,15,17],4:[-16,-1,1,16],5:[-17,-15,15,17,-16,-1,1,16],6:[-17,-15,15,17,-16,-1,1,16]};
 const CR=new Uint8Array(128).fill(15);CR[0x74]=12;CR[0x77]=14;CR[0x70]=13;CR[0x04]=3;CR[0x07]=11;CR[0x00]=7; /* K1 Q2 k4 q8 */
 const TB=19,TN=1<<TB,tL=new Int32Array(TN),tM=new Int32Array(TN),tS=new Int16Array(TN),tD=new Int8Array(TN),tF=new Uint8Array(TN);
 const b=new Int8Array(128),king=[0,0],hist=new Int32Array(16*128),kill=new Int32Array(256),pvBuf=[];
 let side=0,cr=0,ep=-1,half=0,hl=0,hh=0,smg=0,seg=0,ph=0,nodes=0,end=Infinity;
 let past=new Set();const pl=new Int32Array(1024),phh=new Int32Array(1024),undo=[];
 const kk=(l,h)=>(h>>>0)*2097152+(l>>>11);
 function put(sq,p){b[sq]=p;hl^=ZL[p][sq];hh^=ZH[p][sq];const s=p>>3?-1:1;smg+=s*mg[p][sq];seg+=s*eg[p][sq];ph+=PH[p&7];if((p&7)===K)king[p>>3]=sq}
 function lift(sq){const p=b[sq];b[sq]=0;hl^=ZL[p][sq];hh^=ZH[p][sq];const s=p>>3?-1:1;smg-=s*mg[p][sq];seg-=s*eg[p][sq];ph-=PH[p&7];return p}
 function load(cells,turn,castle,epSq,hm){b.fill(0);hl=hh=smg=seg=ph=0;
  for(let i=0;i<64;i++){const c=cells[i];if(c&&c!=='.'){const u=c.toUpperCase();put((i>>3)*16+(i&7),LET.indexOf(u)|(c===u?0:8))}}
  side=turn;cr=(castle.includes('K')?1:0)|(castle.includes('Q')?2:0)|(castle.includes('k')?4:0)|(castle.includes('q')?8:0);
  ep=epSq>=0?(epSq>>3)*16+(epSq&7):-1;half=hm;if(side){hl^=SL;hh^=SH}hl^=CL[cr];hh^=CH[cr];if(ep>=0){hl^=EL[ep];hh^=EH[ep]}}
 function attacked(sq,by){const c=by<<3,d=by?-16:16; /* a white pawn stands one row below what it attacks */
  if(!(sq+d-1&0x88)&&b[sq+d-1]===(P|c))return true;if(!(sq+d+1&0x88)&&b[sq+d+1]===(P|c))return true;
  for(const o of D[2]){const t=sq+o;if(!(t&0x88)&&b[t]===(N|c))return true}
  for(const o of D[6]){const diag=o&1&&o!==1&&o!==-1;let t=sq+o,first=true;
   while(!(t&0x88)){const p=b[t];if(p){if((p>>3)===by){const k=p&7;if(k===Q||k===(diag?B:R)||(first&&k===K))return true}break}t+=o;first=false}}
  return false}
 const mk=(f,t,pr,fl)=>f|t<<7|pr<<14|fl<<17; /* fl: 1 en passant, 2 castle, 3 double step */
 function gen(caps){const out=[],c=side<<3,fwd=side?16:-16,last=side?7:0,home=side?1:6;
  for(let f=0;f<120;f++){if(f&0x88){f+=7;continue}const p=b[f];if(!p||(p>>3)!==side)continue;const k=p&7;
   if(k===P){let t=f+fwd;
    if(!b[t]){if((t>>4)===last){out.push(mk(f,t,Q,0));if(!caps)out.push(mk(f,t,N,0),mk(f,t,R,0),mk(f,t,B,0))}
     else if(!caps){out.push(mk(f,t,0,0));if((f>>4)===home&&!b[t+fwd])out.push(mk(f,t+fwd,0,3))}}
    for(const o of[fwd-1,fwd+1]){t=f+o;if(t&0x88)continue;const x=b[t];
     if(x&&(x>>3)!==side){if((t>>4)===last){out.push(mk(f,t,Q,0));if(!caps)out.push(mk(f,t,N,0),mk(f,t,R,0),mk(f,t,B,0))}else out.push(mk(f,t,0,0))}
     else if(t===ep)out.push(mk(f,t,0,1))}
    continue}
   for(const o of D[k]){let t=f+o;while(!(t&0x88)){const x=b[t];if(x){if((x>>3)!==side)out.push(mk(f,t,0,0));break}if(!caps)out.push(mk(f,t,0,0));if(k===N||k===K)break;t+=o}}
   if(k===K&&!caps){const s=side?4:1,h=side?0x04:0x74;if(f===h&&cr&(s*3)&&!attacked(f,1-side)){
     if(cr&s&&!b[f+1]&&!b[f+2]&&b[f+3]===(R|c)&&!attacked(f+1,1-side))out.push(mk(f,f+2,0,2));
     if(cr&(s*2)&&!b[f-1]&&!b[f-2]&&!b[f-3]&&b[f-4]===(R|c)&&!attacked(f-1,1-side))out.push(mk(f,f-2,0,2))}}}
  return out}
 let sp=0;
 function make(m){const f=m&127,t=m>>7&127,pr=m>>14&7,fl=m>>17;pl[sp]=hl;phh[sp]=hh;
  const u=undo[sp]||(undo[sp]={});sp++;u.cr=cr;u.ep=ep;u.half=half;u.hl=hl;u.hh=hh;u.cap=0;u.m=m;
  if(ep>=0){hl^=EL[ep];hh^=EH[ep]}hl^=CL[cr];hh^=CH[cr];ep=-1;half++;
  if(fl===1){const q=t+(side?-16:16);u.cap=lift(q)}else if(b[t])u.cap=lift(t);
  const p=lift(f);if((p&7)===P||u.cap)half=0;put(t,pr?pr|side<<3:p);
  if(fl===2){if(t>f)put(f+1,lift(f+3));else put(f-1,lift(f-4))}
  if(fl===3){ep=(f+t)>>1;hl^=EL[ep];hh^=EH[ep]}
  cr&=CR[f]&CR[t];hl^=CL[cr];hh^=CH[cr];side^=1;hl^=SL;hh^=SH;
  if(attacked(king[1-side],side)){unmake();return false}return true}
 function unmake(){const u=undo[--sp],m=u.m,f=m&127,t=m>>7&127,pr=m>>14&7,fl=m>>17;side^=1;
  if(fl===2){if(t>f)put(f+3,lift(f+1));else put(f-4,lift(f-1))}
  const p=lift(t);put(f,pr?P|side<<3:p);if(u.cap)put(fl===1?t+(side?-16:16):t,u.cap);
  cr=u.cr;ep=u.ep;half=u.half;hl=u.hl;hh=u.hh}
 const PASS_M=[0,5,8,14,28,50,75,0],PASS_E=[0,10,16,30,55,95,150,0],pf=[new Int8Array(10),new Int8Array(10)],adv=[new Int8Array(10),new Int8Array(10)];
 const pawns=[new Int16Array(16),new Int16Array(16)],MOB_M=[0,0,4,4,2,1,0],MOB_E=[0,0,3,4,4,3,0],MOB0=[0,0,4,6,7,13,0];
 function evaluate(){let m=smg,e=seg;const np=[0,0],bish=[0,0],att=[0,0];
  pf[0].fill(0);pf[1].fill(0);adv[0].fill(9);adv[1].fill(-1); /* most backward pawn row: blocks enemy passers */
  for(let sq=0;sq<120;sq++){if(sq&0x88){sq+=7;continue}const p=b[sq];if((p&7)===P){const c=p>>3,f=(sq&7)+1;pawns[c][np[c]++]=sq;pf[c][f]++;const r=sq>>4;
    if(c)adv[1][f]=adv[1][f]<0?r:Math.min(adv[1][f],r);else adv[0][f]=adv[0][f]>8?r:Math.max(adv[0][f],r)}}
  for(let sq=0;sq<120;sq++){if(sq&0x88){sq+=7;continue}const p=b[sq],k=p&7;if(k<2||k===K)continue;const c=p>>3,s=c?-1:1;
   if(k===B)bish[c]++;
   if(k===R){const f=(sq&7)+1;if(!pf[c][f]){m+=s*(pf[1-c][f]?12:26);e+=s*8}}
   let n=0;const ek=king[1-c];for(const o of D[k]){let t=sq+o;while(!(t&0x88)){const x=b[t];if(x&&(x>>3)===c)break;n++;
     const dr=(t>>4)-(ek>>4),df=(t&7)-(ek&7);if(dr<2&&dr>-2&&df<2&&df>-2)att[c]+=k===Q?4:k===R?3:2;if(x||k===N)break;t+=o}}
   m+=s*MOB_M[k]*(n-MOB0[k]);e+=s*MOB_E[k]*(n-MOB0[k])}
  for(let c=0;c<2;c++){const s=c?-1:1;if(bish[c]>1){m+=s*28;e+=s*48}
   for(let i=0;i<np[c];i++){const sq=pawns[c][i],f=(sq&7)+1,r=sq>>4,o=1-c;
    if(!pf[c][f-1]&&!pf[c][f+1]){m-=s*12;e-=s*14}
    let pass=true;for(let g=f-1;g<=f+1&&pass;g++){if(!pf[o][g]||g<1||g>8)continue;
     if(c){if(adv[0][g]>r)pass=false}else if(adv[1][g]<r)pass=false}
    if(pass){const n=c?r:7-r,st=b[sq+(c?16:-16)];m+=s*PASS_M[n];let x=PASS_E[n];if(st)x*=.6;
     const q=c?0x70+f-1:f-1,ds=k=>Math.max(Math.abs((k>>4)-(q>>4)),Math.abs((k&7)-(q&7)));x+=(ds(king[o])-ds(king[c]))*n*2;e+=s*x}}
   for(let f=1;f<9;f++)if(pf[c][f]>1){m-=s*9*(pf[c][f]-1);e-=s*18*(pf[c][f]-1)}
   const a=Math.min(att[c],30);m+=s*a*a*.32; /* pressure on the enemy king */
   const kq=king[c],up=c?16:-16;if((c?kq>>4:7-(kq>>4))<2)for(let d=-1;d<2;d++){const t=kq+up+d;if(!(t&0x88)&&b[t]===(P|c<<3))m+=s*10;else if(!(t+up&0x88)&&b[t+up]===(P|c<<3))m+=s*4}}
  if(!ph&&!np[0]&&!np[1])return 0;
  const w=Math.min(ph,24);let v=(m*w+e*(24-w))/24;
  const strong=v>0?0:1;if(!np[strong]&&ph<=5){ /* no pawns: need more than one minor piece to win */
   if(ph<=1)return 0;
   const wk=king[1-strong],r=wk>>4,f=wk&7,ed=Math.max(3-r,r-4,0)+Math.max(3-f,f-4,0),kd=Math.max(Math.abs(r-(king[strong]>>4)),Math.abs(f-(king[strong]&7)));v+=(strong?-1:1)*(ed*12-kd*8)}
  return Math.round(side?-v:v)+12}
 const VAL=[0,1,3,3,5,9,0];
 function order(ms,ply,tm){const sc=new Int32Array(ms.length);
  for(let i=0;i<ms.length;i++){const m=ms[i],t=m>>7&127,x=b[t]&7,p=b[m&127];
   sc[i]=m===tm?1e9:x?1e8+VAL[x]*100-VAL[p&7]:(m>>14&7)===Q?9.9e7:m===kill[ply*2]?9e7:m===kill[ply*2+1]?8.9e7:hist[p<<7|t]}
  return sc}
 function next(ms,sc,i){let j=i;for(let k=i+1;k<ms.length;k++)if(sc[k]>sc[j])j=k;if(j!==i){const m=ms[i],s=sc[i];ms[i]=ms[j];sc[i]=sc[j];ms[j]=m;sc[j]=s}return ms[i]}
 function tick(){if((++nodes&1023)===0&&now()>end)throw STOP}
 function quiet(al,be,ply){tick();const chk=ply<100&&attacked(king[side],1-side);let best=-30000;
  if(!chk){best=evaluate();if(best>=be)return best;if(best>al)al=best}
  const stand=best,ms=gen(!chk),sc=order(ms,Math.min(ply,127),0);let any=false;
  for(let i=0;i<ms.length;i++){const m=next(ms,sc,i),x=b[m>>7&127]&7;
   if(!chk&&!(m>>14&7)){if(stand+egv[x||P]+180<al)continue;
    if(VAL[b[m&127]&7]>VAL[x]+1&&x){ /* bad trade against a pawn guard */const t=m>>7&127,d=side?16:-16,q=P|(1-side)<<3;if((!(t+d-1&0x88)&&b[t+d-1]===q)||(!(t+d+1&0x88)&&b[t+d+1]===q))continue}}
   if(!make(m))continue;any=true;const v=-quiet(-be,-al,ply+1);unmake();if(v>best){best=v;if(v>al){al=v;if(v>=be)break}}}
  return chk&&!any?-29000+ply:best}
 function search(d,al,be,ply,nul){
  if(ply){if(half>=100)return 0;for(let i=sp-2,n=0;i>=0&&n<half;i-=1,n++)if(pl[i]===hl&&phh[i]===hh)return 0;if(past.has(kk(hl,hh)))return 0}
  const chk=attacked(king[side],1-side);if(chk)d++;if(d<=0||ply>90)return quiet(al,be,ply);tick();
  const pv=be-al>1,ix=(hl&TN-1)>>>0;let tm=0;
  if(tL[ix]===hh&&tF[ix]){tm=tM[ix];if(!pv&&tD[ix]>=d){let v=tS[ix];if(v>28000)v-=ply;else if(v<-28000)v+=ply;const f=tF[ix];if(f===1||(f===2&&v>=be)||(f===3&&v<=al))return v}}
  const ev=chk?-30000:evaluate();
  if(!pv&&!chk){if(d<=4&&ev-90*d>=be&&be>-28000)return ev;
   if(nul&&d>=3&&ev>=be&&ph>(side?1:1)&&ph>2){const e0=ep,l0=hl,h0=hh;pl[sp]=hl;phh[sp]=hh;(undo[sp]||(undo[sp]={}));sp++;if(ep>=0){hl^=EL[ep];hh^=EH[ep]}ep=-1;side^=1;hl^=SL;hh^=SH;
    let v;const hf=half;half=0;try{v=-search(d-3-(d>6?1:0),-be,-be+1,ply+1,false)}finally{sp--;side^=1;ep=e0;hl=l0;hh=h0;half=hf}if(v>=be)return v>28000?be:v}}
  const ms=gen(false),sc=order(ms,ply,tm),a0=al;let best=-30000,bm=0,n=0;
  for(let i=0;i<ms.length;i++){const m=next(ms,sc,i),t=m>>7&127,cap=b[t]||(m>>14&7),pc=b[m&127];
   if(!pv&&!chk&&n>0&&!cap&&best>-28000){if(d<=3&&ev+110*d<al)continue;if(d<=3&&n>6+d*d*3)continue}
   if(!make(m))continue;n++;let v;
   if(n===1)v=-search(d-1,-be,-al,ply+1,true);
   else{let r=0;if(d>=3&&n>3&&!cap&&!chk){r=1+(n>8?1:0)+(d>6?1:0)+(n>20?1:0);if(pv)r--;if(attacked(king[side],1-side))r=0}
    v=-search(d-1-r,-al-1,-al,ply+1,true);if(r&&v>al)v=-search(d-1,-al-1,-al,ply+1,true);if(v>al&&v<be)v=-search(d-1,-be,-al,ply+1,true)}
   unmake();
   if(v>best){best=v;bm=m;if(v>al){al=v;if(v>=be){if(!cap){if(kill[ply*2]!==m){kill[ply*2+1]=kill[ply*2];kill[ply*2]=m}const q=pc<<7|t;hist[q]+=d*d;if(hist[q]>8e6)for(let j=0;j<2048;j++)hist[j]>>=1}break}}}}
  if(!n)return chk?-29000+ply:0;
  let sv=best;if(sv>28000)sv+=ply;else if(sv<-28000)sv-=ply;tL[ix]=hh;tM[ix]=bm;tS[ix]=sv;tD[ix]=d;tF[ix]=best>=be?2:best>a0?1:3;
  return best}
 const BOOK=['e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8','e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6 e1g1 e8g8','e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 d4c6 b7c6 e4e5','e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5 f1d3',
 'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 c1e3 e7e5 d4b3','e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5 d4b5 d7d6','e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6 f1d3 g8f6 e1g1','e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7 g5e7 d8e7','e2e4 e7e6 d2d4 d7d5 b1d2 c7c5 e4d5 e6d5 g1f3 b8c6',
 'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6 h2h4 h7h6 g1f3','e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5','e2e4 d7d5 e4d5 d8d5 b1c3 d5a5 d2d4 g8f6 g1f3 c7c6','d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8 g1f3','d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5','d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 e7e6 e2e3 b8d7 f1d3',
 'd2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5 g1f3 c7c5','d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8 f1e2 e7e5','d2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7 f1g2 f8e7 e1g1 e8g8','d2d4 d7d5 g1f3 g8f6 c1f4 c7c5 e2e3 b8c6 c2c3','c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5 c4d5 f6d5','g1f3 d7d5 g2g3 g8f6 f1g2 g7g6 e1g1 f8g7 d2d4 e8g8'].map(x=>x.split(' '));
 const nm=i=>'abcdefgh'[i&7]+(8-(i>>3)),fromUci=u=>({f:(8-u[1])*8+'abcdefgh'.indexOf(u[0]),t:(8-u[3])*8+'abcdefgh'.indexOf(u[2])});
 const small=q=>(q>>4)*8+(q&7);
 const LV={1:{d:2,noise:95},2:{d:3,noise:22},3:{d:6,ms:900},4:{d:40,ms:2300}};
 function legal(){return gen(false).filter(m=>{if(!make(m))return false;unmake();return true})}
 function setup(s){past=new Set();for(const k in s.reps||{}){const x=k.slice(64).match(/^([01])([KQkq]*)(-?\d+)$/);if(x){load(k.slice(0,64),+x[1],x[2],+x[3],0);past.add(kk(hl,hh))}}
  sp=0;load(s.b,s.turn,s.c,s.ep,s.half||0);nodes=0}
 function best(s,level,opt){const L=Object.assign({},LV[level],opt);setup(s);
  if(level>1&&!L.nobook){const f=load0();if(f)return f}
  let root=legal();if(!root.length)return null;const out=m=>({f:small(m&127),t:small(m>>7&127),pr:m>>14&7?LET[m>>14&7].toLowerCase():undefined});
  if(root.length===1)return out(root[0]);
  root.sort(()=>Math.random()-.5);hist.fill(0);kill.fill(0);tF.fill(0);
  if(L.noise){end=Infinity;let bv=-1e9,bm=root[0]; /* weaker levels: shallow look plus honest misjudgement */
   for(const m of root){make(m);let v=-search(L.d-1,-30000,30000,1,true);unmake();if(v<28000)v+=gauss()*L.noise;if(v>bv){bv=v;bm=m}}return out(bm)}
  const t0=now();end=t0+L.ms;let bm=root[0],info=0;
  for(let d=1;d<=L.d;d++){let al=-30000,cur=0;const sp0=sp;
   try{for(let i=0;i<root.length;i++){const m=root[i];make(m);let v;if(!i)v=-search(d-1,-30000,30000,1,true);else{v=-search(d-1,-al-1,-al,1,true);if(v>al)v=-search(d-1,-30000,-al,1,true)}unmake();
     if(v>al){al=v;cur=m;bm=m;root.splice(i,1);root.unshift(m)}}}
   catch(e){if(e!==STOP)throw e;while(sp>sp0){sp--}setup(s);break}
   info=d;if(Math.abs(al)>28000||now()-t0>L.ms*.55)break}
  best.info={depth:info,nodes,ms:now()-t0};return out(bm);
  function load0(){ /* opening book: any line that reaches exactly this position */
   if(!s.half&&s.half!==0)return null;const l=hl,h=hh,opts=[];
   for(const line of BOOK){load('rnbqkbnrpppppppp'+'.'.repeat(32)+'PPPPPPPPRNBQKBNR',0,'KQkq',-1,0);sp=0;
    for(const u of line){if(hl===l&&hh===h){opts.push(u);break}const g=fromUci(u),m=gen(false).find(x=>small(x&127)===g.f&&small(x>>7&127)===g.t);if(!m||!make(m))break}}
   setup(s);if(!opts.length)return null;return fromUci(opts[Math.floor(Math.random()*opts.length)])}}
 function perft(d){let n=0;for(const m of gen(false)){if(!make(m))continue;n+=d>1?perft(d-1):1;unmake()}return n}
 return{best,setup,perft,evaluate}})();

/* ================= checkers ================= */
const Check=(()=>{
 const b=new Int8Array(64),Z=Array.from({length:5},()=>Int32Array.from({length:128},rng)),ZC=Int32Array.from({length:65},rng),ZT=rng(),ZT2=rng();
 const TN=1<<18,tK=new Int32Array(TN),tM=new Int32Array(TN),tS=new Int16Array(TN),tD=new Int8Array(TN),tF=new Uint8Array(TN);
 let turn=0,chain=-1,o={},nodes=0,end=Infinity,hl=0,hh=0,quietN=0;const path=[];
 const put=(i,p)=>{b[i]=p;hl^=Z[p+2][i];hh^=Z[p+2][i+64]},lift=i=>{const p=b[i];b[i]=0;hl^=Z[p+2][i];hh^=Z[p+2][i+64];return p};
 const DD=[[-1,-1],[-1,1],[1,-1],[1,1]];
 /* move = from | to<<6 | (captured+1)<<12 */
 function from(i,jumps,moves){const p=b[i],me=p>0?0:1,sg=me?-1:1,king=p===2||p===-2,f=me?1:-1,r=i>>3,c=i&7;
  for(const[dy,dx]of DD){let y=r+dy,x=c+dx;
   if(king&&o.fly){while(y>=0&&y<8&&x>=0&&x<8&&!b[y*8+x]){if(moves)moves.push(i|(y*8+x)<<6);y+=dy;x+=dx}
    if(y>=0&&y<8&&x>=0&&x<8&&b[y*8+x]*sg<0){const q=y*8+x+1;y+=dy;x+=dx;while(y>=0&&y<8&&x>=0&&x<8&&!b[y*8+x]){jumps.push(i|(y*8+x)<<6|q<<12);y+=dy;x+=dx}}
   }else if(y>=0&&y<8&&x>=0&&x<8){const j=y*8+x;if(!b[j]){if(moves&&(king||dy===f))moves.push(i|j<<6)}
    else if(b[j]*sg<0&&(king||o.back||dy===f)){y+=dy;x+=dx;if(y>=0&&y<8&&x>=0&&x<8&&!b[y*8+x])jumps.push(i|(y*8+x)<<6|(j+1)<<12)}}}}
 function gen(){const j=[],m=[];if(chain>=0){from(chain,j,null);return j}const sg=turn?-1:1;
  for(let i=0;i<64;i++)if(b[i]*sg>0)from(i,j,m);return j.length?(o.force?j:j.concat(m)):m}
 function make(m){const f=m&63,t=m>>6&63,c=m>>12,u={m,turn,chain,hl,hh,quietN,p:b[f],cap:c?b[c-1]:0};let p=lift(f);if(c)lift(c-1);
  const man=p===1||p===-1,crown=man&&(t>>3)===(turn?7:0);if(crown)p*=2;put(t,p);quietN=c||man?0:quietN+1;chain=-1;
  if(c&&!crown){const j=[];from(t,j,null);if(j.length){chain=t;hl^=0;return u}}
  turn^=1;return u}
 function unmake(u){const m=u.m,c=m>>12;b[m>>6&63]=0;b[m&63]=u.p;if(c)b[c-1]=u.cap;turn=u.turn;chain=u.chain;hl=u.hl;hh=u.hh;quietN=u.quietN}
 function evaluate(){let v=0,nw=0,nb=0,kw=0,kb=0;const kv=o.fly?330:170;
  for(let i=0;i<64;i++){const p=b[i];if(!p)continue;const r=i>>3,c=i&7;
   if(p===1){nw++;v+=100+(7-r)*4+(r===7?9:0)+(c>1&&c<6?3:0);if(r<7&&((c>0&&b[i+7]>0)||(c<7&&b[i+9]>0)||c===0||c===7))v+=3}
   else if(p===-1){nb++;v-=100+r*4+(r===0?9:0)+(c>1&&c<6?3:0);if(r>0&&((c>0&&b[i-9]<0)||(c<7&&b[i-7]<0)||c===0||c===7))v-=3}
   else if(p===2){kw++;v+=kv+(r===7-c?14:0)+(r>1&&r<6&&c>1&&c<6?8:0)}else{kb++;v-=kv+(r===7-c?14:0)+(r>1&&r<6&&c>1&&c<6?8:0)}}
  const w=nw+kw,l=nb+kb;if(w!==l)v+=(w-l)*60/(Math.min(w,l)+1); /* being ahead counts more as pieces leave the board */
  return Math.round(turn?-v:v)}
 function search(d,al,be,ply,cont){if((++nodes&511)===0&&now()>end)throw STOP;
  if(quietN>=50)return 0;const ms=gen();if(!ms.length)return-29000+ply;
  const key=hl^(turn?ZT:0)^(chain>=0?ZC[chain]:0),chk=hh^(turn?ZT2:0)^chain;
  if(quietN>3&&chain<0){for(let i=path.length-1,n=0;i>=0&&n<quietN;i--,n++)if(path[i]===key)return 0}
  if((d<=0&&!(ms[0]>>12))||ply>60)return evaluate();
  const ix=(key&TN-1)>>>0;let tm=0;if(tF[ix]&&tK[ix]===chk){tm=tM[ix];if(tD[ix]>=d&&ply>1){let v=tS[ix];if(v>28000)v-=ply;else if(v<-28000)v+=ply;const f=tF[ix];if(f===1||(f===2&&v>=be)||(f===3&&v<=al))return v}}
  if(tm){const i=ms.indexOf(tm);if(i>0){ms.splice(i,1);ms.unshift(tm)}}
  if(ms.length===1&&d>0&&d<30)d++; /* forced reply: look one further */
  const a0=al;let best=-30000,bm=0;path.push(key);
  for(let i=0;i<ms.length;i++){const m=ms[i],me=turn,u=make(m);let v;
   if(turn===me)v=search(d,al,be,ply+1);
   else if(!i)v=-search(d-1,-be,-al,ply+1);else{const r=d>3&&i>4&&!(m>>12)?1:0;v=-search(d-1-r,-al-1,-al,ply+1);if(v>al&&(r||v<be))v=-search(d-1,-be,-al,ply+1)}
   unmake(u);if(v>best){best=v;bm=m;if(v>al)al=v;if(al>=be)break}}
  path.pop();let sv=best;if(sv>28000)sv+=ply;else if(sv<-28000)sv-=ply;tK[ix]=chk;tM[ix]=bm;tS[ix]=sv;tD[ix]=Math.max(-100,d);tF[ix]=best>=be?2:best>a0?1:3;return best}
 function setup(s,opt){o=opt;b.fill(0);hl=hh=0;for(let i=0;i<64;i++){const p=s.b[i];if(p)put(i,p==='w'?1:p==='W'?2:p==='b'?-1:-2)}turn=s.turn;chain=s.chain;quietN=s.quiet||0;path.length=0;nodes=0}
 const LV={1:{d:1,noise:70},2:{d:3,noise:12},3:{d:7,ms:900},4:{d:60,ms:1700}};
 function best(s,level,opt,ex){const L=Object.assign({},LV[level],ex);setup(s,opt);let root=gen();const out=m=>({f:m&63,t:m>>6&63});if(!root.length)return null;if(root.length===1)return out(root[0]);
  root.sort(()=>Math.random()-.5);tF.fill(0);const go=(m,d,al,be)=>{const me=turn,u=make(m);const v=turn===me?search(d,al,be,1):-search(d-1,-be,-al,1);unmake(u);return v};
  if(L.noise){end=Infinity;let bv=-1e9,bm=root[0];for(const m of root){let v=go(m,L.d,-30000,30000);if(v<28000)v+=gauss()*L.noise;if(v>bv){bv=v;bm=m}}return out(bm)}
  const t0=now();end=t0+L.ms;let bm=root[0],info=0;
  for(let d=1;d<=L.d;d++){let al=-30000;try{for(let i=0;i<root.length;i++){const m=root[i];let v=i?go(m,d,al,al+1):go(m,d,-30000,30000);if(i&&v>al)v=go(m,d,al,30000);if(v>al){al=v;bm=m;root.splice(i,1);root.unshift(m)}}}
   catch(e){if(e!==STOP)throw e;break}
   info=d;if(Math.abs(al)>28000||now()-t0>L.ms*.55)break}
  best.info={depth:info,nodes,ms:now()-t0};return out(bm)}
 return{best,setup,gen,make}})();

/* ================= backgammon: a small neural network that taught itself by playing millions of games ================= */
const Back=(()=>{
 const NI=198,NH=64;let W1,B1,W2,B2;
 function init(){if(W1)return;const raw=typeof atob==='function'?atob(root.BGNET.d):Buffer.from(root.BGNET.d,'base64').toString('latin1'),n=raw.length>>1,a=new Float32Array(n);
  for(let i=0;i<n;i++){let v=raw.charCodeAt(i*2)|raw.charCodeAt(i*2+1)<<8;if(v>32767)v-=65536;a[i]=v*root.BGNET.k}
  let p=0;const cut=k=>a.subarray(p,p+=k);W1=cut(NI*NH);B1=cut(NH);W2=cut(NH*3);B2=cut(3)}
 const h=new Float32Array(NH),o=[0,0,0];
 /* x = the side that just moved, y = the side about to roll. [0]=off, 1..24, [25]=bar */
 function add(k,v){const s=k*NH;for(let j=0;j<NH;j++)h[j]+=v*W1[s+j]}
 function value(x,y){if(x[0]===15)return y[0]?1:y[19]+y[20]+y[21]+y[22]+y[23]+y[24]+y[25]?3:2;h.set(B1);
  for(let s=0;s<2;s++){const a=s?y:x,b=s*99;let pip=0;for(let d=1;d<=24;d++){const c=a[d];if(!c)continue;pip+=d*c;const k=b+(d-1)*4;if(c===1)add(k,1);else{add(k+1,1);if(c>2)add(k+2,1);if(c>3)add(k+3,(c-3)*.5)}}
   if(a[25]){add(b+96,a[25]*.5);pip+=25*a[25]}if(a[0])add(b+97,a[0]/15);add(b+98,pip/167)}
  o[0]=B2[0];o[1]=B2[1];o[2]=B2[2];for(let j=0;j<NH;j++){const q=h[j]/(1+Math.abs(h[j]));o[0]+=q*W2[j*3];o[1]+=q*W2[j*3+1];o[2]+=q*W2[j*3+2]}
  const g=z=>1/(1+Math.exp(-z));
  let win=g(o[0]),wg=g(o[1]),lg=g(o[2]);if(y[0])wg=0;if(x[0])lg=0;return 2*win-1+Math.min(wg,win)-Math.min(lg,1-win)}
 const ROLLS=[];for(let a=1;a<=6;a++)for(let b=a;b<=6;b++)ROLLS.push([a,b,a===b?1:2]);
 /* every distinct position after the roll, using as many dice as the rules demand */
 function turns(me,op,dice0){const same=dice0.every(d=>d===dice0[0]),seen=new Map(),memo=new Set();let most=0,big=0;
  const walk=(x,y,dice,used,top)=>{const id=x.join()+'|'+y.join();if(same){const k=id+used;if(memo.has(k))return;memo.add(k)}let moved=false,high=0;
   if(dice.length){for(let d=24;d>0;d--)if(x[d]){high=d;break}
    for(let k=0;k<dice.length;k++){const die=dice[k];if(k&&dice[k-1]===die)continue;
     for(let d=x[25]?25:high;d>0;d--){if(!x[d])continue;const t=d-die;
      if(t>0?y[25-t]>=2:!(high<=6&&!x[25]&&(t===0||d===high))){if(d===25)break;continue}
      const n=x.slice(),q=y.slice(),to=Math.max(t,0);n[d]--;n[to]++;
      if(to&&q[25-to]===1){q[25-to]=0;q[25]++}
      moved=true;const rest=dice.slice();rest.splice(k,1);walk(n,q,rest,used+1,Math.max(top,die));
      if(d===25)break}}}
   if(moved)return;if(used<most||(used===1&&most===1&&top<big))return;
   if(used>most||(used===1&&top>big)){seen.clear();most=used;big=top}
   seen.set(id,[x,y])};
  walk(me,op,dice0,0,0);return[...seen.values()]}
 function best(job,level,opt){init();const{me,op,dice}=job;let list=turns(me,op,dice).map(p=>({p,v:value(p[0],p[1])}));
  const noise=level===1?.42:level===2?.11:0;if(noise)for(const c of list)c.v+=gauss()*noise;
  list.sort((m,n)=>n.v-m.v);
  if(level>=4&&list.length>1){const t0=now(),ms=opt&&opt.ms||1300;let bv=-9,bp=list[0].p;const cand=list.filter((c,i)=>i<9&&c.v>list[0].v-.2);
   for(const c of cand){const[x,y]=c.p;if(x[0]===15)return key(c.p);let sum=0; /* all 21 rolls the opponent can answer with */
    for(const[d1,d2,w]of ROLLS){let top=-9;for(const[oy,ox]of turns(y,x,d1===d2?[d1,d1,d1,d1]:[d1,d2])){const v=value(oy,ox);if(v>top)top=v}sum-=w*top}
    if(sum/36>bv){bv=sum/36;bp=c.p}if(now()-t0>ms)break}
   return key(bp)}
  return key(list[0].p)}
 const key=p=>p[0].join()+'|'+p[1].join();
 return{best,turns,value,init}})();

const think=j=>j.game==='ch'?Chess.best(j.s,j.level,j.opt):j.game==='ck'?Check.best(j.s,j.level,j.o,j.opt):Back.best(j.s,j.level,j.opt);
root.AI={think,Chess,Check,Back};
if(typeof WorkerGlobalScope!=='undefined'&&root instanceof WorkerGlobalScope){importScripts('bgnet.js');
 root.onmessage=e=>{let r=null;try{r=think(e.data)}catch(x){root.postMessage({id:e.data.id,err:String(x)});return}root.postMessage({id:e.data.id,r})}}
})(typeof self!=='undefined'?self:globalThis);
