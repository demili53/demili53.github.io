'use strict';
// Rules test for 우리동네 디펜스. Run: node scripts/test-town-defense.cjs
const assert=require('node:assert/strict');
const T=require('./town-core.js');
const {TownGame,COLS,ROWS,MAPS,SHOPS,SHOP_IDS,ENEMIES,MAX_WAVE,LIVES,waveDef,routePos}=T;
const run=(g,sec)=>{const ev=[];for(let i=0;i<Math.round(sec*60)&&g.phase==='battle';i++){g.step(1/60);ev.push(...g.drainEvents());}return ev;};
const rich=o=>{const g=new TownGame({seed:3,map:0,...o});g.coins=1e6;return g;};
const freeCells=g=>{const out=[];for(let r=0;r<ROWS;r++)for(let c=0;c<COLS;c++)if(g.canBuild(c,r).ok)out.push([c,r]);return out;};
// Cells next to the road, nearest the middle of the route first.
const roadside=g=>freeCells(g).map(([c,r])=>{let near=0;for(let dc=-1;dc<=1;dc++)for(let dr=-1;dr<=1;dr++)if(g.isRoad(c+dc,r+dr))near++;return{c,r,near};}).filter(x=>x.near>0).sort((a,b)=>b.near-a.near||a.r-b.r);

// Board and maps: 9 x 13, every route is a connected chain of road cells that ends at the hall.
assert.equal(COLS,9);assert.equal(ROWS,13);assert.equal(MAPS.length,3);assert.equal(SHOP_IDS.length,6);
for(let m=0;m<MAPS.length;m++){const g=new TownGame({seed:1,map:m});
 for(const rt of g.routes){for(let i=1;i<rt.cells.length;i++){const [a,b]=[rt.cells[i-1],rt.cells[i]];assert.equal(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1]),1,`map ${m} route continuous`);}
  const end=rt.cells.at(-1);assert.deepEqual(end,[g.hall.c,g.hall.r]);assert(rt.total>10,'long enough');}
 const road=g.road.flat().filter(Boolean).length;assert(road>=18&&road<=50,`map ${m} road cells ${road}`);assert(freeCells(g).length>=60,'plenty of lots');}
{const seen=new Set();for(let s=1;s<=30;s++)seen.add(new TownGame({seed:s}).map.id);assert.equal(seen.size,3,'all three towns show up');}
{const g=new TownGame({seed:1,map:2});const a=g.spawn('bag'),b=g.spawn('bag');assert.notEqual(a.route,b.route,'apartment: enemies take both branches');}

// Building: not on road, not twice, needs coins; sell gives back 70%.
{const g=new TownGame({seed:2,map:0});const c0=g.coins;const rc=g.routes[0].cells[3];assert.equal(g.build(rc[0],rc[1],'bunsik').reason,'road');
 assert(g.build(0,0,'conv').ok);assert.equal(g.coins,c0-50);assert.equal(g.build(0,0,'bunsik').reason,'taken');
 g.coins=10;assert.equal(g.build(2,0,'hardware').reason,'coins');
 g.coins=1000;const s=g.shopAt(0,0);assert(g.upgrade(s.id).ok);assert.equal(s.lv,2);assert(g.upgrade(s.id).ok);assert.equal(g.upgrade(s.id).reason,'max');
 const spent=s.spent,before=g.coins;assert(g.sell(s.id).ok);assert.equal(g.coins-before,Math.floor(spent*.7));assert.equal(g.shops.length,0);}

// Levels raise damage and range; neighbours of other trades add +6% each; chicken speeds nearby shops and pays each wave.
{const g=rich();const s=g.build(0,4,'hardware').shop;const st1=g.stats(s);g.upgrade(s.id);const st2=g.stats(s);assert(st2.dmg>st1.dmg*1.5&&st2.range>st1.range);
 g.build(0,3,'conv');assert.equal(g.stats(s).neighbors,1);assert(Math.abs(g.stats(s).dmg-st2.dmg*1.06)<.2);
 g.build(1,3,'hardware');assert.equal(g.stats(s).neighbors,1,'same trade (diagonal anyway) does not count');
 const cd=g.stats(s).cd;g.build(1,4,'chicken');assert(g.stats(s).cd<cd,'chicken aura speeds up');assert.equal(g.stats(s).neighbors,2);
 g.startWave();const coins=g.coins;run(g,200);const clear=g.drainEvents();assert.equal(g.phase,'build');assert(g.coins>coins,'paid');}

// Enemies: armour, split, slow resistance, boss bonus for taekwondo, leak costs lives.
{const g=rich();g.wave=1;const u=g.spawn('umbrella');const h=u.hp;g.damage(u,10);assert(Math.abs((h-u.hp)-6)<1e-9,'umbrella blocks 40%');
 const f=g.spawn('flyer');g.damage(f,1e4);assert(f.dead);assert.equal(g.enemies.filter(e=>e.type==='scrap').length,2,'flyer splits in two');
 const t=g.spawn('tire'),b=g.spawn('bag');g.slow(t,.4,1);g.slow(b,.4,1);assert(t.slowF>b.slowF,'tire shrugs off half the slow');
 const w=g.spawn('wardrobe'),tk=g.build(4,3,'taekwon').shop,hw=g.build(4,4,'hardware').shop;const hp0=w.hp;g.damage(w,10,tk);const d1=hp0-w.hp;g.damage(w,10,hw);const d2=hp0-d1-w.hp;assert(Math.abs(d1-2*d2)<1e-6,'taekwondo x2 on bosses');}
{const g=new TownGame({seed:4,map:1});g.startWave();const ev=run(g,120);assert(g.lives<LIVES,'undefended: enemies reach the hall');assert(ev.some(e=>e.type==='leak'));}

// Waves: boss on 10 and 20, fridge freezes shops, meeting after 5/10/15 offers 3 of 7 events.
assert(waveDef(10).some(x=>x.type==='wardrobe'));assert(waveDef(20).some(x=>x.type==='fridge'));assert(!waveDef(9).some(x=>ENEMIES[x.type].boss));
assert(waveDef(1).every(x=>x.type==='bag'));assert(waveDef(6).some(x=>x.type==='tire'));
{const g=rich({map:0});const near=roadside(g)[0];const s=g.build(near.c,near.r,'conv').shop;g.wave=19;g.startWave();g.queue=[];const fr=g.spawn('fridge');
 // park the fridge next to the shop and let it breathe frost
 const rt=g.routes[fr.route];let best=0,bd=1e9;for(let d=0;d<rt.total;d+=.05){const p=routePos(rt,d);const dd=Math.hypot(p.x-near.c-.5,p.y-near.r-.5);if(dd<bd){bd=dd;best=d;}}fr.dist=best;fr.freezeT=.01;g.step(1/60);
 const ev=g.drainEvents();assert(ev.some(e=>e.type==='freeze'&&e.shops.includes(s.id)));assert(s.frozen>0);}
{const g=rich();g.build(0,4,'hardware');for(let w=0;w<5;w++){g.startWave();g.enemies=[];g.queue=[];g.step(1/60);}assert.equal(g.phase,'meeting');assert.equal(g.offer.length,3);
 assert.equal(g.startWave().reason,'meeting');const pick=g.offer[0];assert(g.chooseEvent(pick).ok);assert.equal(g.phase,'build');assert(g.taken.includes(pick));
 const h=new TownGame({seed:8});h.phase='meeting';h.offer=['feast','flea','lamp'];const l=h.lives,c=h.coins;h.chooseEvent('feast');assert.equal(h.lives,l+5);}

// Balance with a simple bot: mixes trades along the road, upgrades, takes the first meeting offer.
function bot(seed,diff,map){const g=new TownGame({seed,diff,map});let k=0;
 for(let guard=0;guard<40&&g.phase!=='won'&&g.phase!=='lost';guard++){
  if(g.phase==='meeting'){g.chooseEvent(g.offer.includes('lamp')?'lamp':g.offer[0]);continue;}
  // spend: upgrade cheapest if rich, else build next in rotation
  for(let n=0;n<20;n++){const spots=roadside(g);const order=['bunsik','hardware','conv','taekwon','hardware','laundry','chicken','bunsik','laundry','hardware'];const want=order[k%order.length];
   const cheapest=g.shops.filter(s=>s.lv<3&&s.type!=='chicken').sort((a,b)=>g.upgradePrice(a)-g.upgradePrice(b))[0];
   if(g.shops.length>=6&&cheapest&&g.coins>=g.upgradePrice(cheapest)&&(g.shops.length>=12||k%2)){g.upgrade(cheapest.id);k++;continue;}
   if(spots.length&&g.coins>=SHOPS[want].cost){g.build(spots[0].c,spots[0].r,want);k++;continue;}break;}
  g.startWave();run(g,400);}
 return g;}
const res=[];for(const diff of [0,1,2])for(const map of [0,1,2])for(const seed of [1,2]){const g=bot(seed,diff,map);res.push({diff,map,wave:g.wave,phase:g.phase,lives:g.lives});}
console.log(res.map(r=>`d${r.diff} m${r.map} w${r.wave} ${r.phase} ♥${r.lives}`).join('\n'));
const wins=d=>res.filter(r=>r.diff===d&&r.phase==='won').length,avgWave=d=>res.filter(r=>r.diff===d).reduce((a,r)=>a+r.wave,0)/6;
assert(wins(0)>=4,'easy: bot usually wins');assert(avgWave(1)>=13,'normal: bot gets deep');assert(wins(2)<=3,'hard: bot not always wins');
{const g=new TownGame({seed:5});for(let i=0;i<3&&g.phase!=='lost';i++){g.startWave();run(g,300);}assert(g.phase==='lost'||g.lives<LIVES/2,'doing nothing loses');}
console.log('PASS: town-defense rules');
