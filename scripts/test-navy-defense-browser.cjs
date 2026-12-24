'use strict';
// Browser test for 학익진 디펜스 v2. Needs Playwright on NODE_PATH. Run: node scripts/test-navy-defense-browser.cjs
// UPDATE_SHARE_IMAGES=1 also regenerates assets/games/navy-defense/share.png.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'..'),results=path.resolve(root,process.env.NAVY_TEST_RESULTS||'test-results');fs.mkdirSync(results,{recursive:true});
(async()=>{
 const server=http.createServer((req,res)=>{const uri=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(uri));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/arcade/navy-defense.html`;let browser;
 const prep=async ctx=>{await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());};
 const cellPoint=async(page,x,y)=>{await page.evaluate(([x,y])=>{const r=document.getElementById('seaCanvas').getBoundingClientRect(),py=r.top+y*r.height/16;if(py<120||py>innerHeight-40)window.scrollBy(0,py-innerHeight/2);},[x,y]);const b=await page.locator('#seaCanvas').boundingBox();return{x:b.x+x*b.width/14,y:b.y+y*b.height/16};};
 const clickCell=async(page,c,r)=>{const p=await cellPoint(page,c+.5,r+.5);await page.mouse.click(p.x,p.y);};
 const openCells=(page,type='sahu')=>page.evaluate(t=>{const g=navyUI.game,out=[];for(let r=9;r<16;r++)for(let c=0;c<14;c++)if(g.canPlace(c,r,t).ok)out.push([c,r]);return out;},type);
 try{
  browser=await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:undefined);
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});await prep(ctx);const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForFunction(()=>window.navyUI&&window.NavyCore&&window.NavyArt);
  // Menu: three 1장 stages, only 1-1 open at first.
  assert(await page.locator('#menuView').isVisible());assert.equal(await page.locator('#stageList button').count(),3);
  assert(await page.locator('[data-stage="1"]').isDisabled());assert(!(await page.locator('[data-stage="0"]').isDisabled()));
  await page.click('#startBtn');assert(await page.locator('#overlay').isHidden());
  assert.equal(await page.evaluate(()=>[navyUI.game.S.id,navyUI.game.phase,navyUI.game.ships.length,navyUI.game.ships[0].type].join()),'1-1,build,1,panok','starts with one 판옥선');
  assert.equal(await page.locator('#hudPeople').textContent(),'100');assert.equal(await page.locator('#hudWave').textContent(),'0/10');
  {const col=await page.locator('.nd-col').boundingBox(),head=await page.evaluate(()=>document.querySelector('site-header').getBoundingClientRect().bottom);assert(col.y>=head-1&&col.y+col.height<=1002,`desktop column visible: ${JSON.stringify(col)}`);}
  // 조선소: build a 사후선 with the button and a click; it opens the sheet on the upgrade tab.
  const cells=await openCells(page);const [c1,r1]=cells.find(([c,r])=>c<=3&&r>=9&&r<=12)||cells[0];
  const wood0=await page.evaluate(()=>navyUI.game.res.wood);
  await page.click('#buildBtn');await page.waitForSelector('#buildBtn.on');await clickCell(page,3,3);assert.equal(await page.evaluate(()=>navyUI.game.ships.length),1,'enemy sea refused');
  await clickCell(page,c1,r1);assert.equal(await page.evaluate(()=>navyUI.game.ships.length),2);assert(await page.evaluate(w=>navyUI.game.res.wood<w,wood0),'costs wood');
  await page.waitForSelector('#shipSheet:not([hidden])');assert.match(await page.locator('#shipTitle').textContent(),/사후선 · 1단계 1×1/);
  assert.equal(await page.locator('#partRows .part-row').count(),5);assert.equal(await page.locator('#partRows .part-row.na').count(),2,'사후선 has no 포탑/충차');
  // Keys 3 (궁수) and 5 (노) upgrade; evolve to 협선 (1x2).
  await page.evaluate(()=>{navyUI.game.res={wood:5000,iron:5000,coin:5000};});const id=await page.evaluate(()=>navyUI.selected);
  await page.keyboard.press('Digit3');await page.keyboard.press('Digit5');assert.equal(await page.evaluate(i=>{const s=navyUI.game.ships.find(x=>x.id===i);return s.parts.archer+','+s.parts.oar;},id),'2,2');
  await page.locator('#evoList [data-evo="hyeop"]').click();assert.equal(await page.evaluate(i=>navyUI.game.ships.find(x=>x.id===i).type,id),'hyeop');await page.waitForFunction(()=>/협선 · 2단계 1×2/.test(document.getElementById('shipTitle').textContent));
  assert(await page.locator('#evoList [data-evo="somaeng"]').isDisabled(),'tier 3 locked on 1-1');
  await page.screenshot({path:path.join(results,'navy-defense-v2-pc-sheet.png')});
  await page.click('#shipClose');
  // Tap selects; a long press opens the menu (업그레이드 · 정보보기 · 장수변경).
  const pan=await page.evaluate(()=>{const s=navyUI.game.ships.find(x=>x.type==='panok');return[s.id,s.c,s.r];});
  await clickCell(page,pan[1],pan[2]);assert.equal(await page.evaluate(()=>navyUI.selected),pan[0]);assert(await page.locator('#shipSheet').isHidden(),'first tap only selects');
  {const p=await cellPoint(page,pan[1]+1,pan[2]+1.5);await page.mouse.move(p.x,p.y);await page.mouse.down();await page.waitForTimeout(650);await page.mouse.up();}
  await page.waitForSelector('#ctxMenu:not([hidden])');assert.equal(await page.locator('#ctxMenu button').count(),3);
  await page.locator('#ctxMenu [data-tab="crew"]').click();await page.waitForSelector('#shipSheet:not([hidden])');assert(await page.locator('[data-pane="crew"]').isVisible());
  // Board the starter 창병 from the crew tab.
  await page.locator('#boardList .unit').first().click();assert.equal(await page.evaluate(i=>navyUI.game.crewOf(navyUI.game.ships.find(s=>s.id===i)).length,pan[0]),1);
  await page.click('#shipClose');
  // Drag the selected 협선 to another cell.
  await page.evaluate(i=>{navyUI.selected=i;},id);const hy=await page.evaluate(i=>{const s=navyUI.game.ships.find(x=>x.id===i);return[s.c,s.r];},id);
  const dest=await page.evaluate(i=>{const g=navyUI.game,s=g.ships.find(x=>x.id===i);for(let r=9;r<14;r++)for(let c=8;c<14;c++)if(g.canPlace(c,r,s.type,s.id).ok)return[c,r];},id);
  {const a=await cellPoint(page,hy[0]+.5,hy[1]+1),b=await cellPoint(page,dest[0]+.5,dest[1]+1);await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(a.x+20,a.y+10,{steps:3});await page.mouse.move(b.x,b.y,{steps:6});await page.mouse.up();}
  assert.deepEqual(await page.evaluate(i=>{const s=navyUI.game.ships.find(x=>x.id===i);return[s.c,s.r];},id),dest,'drag moves the ship');
  // 군영: recruit, merge three, put a worker on an island.
  await page.keyboard.press('KeyG');await page.waitForSelector('#barracks:not([hidden])');
  await page.evaluate(()=>{const g=navyUI.game;g.res.coin=5000;for(let i=0;i<3;i++)g.addUnit('archer',0);g.island[2][2]=true;g.refreshFlow();});
  const n0=await page.evaluate(()=>navyUI.game.units.length);await page.click('#recruitBtn');assert.equal(await page.evaluate(()=>navyUI.game.units.length),n0+1);
  await page.waitForSelector('#combineList [data-combine="archer:0"]');await page.locator('#combineList [data-combine="archer:0"]').click();assert.equal(await page.evaluate(()=>navyUI.game.units.length),n0-1,'three became one');
  assert.equal(await page.locator('#recipeList .recipe').count(),25);
  await page.screenshot({path:path.join(results,'navy-defense-v2-pc-barracks.png')});
  const wid=await page.evaluate(()=>navyUI.game.units.find(u=>!u.gen&&!u.ship&&!u.isl).uid);await page.locator(`#unitGrid [data-uid="${wid}"]`).click();await page.click('#toIslandBtn');
  assert.equal(await page.evaluate(()=>navyUI.mode),'island');await clickCell(page,2,2);assert.deepEqual(await page.evaluate(w=>navyUI.game.units.find(u=>u.uid===w).isl,wid),[2,2]);
  // Launch, sheet pauses battle, speed + pause, then clear the wave.
  await page.keyboard.press('Space');assert.equal(await page.evaluate(()=>navyUI.game.phase),'battle');await page.waitForSelector('#waveBtn:disabled');
  await page.evaluate(()=>navyUI.step(60*10));await page.screenshot({path:path.join(results,'navy-defense-v2-pc-battle.png')});
  await page.evaluate(i=>{const s=navyUI.game.ships.find(x=>x.id===i);navyUI.selected=i;navyUI.tapCell(s.c,s.r);},pan[0]);await page.waitForSelector('#shipSheet:not([hidden])');
  const t0=await page.evaluate(()=>navyUI.game.time);await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>navyUI.game.time),t0,'sheet pauses battle');await page.click('#shipClose');
  await page.keyboard.press('KeyF');assert.equal(await page.evaluate(()=>navyUI.speed),2);await page.keyboard.press('KeyF');
  await page.keyboard.press('p');assert(await page.locator('#pauseView').isVisible());await page.click('#resumeBtn');
  await page.evaluate(()=>{for(let i=0;i<200&&navyUI.game.phase==='battle';i++)navyUI.step(60);});assert.equal(await page.evaluate(()=>[navyUI.game.phase,navyUI.game.wave].join()),'build,1');
  assert.match(await page.locator('#logList').textContent(),/1웨이브 격퇴/);
  // Win 1-1 → 1-2 unlocks; then a defeat by 백성.
  await page.evaluate(()=>{const g=navyUI.game;g.wave=9;g.startWave();g.queue=[];g.enemies=[];navyUI.step(5);});await page.waitForSelector('#resultView:not([hidden])');
  assert.match(await page.locator('#resultKicker').textContent(),/VICTORY/);assert.equal(await page.evaluate(()=>localStorage.getItem('navyDefenseV2Cleared')),'1');assert(Number(await page.evaluate(()=>localStorage.getItem('navyDefenseV2Best')))>0);
  await page.screenshot({path:path.join(results,'navy-defense-v2-pc-result.png')});
  await page.click('#menuBtn');assert(!(await page.locator('[data-stage="1"]').isDisabled()),'1-2 unlocked');
  await page.click('[data-stage="1"]');await page.click('#startBtn');assert.equal(await page.evaluate(()=>navyUI.game.S.id),'1-2');
  await page.evaluate(()=>{const g=navyUI.game;g.people=1;g.startWave();g.spawn('scout');const e=g.enemies.at(-1);e.x=13.5;e.y=15.4;e.tc=13;e.tr=15;for(let i=0;i<200&&g.phase==='battle';i++)navyUI.step(60);});await page.waitForSelector('#resultView:not([hidden])');assert.match(await page.locator('#resultKicker').textContent(),/DEFEAT/);
  // 1-2 tides show on the board; 1-3 batteries stand on enemy islands; 1-1 원균 joins on wave 2 and cannot be controlled.
  await page.click('#retryBtn');assert.equal(await page.evaluate(()=>[navyUI.game.S.id,!!navyUI.game.tide].join()),'1-2,true');
  await page.evaluate(()=>{const g=navyUI.game;g.startWave();navyUI.step(60*6);});await page.screenshot({path:path.join(results,'navy-defense-tide.png')});
  assert.match(await page.locator('#banner').textContent(),/밀물|썰물/);
  await page.evaluate(()=>{localStorage.setItem('navyDefenseV2Cleared','2');navyUI.running=false;});await page.reload();await page.waitForFunction(()=>window.navyUI);await page.click('[data-stage="2"]');
  assert.match(await page.locator('#stageNote').textContent(),/절벽 포대/);await page.click('#startBtn');
  assert.equal(await page.evaluate(()=>navyUI.game.forts().length),2);
  await page.evaluate(()=>{const g=navyUI.game;g.res={wood:1e5,iron:1e5,coin:1e5};const f=g.forts()[0];const c=Math.floor(f.x);const s=g.buildShip(Math.min(12,c),8).ship||g.buildShip(Math.max(0,c-1),8).ship;if(s){g.evolve(s.id,'hyeop');g.evolve(s.id,'somaeng');}g.startWave();navyUI.step(60*8);});
  await page.screenshot({path:path.join(results,'navy-defense-fort.png')});
  // ⏩ 자동: after a wave clears, the next one starts by itself (5 s countdown)
  await page.click('#autoBtn');assert.equal(await page.evaluate(()=>navyUI.auto),true);await page.waitForSelector('#autoBtn[aria-pressed="true"]');
  await page.evaluate(()=>{const g=navyUI.game;g.queue=[];g.enemies=g.enemies.filter(e=>e.type==='fort');navyUI.step(5);});assert.equal(await page.evaluate(()=>navyUI.game.phase),'build');
  await page.waitForFunction(()=>navyUI.game.phase==='battle'&&navyUI.game.wave===2,null,{timeout:8000});await page.click('#autoBtn');
  // 5명 모집 and 모두 합치기
  await page.evaluate(()=>{const g=navyUI.game;g.queue=[];g.enemies=[];navyUI.step(5);g.res.coin=1000;for(let i=0;i<6;i++)g.addUnit('miner',0);});await page.keyboard.press('KeyG');await page.waitForSelector('#barracks:not([hidden])');
  const u0=await page.evaluate(()=>navyUI.game.units.length);await page.click('#recruit5Btn');assert.equal(await page.evaluate(()=>navyUI.game.units.length),u0+5);
  await page.waitForSelector('#combineAllBtn:not([hidden])');await page.click('#combineAllBtn');assert.equal(await page.evaluate(()=>navyUI.game.combinable().length),0,'all merged');await page.click('#barrClose');
  // 원균 on 1-1
  await page.evaluate(()=>{navyUI.running=false;});await page.reload();await page.waitForFunction(()=>window.navyUI);await page.click('[data-stage="0"]');await page.click('#startBtn');
  await page.evaluate(()=>{const g=navyUI.game;g.startWave();g.queue=[];g.enemies=[];navyUI.step(5);g.startWave();navyUI.step(60*4);});
  const npc=await page.evaluate(()=>{const s=navyUI.game.ships.find(x=>x.npc);return s&&[s.id,s.c,s.r];});assert(npc,'원균 joined');assert.equal(await page.locator('#hudShips').textContent(),'1/12','NPC not counted');
  await page.evaluate(([i,c,r])=>{navyUI.selected=null;navyUI.tapCell(c,r);navyUI.tapCell(c,r);},npc);assert(await page.locator('#shipSheet').isHidden(),'NPC has no sheet');
  await page.screenshot({path:path.join(results,'navy-defense-ally.png')});
  assert.deepEqual(errors,[]);await ctx.close();

  // Phone: column fits under the header, no sideways scroll, tap builds, long touch opens the menu.
  const phone=await browser.newContext({...devices['iPhone 13']});await prep(phone);const mp=await phone.newPage(),merr=[];mp.on('pageerror',e=>merr.push(e.message));
  await mp.goto(url);await mp.waitForFunction(()=>window.navyUI);assert(await mp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await mp.locator('#startBtn').tap();await mp.waitForTimeout(100);
  const col=await mp.locator('.nd-col').boundingBox(),head=await mp.evaluate(()=>document.querySelector('site-header').getBoundingClientRect().bottom);
  assert(col.width<=390&&col.y>=head-1&&col.y+col.height<=mp.viewportSize().height+2,`whole column visible under the header: ${JSON.stringify(col)} head ${head}`);
  assert((await mp.locator('#buildBtn').boundingBox()).height>=44,'thumb-sized buttons');
  await mp.locator('#buildBtn').tap();const pc=(await openCells(mp)).find(([c,r])=>r>=9&&c<=4)||(await openCells(mp))[0];const pt=await cellPoint(mp,pc[0]+.5,pc[1]+.5);await mp.touchscreen.tap(pt.x,pt.y);
  assert.equal(await mp.evaluate(()=>navyUI.game.ships.length),2,'tap builds');await mp.waitForSelector('#shipSheet:not([hidden])');
  const sheet=await mp.locator('#shipSheet').boundingBox(),stage=await mp.locator('#stage').boundingBox();assert(sheet.y>=stage.y-1&&sheet.y+sheet.height<=stage.y+stage.height+1,'sheet inside the board');
  await mp.locator('#shipClose').tap();
  const pp=await mp.evaluate(()=>{const s=navyUI.game.ships.find(x=>x.type==='panok');return[s.c+1,s.r+1.5];});const lp=await cellPoint(mp,pp[0],pp[1]);
  const cdp=await phone.newCDPSession(mp);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:lp.x,y:lp.y}]});await mp.waitForTimeout(650);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await mp.waitForSelector('#ctxMenu:not([hidden])');
  await mp.screenshot({path:path.join(results,'navy-defense-v2-phone-ctx.png')});
  await mp.locator('#ctxMenu [data-tab="info"]').tap();await mp.waitForSelector('[data-pane="info"]:not([hidden])');await mp.locator('#shipClose').tap();
  await mp.locator('#barracksBtn').tap();await mp.waitForSelector('#barracks:not([hidden])');await mp.screenshot({path:path.join(results,'navy-defense-v2-phone-barracks.png')});await mp.locator('#barrClose').tap();
  assert(await mp.locator('#speedBtn .kh').isHidden(),'no key hints on a phone');assert.doesNotMatch(await mp.locator('#buildCost').textContent(),/^B ·/);
  await mp.locator('#waveBtn').tap();await mp.evaluate(()=>navyUI.step(60*10));await mp.screenshot({path:path.join(results,'navy-defense-v2-phone-battle.png')});
  assert.equal(await mp.evaluate(()=>navyUI.game.phase),'battle');assert.deepEqual(merr,[]);await phone.close();

  if(process.env.UPDATE_SHARE_IMAGES==='1'){
   const sp=await browser.newPage({viewport:{width:1200,height:900}});await sp.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await sp.addInitScript(()=>localStorage.setItem('navyDefenseV2Cleared','2'));await sp.goto(url);await sp.waitForFunction(()=>window.navyUI);await sp.click('[data-stage="2"]');await sp.click('#startBtn');
   await sp.evaluate(()=>{const g=navyUI.game;g.res={wood:1e5,iron:1e5,coin:1e5};const spots=[[2,9],[5,10],[9,9],[11,11],[1,13]];const paths=[['hyeop','somaeng','daemaeng','panok'],['bangpae','chang','jungbang','gwiseon'],['hyeop','somaeng','nu','bigyeok'],['bangpae','pojak','byeong'],['hyeop','bigeodo']];
    spots.forEach(([c,r],i)=>{const s=g.buildShip(c,r).ship;if(!s)return;for(const t of paths[i])g.evolve(s.id,t);for(let k=0;k<10;k++)g.upgrade(s.id,NavyCore.PARTS[k%5]);});g.board(g.addUnit('spear',4,'yisunsin').uid,g.ships[0].id);
    for(let r=0;r<16;r++)for(let c=0;c<14;c++)if(g.island[r][c]&&Math.random()<.5)g.placeOnIsland(g.addUnit(['wood','miner','merchant','spear','archer'][(r+c)%5],(r*c)%3).uid,c,r);
    g.wave=4;g.startWave();navyUI.step(60*12);navyUI.paused=true;});
   await sp.waitForTimeout(200);const shot=Buffer.from((await sp.evaluate(()=>document.getElementById('seaCanvas').toDataURL('image/png'))).split(',')[1],'base64');
   await sp.setViewportSize({width:1200,height:630});
   await sp.setContent(`<body style="margin:0;width:1200px;height:630px;background:linear-gradient(120deg,#0b1626,#173450);display:flex;align-items:center;gap:56px;font-family:'Malgun Gothic',sans-serif;color:#fff;overflow:hidden"><img src="data:image/png;base64,${shot.toString('base64')}" style="height:630px;margin-left:110px;box-shadow:0 0 60px #0008"><div><div style="color:#ffd27a;letter-spacing:.2em;font-size:18px;font-weight:700">JOSEON NAVY DEFENSE</div><h1 style="font-size:60px;margin:16px 0;letter-spacing:-.03em">학익진 디펜스</h1><p style="font-size:28px;color:#b8c9dc;line-height:1.55;margin:0">병사를 뽑아 장수를 만들고<br>사후선을 거북선으로 진화시켜라</p></div></body>`);
   fs.mkdirSync(path.join(root,'assets/games/navy-defense'),{recursive:true});await sp.screenshot({path:path.join(root,'assets/games/navy-defense/share.png')});
  }
  console.log('PASS: tides, cliff batteries, 원균 NPC, auto launch, recruit ×5 + merge all, touch hides key hints, stage menu/locks, start 판옥선, 조선소 build, parts per type + keys, evolve + tier lock, tap select, long-press menu, crew boarding, drag move, barracks recruit/merge/island, launch, sheet pause, speed, pause, wave clear, win/unlock, defeat, phone layout + tap build + long touch');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
