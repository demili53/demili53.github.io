'use strict';
// Rules test for 학익진 디펜스 v2. Run: node scripts/test-navy-defense.cjs
const assert=require('node:assert/strict');
const N=require('./navy-core.js');
const {NavyGame,COLS,ROWS,MID,MAX_SHIPS,PARTS,SHIPS,SIZE,CREW,GENERALS,LINES,STAGES,ETYPES,PEOPLE,waveDef,shipCost}=N;
const run=(g,sec)=>{for(let i=0;i<Math.round(sec*60);i++)g.step(1/60);return g.drainEvents();};
// clear() wipes the islands, so the 사천 gun batteries standing on them go too
const clear=g=>{for(const row of g.island)row.fill(false);g.enemies=g.enemies.filter(e=>e.type!=='fort');g.refreshFlow();return g;};
const rich=o=>{const g=clear(new NavyGame({seed:3,stage:2,...o}));g.res={wood:1e6,iron:1e6,coin:1e6};return g;};

// Data from the planning sheets: 21 ships in 5 tiers, tree links both ways, footprints 1, 1x2, 1x3, 2x2, 2x3.
assert.equal(Object.keys(SHIPS).length,21);
assert.deepEqual([1,2,3,4,5].map(t=>Object.values(SHIPS).filter(s=>s.tier===t).length),[1,2,4,6,8]);
for(const s of Object.values(SHIPS)){for(const p of s.prev)assert(SHIPS[p].next.includes(s.id),`${s.id} prev ${p}`);for(const n of s.next)assert.equal(SHIPS[n].tier,s.tier+1,`${s.id}→${n}`);}
assert.deepEqual(SIZE.slice(1),[[1,1],[1,2],[1,3],[2,2],[2,3]]);assert.deepEqual(CREW.slice(1),[1,2,3,4,4]);
assert.equal(SHIPS.panok.hp,1800);assert.equal(SHIPS.geobuk.oar,0);assert.equal(SHIPS.sahu.cost,50);
assert.equal(Object.keys(GENERALS).length,25);assert.equal(Object.keys(LINES).length,5);
for(const G of Object.values(GENERALS))for(const n of G.recipe)assert(N.UNIT_BY_NAME[n],`${G.name} recipe ${n}`);
assert.deepEqual(N.parseBonus('화포 +30%, 사거리 +1.5, 전체 아군 공속 +10%').cannon,.3);
assert.equal(STAGES.length,3);assert.deepEqual(STAGES.map(s=>s.waves),[10,15,20]);

// Board and start: 14x16, random islands per game (none in our half on 1-1), one 판옥선 placed, two starter units.
assert.equal(COLS,14);assert.equal(ROWS,16);assert.equal(MID,8);
{const layouts=new Set();for(let s=1;s<=20;s++)for(const stage of [0,1,2]){const g=new NavyGame({seed:s,stage});assert.equal(g.islandCount('ally'),STAGES[stage].allyIslands);assert(g.spawnColumns().length>=8);
  assert.equal(g.ships.length,1);assert.equal(g.ships[0].type,'panok');assert.equal(g.people,PEOPLE);assert.equal(g.units.length,2);if(stage===1)layouts.add(JSON.stringify(g.island));}
 assert(layouts.size>=18,'islands move every game');}

// Resources: three kinds; building a 사후선 costs wood+iron; kills drop one random kind.
{const g=rich();const before={...g.res};const r=g.buildShip(2,10);assert(r.ok);const c=shipCost('sahu');assert.equal(g.res.wood,before.wood-c.wood);assert.equal(g.res.iron,before.iron-c.iron);
 const poor=clear(new NavyGame({seed:2}));poor.res={wood:0,iron:0,coin:0};assert.equal(poor.buildShip(2,10).reason,'res');
 const kinds=new Set();for(let s=1;s<=40;s++){const h=clear(new NavyGame({seed:s}));h.startWave();h.queue=[];h.spawn('scout');const e=h.enemies[0];e.y=5;h.hurt(e,1e9,0);const ev=h.drainEvents().find(x=>x.type==='kill');kinds.add(ev.res);assert(ev.n>0);}
 assert.deepEqual([...kinds].sort(),['coin','iron','wood']);}

// Placement and movement: our half only, islands block, the route can never be sealed, max 12 ships; drag moves; battle moves sail.
{const g=rich();assert.equal(g.buildShip(3,MID-1).reason,'area');g.island[10][5]=true;g.refreshFlow();assert.equal(g.buildShip(5,10).reason,'island');
 const m=rich();let n=1;for(let r=8;r<16&&n<MAX_SHIPS;r+=2)for(let c=0;c<COLS&&n<MAX_SHIPS;c+=3)if(m.buildShip(c,r).ok)n++;assert.equal(m.ships.length,MAX_SHIPS);assert.equal(m.buildShip(13,15).reason,'max');
 const w=rich();w.ships=[];w.refreshFlow();w.island[12][12]=w.island[12][13]=true;w.refreshFlow();for(let c=0;c<11;c++)assert(w.buildShip(c,12).ok);assert.equal(w.buildShip(11,12).reason,'block');
 const mv=rich();const s=mv.buildShip(2,10).ship;assert(mv.moveShip(s.id,4,11).ok);assert.deepEqual([s.c,s.r],[4,11]);assert(!s.sail,'build phase: instant');
 mv.startWave();assert(mv.moveShip(s.id,1,12).ok);assert(s.sail&&s.sail.dur>0,'battle: sails with oar speed');run(mv,s.sail.dur+.1);assert(!s.sail);
 const fort=rich();const f=fort.addShip('geobuk',4,12);fort.startWave();assert.equal(fort.moveShip(f.id,8,12).reason,'fixed','통제영 거북선 is a fixed fortress');}

// Evolution: tech tree only, tier cap per stage, footprint grows and slides when blocked; parts per ship type.
{const g=rich();const s=g.buildShip(5,11).ship;assert.equal(g.evolve(s.id,'panok').reason,'tree');
 for(const [to,w,h] of [['hyeop',1,2],['somaeng',1,3],['daemaeng',2,2],['panok',2,3]]){assert(g.evolve(s.id,to).ok,to);assert.deepEqual(g.dims(s),[w,h]);}
 for(let dy=0;dy<3;dy++)for(let dx=0;dx<2;dx++)assert.equal(g.shipAt(s.c+dx,s.r+dy),s);
 const st=g.shipStats(s);assert(st.cannon>300&&st.maxHp>=1800);
 const cap=clear(new NavyGame({seed:4,stage:0}));cap.res={wood:1e6,iron:1e6,coin:1e6};const t=cap.buildShip(3,10).ship;assert(cap.evolve(t.id,'bangpae').ok);assert.equal(cap.evolve(t.id,'chang').reason,'locked','1-1 stops at tier 2');
 const room=rich();room.island[9][3]=room.island[11][3]=true;room.refreshFlow();const b=room.buildShip(3,10).ship;assert.equal(room.evolve(b.id,'hyeop').reason,'space');
 const p=rich();const sh=p.buildShip(2,10).ship;assert(!p.partAvailable(sh,'cannon')&&!p.partAvailable(sh,'ram'),'사후선 has no cannon/ram');assert.equal(p.upgrade(sh.id,'cannon').reason,'nopart');
 const a0=p.shipStats(sh).archer;assert(p.upgrade(sh.id,'archer').ok);assert(p.shipStats(sh).archer>a0);const sp0=p.shipStats(sh).speed;assert(p.upgrade(sh.id,'oar').ok);assert(p.shipStats(sh).speed>sp0,'노 = 이동 속도');
 p.evolve(sh.id,'bangpae');p.evolve(sh.id,'chang');assert(p.partAvailable(sh,'ram'));const r0=p.shipStats(sh).ram;p.upgrade(sh.id,'ram');assert(p.shipStats(sh).ram>r0);}

// Ram (충차) hits adjacent enemies up to the block count and stuns them.
{const g=rich();const s=g.addShip('chang',6,10);g.startWave();g.queue=[];for(let i=0;i<4;i++){g.spawn('heavy');const e=g.enemies.at(-1);e.x=6.5+(i%2?.4:-.4);e.y=9.6;e.tc=6;e.tr=9;e.hp=e.maxHp=1e6;}
 s.cd.r=0;s.cd.a=s.cd.c=99;run(g,.05);const hit=g.enemies.filter(e=>e.hp<1e6);assert.equal(hit.length,SHIPS.chang.block);assert(hit.every(e=>e.stun>0));}

// Barracks: recruit odds, 3 → next grade (80% same line), named generals once, board up to the crew cap, islands produce.
{const counts=[0,0,0,0];const g=rich();for(let i=0;i<4000;i++){const r=g.recruit();counts[r.unit.grade]++;}
 assert(counts[0]>2900&&counts[0]<3500&&counts[1]>500&&counts[1]<800&&counts[3]<20,`odds ${counts}`);
 let same=0;for(let s=1;s<=200;s++){const h=rich({seed:s});h.units=[];for(let i=0;i<3;i++)h.addUnit('archer',0);const r=h.combine('archer',0);assert(r.ok&&r.unit.grade===1&&h.units.length===1);if(r.sameLine)same++;}
 assert(same>140&&same<185,`same line ${same}/200`);
 const k=rich();k.units=[];assert.equal(k.combine('spear',0).reason,'need');
 for(const n of GENERALS.yisunsin.recipe){const u=N.UNIT_BY_NAME[n];k.addUnit(u.line,u.grade);}assert(k.recipeState('yisunsin').ready);const r=k.formGeneral('yisunsin');assert(r.ok&&k.units.length===1&&k.units[0].gen==='yisunsin');
 for(const n of GENERALS.yisunsin.recipe){const u=N.UNIT_BY_NAME[n];k.addUnit(u.line,u.grade);}assert.equal(k.formGeneral('yisunsin').reason,'owned','named generals once');
 const s=k.buildShip(2,10).ship;assert.equal(k.crewCap(s),1);const u1=k.addUnit('miner',0),u2=k.addUnit('miner',0);assert(k.board(u1.uid,s.id).ok);assert.equal(k.board(u2.uid,s.id).reason,'full');
 const pan=k.ships[0];const c0=k.shipStats(pan).cannon;assert(k.board(r.unit.uid,pan.id).ok);assert(k.shipStats(pan).cannon>c0*1.25,'이순신 화포 +30%');
 const gen2=k.addUnit('spear',4,'yieokgi');assert.equal(k.board(gen2.uid,pan.id).reason,'oneGeneral');assert.equal(k.placeOnIsland(gen2.uid,0,0).reason,'generalShip');
 const isl=clear(new NavyGame({seed:5}));isl.island[3][4]=true;isl.refreshFlow();const wk=isl.units.find(u=>u.line==='wood');assert.equal(isl.placeOnIsland(wk.uid,5,5).reason,'notIsland');assert(isl.placeOnIsland(wk.uid,4,3).ok);
 isl.startWave();isl.queue=['boss'];isl.spawnT=999;const w0=isl.res.wood;run(isl,20);assert(isl.res.wood>w0,'나무꾼 on an island makes wood');}

// People and losing: leaks cost 백성; 0 people or a fully knocked-out fleet loses.
{const g=clear(new NavyGame({seed:6}));g.ships=[];g.refreshFlow();g.addShip('sahu',0,15);g.startWave();g.queue=['scout'];const ev=run(g,40);assert(ev.some(e=>e.type==='leak'));assert(g.people<PEOPLE);
 const l=clear(new NavyGame({seed:7}));l.startWave();l.people=1;l.queue=['scout'];l.ships=[];l.refreshFlow();l.addShip('sahu',13,15);run(l,60);assert.equal(l.phase,'lost');assert.equal(l.lostBy,'people');
 const f=clear(new NavyGame({seed:8}));f.startWave();for(const s of f.ships){s.hp=1;f.hurtShip(s,1e6);}run(f,.1);assert.equal(f.phase,'lost');assert.equal(f.lostBy,'fleet');}

// Skills: tier-5 ship actives and general actives do what they say.
{const mk=(type,gen)=>{const g=rich();g.ships=[];g.refreshFlow();const s=g.addShip(type,6,9);if(gen)g.board(g.addUnit('spear',4,gen).uid,s.id);g.startWave();g.queue=[];for(let i=0;i<3;i++){g.spawn('heavy');const e=g.enemies.at(-1);e.x=6.2+i*.6;e.y=6.5;e.tc=6;e.tr=6;e.hp=e.maxHp=1e6;}s.cd.s=0;s.skillIx=-1;s.cd.a=s.cd.c=s.cd.r=99;return{g,s};};
 {const {g}=mk('bigyeok');run(g,.05);assert(g.enemies.some(e=>e.stun>1),'비격진천뢰: stun');}
 {const {g}=mk('myeongnyang');run(g,.05);assert(g.enemies.some(e=>e.bind>1),'철쇄: bind');}
 {const {g,s}=mk('sahu','yisunsin');s.cd.s=0;s.skillIx=-1;run(g,.05);assert(g.buffs.crane>0,'학익진 buff');}
 {const {g}=mk('sahu','gimwan');run(g,.05);assert(g.enemies.some(e=>e.hp<1e6),'focus hits');}
 {const g=rich();g.ships=[];g.refreshFlow();const t=g.addShip('geobuk',4,12);g.startWave();g.queue=['boss'];g.spawnT=999;g.hurtShip(t,1e9);assert(!t.down&&t.revived===1,'불침 요새 revives once');}}

// Wave flow, win and determinism.
{for(let w=1;w<=20;w++){const l=waveDef(w);assert.equal(l.includes('boss'),w%5===0);}
 const g=clear(new NavyGame({seed:9}));g.startWave();g.queue=[];g.enemies=[];const ev=run(g,.1);assert.equal(g.phase,'build');const clr=ev.find(e=>e.type==='waveClear');assert(clr.bonus.wood>0&&clr.bonus.iron>0&&clr.bonus.coin>0);
 const w=clear(new NavyGame({seed:9,stage:0}));w.wave=9;w.startWave();w.queue=[];w.enemies=[];run(w,.1);assert.equal(w.phase,'won');assert(w.summary().won);
 const play=seed=>{const g=new NavyGame({seed,stage:1});g.res={wood:1e4,iron:1e4,coin:1e4};g.buildShip(2,10);g.recruit();g.startWave();const out=[];for(let i=0;i<60*25;i++){g.step(1/60);out.push(g.enemies.map(e=>e.x.toFixed(2)+e.y.toFixed(2)).join());}return out.join('|')+JSON.stringify(g.res);};assert.equal(play(12),play(12));}

// Balance bots: idle (only the free 판옥선) falls early; a simple builder wins 1-1 and goes deep in 1-2 and 1-3.
{const spots=[[3,11],[10,11],[1,10],[12,10],[5,9],[8,9],[0,13],[13,13],[3,14],[10,14],[6,10],[7,12]];for(let r=8;r<16;r++)for(let c=0;c<14;c++)spots.push([c,r]);
 const path={sahu:'hyeop',hyeop:'somaeng',somaeng:'daemaeng',daemaeng:'panok'};
 const bot=(seed,stage,idle)=>{const g=new NavyGame({seed,stage});let guard=0;
  while(!['won','lost'].includes(g.phase)&&guard++<3e5){
   if(g.phase==='build'&&!idle){
    while(g.res.coin>=N.RECRUIT_COST+40&&g.units.length<14)g.recruit();
    for(const c of g.combinable())g.combine(c.line,c.grade);
    for(const u of g.freeUnits()){if(u.gen)continue;let done=false;for(let r=0;r<ROWS&&!done;r++)for(let c=0;c<COLS&&!done;c++)if(g.island[r][c]&&!g.unitOnIsland(c,r))done=g.placeOnIsland(u.uid,c,r).ok;}
    while(g.ships.length<MAX_SHIPS&&g.canPay(g.buildCost())&&(g.ships.length<4||g.res.wood>200)){if(!spots.some(([c,r])=>g.buildShip(c,r).ok))break;}
    for(let k=0;k<30;k++){let did=false;for(const s of g.ships){const to=path[s.type];if(to&&g.evolveOptions(s).includes(to)&&g.canPay(shipCost(to))&&g.evolve(s.id,to).ok)did=true;}
     for(const s of g.ships)for(const p of PARTS){const c=g.partCost(s,p);if(c&&g.canPay(c)&&g.res.wood>150&&g.upgrade(s.id,p).ok)did=true;}if(!did)break;}
   }
   if(g.phase==='build')g.startWave();g.step(1/30);g.drainEvents();}
  return g.summary();};
 for(const st of [0,1,2])assert(bot(3,st,true).wave<=9,'idle fleet falls early');
 const s1=[1,2,3,4].map(s=>bot(s*13,0));assert(s1.filter(r=>r.won).length>=3,`1-1 wins ${s1.map(r=>r.wave)}`);
 const s2=[1,2,3].map(s=>bot(s*13,1));assert(s2.every(r=>r.wave>=10),`1-2 reach ${s2.map(r=>r.wave)}`);
 const s3=[1,2,3].map(s=>bot(s*13,2));assert(s3.every(r=>r.wave>=9),`1-3 reach ${s3.map(r=>r.wave)}`);
 assert(Object.keys(ETYPES).length===5&&ETYPES.fort.fort);}

// Generals' passives: every general has one, and they change the numbers.
{for(const G of Object.values(GENERALS))assert(G.passiveText,`${G.name} passive`);
 const withGen=(id,type='panok')=>{const g=rich();g.ships=[];const s=g.addShip(type,6,10);const u=g.addUnit('spear',4,id);assert(g.board(u.uid,s.id).ok);return{g,s};};
 const base=(type='panok')=>{const g=rich();g.ships=[];const s=g.addShip(type,6,10);return g.shipStats(s);};
 assert.equal(withGen('baeheungrip').g.shipStats(withGen('baeheungrip').s).dr>base().dr,true,'배흥립 −15%');
 {const {g,s}=withGen('nadaeyong');const o=g.addShip('sahu',2,12);assert.equal(g.shipStats(o).def,SHIPS.sahu.def+10,'나대용 함대 방어 +10');}
 {const {g,s}=withGen('yieokgi');const near=g.addShip('hyeop',8,11),far=g.addShip('hyeop',0,14);assert(g.shipStats(near).cannon>SHIPS.hyeop.cannon&&Math.abs(g.shipStats(far).cannon-SHIPS.hyeop.cannon)<1e-9,'이억기 aura');}
 {const {g,s}=withGen('jeonggeol');g.startWave();g.queue=[];g.spawn('heavy');const e=g.enemies.at(-1);e.x=7;e.y=9;e.tc=6;e.tr=9;e.hp=e.maxHp=1e6;s.cd.s=0;run(g,.1);assert(s.cdMax<GENERALS.jeonggeol.active.cd,'정걸 쿨타임 −25%');}
 {const {g,s}=withGen('iginam');s.cd.s=10;g.startWave();assert.equal(s.cd.s,0,'이기남 바로 준비');}
 {const {g,s}=withGen('yuhyeong','chang');g.startWave();g.hurtShip(s,1e7);assert(!s.down&&s.revived,'유형 버팀');}
 {const {g}=withGen('yisunsin');g.startWave();g.queue=[];g.spawn('heavy');const e=g.enemies.at(-1);g.leak(e);assert.equal(g.people,PEOPLE-Math.round(ETYPES.heavy.leak*.75),'이순신 백성 피해 −25%');}
 {const {g,s}=withGen('songhuirip');g.startWave();g.queue=[];const c0=g.res.coin;g.endWave();assert.equal(g.res.coin-c0,30+8+40,'송희립 엽전 +40');}}

// Stage gimmicks: 원균 joins on 1-1 wave 2, tides on 1-2, cliff batteries on 1-3; 수송선단 calls a support skiff.
{const g=new NavyGame({seed:5,stage:0});g.res={wood:1e5,iron:1e5,coin:1e5};g.startWave();g.queue=[];g.enemies=[];run(g,.1);assert.equal(g.phase,'build');
 g.startWave();const npc=g.ships.find(s=>s.npc);assert(npc&&npc.type==='panok','원균 joined');assert.equal(g.fleet().length,1,'NPC is not part of the fleet');
 assert.equal(g.upgrade(npc.id,'deck').reason,'npc');assert(!g.sellShip(npc.id).ok);assert.equal(g.moveShip(npc.id,0,8).reason,'npc');
 assert(g.shipStats(npc).cannon<SHIPS.panok.cannon*.5,'NPC is weaker');
 for(let i=0;i<11;i++)assert(g.buildShip(i,8).ok||g.buildShip(i,12).ok||true);assert(g.fleet().length<=MAX_SHIPS);}
{const g=clear(new NavyGame({seed:6,stage:1}));assert(g.tide&&g.tide.high);g.startWave();g.queue=[];g.spawn('scout');const e=g.enemies[0];e.x=6.5;e.y=1.5;e.tc=6;e.tr=2;const y0=e.y;g.step(1/60);const hi=e.y-y0;
 g.tide.t=0;const ev=run(g,1/60);assert(ev.some(x=>x.type==='tide'&&!x.high),'tide turns');const y1=e.y;g.step(1/60);assert((e.y-y1)<hi*.8,'ebb is slower');}
{const g=new NavyGame({seed:7,stage:2});const f=g.forts();assert.equal(f.length,2,'two batteries');assert(f.every(e=>g.island[Math.floor(e.y)][Math.floor(e.x)]&&e.y<MID));
 g.res={wood:1e5,iron:1e5,coin:1e5};g.startWave();g.queue=[];g.enemies=g.enemies.filter(e=>e.type==='fort');run(g,.1);assert.equal(g.phase,'build','batteries do not hold the wave');
 const fe=f[0];const ok=g.ships[0];g.hurt(fe,1e7,ok.id);assert.equal(g.forts().length,1);for(let w=2;w<=5;w++){g.startWave();g.queue=[];g.enemies=g.enemies.filter(e=>e.type==='fort');run(g,.1);}g.startWave();assert.equal(g.forts().length,2,'rebuilt on wave 6');
 // a battery shoots a ship in range
 const h=clear(new NavyGame({seed:8,stage:2}));h.island[6][6]=true;h.refreshFlow();h.buildForts();const bt=h.forts()[0];assert(bt);const sh=h.addShip('sahu',6,8);h.startWave();h.queue=['scout'];bt.cd=0;run(h,1.5);assert(sh.hp<h.shipStats(sh).maxHp,'battery fires');}
{const g=rich();g.ships=[];const s=g.addShip('susong',6,11);g.startWave();g.queue=[];g.spawn('heavy');const e=g.enemies.at(-1);e.hp=e.maxHp=1e9;e.x=1.5;e.y=1;e.tc=1;e.tr=1;e.stun=999;
 run(g,30.5);const sk=g.ships.find(o=>o.npc&&o.npc.from===s.id);assert(sk&&sk.type==='hyeop','수송선단 지원 협선');run(g,21);assert(!g.ships.some(o=>o.npc&&o.npc.from===s.id&&o.id===sk.id),'helper leaves after 20 s');}

console.log('PASS: generals passives, 원균 NPC, tides, cliff batteries, convoy helpers, sheet data (21 ships, 25 generals, 5 lines, 3 stages), start fleet, resources & loot, placement/drag/sail, evolution & tier cap & footprints, parts per type, ram & block, barracks odds/combine/named/board/islands, people & loss, skills, waves/win/determinism, bot balance');
