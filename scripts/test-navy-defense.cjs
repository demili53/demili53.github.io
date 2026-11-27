'use strict';
// Rules test for 학익진 디펜스. Run: node scripts/test-navy-defense.cjs
const assert=require('node:assert/strict');
const N=require('./navy-core.js');
const {NavyGame,COLS,ROWS,MID,MAX_SHIPS,PARTS,GENERALS,ETYPES,WAVES,BASE_HP,sizeFor,waveDef}=N;
const run=(g,sec)=>{for(let i=0;i<Math.round(sec*60);i++)g.step(1/60);return g.drainEvents();};
const clearIslands=g=>{for(const row of g.island)row.fill(false);g.refreshFlow();return g;};
const rich=o=>{const g=clearIslands(new NavyGame({seed:3,...o}));g.gold=1e6;return g;};

// Board: 14 x 16, center line at row 8, islands random per game, allied islands only above easy.
assert.equal(COLS,14);assert.equal(ROWS,16);assert.equal(MID,8);
{const layouts=new Set();for(let s=1;s<=30;s++){for(const diff of [0,1,2]){const g=new NavyGame({seed:s,diff});const en=g.islandCount('enemy'),al=g.islandCount('ally');
  assert(en>=N.DIFFS[diff].enemyIslands[0]-2&&en<=N.DIFFS[diff].enemyIslands[1],`enemy islands ${en}`);assert.equal(al,N.DIFFS[diff].allyIslands,`ally islands diff ${diff}`);
  assert(g.spawnColumns().length>=8,'open sea at the top');assert(g.island[0].every(v=>!v)&&g.island[ROWS-1].every(v=>!v),'top and bottom rows stay open');
  if(diff===1)layouts.add(g.island.map(r=>r.map(Number).join('')).join('|'));}}
 assert(layouts.size>=28,'islands move every game');
 const a=new NavyGame({seed:9}),b=new NavyGame({seed:9});assert.deepEqual(a.island,b.island,'same seed, same sea');}

// Placement: allied half only, not on islands or ships, never fully blocking the route, max 12 ships, costs rise.
{const g=rich();assert(!g.buildShip(3,MID-1).ok,'enemy sea');assert.equal(g.buildShip(3,MID-1).reason,'area');
 g.island[10][5]=true;g.refreshFlow();assert.equal(g.buildShip(5,10).reason,'island');
 const c0=g.shipCost();assert(g.buildShip(2,10).ok);assert(g.shipCost()>c0,'each ship costs more');assert.equal(g.buildShip(2,10).reason,'ship');
 const w=clearIslands(new NavyGame({seed:4}));w.gold=1e6;w.island[12][12]=w.island[12][13]=true;w.refreshFlow();for(let c=0;c<COLS-3;c++)assert(w.buildShip(c,12).ok,`wall ${c}`);assert.equal(w.buildShip(COLS-3,12).reason,'block','last gap stays open');
 const m=rich();for(let i=0;i<MAX_SHIPS;i++)assert(m.buildShip(i%COLS,i<COLS?9:11).ok);assert.equal(m.buildShip(0,14).reason,'max');
 const poor=new NavyGame({seed:5});poor.gold=10;assert.equal(poor.buildShip(1,12).reason,'gold');}

// Ships block enemies: the route bends around a ship, and a preview path exists.
{const g=rich();const before=g.dist[9][6];g.buildShip(6,10);assert(g.dist[9][6]>before,'detour around the ship');const p=g.previewPath(6);assert(p.length>ROWS&&p.at(-1)[1]===ROWS);
 assert(p.every(([x,y])=>y<0.6||y>=ROWS||!g.shipAt(Math.floor(x),Math.floor(y))),'path never crosses a ship');}

// Parts: four parts, levels 1..5, size grows 1 → 2 → 3 → 4 cells and damage jumps with size.
assert.deepEqual(PARTS,['deck','cannon','archer','oar']);
assert.deepEqual([4,6,7,10,11,15,16,20].map(sizeFor),[1,1,2,2,3,3,4,4]);
{const g=rich();const s=g.buildShip(6,10).ship;const st0=g.shipStats(s);
 g.upgrade(s.id,'deck');const st1=g.shipStats(s);assert(st1.maxHp>st0.maxHp&&st1.def>st0.def,'deck = hp + defense');
 g.upgrade(s.id,'archer');const st2=g.shipStats(s);assert(st2.range>st1.range&&st2.arrowDmg>st1.arrowDmg,'archer = damage + range');
 assert.equal(s.size,1);g.upgrade(s.id,'oar');const st3=g.shipStats(s);assert.equal(s.size,2,'7 levels: 2 cells');assert(st3.arrowCd<st2.arrowCd,'oar = attack speed');assert(st3.arrowDmg>st2.arrowDmg*1.3,'bigger ship hits harder');
 g.upgrade(s.id,'cannon');const st4=g.shipStats(s);assert(st4.cannonDmg>st3.cannonDmg&&st4.splash>st3.splash,'cannon = splash');
 const sizes=[s.size];for(let k=0;k<20;k++)for(const p of PARTS){if(g.upgrade(s.id,p).ok)sizes.push(s.size);}
 assert.deepEqual([...new Set(sizes)],[2,3,4]);assert.equal(s.size,4);assert(PARTS.every(p=>s.parts[p]===5));assert.equal(g.upgrade(s.id,'deck').reason,'max');
 assert.equal(g.shipStats(s).cls,'귀선');for(let i=0;i<4;i++)assert(g.shipAt(6,s.r+i)===s,'4 cells tall');
 // growth needs room: a ship walled in by islands cannot grow
 const t=rich();t.island[11][2]=true;t.island[9][2]=true;t.refreshFlow();const b=t.buildShip(2,10).ship;t.upgrade(b.id,'deck');t.upgrade(b.id,'deck');assert.equal(t.upgrade(b.id,'oar').reason,'space');assert.equal(b.size,1);
 // grows toward the stern, slides the bow up when the stern is taken
 const u=rich();const top=u.buildShip(4,15).ship;for(const p of ['deck','deck','oar'])u.upgrade(top.id,p);assert.equal(top.size,2);assert.equal(top.r,14,'bow slides up at the bottom edge');}

// Generals: draw, star weights, unique historic names, one per ship, bonuses.
{const g=rich();assert.equal(g.generals.length,1,'one free officer');const s=g.buildShip(6,10).ship;const base=g.shipStats(s).arrowDmg;
 assert(g.assignGeneral(s.id,g.generals[0].uid).ok);assert(g.shipStats(s).arrowDmg>base);assert(g.shipStats(s).arrowCd<1/1.25,'drummer speeds up');
 const counts={};for(let seed=1;seed<=300;seed++){const h=new NavyGame({seed});h.gold=1e6;for(let i=0;i<11;i++){const r=h.drawGeneral();assert(r.ok);counts[GENERALS[r.general.id].star]=(counts[GENERALS[r.general.id].star]||0)+1;}
  const ids=h.generals.map(x=>x.id).filter(id=>GENERALS[id].unique);assert.equal(new Set(ids).size,ids.length,'historic generals are unique');assert.equal(h.drawGeneral().reason,'max');}
 assert(counts[1]>counts[3]&&counts[3]>counts[5]&&counts[5]>0,`star weights ${JSON.stringify(counts)}`);
 const k=rich();const a=k.buildShip(3,10).ship,b=k.buildShip(9,10).ship;k.generals.push({uid:999,id:'yisunsin',ship:null});const before=k.shipStats(b).arrowDmg;k.assignGeneral(a.id,999);assert(k.shipStats(b).arrowDmg>before*1.15,'crane formation boosts every ship');
 k.assignGeneral(b.id,999);assert.equal(k.general(a),null,'a general boards one ship at a time');
 const poor=new NavyGame({seed:2});poor.gold=50;assert.equal(poor.drawGeneral().reason,'gold');}

// Waves: enemies come from the top, ships shoot, kills pay, leaks hurt the base, cleared wave repairs and pays.
{for(let w=1;w<=WAVES;w++){const list=waveDef(w);assert(list.length>=6);assert.equal(list.includes('boss'),w%5===0);if(w<2)assert(list.every(t=>t==='scout'));if(w<4)assert(!list.includes('heavy'));}
 const g=clearIslands(new NavyGame({seed:6}));assert(!g.startWave()||true);assert.equal(g.phase,'battle');assert.equal(g.wave,1);
 const ev=run(g,60);assert(g.baseHp<BASE_HP,'no ships: enemies leak');assert(ev.some(e=>e.type==='leak'));assert.equal(g.phase,'build','wave ends');assert(ev.some(e=>e.type==='waveClear'));
 const h=rich();for(const [c,r] of [[3,10],[6,10],[9,10],[12,10]]){const s=h.buildShip(c,r).ship;for(let i=0;i<8;i++)h.upgrade(s.id,PARTS[i%4]);}h.gold=0;h.startWave();const ev2=run(h,80);
 assert.equal(h.baseHp,BASE_HP,'strong line stops wave 1');assert(ev2.filter(e=>e.type==='kill').length===waveDef(1).length);assert(h.gold>0,'kills and clear pay');
 assert(!h.buildShip(1,14).ok||h.phase==='build');h.startWave();assert.equal(h.buildShip(1,14).reason,'phase','no building mid-battle');}

// Enemies fire back: a ship can be knocked out, stays as a wreck, and is repaired after the wave.
{const g=rich();const s=g.buildShip(6,8).ship;g.gold=0;g.startWave();g.queue=[];g.spawn('boss');const e=g.enemies[0];e.x=6.5;e.y=6.5;e.tc=6;e.tr=6;e.hp=e.maxHp=1e9;
 const ev=run(g,20);assert(ev.some(x=>x.type==='shipDown'),'ship knocked out');assert(s.down&&s.hp===0);assert(g.shipAt(6,8)===s,'wreck still blocks');
 g.enemies=[];run(g,.1);assert.equal(g.phase,'build');assert(!s.down&&s.hp===g.shipStats(s).maxHp,'repaired');}

// Skills do what they say.
{const mk=id=>{const g=rich();const s=g.buildShip(6,8).ship;g.generals.push({uid:500,id,ship:null});g.assignGeneral(s.id,500);g.startWave();g.queue=[];for(let i=0;i<3;i++){g.spawn('heavy');const e=g.enemies.at(-1);e.x=5.5+i;e.y=6.5;e.tc=Math.floor(e.x);e.tr=6;e.hp=e.maxHp=1e6;}s.cdS=0;run(g,.05);return{g,s};};
 assert(mk('eoyeongdam').g.enemies.every(e=>e.slow>0),'tide slows');
 assert(mk('gwonjun').g.zones.some(z=>z.kind==='fire'),'fire zone');
 assert(mk('yieokgi').g.shots.filter(x=>x.kind==='arrow').length>=5,'volley');
 const r=mk('nadaeyong');r.s.hp=10;r.s.cdS=0;run(r.g,.05);assert(r.s.hp>10,'repair heals');}

// Loss and win.
{const g=new NavyGame({seed:8});g.startWave();g.baseHp=1;run(g,60);assert.equal(g.phase,'lost');assert.equal(g.summary().won,false);const t=g.time;run(g,1);assert.equal(g.time,t,'lost freezes');
 const w=new NavyGame({seed:8});w.phase='build';w.wave=WAVES-1;w.startWave();w.queue=[];w.enemies=[];run(w,.1);assert.equal(w.phase,'won');assert(w.summary().won&&w.score>0);}

// Determinism.
{const play=seed=>{const g=new NavyGame({seed});g.gold=1e5;g.buildShip(5,10);g.buildShip(9,11);g.startWave();const out=[];for(let i=0;i<60*30;i++){g.step(1/60);out.push(g.enemies.map(e=>e.x.toFixed(2)+e.y.toFixed(2)).join());}return out.join('|')+g.gold;};assert.equal(play(12),play(12));}

// Balance bots: idle loses early, a simple builder wins easy most of the time and reaches deep waves on normal.
{const spots=[[6,11],[2,11],[10,11],[13,11],[4,9],[8,9],[12,9],[0,9],[6,13],[2,13],[10,13],[13,13]];for(let r=8;r<ROWS;r++)for(let c=0;c<COLS;c++)spots.push([c,r]);
 const bot=(seed,diff,idle)=>{const g=new NavyGame({seed,diff});let guard=0;
  while(!['won','lost'].includes(g.phase)&&guard++<2e5){
   if(g.phase==='build'){
    if(!idle){
     while(g.ships.length<MAX_SHIPS&&g.gold>=g.shipCost()&&(g.ships.length<3||g.gold>g.shipCost()*1.5)){if(!spots.some(([c,r])=>g.buildShip(c,r).ok))break;}
     if(g.gold>=N.GENERAL_COST+60&&g.generals.length<g.ships.length)g.drawGeneral();
     for(const x of g.generals)if(!x.ship){const s=g.ships.find(s=>!g.generals.some(y=>y.ship===s.id));if(s)g.assignGeneral(s.id,x.uid);}
     for(;;){let best=null;for(const s of g.ships)for(const p of PARTS){const c=g.partCost(s,p);if(c!==null&&c<=g.gold&&(!best||c<best.c))best={s,p,c};}if(!best||!g.upgrade(best.s.id,best.p).ok)break;}
    }
    g.startWave();
   }
   g.step(1/30);g.drainEvents();}
  return g.summary();};
 for(const diff of [0,1,2])assert(bot(5,diff,true).wave<=4,'idle fleet loses early');
 const easy=[1,2,3,4,5,6].map(s=>bot(s*17,0));assert(easy.filter(r=>r.won).length>=3,`easy wins ${easy.map(r=>r.wave)}`);
 const normal=[1,2,3,4].map(s=>bot(s*17,1));assert(normal.every(r=>r.wave>=12),`normal reach ${normal.map(r=>r.wave)}`);
 const hard=[1,2,3].map(s=>bot(s*17,2));assert(hard.every(r=>r.wave>=5&&!r.won),`hard reach ${hard.map(r=>r.wave)}`);
 assert(Object.keys(ETYPES).length===4);}

console.log('PASS: board/islands per game & difficulty, placement rules & route kept open, detours, parts & ship growth 1→4 cells, room to grow, generals (draw/stars/unique/one per ship/crane), waves/kills/leaks/clear, enemy fire & repair, skills, win/loss, determinism, bot balance');
