'use strict';
// 우리동네 디펜스 — pure rules (no DOM). Node: require('./town-core.js'); browser: window.TownCore.
(function(root){
const COLS=9,ROWS=13,MAX_WAVE=20,LIVES=20;
function rng(seed){let s=(seed>>>0)||1;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}

// Maps: one or two waypoint lists (cell coords). Enemies walk cell centre to cell centre; row -1 is the town entrance.
const MAPS=[
 {id:'market',name:'시장 골목',desc:'구불구불 긴 골목',routes:[[[1,-1],[1,2],[7,2],[7,5],[1,5],[1,8],[7,8],[7,11],[4,11],[4,12]]]},
 {id:'school',name:'학교 앞',desc:'지그재그 통학로',routes:[[[4,-1],[4,1],[1,1],[1,4],[7,4],[7,7],[2,7],[2,10],[6,10],[6,12]]]},
 {id:'apart',name:'아파트 단지',desc:'두 갈래로 갈라졌다 합쳐지는 단지 길',routes:[[[4,-1],[4,1],[1,1],[1,5],[4,5],[4,8],[1,8],[1,11],[6,11],[6,12]],[[4,-1],[4,1],[7,1],[7,5],[4,5],[4,8],[1,8],[1,11],[6,11],[6,12]]]},
];

// Shop owners. range in cells, cd in seconds.
const SHOPS={
 bunsik:{name:'분식집 이모',tool:'떡볶이 국물',cost:60,range:1.6,cd:1.4,dmg:15,splash:.95,slow:.65,slowT:1.0,color:'#ff6b4a',desc:'국물을 끼얹어 주변 괴물까지 데우고 잠깐 느리게 합니다.'},
 hardware:{name:'철물점 사장',tool:'못 총',cost:80,range:3.0,cd:1.25,dmg:36,color:'#8fa3b8',desc:'멀리 있는 괴물 하나에 못을 세게 박습니다.'},
 conv:{name:'편의점 알바',tool:'얼음컵',cost:50,range:2.0,cd:1.0,dmg:6,slow:.45,slowT:1.6,color:'#4fc3f7',desc:'얼음컵을 던져 괴물을 크게 느리게 합니다.'},
 taekwon:{name:'태권도 관장',tool:'돌려차기',cost:70,range:1.3,cd:.45,dmg:11,boss:2,color:'#f5f5f5',desc:'바로 옆 골목을 빠르게 연타합니다. 보스에게 피해 2배.'},
 laundry:{name:'세탁소 아저씨',tool:'스팀 다리미',cost:90,range:2.2,cd:1.5,dmg:22,chain:3,color:'#b39ddb',desc:'스팀이 맞은 괴물 주변으로 최대 3마리까지 번집니다.'},
 chicken:{name:'치킨집 사장',tool:'배달',cost:100,range:1.5,cd:0,dmg:0,income:[15,25,40],aura:[.15,.2,.25],color:'#ffb300',desc:'공격하지 않습니다. 웨이브가 끝날 때마다 동전을 벌고, 둘레 8칸 사장님의 공격 속도를 올립니다.'},
};
const SHOP_IDS=Object.keys(SHOPS);
const LV_DMG=[1,1.7,2.7],LV_RANGE=[0,.25,.5],LV_RATE=[1,1.1,1.2];
const upgradeCost=(id,lv)=>Math.round(SHOPS[id].cost*(lv===1?.9:1.5));// cost to go from lv → lv+1
const NEIGHBOR=.06;
// Level-3 specials: every `every`-th attack turns into the special (chicken: every `every` seconds of battle).
const SPECIALS={
 bunsik:{name:'불맛 국물',every:5,desc:'5번째 공격마다 범위 1.5배·피해 2배, 3초 동안 불이 붙습니다.'},
 hardware:{name:'관통 못',every:4,desc:'4번째 공격마다 못이 일직선으로 괴물을 꿰뚫습니다(피해 1.8배).'},
 conv:{name:'꽁꽁 얼음컵',every:5,desc:'5번째 공격마다 맞은 곳 주변 괴물을 1.2초 얼립니다.'},
 taekwon:{name:'회오리 차기',every:8,desc:'8번째 공격마다 사거리 안 모든 괴물을 2.5배로 찹니다.'},
 laundry:{name:'스팀 폭풍',every:4,desc:'4번째 공격마다 스팀이 약해지지 않고 3마리 더 번집니다.'},
 chicken:{name:'치킨 파티',every:10,desc:'전투 중 10초마다 둘레 8칸 가게가 바로 한 번 더 공격합니다.'},
};
// Town skills the player fires during a wave. cd in battle seconds, unlock = first wave they can be used in.
const SKILLS={
 megaphone:{name:'동네 방송',key:'Q',cd:40,unlock:2,stun:2.5,bossStun:1,desc:'확성기 소리에 모든 괴물이 2.5초 멈춥니다(보스 1초).'},
 hydrant:{name:'소화전',key:'W',cd:30,unlock:4,radius:1.8,pct:.3,bossPct:.06,slow:.5,slowT:3,desc:'맨 앞 괴물 둘레 1.8칸에 물벼락. 체력의 30% 피해(보스 6%)와 감속.'},
 delivery:{name:'야식 배달',key:'E',cd:50,unlock:7,time:6,rate:1.5,desc:'6초 동안 모든 가게 공격 속도 +50%, 얼어붙은 가게를 녹입니다.'},
};
const SKILL_IDS=Object.keys(SKILLS);

const ENEMIES={
 bag:{name:'비닐봉지 유령',hp:22,speed:1.9,coin:3,lives:1,size:.32},
 flyer:{name:'전단지 뭉치',hp:38,speed:1.3,coin:4,lives:1,size:.34,split:2},
 scrap:{name:'전단지 한 장',hp:11,speed:1.8,coin:1,lives:1,size:.22},
 bin:{name:'음식물 통',hp:95,speed:.75,coin:7,lives:1,size:.38},
 umbrella:{name:'고장 난 우산',hp:58,speed:1.1,coin:6,lives:1,size:.36,armor:.4},
 tire:{name:'폐타이어',hp:50,speed:2.4,coin:6,lives:1,size:.33,slowResist:.5},
 wardrobe:{name:'버려진 장롱',hp:1200,speed:.5,coin:80,lives:5,size:.62,boss:true,armor:.15},
 fridge:{name:'폐냉장고 대왕',hp:3600,speed:.45,coin:200,lives:5,size:.7,boss:true,armor:.2,freeze:{every:5,radius:1.8,time:1.6}},
};
const DIFFS=[{name:'쉬움',hp:.75,coin:230},{name:'보통',hp:1,coin:200},{name:"어려움",hp:1.35,coin:170}];

const EVENTS={
 flea:{name:'벼룩시장',desc:'즉시 동전 +150'},
 patrol:{name:'야간 순찰',desc:'모든 사장님 사거리 +15%'},
 kimjang:{name:'김장 품앗이',desc:'모든 공격 속도 +12%'},
 lamp:{name:'골목 가로등',desc:'모든 피해 +15%'},
 banchan:{name:'반찬 나눔',desc:'승급 비용 −25%'},
 feast:{name:'마을 잔치',desc:'동네 인심 +5'},
 guard:{name:'경비 아저씨 순찰',desc:'마을회관 앞 3칸에서 괴물 30% 감속'},
};
const EVENT_IDS=Object.keys(EVENTS);
const MEETING_WAVES=[5,10,15];

function hpScale(w){return Math.pow(1.17,w-1)*(w>12?Math.pow(1.1,w-12):1);}
// Spawn list for wave w: [{type,gap}] in order.
function waveDef(w){
 const out=[],add=(type,n,gap)=>{for(let i=0;i<n;i++)out.push({type,gap});};
 if(w===10){add('bag',6,.5);add('umbrella',4,.9);add('wardrobe',1,2);add('flyer',5,.7);return out;}
 if(w===20){add('tire',6,.5);add('bin',5,1);add('wardrobe',1,2);add('umbrella',6,.8);add('fridge',1,3);return out;}
 const pool=['bag'];if(w>=2)pool.push('flyer');if(w>=3)pool.push('bin');if(w>=4)pool.push('umbrella');if(w>=6)pool.push('tire');
 const n=Math.round(7+w*1.3);
 for(let i=0;i<n;i++){const t=pool[(i*7+w*3)%pool.length];out.push({type:t,gap:t==='bin'?1.0:t==='tire'?.45:.7});}
 if(w===15){add('wardrobe',2,3);}
 return out;
}

function buildRoute(points){
 const pts=points.map(([c,r])=>[c+.5,r+.5]),cells=[];const len=[0];
 for(let i=1;i<pts.length;i++){len.push(len[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
  let [c,r]=points[i-1];const [c2,r2]=points[i];const dc=Math.sign(c2-c),dr=Math.sign(r2-r);
  while(c!==c2||r!==r2){if(r>=0)cells.push([c,r]);c+=dc;r+=dr;}}
 const last=points[points.length-1];cells.push([last[0],last[1]]);
 return{pts,len,total:len[len.length-1],cells};
}
function routePos(rt,d){
 if(d<=0)return{x:rt.pts[0][0],y:rt.pts[0][1],dx:0,dy:1};
 for(let i=1;i<rt.pts.length;i++){if(d<=rt.len[i]){const a=rt.pts[i-1],b=rt.pts[i],seg=rt.len[i]-rt.len[i-1],t=(d-rt.len[i-1])/seg;return{x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,dx:Math.sign(b[0]-a[0]),dy:Math.sign(b[1]-a[1])};}}
 const p=rt.pts[rt.pts.length-1];return{x:p[0],y:p[1],dx:0,dy:1};
}

class TownGame{
 constructor(o={}){
  this.seed=o.seed??Math.floor(Math.random()*1e9);this.rand=rng(this.seed);this.diff=o.diff??1;
  this.map=MAPS[o.map!=null?o.map:Math.floor(this.rand()*MAPS.length)];
  this.routes=this.map.routes.map(buildRoute);
  this.road=[...Array(ROWS)].map(()=>Array(COLS).fill(false));for(const rt of this.routes)for(const [c,r] of rt.cells)if(r>=0&&r<ROWS)this.road[r][c]=true;
  const end=this.routes[0].cells[this.routes[0].cells.length-1];this.hall={c:end[0],r:end[1]};
  this.coins=DIFFS[this.diff].coin;this.lives=LIVES;this.wave=0;this.phase='build';this.score=0;this.kills=0;this.time=0;
  this.shops=[];this.enemies=[];this.queue=[];this.spawnT=0;this.nextId=1;this.events=[];this.mods={range:1,dmg:1,rate:1,upgrade:1,guard:false};this.taken=[];this.offer=null;this.leaked=0;this.routeTurn=0;
  this.skillCd={};for(const id of SKILL_IDS)this.skillCd[id]=0;this.hasteT=0;
 }
 emit(e){this.events.push(e);}
 drainEvents(){const e=this.events;this.events=[];return e;}
 isRoad(c,r){return r>=0&&r<ROWS&&c>=0&&c<COLS&&this.road[r][c];}
 shopAt(c,r){return this.shops.find(s=>s.c===c&&s.r===r)||null;}
 canBuild(c,r,id){
  if(c<0||r<0||c>=COLS||r>=ROWS)return{ok:false,reason:'out'};
  if(this.phase==='won'||this.phase==='lost')return{ok:false,reason:'over'};
  if(this.road[r][c])return{ok:false,reason:'road'};
  if(this.shopAt(c,r))return{ok:false,reason:'taken'};
  if(id&&this.coins<SHOPS[id].cost)return{ok:false,reason:'coins'};
  return{ok:true};
 }
 build(c,r,id){
  if(!SHOPS[id])return{ok:false,reason:'none'};
  const v=this.canBuild(c,r,id);if(!v.ok)return v;
  this.coins-=SHOPS[id].cost;const s={id:this.nextId++,type:id,c,r,lv:1,spent:SHOPS[id].cost,cd:.2,frozen:0,kills:0,angle:0,anim:0,charge:0};
  this.shops.push(s);this.emit({type:'build',shop:s});return{ok:true,shop:s};
 }
 upgradePrice(s){return s.lv>=3?0:Math.round(upgradeCost(s.type,s.lv)*this.mods.upgrade);}
 upgrade(shopId){
  const s=this.shops.find(x=>x.id===shopId);if(!s)return{ok:false,reason:'none'};
  if(s.lv>=3)return{ok:false,reason:'max'};const p=this.upgradePrice(s);if(this.coins<p)return{ok:false,reason:'coins'};
  this.coins-=p;s.spent+=p;s.lv++;this.emit({type:'upgrade',shop:s});return{ok:true,shop:s};
 }
 sellValue(s){return Math.floor(s.spent*.7);}
 sell(shopId){
  const i=this.shops.findIndex(x=>x.id===shopId);if(i<0)return{ok:false,reason:'none'};
  const s=this.shops[i];const v=this.sellValue(s);this.coins+=v;this.shops.splice(i,1);this.emit({type:'sell',shop:s,value:v});return{ok:true,value:v};
 }
 neighbors(s){let n=0;for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]]){const o=this.shopAt(s.c+dc,s.r+dr);if(o&&o.type!==s.type)n++;}return n;}
 auraFor(s){let best=0;for(const o of this.shops){if(o===s||o.type!=='chicken')continue;if(Math.max(Math.abs(o.c-s.c),Math.abs(o.r-s.r))<=1)best=Math.max(best,SHOPS.chicken.aura[o.lv-1]);}return best;}
 stats(s){
  const d=SHOPS[s.type],L=s.lv-1,nb=this.neighbors(s),aura=s.type==='chicken'?0:this.auraFor(s);
  const dmgMul=LV_DMG[L]*(1+NEIGHBOR*nb)*this.mods.dmg;
  return{name:d.name,tool:d.tool,lv:s.lv,neighbors:nb,aura,
   dmg:Math.round(d.dmg*dmgMul*10)/10,range:(d.range+LV_RANGE[L])*this.mods.range,
   cd:d.cd?d.cd/(LV_RATE[L]*(1+aura)*this.mods.rate):0,
   slow:d.slow!=null?Math.max(.2,d.slow-.07*L):null,slowT:d.slowT?d.slowT+.3*L:0,
   splash:d.splash?d.splash+.15*L:0,chain:d.chain?d.chain+L:0,
   income:d.income?d.income[L]:0,auraGive:d.aura?d.aura[L]:0,special:s.lv>=3?SPECIALS[s.type]:null};
 }
 startWave(){
  if(this.phase!=='build')return{ok:false,reason:this.phase==='meeting'?'meeting':'phase'};
  this.wave++;this.phase='battle';this.queue=waveDef(this.wave).map(x=>({...x}));this.spawnT=.3;this.leaked=0;
  this.emit({type:'wave',wave:this.wave,boss:this.queue.some(q=>ENEMIES[q.type].boss)});return{ok:true};
 }
 spawn(type,dist,routeIdx,pos){
  const d=ENEMIES[type],hp=Math.round(d.hp*hpScale(this.wave)*DIFFS[this.diff].hp);
  const ri=routeIdx!=null?routeIdx:(this.routeTurn++)%this.routes.length;
  const e={id:this.nextId++,type,hp,maxHp:hp,dist:dist||0,route:ri,slowT:0,slowF:1,stunT:0,burnT:0,burnD:0,freezeT:d.freeze?d.freeze.every*.6:0,x:0,y:0,wobble:this.rand()*6.28,dead:false};
  const p=routePos(this.routes[ri],e.dist);e.x=p.x;e.y=p.y;e.dir=[p.dx,p.dy];this.enemies.push(e);return e;
 }
 damage(e,amount,src,quiet){
  if(e.dead)return;const d=ENEMIES[e.type];let a=amount*(1-(d.armor||0));
  if(d.boss&&src&&SHOPS[src.type].boss)a*=SHOPS[src.type].boss;
  e.hp-=a;if(!quiet)e.hit=.12;if(e.hp<=0)this.kill(e,src);
 }
 stun(e,t,bossT){const tt=ENEMIES[e.type].boss?(bossT??t*.4):t;e.stunT=Math.max(e.stunT,tt);}
 burn(e,dps,t,src){if(e.burnT<=0||dps>=e.burnD){e.burnD=dps;e.burnSrc=src;}e.burnT=Math.max(e.burnT,t);}
 skillReady(id){const k=SKILLS[id];if(!k)return{ok:false,reason:'none'};if(Math.max(1,this.wave)<k.unlock)return{ok:false,reason:'locked'};if(this.phase!=='battle')return{ok:false,reason:'phase'};if(this.skillCd[id]>0)return{ok:false,reason:'cooldown'};if(id!=='delivery'&&!this.enemies.some(e=>!e.dead))return{ok:false,reason:'empty'};return{ok:true};}
 castSkill(id){
  const v=this.skillReady(id);if(!v.ok)return v;const k=SKILLS[id];this.skillCd[id]=k.cd;
  if(id==='megaphone'){for(const e of this.enemies)if(!e.dead)this.stun(e,k.stun,k.bossStun);this.emit({type:'skill',id,x:this.hall.c+.5,y:this.hall.r+.5});}
  else if(id==='hydrant'){const t=this.enemies.filter(e=>!e.dead).sort((a,b)=>(this.routes[b.route].total-b.dist)<(this.routes[a.route].total-a.dist)?1:-1)[0],x=t.x,y=t.y;let n=0;
   for(const e of [...this.enemies])if(!e.dead&&Math.hypot(e.x-x,e.y-y)<=k.radius){const d=ENEMIES[e.type];this.slow(e,k.slow,k.slowT);e.hit=.12;e.hp-=Math.max(20,e.maxHp*(d.boss?k.bossPct:k.pct));n++;if(e.hp<=0)this.kill(e,null);}
   this.emit({type:'skill',id,x,y,radius:k.radius,hits:n});}
  else{this.hasteT=k.time;for(const s of this.shops)s.frozen=0;this.emit({type:'skill',id,x:this.hall.c+.5,y:this.hall.r+.5,time:k.time});}
  return{ok:true};
 }
 slow(e,f,t){const d=ENEMIES[e.type];const ff=d.slowResist?1-(1-f)*d.slowResist:f;if(e.slowT<=0||ff<e.slowF)e.slowF=ff;e.slowT=Math.max(e.slowT,t);}
 kill(e,src){
  e.dead=true;const d=ENEMIES[e.type];this.coins+=d.coin;this.kills++;this.score+=d.coin*5;if(src)src.kills++;
  this.emit({type:'kill',enemy:e,x:e.x,y:e.y,coin:d.coin,boss:!!d.boss});
  if(d.split){for(let i=0;i<d.split;i++){const n=this.spawn('scrap',Math.max(0,e.dist-.25*i),e.route);}}
 }
 inRange(s,range){const x=s.c+.5,y=s.r+.5;return this.enemies.filter(e=>!e.dead&&Math.hypot(e.x-x,e.y-y)<=range+ENEMIES[e.type].size*.5);}
 fire(s,st){
  const d=SHOPS[s.type],list=this.inRange(s,st.range);if(!list.length)return false;
  list.sort((a,b)=>b.dist-a.dist);const t=list[0];const x=s.c+.5,y=s.r+.5;s.angle=Math.atan2(t.y-y,t.x-x);s.anim=.25;
  let sp=false;if(s.lv>=3){s.charge++;if(s.charge>=SPECIALS[s.type].every){s.charge=0;sp=true;s.anim=.45;this.emit({type:'special',shop:s,name:SPECIALS[s.type].name,x,y});}}
  if(s.type==='bunsik'){const rad=st.splash*(sp?1.5:1);this.emit({type:'shot',kind:s.type,x,y,tx:t.x,ty:t.y,special:sp,radius:rad});
   for(const e of [...this.enemies])if(!e.dead&&Math.hypot(e.x-t.x,e.y-t.y)<=rad){this.slow(e,st.slow,st.slowT);if(sp)this.burn(e,st.dmg*.3,3,s);this.damage(e,st.dmg*(sp?2:1),s);}}
  else if(s.type==='laundry'){const hit=[t],max=st.chain+(sp?3:0);let cur=t;while(hit.length<max){const nx=this.enemies.filter(e=>!e.dead&&!hit.includes(e)&&Math.hypot(e.x-cur.x,e.y-cur.y)<=(sp?1.8:1.4)).sort((a,b)=>Math.hypot(a.x-cur.x,a.y-cur.y)-Math.hypot(b.x-cur.x,b.y-cur.y))[0];if(!nx)break;hit.push(nx);cur=nx;}
   this.emit({type:'shot',kind:s.type,x,y,chain:hit.map(e=>[e.x,e.y]),special:sp});hit.forEach((e,i)=>this.damage(e,st.dmg*(sp?1:Math.pow(.75,i)),s));}
  else if(s.type==='hardware'&&sp){const L=Math.hypot(t.x-x,t.y-y)||1,ux=(t.x-x)/L,uy=(t.y-y)/L,len=st.range+1.5;
   this.emit({type:'shot',kind:s.type,x,y,tx:x+ux*len,ty:y+uy*len,special:true});
   for(const e of [...this.enemies]){if(e.dead)continue;const px=e.x-x,py=e.y-y,along=px*ux+py*uy;if(along<0||along>len)continue;if(Math.abs(px*uy-py*ux)<=.42+ENEMIES[e.type].size*.5)this.damage(e,st.dmg*1.8,s);}}
  else if(s.type==='conv'&&sp){this.emit({type:'shot',kind:s.type,x,y,tx:t.x,ty:t.y,special:true,radius:1});
   for(const e of [...this.enemies])if(!e.dead&&Math.hypot(e.x-t.x,e.y-t.y)<=1){this.slow(e,st.slow,st.slowT);this.stun(e,1.2,.5);this.damage(e,st.dmg,s);}}
  else if(s.type==='taekwon'&&sp){this.emit({type:'shot',kind:s.type,x,y,tx:t.x,ty:t.y,special:true,radius:st.range});for(const e of list)this.damage(e,st.dmg*2.5,s);}
  else{this.emit({type:'shot',kind:s.type,x,y,tx:t.x,ty:t.y});if(st.slow!=null)this.slow(t,st.slow,st.slowT);this.damage(t,st.dmg,s);}
  return true;
 }
 step(dt){
  if(this.phase!=='battle')return;this.time+=dt;
  for(const id of SKILL_IDS)if(this.skillCd[id]>0)this.skillCd[id]=Math.max(0,this.skillCd[id]-dt);if(this.hasteT>0)this.hasteT-=dt;
  // spawning
  if(this.queue.length){this.spawnT-=dt;if(this.spawnT<=0){const q=this.queue.shift();this.spawn(q.type);this.spawnT=this.queue.length?this.queue[0].gap:0;}}
  // enemies move
  for(const e of this.enemies){if(e.dead)continue;const d=ENEMIES[e.type];
   if(e.slowT>0){e.slowT-=dt;if(e.slowT<=0)e.slowF=1;}if(e.hit>0)e.hit-=dt;e.age=(e.age||0)+dt;
   if(e.burnT>0){e.burnT-=dt;this.damage(e,e.burnD*dt,e.burnSrc,true);if(e.dead)continue;}
   let sp=d.speed*(e.slowT>0?e.slowF:1);const rt=this.routes[e.route];if(e.stunT>0){e.stunT-=dt;sp=0;}
   if(this.mods.guard&&rt.total-e.dist<=3)sp*=.7;
   e.dist+=sp*dt;const p=routePos(rt,e.dist);e.x=p.x;e.y=p.y;e.dir=[p.dx,p.dy];
   if(d.freeze){e.freezeT-=dt;if(e.freezeT<=0){e.freezeT=d.freeze.every;const hit=[];for(const s of this.shops)if(Math.hypot(s.c+.5-e.x,s.r+.5-e.y)<=d.freeze.radius){s.frozen=d.freeze.time;hit.push(s.id);}this.emit({type:'freeze',x:e.x,y:e.y,radius:d.freeze.radius,shops:hit});}}
   if(e.dist>=rt.total){e.dead=true;e.leaked=true;this.lives=Math.max(0,this.lives-d.lives);this.leaked+=d.lives;this.emit({type:'leak',enemy:e,lives:d.lives});}
  }
  // shops fire
  for(const s of this.shops){if(s.anim>0)s.anim-=dt;if(s.frozen>0){s.frozen-=dt;continue;}if(s.type==='chicken'){if(s.lv>=3&&this.enemies.length){s.partyT=(s.partyT??SPECIALS.chicken.every)-dt;if(s.partyT<=0){s.partyT=SPECIALS.chicken.every;s.anim=.45;const hit=[];for(const o of this.shops)if(o.type!=='chicken'&&Math.max(Math.abs(o.c-s.c),Math.abs(o.r-s.r))<=1){o.cd=0;hit.push(o.id);}this.emit({type:'special',shop:s,name:SPECIALS.chicken.name,x:s.c+.5,y:s.r+.5,shops:hit});}}continue;}
   const st=this.stats(s);s.cd-=dt*(this.hasteT>0?SKILLS.delivery.rate:1);if(s.cd<=0){if(this.fire(s,st))s.cd=st.cd;else s.cd=0;}}
  this.enemies=this.enemies.filter(e=>!e.dead);
  if(this.lives<=0){this.phase='lost';this.emit({type:'lost'});return;}
  if(!this.queue.length&&!this.enemies.length)this.endWave();
 }
 endWave(){
  const w=this.wave;let income=20+4*w;for(const s of this.shops)if(s.type==='chicken')income+=this.stats(s).income;
  this.coins+=income;this.score+=100*w;this.hasteT=0;for(const s of this.shops){s.frozen=0;s.cd=.2;}
  this.emit({type:'waveClear',wave:w,income,leaked:this.leaked});
  if(w>=MAX_WAVE){this.score+=this.lives*200;this.phase='won';this.emit({type:'won'});return;}
  if(MEETING_WAVES.includes(w)){const left=EVENT_IDS.filter(id=>!this.taken.includes(id));const pick=[];while(pick.length<3&&left.length){pick.push(left.splice(Math.floor(this.rand()*left.length),1)[0]);}this.offer=pick;this.phase='meeting';this.emit({type:'meeting',offer:pick});return;}
  this.phase='build';
 }
 chooseEvent(id){
  if(this.phase!=='meeting'||!this.offer||!this.offer.includes(id))return{ok:false,reason:'phase'};
  this.taken.push(id);this.offer=null;
  if(id==='flea')this.coins+=150;else if(id==='patrol')this.mods.range*=1.15;else if(id==='kimjang')this.mods.rate*=1.12;else if(id==='lamp')this.mods.dmg*=1.15;else if(id==='banchan')this.mods.upgrade*=.75;else if(id==='feast')this.lives+=5;else if(id==='guard')this.mods.guard=true;
  this.phase='build';this.emit({type:'event',id});return{ok:true};
 }
}

const api={COLS,ROWS,MAX_WAVE,LIVES,MAPS,SHOPS,SHOP_IDS,ENEMIES,DIFFS,EVENTS,EVENT_IDS,MEETING_WAVES,LV_DMG,NEIGHBOR,SPECIALS,SKILLS,SKILL_IDS,waveDef,hpScale,upgradeCost,routePos,buildRoute,TownGame};
if(typeof module==='object'&&module.exports)module.exports=api;else root.TownCore=api;
})(typeof window!=='undefined'?window:globalThis);
