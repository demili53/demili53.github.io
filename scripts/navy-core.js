'use strict';
// 학익진 디펜스 — pure rules. No DOM. Node: require('./navy-core.js'); browser: window.NavyCore.
// Board: 14 columns x 16 rows. Rows 0-7 are the enemy sea, rows 8-15 the allied formation.
// Enemy fleets enter at the top, sail around islands and allied ships, and hurt the base when they leave the bottom edge.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.NavyCore=api;})(typeof self!=='undefined'?self:this,function(){

const COLS=14,ROWS=16,MID=8,MAX_SHIPS=12,MAX_PART=5,WAVES=20,BASE_HP=20;
const PARTS=['deck','cannon','archer','oar'];
const PART_INFO={
 deck:{name:'갑판',icon:'🛡️',desc:'체력·방어력'},
 cannon:{name:'포탑',icon:'💥',desc:'범위 포격'},
 archer:{name:'궁수',icon:'🏹',desc:'공격력·사거리'},
 oar:{name:'노',icon:'🚣',desc:'공격 속도'}
};
const PART_COST=[0,40,70,110,160]; // cost to go from level L to L+1 = PART_COST[L]
// Ship size grows with the sum of the four part levels (4..20).
const SIZE_AT=[[16,4],[11,3],[7,2],[0,1]];
const SHIP_CLASS=['','협선','중선','판옥선','귀선'];
const SIZE_MULT=[0,1,1.35,1.75,2.3];
const DIFFS=[
 {name:'쉬움',enemyIslands:[5,7],allyIslands:0,hp:.72,gold:1.2,startGold:280},
 {name:'보통',enemyIslands:[7,9],allyIslands:3,hp:1,gold:1,startGold:260},
 {name:'어려움',enemyIslands:[9,11],allyIslands:5,hp:1.25,gold:.9,startGold:240}
];
const ETYPES={
 scout:{name:'소조선',hp:22,speed:.9,dmg:3,range:1.3,cd:1.2,gold:6,leak:1,armor:0,score:10},
 raider:{name:'관선',hp:48,speed:.72,dmg:5,range:1.5,cd:1.3,gold:9,leak:1,armor:0,score:20},
 heavy:{name:'안택선',hp:130,speed:.5,dmg:10,range:1.9,cd:1.6,gold:18,leak:2,armor:.2,score:50},
 boss:{name:'대장선',hp:900,speed:.38,dmg:22,range:2.4,cd:1.8,gold:120,leak:6,armor:.25,score:400,boss:true}
};
// Generals: one per ship. star raises that ship's damage by 7% per star; skill is special.
const GENERALS={
 yisunsin:{name:'이순신',star:5,unique:true,skill:'crane',skillName:'학익진',desc:'모든 배 공격력 +20%. 8초마다 사거리 안 모든 적에게 화살 일제 사격.'},
 yieokgi:{name:'이억기',star:4,unique:true,skill:'volley',skillName:'화살 세례',desc:'6초마다 사거리 안 적 5척에게 화살을 퍼붓습니다.'},
 jeongun:{name:'정운',star:4,unique:true,skill:'vanguard',skillName:'선봉',desc:'이 배의 공격 속도 +35%.'},
 eoyeongdam:{name:'어영담',star:3,unique:true,skill:'tide',skillName:'물길 막기',desc:'9초마다 사거리 안 적을 3초 동안 50% 느리게.'},
 nadaeyong:{name:'나대용',star:3,unique:true,skill:'repair',skillName:'배 목수',desc:'7초마다 이 배와 1칸 안 이웃 배의 체력을 15% 수리.'},
 gwonjun:{name:'권준',star:3,unique:true,skill:'fire',skillName:'화공',desc:'10초마다 가장 센 적 주변에 4초 동안 타는 불을 놓습니다.'},
 songhuirip:{name:'송희립',star:2,unique:true,skill:'iron',skillName:'철벽',desc:'이 배가 받는 피해 −25%.'},
 archerCap:{name:'궁수 군관',star:2,skill:'eagle',skillName:'매의 눈',desc:'이 배의 사거리 +0.8칸.'},
 drummer:{name:'격군장',star:1,skill:'drum',skillName:'북소리',desc:'이 배의 공격 속도 +15%.'},
 quarter:{name:'군량 군관',star:1,skill:'loot',skillName:'전리품',desc:'이 배가 격침한 적의 냥 +40%.'}
};
const STAR_WEIGHT=[0,40,30,18,9,3];
const GENERAL_COST=100;

function rng(seed){let a=seed>>>0||1;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const sizeFor=total=>{for(const [n,s] of SIZE_AT)if(total>=n)return s;return 1;};
const partTotal=p=>p.deck+p.cannon+p.archer+p.oar;
const cellsOf=(c,r,size)=>Array.from({length:size},(_,i)=>[c,r+i]);
function segDist(x,y,ship){const sx=ship.c+.5,y0=ship.r+.5,y1=ship.r+ship.size-.5,cy=Math.max(y0,Math.min(y1,y));return Math.hypot(x-sx,y-cy);}

function waveDef(w){
 // Returns the spawn list of wave w (1-based).
 const list=[],boss=w%5===0,n=boss?4+Math.floor(w*.8):6+Math.floor(w*1.6);
 for(let i=0;i<n;i++){let t='scout';const k=(i*7+w*3)%10;if(w>=2&&k<4)t='raider';if(w>=4&&k<1+Math.floor(w/5))t='heavy';list.push(t);}
 if(boss)list.splice(Math.floor(list.length/2),0,'boss');
 return list;
}

class NavyGame{
 constructor(o={}){
  this.seed=o.seed??(Math.random()*1e9|0);this.rand=rng(this.seed);this.diffIndex=Math.max(0,Math.min(2,o.diff??1));this.D=DIFFS[this.diffIndex];
  this.phase='build';this.wave=0;this.baseHp=BASE_HP;this.gold=this.D.startGold;this.score=0;this.kills=0;this.leaks=0;this.time=0;
  this.ships=[];this.enemies=[];this.shots=[];this.fx=[];this.zones=[];this.events=[];this.queue=[];this.spawnT=0;this.nextId=1;
  this.generals=[];this.draws=0;this.speed=1;
  this.makeIslands();
  this.generals.push({uid:this.nextId++,id:'drummer',ship:null}); // free starting officer
 }
 rnd(a,b){return a+this.rand()*(b-a);}
 ri(a,b){return Math.floor(this.rnd(a,b+1));}
 emit(e){this.events.push(e);}
 drainEvents(){const e=this.events;this.events=[];return e;}

 // ---------- map ----------
 makeIslands(){
  for(let tries=0;tries<60;tries++){
   const isl=Array.from({length:ROWS},()=>Array(COLS).fill(false));
   const grow=(count,r0,r1)=>{let placed=0,guard=0;while(placed<count&&guard++<400){const c=this.ri(0,COLS-1),r=this.ri(r0,r1);if(isl[r][c])continue;
     const size=this.ri(1,3);let cc=c,rr=r;for(let k=0;k<size&&placed<count;k++){if(rr>=r0&&rr<=r1&&cc>=0&&cc<COLS&&!isl[rr][cc]){isl[rr][cc]=true;placed++;}if(this.rand()<.5)cc+=this.rand()<.5?-1:1;else rr+=this.rand()<.5?-1:1;}}};
   grow(this.ri(this.D.enemyIslands[0],this.D.enemyIslands[1]),1,MID-2);
   if(this.D.allyIslands)grow(this.D.allyIslands,MID+1,ROWS-2);
   this.island=isl;
   const d=this.flow();
   const open=[];for(let c=0;c<COLS;c++)if(d[0][c]<Infinity)open.push(c);
   if(open.length>=8){this.dist=d;return;}
  }
  this.island=Array.from({length:ROWS},()=>Array(COLS).fill(false));this.dist=this.flow();
 }
 islandCount(side){let n=0;for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(this.island[r][c]&&(side==='ally'?r>=MID:side==='enemy'?r<MID:true))n++;return n;}
 occupied(ignoreId){const o=Array.from({length:ROWS},()=>Array(COLS).fill(0));for(const s of this.ships){if(s.id===ignoreId)continue;for(const [c,r] of cellsOf(s.c,s.r,s.size))o[r][c]=s.id;}return o;}
 blocked(ignoreId,extra){const o=this.occupied(ignoreId);return(c,r)=>this.island[r][c]||o[r][c]>0||(extra&&extra.has(r*COLS+c));}
 // BFS distance to the bottom edge for every cell (Infinity when walled off).
 flow(isBlocked){
  const b=isBlocked||this.blocked(),d=Array.from({length:ROWS},()=>Array(COLS).fill(Infinity)),q=[];
  for(let c=0;c<COLS;c++)if(!b(c,ROWS-1)){d[ROWS-1][c]=0;q.push([c,ROWS-1]);}
  for(let i=0;i<q.length;i++){const [c,r]=q[i];for(const [dc,dr] of [[0,-1],[-1,0],[1,0],[0,1]]){const nc=c+dc,nr=r+dr;if(nc<0||nc>=COLS||nr<0||nr>=ROWS||b(nc,nr)||d[nr][nc]<=d[r][c]+1)continue;d[nr][nc]=d[r][c]+1;q.push([nc,nr]);}}
  return d;
 }
 shipAt(c,r){return this.ships.find(s=>s.c===c&&r>=s.r&&r<s.r+s.size)||null;}
 // Can a ship of this size have its bow at (c,r)? ignoreId lets a ship test a move or growth over its own cells.
 canPlace(c,r,size=1,ignoreId=0){
  const cells=cellsOf(c,r,size);
  for(const [cc,rr] of cells){
   if(cc<0||cc>=COLS||rr<MID||rr>=ROWS)return{ok:false,reason:'area'};
   if(this.island[rr][cc])return{ok:false,reason:'island'};
  }
  const o=this.occupied(ignoreId);if(cells.some(([cc,rr])=>o[rr][cc]))return{ok:false,reason:'ship'};
  const set=new Set(cells.map(([cc,rr])=>rr*COLS+cc));
  for(const e of this.enemies){for(const [ec,er] of [[Math.floor(e.x),Math.floor(e.y)],[e.tc,e.tr]])if(set.has(er*COLS+ec))return{ok:false,reason:'enemy'};}
  const d=this.flow(this.blocked(ignoreId,set));
  if(!d[0].some(v=>v<Infinity))return{ok:false,reason:'block'};
  for(const e of this.enemies){const ec=Math.max(0,Math.min(COLS-1,Math.floor(e.x))),er=Math.floor(e.y);if(er>=0&&er<ROWS&&d[er][ec]===Infinity&&!set.has(er*COLS+ec))return{ok:false,reason:'block'};}
  return{ok:true};
 }
 refreshFlow(){this.dist=this.flow();}
 // Route an enemy entering at column c would take (cell centers), for the build-phase preview.
 previewPath(c){
  if(!(this.dist[0][c]<Infinity))return[];
  const pts=[[c+.5,0]];let cc=c,r=0,guard=0;pts.push([cc+.5,.5]);
  while(r<ROWS-1&&guard++<400){let best=null,bv=this.dist[r][cc];for(const [dc,dr] of [[0,1],[-1,0],[1,0],[0,-1]]){const nc=cc+dc,nr=r+dr;if(nc<0||nc>=COLS||nr<0||nr>=ROWS)continue;if(this.dist[nr][nc]<bv){bv=this.dist[nr][nc];best=[nc,nr];}}if(!best)break;[cc,r]=best;pts.push([cc+.5,r+.5]);}
  pts.push([cc+.5,ROWS]);return pts;
 }
 spawnColumns(){const out=[];for(let c=0;c<COLS;c++)if(this.dist[0][c]<Infinity)out.push(c);return out;}

 // ---------- ships ----------
 shipCost(){return 50+15*this.ships.length;}
 partCost(ship,part){const L=ship.parts[part];return L>=MAX_PART?null:PART_COST[L];}
 buildShip(c,r){
  if(this.phase!=='build')return{ok:false,reason:'phase'};
  if(this.ships.length>=MAX_SHIPS)return{ok:false,reason:'max'};
  const cost=this.shipCost();if(this.gold<cost)return{ok:false,reason:'gold'};
  const p=this.canPlace(c,r,1);if(!p.ok)return p;
  const ship={id:this.nextId++,c,r,size:1,parts:{deck:1,cannon:1,archer:1,oar:1},hp:0,down:false,gen:null,cdA:0,cdC:.5,cdS:3,spent:cost,kills:0,flash:0,slowT:0};
  ship.hp=this.shipStats(ship).maxHp;this.gold-=cost;this.ships.push(ship);this.refreshFlow();this.emit({type:'build',id:ship.id});
  return{ok:true,ship};
 }
 moveShip(id,c,r){
  if(this.phase!=='build')return{ok:false,reason:'phase'};
  const s=this.ships.find(x=>x.id===id);if(!s)return{ok:false,reason:'none'};
  const p=this.canPlace(c,r,s.size,id);if(!p.ok)return p;s.c=c;s.r=r;this.refreshFlow();return{ok:true};
 }
 sellShip(id){
  if(this.phase!=='build')return{ok:false,reason:'phase'};
  const i=this.ships.findIndex(x=>x.id===id);if(i<0)return{ok:false,reason:'none'};
  const s=this.ships[i],refund=Math.floor(s.spent*.5);this.gold+=refund;this.ships.splice(i,1);
  for(const g of this.generals)if(g.ship===id)g.ship=null;this.refreshFlow();return{ok:true,refund};
 }
 upgrade(id,part){
  if(this.phase==='won'||this.phase==='lost')return{ok:false,reason:'phase'};
  const s=this.ships.find(x=>x.id===id);if(!s||!PARTS.includes(part))return{ok:false,reason:'none'};
  const cost=this.partCost(s,part);if(cost===null)return{ok:false,reason:'max'};
  if(this.gold<cost)return{ok:false,reason:'gold'};
  const before=this.shipStats(s);
  const newSize=sizeFor(partTotal(s.parts)+1);
  if(newSize>s.size){
   // Grow toward the stern first, then slide the bow up if the stern is blocked.
   let at=null;for(let k=0;k<newSize;k++){const r=s.r-k;if(this.canPlace(s.c,r,newSize,s.id).ok){at=r;break;}}
   if(at===null)return{ok:false,reason:'space'};
   s.r=at;s.size=newSize;this.refreshFlow();this.emit({type:'grow',id:s.id,size:newSize,name:SHIP_CLASS[newSize]});
  }
  s.parts[part]++;this.gold-=cost;s.spent+=cost;
  const after=this.shipStats(s);if(!s.down)s.hp=Math.min(after.maxHp,s.hp+(after.maxHp-before.maxHp));
  return{ok:true,size:s.size};
 }
 general(ship){const g=this.generals.find(x=>x.ship===ship.id);return g?{...GENERALS[g.id],uid:g.uid,id:g.id}:null;}
 hasCrane(){return this.generals.some(g=>g.ship&&GENERALS[g.id].skill==='crane'&&this.ships.some(s=>s.id===g.ship));}
 shipStats(ship){
  const p=ship.parts,size=ship.size,sm=SIZE_MULT[size],gen=this.general(ship);
  const gm=(gen?1+.07*gen.star:1)*(this.hasCrane()?1.2:1);
  let rate=1.25*(1+.18*(p.oar-1));if(gen&&gen.skill==='vanguard')rate*=1.35;if(gen&&gen.skill==='drum')rate*=1.15;
  const range=2.6+.4*(p.archer-1)+.3*(size-1)+(gen&&gen.skill==='eagle'?.8:0);
  return{
   size,cls:SHIP_CLASS[size],
   maxHp:Math.round((70+45*(p.deck-1))*(1+.25*(size-1))),
   def:Math.min(.6,.12*(p.deck-1)+(gen&&gen.skill==='iron'?.25:0)),
   range,arrowDmg:(10+6*(p.archer-1))*sm*gm,arrowCd:1/rate,
   cannonDmg:(12+10*(p.cannon-1))*sm*gm,cannonCd:2.6/rate,splash:.55+.15*(p.cannon-1),cannonRange:range+.4,
   dps:((10+6*(p.archer-1))*sm*gm)*rate+((12+10*(p.cannon-1))*sm*gm)*rate/2.6
  };
 }

 // ---------- generals ----------
 drawGeneral(){
  if(this.phase==='won'||this.phase==='lost')return{ok:false,reason:'phase'};
  if(this.gold<GENERAL_COST)return{ok:false,reason:'gold'};
  if(this.generals.length>=MAX_SHIPS)return{ok:false,reason:'max'};
  const owned=new Set(this.generals.map(g=>g.id));
  const pool=Object.entries(GENERALS).filter(([id,g])=>!(g.unique&&owned.has(id)));
  const w=pool.map(([,g])=>STAR_WEIGHT[g.star]/pool.filter(([,h])=>h.star===g.star).length);
  let x=this.rand()*w.reduce((a,b)=>a+b,0),pick=pool[0][0];for(let i=0;i<pool.length;i++){x-=w[i];if(x<=0){pick=pool[i][0];break;}}
  this.gold-=GENERAL_COST;this.draws++;const g={uid:this.nextId++,id:pick,ship:null};this.generals.push(g);this.emit({type:'general',id:pick,star:GENERALS[pick].star});
  return{ok:true,general:g};
 }
 assignGeneral(shipId,uid){
  const s=this.ships.find(x=>x.id===shipId);if(!s)return{ok:false,reason:'none'};
  const before=this.shipStats(s);
  for(const g of this.generals)if(g.ship===shipId)g.ship=null;
  if(uid){const g=this.generals.find(x=>x.uid===uid);if(!g)return{ok:false,reason:'none'};g.ship=shipId;}
  const after=this.shipStats(s);if(!s.down)s.hp=Math.max(1,Math.min(after.maxHp,s.hp+(after.maxHp-before.maxHp)));
  return{ok:true};
 }

 // ---------- waves ----------
 startWave(){
  if(this.phase!=='build')return false;
  this.wave++;this.phase='battle';this.queue=waveDef(this.wave);this.spawnT=.4;this.waveKills=0;
  this.emit({type:'waveStart',wave:this.wave,boss:this.queue.includes('boss')});return true;
 }
 spawn(type){
  const T=ETYPES[type],open=[];for(let c=0;c<COLS;c++)if(this.dist[0][c]<Infinity)open.push(c);
  const c=open[Math.floor(this.rand()*open.length)]??0;
  const hp=Math.round(T.hp*Math.pow(1.11,this.wave-1)*this.D.hp);
  this.enemies.push({id:this.nextId++,type,x:c+.5,y:-.6,tc:c,tr:0,hp,maxHp:hp,cd:T.cd*this.rand(),slow:0,burn:0,dir:Math.PI/2,bob:this.rand()*6});
 }
 step(dt){
  if(this.phase!=='battle')return;
  this.time+=dt;
  if(this.queue.length){this.spawnT-=dt;if(this.spawnT<=0){this.spawn(this.queue.shift());this.spawnT=Math.max(.45,1-.025*this.wave)*(this.queue[0]==='boss'?2:1);}}
  this.moveEnemies(dt);
  this.shipsAct(dt);
  this.enemiesAct(dt);
  this.updateShots(dt);
  for(const z of this.zones){z.t-=dt;if(z.kind==='fire')for(const e of this.enemies)if(Math.hypot(e.x-z.x,e.y-z.y)<z.r)this.hurt(e,z.dps*dt,z.ship,true);}
  this.zones=this.zones.filter(z=>z.t>0);
  for(const f of this.fx)f.t+=dt;this.fx=this.fx.filter(f=>f.t<f.dur);
  for(const s of this.ships){if(s.flash>0)s.flash-=dt;}
  this.enemies=this.enemies.filter(e=>!e.gone);
  if(this.baseHp<=0){this.phase='lost';this.emit({type:'lost',wave:this.wave});return;}
  if(!this.queue.length&&!this.enemies.length)this.endWave();
 }
 endWave(){
  const bonus=Math.round((25+6*this.wave)*this.D.gold);this.gold+=bonus;this.score+=this.wave*100;
  this.shots=[];this.zones=[];
  for(const s of this.ships){s.down=false;s.hp=this.shipStats(s).maxHp;s.cdS=3;}
  this.emit({type:'waveClear',wave:this.wave,bonus});
  if(this.wave>=WAVES){this.phase='won';this.score+=this.baseHp*200;this.emit({type:'won'});return;}
  this.phase='build';
 }
 moveEnemies(dt){
  for(const e of this.enemies){
   const T=ETYPES[e.type];let sp=T.speed*(e.slow>0?.5:1)*dt;if(e.slow>0)e.slow-=dt;e.bob+=dt;
   while(sp>0&&!e.gone){
    const tx=e.tc+.5,ty=e.tr+.5,dx=tx-e.x,dy=ty-e.y,d=Math.hypot(dx,dy);
    if(d>1e-6)e.dir=Math.atan2(dy,dx);
    if(d>sp){e.x+=dx/d*sp;e.y+=dy/d*sp;sp=0;break;}
    e.x=tx;e.y=ty;sp-=d;
    if(e.tr>=ROWS){e.gone=true;this.leak(e);break;}
    this.pickNext(e);
   }
  }
 }
 pickNext(e){
  const c=e.tc,r=e.tr;if(r===ROWS-1){e.tr=ROWS;return;}
  const here=this.dist[r][c];let best=null,bv=here;
  const order=e.id%2?[[0,1],[-1,0],[1,0],[0,-1]]:[[0,1],[1,0],[-1,0],[0,-1]];
  for(const [dc,dr] of order){const nc=c+dc,nr=r+dr;if(nc<0||nc>=COLS||nr<0||nr>=ROWS)continue;const v=this.dist[nr][nc];if(v<bv){bv=v;best=[nc,nr];}}
  if(!best){// cut off (should not happen): drift straight down through anything
   best=[c,r+1];}
  e.tc=best[0];e.tr=best[1];
 }
 leak(e){const T=ETYPES[e.type];this.baseHp=Math.max(0,this.baseHp-T.leak);this.leaks++;this.emit({type:'leak',enemy:e.type,dmg:T.leak,hp:this.baseHp});}
 targetFor(ship,range){let best=null,bv=Infinity;for(const e of this.enemies){if(e.y<0||e.hp<=0)continue;if(segDist(e.x,e.y,ship)>range)continue;const v=(this.dist[Math.min(ROWS-1,Math.floor(e.y))]?.[Math.floor(e.x)]??99)-e.y*.01;if(v<bv){bv=v;best=e;}}return best;}
 inRange(ship,range){return this.enemies.filter(e=>e.y>=0&&e.hp>0&&segDist(e.x,e.y,ship)<=range);}
 shipsAct(dt){
  for(const s of this.ships){
   if(s.down)continue;const st=this.shipStats(s),gen=this.general(s),sx=s.c+.5,sy=s.r+s.size/2;
   s.cdA-=dt;s.cdC-=dt;s.cdS-=dt;
   if(s.cdA<=0){const t=this.targetFor(s,st.range);if(t){s.cdA=st.arrowCd;this.shots.push({kind:'arrow',x:sx,y:sy-s.size*.3,target:t.id,dmg:st.arrowDmg,ship:s.id,speed:9});this.emit({type:'fire',kind:'arrow'});}else s.cdA=.1;}
   if(s.cdC<=0){const t=this.targetFor(s,st.cannonRange);if(t){s.cdC=st.cannonCd;this.shots.push({kind:'ball',x:sx,y:sy,target:t.id,dmg:st.cannonDmg,splash:st.splash,ship:s.id,speed:5.5,sx,sy});this.emit({type:'fire',kind:'ball'});}else s.cdC=.15;}
   if(gen&&s.cdS<=0)this.skill(s,st,gen);
  }
 }
 skill(s,st,gen){
  const sx=s.c+.5,sy=s.r+s.size/2;
  switch(gen.skill){
   case 'crane':{const list=this.inRange(s,st.range+.5);if(!list.length){s.cdS=.5;return;}s.cdS=8;for(const e of list)this.shots.push({kind:'arrow',x:sx,y:sy,target:e.id,dmg:st.arrowDmg*1.5,ship:s.id,speed:10,gold:true});this.fx.push({kind:'ring',x:sx,y:sy,r:st.range+.5,t:0,dur:.7,color:'#ffd66b'});break;}
   case 'volley':{const list=this.inRange(s,st.range).slice(0,5);if(!list.length){s.cdS=.5;return;}s.cdS=6;for(const e of list)for(let k=0;k<2;k++)this.shots.push({kind:'arrow',x:sx+(k-.5)*.3,y:sy,target:e.id,dmg:st.arrowDmg,ship:s.id,speed:9+k});break;}
   case 'tide':{const list=this.inRange(s,st.range);if(!list.length){s.cdS=.5;return;}s.cdS=9;for(const e of list)e.slow=3;this.fx.push({kind:'ring',x:sx,y:sy,r:st.range,t:0,dur:.9,color:'#7fd8ff'});break;}
   case 'repair':{s.cdS=7;for(const o of this.ships){if(o.down)continue;const near=o===s||Math.abs(o.c-s.c)<=1&&o.r<=s.r+s.size&&o.r+o.size>=s.r;if(!near)continue;const m=this.shipStats(o).maxHp;if(o.hp<m){o.hp=Math.min(m,o.hp+m*.15);this.fx.push({kind:'heal',x:o.c+.5,y:o.r+o.size/2,t:0,dur:.8});}}break;}
   case 'fire':{let t=null;for(const e of this.inRange(s,st.range+.5))if(!t||e.hp>t.hp)t=e;if(!t){s.cdS=.5;return;}s.cdS=10;this.zones.push({kind:'fire',x:t.x,y:t.y,r:1.1,t:4,dps:st.arrowDmg*1.6,ship:s.id});break;}
   default:s.cdS=99;
  }
  this.emit({type:'skill',skill:gen.skill,ship:s.id});
 }
 enemiesAct(dt){
  for(const e of this.enemies){
   if(e.y<0)continue;const T=ETYPES[e.type];e.cd-=dt;if(e.cd>0)continue;
   let best=null,bd=T.range;for(const s of this.ships){if(s.down)continue;const d=segDist(e.x,e.y,s);if(d<=bd){bd=d;best=s;}}
   if(!best){e.cd=.2;continue;}
   e.cd=T.cd;const dmg=T.dmg*Math.pow(1.06,this.wave-1)*this.D.hp;
   this.shots.push({kind:T.boss||e.type==='heavy'?'eball':'earrow',x:e.x,y:e.y,ship:best.id,dmg,speed:T.boss?6:8});
  }
 }
 updateShots(dt){
  const keep=[];
  for(const sh of this.shots){
   let tx,ty,tgt=null;
   if(sh.kind==='earrow'||sh.kind==='eball'){tgt=this.ships.find(s=>s.id===sh.ship);if(!tgt)continue;tx=tgt.c+.5;ty=tgt.r+tgt.size/2;}
   else{tgt=this.enemies.find(e=>e.id===sh.target&&!e.gone&&e.hp>0);if(!tgt){if(sh.kind==='ball'&&sh.lx!==undefined){tx=sh.lx;ty=sh.ly;}else continue;}else{tx=tgt.x;ty=tgt.y;sh.lx=tx;sh.ly=ty;}}
   const dx=tx-sh.x,dy=ty-sh.y,d=Math.hypot(dx,dy),mv=sh.speed*dt;
   sh.ang=Math.atan2(dy,dx);
   if(d>mv&&d>.15){sh.x+=dx/d*mv;sh.y+=dy/d*mv;keep.push(sh);continue;}
   // hit
   if(sh.kind==='arrow'){if(tgt)this.hurt(tgt,sh.dmg,sh.ship);}
   else if(sh.kind==='ball'){this.fx.push({kind:'boom',x:tx,y:ty,r:sh.splash,t:0,dur:.45});for(const e of this.enemies)if(!e.gone&&e.hp>0&&Math.hypot(e.x-tx,e.y-ty)<=sh.splash)this.hurt(e,sh.dmg*(e===tgt?1:.7),sh.ship);}
   else this.hurtShip(tgt,sh.dmg,sh.kind==='eball');
  }
  this.shots=keep;
 }
 hurt(e,dmg,shipId,dot){
  if(e.gone||e.hp<=0)return;const T=ETYPES[e.type];e.hp-=dmg*(1-T.armor);
  if(!dot)this.fx.push({kind:'hit',x:e.x+(this.rand()-.5)*.3,y:e.y+(this.rand()-.5)*.3,t:0,dur:.25});
  if(e.hp<=0){
   e.gone=true;this.kills++;this.waveKills++;const s=this.ships.find(x=>x.id===shipId),gen=s&&this.general(s);
   const gold=Math.round(T.gold*this.D.gold*(gen&&gen.skill==='loot'?1.4:1));this.gold+=gold;this.score+=T.score;if(s)s.kills++;
   this.fx.push({kind:'sink',x:e.x,y:e.y,t:0,dur:1.1,type:e.type});this.fx.push({kind:'gold',x:e.x,y:e.y,t:0,dur:.9,n:gold});
   this.emit({type:'kill',enemy:e.type,gold,boss:!!T.boss});
  }
 }
 hurtShip(s,dmg,big){
  if(s.down)return;const st=this.shipStats(s);s.hp-=dmg*(1-st.def);s.flash=.15;
  this.fx.push({kind:big?'boom':'hit',x:s.c+.5+(this.rand()-.5)*.4,y:s.r+s.size/2+(this.rand()-.5)*s.size*.6,r:.4,t:0,dur:.3});
  if(s.hp<=0){s.hp=0;s.down=true;this.emit({type:'shipDown',id:s.id,cls:st.cls});}
 }
 summary(){return{wave:this.wave,cleared:this.phase==='won'?WAVES:Math.max(0,this.wave-(this.phase==='lost'?1:0)),score:this.score,kills:this.kills,leaks:this.leaks,baseHp:this.baseHp,ships:this.ships.length,won:this.phase==='won',diff:this.D.name};}
}

return{COLS,ROWS,MID,MAX_SHIPS,MAX_PART,WAVES,BASE_HP,PARTS,PART_INFO,PART_COST,SHIP_CLASS,SIZE_MULT,DIFFS,ETYPES,GENERALS,GENERAL_COST,STAR_WEIGHT,NavyGame,waveDef,sizeFor,partTotal,segDist,rng};
});
