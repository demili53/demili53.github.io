'use strict';
// Browser test for 우리동네 디펜스. Needs Playwright on NODE_PATH. Run: node scripts/test-town-defense-browser.cjs
// UPDATE_SHARE_IMAGES=1 also regenerates assets/games/town-defense/share.png.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'..'),results=path.resolve(root,process.env.TOWN_TEST_RESULTS||'test-results');fs.mkdirSync(results,{recursive:true});
(async()=>{
 const server=http.createServer((req,res)=>{const uri=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(uri));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/arcade/town-defense.html`;let browser;
 const prep=async ctx=>{await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await ctx.route('**/scripts/firebase-client.js',r=>r.fulfill({contentType:'text/javascript',body:'export const app={},auth={currentUser:null},authReady=Promise.resolve();export function onAuthStateChanged(a,cb){queueMicrotask(()=>cb(null));return()=>{}}export async function signOut(){}'}));};
 const cellPoint=async(page,c,r)=>{const b=await page.locator('#townCanvas').boundingBox();return{x:b.x+(c+.5)*b.width/9,y:b.y+(r+.5)*b.height/13};};
 const clickCell=async(page,c,r)=>{const p=await cellPoint(page,c,r);await page.mouse.click(p.x,p.y);};
 // Free lots next to the road.
 const lots=page=>page.evaluate(()=>{const g=townUI.game,out=[];for(let r=0;r<13;r++)for(let c=0;c<9;c++){if(!g.canBuild(c,r).ok)continue;let near=0;for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(g.isRoad(c+dc,r+dr))near++;if(near)out.push([c,r]);}return out;});
 try{
  browser=await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:undefined);
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});await prep(ctx);const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForFunction(()=>window.townUI&&window.TownCore&&window.TownArt);
  await page.waitForFunction(()=>townUI.unitsReady);for(const n of ['bunsik','hardware','conv','taekwon','laundry','chicken','bag','flyer','scrap','bin','umbrella','tire','wardrobe','fridge','megaphone','hydrant','delivery','fx_fire','fx_spike','fx_ice','fx_whirl','fx_steam','fx_hit','fx_wave','fx_water','fx_poof','fx_party','fx_boost'])assert(fs.statSync(path.join(root,'assets/games/town-defense/units',n+'.png')).size>1000,`unit picture ${n}`);assert(/FLUX\.2/.test(fs.readFileSync(path.join(root,'assets/games/town-defense/units/CREDITS.md'),'utf8')),'unit pictures carry their licence');
  await page.waitForTimeout(200);await page.screenshot({path:path.join(results,'town-defense-menu.png')});
  assert(await page.locator('#menuView').isVisible());assert.equal(await page.locator('#bestiary li').count(),7);await page.click('[data-diff="2"]');assert.match(await page.locator('#diffNote').textContent(),/35%/);await page.click('[data-diff="1"]');
  await page.click('#startBtn');await page.waitForTimeout(150);assert(await page.locator('#overlay').isHidden());
  assert.equal(await page.evaluate(()=>[townUI.game.phase,townUI.game.wave,townUI.game.coins].join()),'build,0,200');
  assert.equal(await page.locator('#skills button').count(),3);assert.equal(await page.locator('#skills button[data-state="locked"]').count(),3,'skills start locked');
  {const col=await page.locator('.td-col').boundingBox(),head=await page.evaluate(()=>document.querySelector('site-header').getBoundingClientRect().bottom);assert(col.y>=head-1&&col.y+col.height<=1002,`desktop column visible: ${JSON.stringify(col)}`);}
  // A road click does nothing; a lot click opens the six-owner picker; picking builds.
  const road=await page.evaluate(()=>townUI.game.routes[0].cells[4]);await clickCell(page,road[0],road[1]);assert(await page.locator('#sheet').isHidden());
  const spots=await lots(page);const [c1,r1]=spots[Math.floor(spots.length/2)];
  await clickCell(page,c1,r1);await page.waitForSelector('#sheet:not([hidden])');assert.equal(await page.locator('#shopGrid button').count(),6);
  await page.screenshot({path:path.join(results,'town-defense-picker.png')});
  await page.click('#shopGrid button[data-shop="bunsik"]');assert.equal(await page.evaluate(()=>townUI.game.shops.length),1);assert.equal(await page.evaluate(()=>townUI.game.coins),140);
  await page.waitForSelector('#shopView:not([hidden])');assert.match(await page.locator('#shopTitle').textContent(),/분식집 이모/);
  // Upgrade from the sheet, then build a neighbour of another trade with keyboard digits and see the neighbour bonus.
  await page.evaluate(()=>{townUI.game.coins=2000;});await page.click('#upBtn');assert.equal(await page.evaluate(()=>townUI.game.shops[0].lv),2);
  const nb=await page.evaluate(([c,r])=>{const g=townUI.game;for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(g.canBuild(c+dc,r+dr).ok)return[c+dc,r+dr];},[c1,r1]);
  await page.keyboard.press('Escape');await clickCell(page,nb[0],nb[1]);await page.waitForFunction(()=>/이웃 \+6%/.test(document.querySelector('#shopGrid button[data-shop="hardware"] .nb').textContent));await page.screenshot({path:path.join(results,'town-defense-picker2.png')});await page.keyboard.press('Digit2');assert.equal(await page.evaluate(()=>townUI.game.shops[1].type),'hardware');
  assert.equal(await page.evaluate(()=>townUI.game.neighbors(townUI.game.shops[0])),1);
  await page.evaluate(()=>{const s=townUI.game.shops[0];townUI.tapCell(s.c,s.r);});await page.waitForFunction(()=>/분식집/.test(document.getElementById('shopTitle').textContent));assert.match(await page.locator('#shopStats').textContent(),/이웃 효과 \+6%/);assert.match(await page.locator('#shopStats').textContent(),/→/);await page.waitForTimeout(600);await page.screenshot({path:path.join(results,'town-defense-shop.png')});
  await page.evaluate(()=>{const s=townUI.game.shops[1];townUI.tapCell(s.c,s.r);});await page.waitForFunction(()=>/철물점/.test(document.getElementById('shopTitle').textContent));
  // Sell refunds 70%.
  const before=await page.evaluate(()=>townUI.game.coins);await page.click('#sellBtn');assert.equal(await page.evaluate(()=>townUI.game.coins)-before,56);assert(await page.locator('#sheet').isHidden());
  // Fill the road with shops, launch with Space, fight.
  await page.evaluate(()=>{const g=townUI.game;g.coins=5000;const ids=TownCore.SHOP_IDS;let k=0;for(let r=0;r<13;r++)for(let c=0;c<9;c++){if(!g.canBuild(c,r).ok)continue;let near=0;for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(g.isRoad(c+dc,r+dr))near++;if(near&&k<14){const s=g.build(c,r,ids[k%6]).shop;if(k%3===0)g.upgrade(s.id);k++;}}});
  assert(await page.locator('#waveNote i').count()>=1,'next wave preview on the launch button');await page.keyboard.press('Space');assert.equal(await page.evaluate(()=>townUI.game.phase),'battle');await page.waitForSelector('#waveBtn:disabled');
  await page.evaluate(()=>{for(let i=0;i<30;i++)townUI.game.queue.push({type:i%2?'bin':'umbrella',gap:.5});townUI.step(60*5);});await page.waitForTimeout(150);await page.screenshot({path:path.join(results,'town-defense-battle.png')});
  // Opening a shop in battle freezes the fight until closed.
  const sid=await page.evaluate(()=>{const s=townUI.game.shops[0];townUI.tapCell(s.c,s.r);return s.id;});await page.waitForSelector('#sheet:not([hidden])');
  const t0=await page.evaluate(()=>townUI.game.time);await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>townUI.game.time),t0,'sheet pauses battle');
  await page.click('#sheetClose');await page.waitForTimeout(300);assert(await page.evaluate(v=>townUI.game.time>v,t0),'battle resumes');
  await page.keyboard.press('KeyF');assert.equal(await page.evaluate(()=>townUI.speed),2);await page.keyboard.press('KeyF');
  await page.keyboard.press('p');assert(await page.locator('#pauseView').isVisible());const t1=await page.evaluate(()=>townUI.game.time);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>townUI.game.time),t1);await page.click('#resumeBtn');
  await page.evaluate(()=>{for(let i=0;i<300&&townUI.game.phase==='battle';i++)townUI.step(60);});assert.equal(await page.evaluate(()=>[townUI.game.phase,townUI.game.wave].join()),'build,1');
  assert.match(await page.locator('#logList').textContent(),/1웨이브 막음/);assert.equal(await page.locator('#hudWave').textContent(),'1/20');
  // Meeting after wave 5: pick an event, it is listed.
  await page.evaluate(()=>{const g=townUI.game;for(let w=0;w<4;w++){g.startWave();for(let i=0;i<400&&g.phase==='battle';i++)townUI.step(60);}});
  await page.waitForSelector('#meetingView:not([hidden])');assert.equal(await page.locator('#eventChoices button').count(),3);await page.screenshot({path:path.join(results,'town-defense-meeting.png')});
  await page.locator('#eventChoices button').first().click();assert(await page.locator('#overlay').isHidden());assert.equal(await page.evaluate(()=>townUI.game.phase),'build');assert.equal(await page.locator('#eventList li[data-ev]').count(),1);
  // Boss wave look, then a loss → result + best.
  await page.evaluate(()=>{const g=townUI.game;g.wave=19;g.startWave();g.queue=[];g.spawn('fridge',3);g.spawn('wardrobe',5);g.spawn('tire',4);g.spawn('umbrella',6);g.spawn('bin',2);g.spawn('flyer',1);townUI.step(30);});
  await page.waitForSelector('#bossBar:not([hidden])');await page.waitForSelector('#prog:not([hidden])');assert.match(await page.locator('#bossName').textContent(),/폐냉장고 대왕/);await page.waitForTimeout(150);await page.screenshot({path:path.join(results,'town-defense-boss.png')});
  // Town skills: Q stuns everything, the hydrant button soaks the front group, used skills show a cooldown.
  await page.waitForSelector('#skills button[data-skill="megaphone"][data-state="ready"]');await page.keyboard.press('q');assert(await page.evaluate(()=>townUI.game.skillCd.megaphone>0&&townUI.game.enemies.every(e=>e.stunT>0)),'megaphone stuns');
  const hp0=await page.evaluate(()=>townUI.game.enemies.reduce((a,e)=>a+e.hp,0));await page.click('#skills button[data-skill="hydrant"]');assert(await page.evaluate(v=>townUI.game.enemies.reduce((a,e)=>a+e.hp,0)<v,hp0),'hydrant damages');
  await page.keyboard.press('e');assert(await page.evaluate(()=>townUI.game.hasteT>0));await page.waitForSelector('#skills button[data-skill="megaphone"][data-state="cool"]');await page.evaluate(()=>townUI.step(12));await page.waitForTimeout(120);await page.screenshot({path:path.join(results,'town-defense-skill.png')});
  await page.evaluate(()=>{const g=townUI.game;g.lives=1;g.shops.length=0;for(let i=0;i<200&&g.phase==='battle';i++)townUI.step(60);});
  await page.waitForSelector('#resultView:not([hidden])');assert.match(await page.locator('#resultKicker').textContent(),/DEFEAT/);assert.equal(await page.locator('#resultStats>div').count(),6);
  assert(Number(await page.evaluate(()=>localStorage.getItem('townDefenseBest')))>0);await page.screenshot({path:path.join(results,'town-defense-result.png')});
  assert.deepEqual(errors,[]);await ctx.close();

  // Phone portrait: column under the header, no sideways scroll, tap a lot → picker → build, sheet stays in the board.
  const phone=await browser.newContext({...devices['iPhone 13']});await prep(phone);const mp=await phone.newPage(),merr=[];mp.on('pageerror',e=>merr.push(e.message));
  await mp.goto(url);await mp.waitForFunction(()=>window.townUI);assert(await mp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await mp.locator('#startBtn').tap();await mp.waitForTimeout(150);
  const col=await mp.locator('.td-col').boundingBox(),head=await mp.evaluate(()=>document.querySelector('site-header').getBoundingClientRect().bottom);
  assert(col.width<=390&&col.y>=head-1&&col.y+col.height<=mp.viewportSize().height+2,`whole column visible under the header: ${JSON.stringify(col)} head ${head}`);
  const wb=await mp.locator('#waveBtn').boundingBox();assert(wb.height>=44,'thumb-sized buttons');
  for(const b of await mp.locator('#skills button').all()){const bb=await b.boundingBox();assert(bb.width>=44&&bb.height>=44&&bb.x+bb.width<=390,'skill buttons thumb-sized and on screen');}
  assert(await mp.evaluate(()=>{const b=document.getElementById('waveBtn');return b.scrollWidth<=b.clientWidth+1;}),'launch button text fits');
  const pl=(await lots(mp))[3];const pt=await cellPoint(mp,pl[0],pl[1]);await mp.touchscreen.tap(pt.x,pt.y);await mp.waitForSelector('#sheet:not([hidden])');
  const sheet=await mp.locator('#sheet').boundingBox(),stage=await mp.locator('#stage').boundingBox();assert(sheet.y>=stage.y-1&&sheet.y+sheet.height<=stage.y+stage.height+1,'sheet inside the board');
  const btn=await mp.locator('#shopGrid button[data-shop="conv"]').boundingBox();assert(btn.height>=44&&btn.y+btn.height<=stage.y+stage.height+1,'picker buttons reachable');
  await mp.screenshot({path:path.join(results,'town-defense-phone-picker.png')});
  await mp.locator('#shopGrid button[data-shop="conv"]').tap();assert.equal(await mp.evaluate(()=>townUI.game.shops.length),1,'tap builds');
  await mp.locator('#sheetClose').tap();await mp.evaluate(()=>{const g=townUI.game;g.coins=3000;const ids=TownCore.SHOP_IDS;let k=0;for(let r=0;r<13;r++)for(let c=0;c<9;c++){if(!g.canBuild(c,r).ok)continue;let near=0;for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(g.isRoad(c+dc,r+dr))near++;if(near&&k<10){g.build(c,r,ids[k%6]);k++;}}});
  await mp.locator('#waveBtn').tap();await mp.evaluate(()=>{for(let i=0;i<20;i++)townUI.game.queue.push({type:['bin','tire','flyer'][i%3],gap:.6});townUI.step(60*6);});await mp.waitForTimeout(150);await mp.screenshot({path:path.join(results,'town-defense-phone.png')});
  assert.equal(await mp.evaluate(()=>townUI.game.phase),'battle');assert.deepEqual(merr,[]);await phone.close();

  if(process.env.UPDATE_SHARE_IMAGES==='1'){
   const sp=await browser.newPage({viewport:{width:1200,height:900}});await sp.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await sp.goto(url);await sp.waitForFunction(()=>window.townUI);await sp.click('#startBtn');
   await sp.evaluate(()=>{const ui=townUI;ui.game=new TownCore.TownGame({seed:7,map:0});ui.running=true;const g=ui.game;g.coins=1e5;const ids=TownCore.SHOP_IDS;let k=0;for(let r=0;r<13;r++)for(let c=0;c<9;c++){if(!g.canBuild(c,r).ok)continue;let near=0;for(const [dc,dr] of [[1,0],[-1,0],[0,1],[0,-1]])if(g.isRoad(c+dc,r+dr))near++;if(near&&k<16&&(c+r)%2===0){const s=g.build(c,r,ids[k%6]).shop;for(let u=0;u<k%3;u++)g.upgrade(s.id);k++;}}g.wave=9;g.startWave();g.queue=[];const T=g.routes[0].total;[['wardrobe',.5],['bag',.12],['bag',.17],['flyer',.24],['umbrella',.3],['bin',.37],['tire',.44],['flyer',.58],['bag',.63],['umbrella',.7],['bin',.78],['tire',.86],['bag',.92]].forEach(([t,k])=>{const e=g.spawn(t,T*k);e.hp=e.maxHp=e.maxHp*40;});ui.step(40);ui.paused=true;});
   await sp.waitForTimeout(200);const shot=Buffer.from((await sp.evaluate(()=>document.getElementById('townCanvas').toDataURL('image/png'))).split(',')[1],'base64');
   await sp.setViewportSize({width:1200,height:630});
   await sp.setContent(`<body style="margin:0;width:1200px;height:630px;background:linear-gradient(120deg,#1a2618,#3d5a3a);display:flex;align-items:center;gap:60px;font-family:'Malgun Gothic',sans-serif;color:#fff;overflow:hidden"><img src="data:image/png;base64,${shot.toString('base64')}" style="height:630px;margin-left:150px;box-shadow:0 0 60px #0008"><div><div style="color:#ffcf5a;letter-spacing:.2em;font-size:18px;font-weight:700">ALLEY TOWER DEFENSE</div><h1 style="font-size:64px;margin:16px 0;letter-spacing:-.03em">우리동네 디펜스</h1><p style="font-size:28px;color:#d3d8c8;line-height:1.55;margin:0">동네 가게 사장님들이<br>골목 괴물 20웨이브를 막아라</p></div></body>`);
   fs.mkdirSync(path.join(root,'assets/games/town-defense'),{recursive:true});await sp.screenshot({path:path.join(root,'assets/games/town-defense/share.png')});
  }
  console.log('PASS: menu/difficulty, road click ignored, lot picker, build/upgrade/neighbour/sell, Space launch, sheet pauses battle, speed, pause, wave clear, meeting pick, boss wave, town skills, defeat/result/best, phone portrait layout + tap build');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
