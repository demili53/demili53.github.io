'use strict';
// Browser test for 학익진 디펜스. Needs Playwright on NODE_PATH. Run: node scripts/test-navy-defense-browser.cjs
// UPDATE_SHARE_IMAGES=1 also regenerates assets/games/navy-defense/share.png.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'..'),results=path.resolve(root,process.env.NAVY_TEST_RESULTS||'test-results');fs.mkdirSync(results,{recursive:true});
(async()=>{
 const server=http.createServer((req,res)=>{const uri=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+decodeURIComponent(uri));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.png':'image/png'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/arcade/navy-defense.html`;let browser;
 const prep=async ctx=>{await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await ctx.route('**/scripts/firebase-client.js',r=>r.fulfill({contentType:'text/javascript',body:'export const app={},auth={currentUser:null},authReady=Promise.resolve();export function onAuthStateChanged(a,cb){queueMicrotask(()=>cb(null));return()=>{}}export async function signOut(){}'}));};
 // Click the centre of board cell (c,r).
 const cellPoint=async(page,c,r)=>{const b=await page.locator('#seaCanvas').boundingBox();return{x:b.x+(c+.5)*b.width/14,y:b.y+(r+.5)*b.height/16};};
 const clickCell=async(page,c,r)=>{const p=await cellPoint(page,c,r);await page.mouse.click(p.x,p.y);};
 const openCells=page=>page.evaluate(()=>{const g=navyUI.game,out=[];for(let r=9;r<16;r++)for(let c=0;c<14;c++)if(g.canPlace(c,r,1).ok)out.push([c,r]);return out;});
 try{
  browser=await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH}:undefined);
  const ctx=await browser.newContext({viewport:{width:1440,height:1000}});await prep(ctx);const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForFunction(()=>window.navyUI&&window.NavyCore&&window.NavyArt);
  assert(await page.locator('#menuView').isVisible());await page.click('[data-diff="2"]');assert.match(await page.locator('#diffNote').textContent(),/섬 5칸/);await page.click('[data-diff="1"]');
  await page.click('#startBtn');assert(await page.locator('#overlay').isHidden());
  assert.equal(await page.evaluate(()=>[navyUI.game.phase,navyUI.game.wave,navyUI.game.islandCount('ally')].join()),'build,0,3');
  {const col=await page.locator('.nd-col').boundingBox(),head=await page.evaluate(()=>document.querySelector('site-header').getBoundingClientRect().bottom);assert(col.y>=head-1&&col.y+col.height<=1002,`desktop column visible: ${JSON.stringify(col)}`);}
  // Launch needs a ship. Build with the button, then a click on the sea.
  await page.click('#waveBtn');assert.equal(await page.evaluate(()=>navyUI.game.phase),'build','no ships, no launch');
  const cells=await openCells(page);const [c1,r1]=cells.find(([c,r])=>c>=5&&c<=8&&r>=10)||cells[0];
  await page.click('#buildBtn');assert.equal(await page.evaluate(()=>navyUI.mode),'build');await page.waitForSelector('#buildBtn.on');
  // clicking the enemy sea is refused
  await clickCell(page,3,3);assert.equal(await page.evaluate(()=>navyUI.game.ships.length),0);
  await clickCell(page,c1,r1);assert.equal(await page.evaluate(()=>navyUI.game.ships.length),1);
  // the new ship's detail sheet opens
  await page.waitForSelector('#shipSheet:not([hidden])');assert.match(await page.locator('#shipTitle').textContent(),/협선 · 1칸/);assert.equal(await page.locator('#partRows .part-row').count(),4);
  // Key B + click another cell, keyboard 1..4 upgrades parts, ship grows to 2 cells.
  await page.keyboard.press('Escape');await page.waitForSelector('#shipSheet',{state:'hidden'});
  await page.keyboard.press('KeyB');const more=(await openCells(page)).filter(([c,r])=>Math.abs(c-c1)>=3&&r<=13);await clickCell(page,more[0][0],more[0][1]);assert.equal(await page.evaluate(()=>navyUI.game.ships.length),2);
  await page.evaluate(()=>{navyUI.game.gold=5000;});const id=await page.evaluate(()=>navyUI.selected);
  for(const k of ['Digit1','Digit3','Digit4'])await page.keyboard.press(k);
  assert.equal(await page.evaluate(i=>navyUI.game.ships.find(s=>s.id===i).size,id),2,'7 part levels → 2 cells');await page.waitForFunction(()=>/중선 · 2칸/.test(document.getElementById('shipTitle').textContent));
  await page.locator('#partRows button[data-part="cannon"]').click();assert.equal(await page.evaluate(i=>navyUI.game.ships.find(s=>s.id===i).parts.cannon,id),2);
  // Recruit a general and put them on this ship from the sheet.
  await page.click('#generalBtn');assert.equal(await page.evaluate(()=>navyUI.game.generals.length),2);assert.equal(await page.locator('#rosterList li').count(),2);
  const uid=await page.evaluate(()=>navyUI.game.generals[1].uid);await page.selectOption('#genSelect',String(uid));
  assert.equal(await page.evaluate(i=>navyUI.game.general(navyUI.game.ships.find(s=>s.id===i)).uid,id),uid);assert.match(await page.locator('#genDesc').textContent(),/공격력 \+\d+%/);
  await page.screenshot({path:path.join(results,'navy-defense-sheet.png')});
  // Grow two ships to the big classes for the screenshots, then launch wave 1 with Space.
  await page.evaluate(()=>{const g=navyUI.game;for(const s of g.ships)for(let k=0;k<14;k++)g.upgrade(s.id,NavyCore.PARTS[k%4]);});
  assert(await page.evaluate(()=>navyUI.game.ships.some(s=>s.size>=3)),'big ship');
  await page.keyboard.press('Escape');await page.keyboard.press('Space');assert.equal(await page.evaluate(()=>navyUI.game.phase),'battle');await page.waitForSelector('#waveBtn:disabled');
  await page.waitForSelector('#buildBtn:disabled');
  await page.evaluate(()=>navyUI.step(60*8));await page.screenshot({path:path.join(results,'navy-defense-battle.png')});
  // Opening a ship during battle freezes the fight until the sheet closes.
  await page.evaluate(i=>{const s=navyUI.game.ships.find(x=>x.id===i);navyUI.tapCell(s.c,s.r);},id);await page.waitForSelector('#shipSheet:not([hidden])');
  const t0=await page.evaluate(()=>navyUI.game.time);await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>navyUI.game.time),t0,'sheet pauses battle');await page.waitForSelector('#moveBtn:disabled');
  await page.click('#shipClose');await page.waitForTimeout(300);assert(await page.evaluate(v=>navyUI.game.time>v,t0),'battle resumes');
  // Speed toggle and pause.
  await page.keyboard.press('KeyF');assert.equal(await page.evaluate(()=>navyUI.speed),2);await page.keyboard.press('KeyF');
  await page.keyboard.press('p');assert(await page.locator('#pauseView').isVisible());const t1=await page.evaluate(()=>navyUI.game.time);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>navyUI.game.time),t1);await page.click('#resumeBtn');
  // Finish the wave: back to build with reward, ships can move again.
  await page.evaluate(()=>{for(let i=0;i<200&&navyUI.game.phase==='battle';i++)navyUI.step(60);});assert.equal(await page.evaluate(()=>[navyUI.game.phase,navyUI.game.wave].join()),'build,1');
  assert.match(await page.locator('#logList').textContent(),/1웨이브 격퇴/);assert.equal(await page.locator('#hudWave').textContent(),'1/20');
  // Move a ship in the build phase.
  await page.evaluate(i=>{const s=navyUI.game.ships.find(x=>x.id===i);navyUI.tapCell(s.c,s.r);},id);await page.click('#moveBtn');const dest=await page.evaluate(i=>{const g=navyUI.game,s=g.ships.find(x=>x.id===i);for(let r=9;r<16;r++)for(let c=0;c<14;c++)if((c!==s.c)&&g.canPlace(c,r,s.size,s.id).ok)return[c,r];},id);
  await clickCell(page,dest[0],dest[1]);assert.deepEqual(await page.evaluate(i=>{const s=navyUI.game.ships.find(x=>x.id===i);return[s.c,s.r];},id),dest);
  // Losing: the base falls, result screen shows, best score saved.
  await page.keyboard.press('Escape');await page.evaluate(()=>{navyUI.game.baseHp=1;navyUI.game.startWave();for(const s of navyUI.game.ships)s.down=true;for(let i=0;i<120&&navyUI.game.phase==='battle';i++)navyUI.step(60);});
  await page.waitForSelector('#resultView:not([hidden])');assert.match(await page.locator('#resultKicker').textContent(),/DEFEAT/);assert.equal(await page.locator('#resultStats>div').count(),6);
  assert(Number(await page.evaluate(()=>localStorage.getItem('navyDefenseBest')))>0);await page.screenshot({path:path.join(results,'navy-defense-result.png')});
  assert.deepEqual(errors,[]);await ctx.close();

  // Phone: whole column under the header, no sideways scroll, taps build and open the sheet.
  const phone=await browser.newContext({...devices['iPhone 13']});await prep(phone);const mp=await phone.newPage(),merr=[];mp.on('pageerror',e=>merr.push(e.message));
  await mp.goto(url);await mp.waitForFunction(()=>window.navyUI);assert(await mp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await mp.locator('#startBtn').tap();await mp.waitForTimeout(100);
  const col=await mp.locator('.nd-col').boundingBox(),head=await mp.evaluate(()=>document.querySelector('site-header').getBoundingClientRect().bottom);
  assert(col.width<=390&&col.y>=head-1&&col.y+col.height<=mp.viewportSize().height+2,`whole column visible under the header: ${JSON.stringify(col)} head ${head}`);
  const bb=await mp.locator('#buildBtn').boundingBox();assert(bb.height>=44,'thumb-sized buttons');
  await mp.locator('#buildBtn').tap();const pc=(await openCells(mp)).find(([c,r])=>r>=10)||(await openCells(mp))[0];const pt=await cellPoint(mp,pc[0],pc[1]);await mp.touchscreen.tap(pt.x,pt.y);
  assert.equal(await mp.evaluate(()=>navyUI.game.ships.length),1,'tap builds');await mp.waitForSelector('#shipSheet:not([hidden])');
  const sheet=await mp.locator('#shipSheet').boundingBox(),stage=await mp.locator('#stage').boundingBox();assert(sheet.y>=stage.y-1&&sheet.y+sheet.height<=stage.y+stage.height+1,'sheet inside the board');
  await mp.locator('#partRows button[data-part="archer"]').tap();assert.equal(await mp.evaluate(()=>navyUI.game.ships[0].parts.archer),2);
  await mp.locator('#shipClose').tap();await mp.evaluate(()=>{const g=navyUI.game;g.gold=4000;for(const [c,r] of [[2,12],[11,12],[6,14]])g.buildShip(c,r);for(const s of g.ships)for(let k=0;k<4+s.id%9;k++)g.upgrade(s.id,NavyCore.PARTS[k%4]);});
  await mp.locator('#waveBtn').tap();await mp.evaluate(()=>navyUI.step(60*10));await mp.screenshot({path:path.join(results,'navy-defense-phone.png')});
  assert.equal(await mp.evaluate(()=>navyUI.game.phase),'battle');assert.deepEqual(merr,[]);await phone.close();

  if(process.env.UPDATE_SHARE_IMAGES==='1'){
   const sp=await browser.newPage({viewport:{width:1200,height:900}});await sp.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());await sp.goto(url);await sp.waitForFunction(()=>window.navyUI);await sp.click('#startBtn');
   await sp.evaluate(()=>{const g=navyUI.game;g.gold=1e5;const spots=[[3,9],[6,10],[9,9],[12,11],[1,12],[7,13]];spots.forEach(([c,r],i)=>{const s=g.buildShip(c,r).ship;if(!s)return;for(let k=0;k<[16,12,9,6,3,14][i];k++)g.upgrade(s.id,NavyCore.PARTS[k%4]);});for(let i=0;i<4;i++)g.drawGeneral();g.generals.forEach((x,i)=>g.ships[i]&&g.assignGeneral(g.ships[i].id,x.uid));g.wave=4;g.startWave();navyUI.step(60*12);navyUI.paused=true;});
   await sp.waitForTimeout(200);const shot=Buffer.from((await sp.evaluate(()=>document.getElementById('seaCanvas').toDataURL('image/png'))).split(',')[1],'base64');
   await sp.setViewportSize({width:1200,height:630});
   await sp.setContent(`<body style="margin:0;width:1200px;height:630px;background:linear-gradient(120deg,#0b1626,#173450);display:flex;align-items:center;gap:56px;font-family:'Malgun Gothic',sans-serif;color:#fff;overflow:hidden"><img src="data:image/png;base64,${shot.toString('base64')}" style="height:630px;margin-left:110px;box-shadow:0 0 60px #0008"><div><div style="color:#ffd27a;letter-spacing:.2em;font-size:18px;font-weight:700">JOSEON NAVY DEFENSE</div><h1 style="font-size:60px;margin:16px 0;letter-spacing:-.03em">학익진 디펜스</h1><p style="font-size:28px;color:#b8c9dc;line-height:1.55;margin:0">판옥선을 키워 거북선으로<br>왜군 함대 20웨이브를 막아라</p></div></body>`);
   fs.mkdirSync(path.join(root,'assets/games/navy-defense'),{recursive:true});await sp.screenshot({path:path.join(root,'assets/games/navy-defense/share.png')});
  }
  console.log('PASS: menu/difficulty, build button + sea click, enemy sea refused, ship sheet, key upgrades + growth to 2 cells, general recruit + board, launch, no build in battle, sheet pauses battle, speed, pause, wave clear, move ship, defeat/result/best, phone layout + tap build + sheet');
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
