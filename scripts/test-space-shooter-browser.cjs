// 비행기 게임 브라우저 검증: node scripts/test-space-shooter-browser.cjs
// 오프라인이면 TAILWIND_LOCAL_CSS에 미리 만든 CSS 경로를 준다.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
(async () => {
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    try {
      res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' })[path.extname(file)] || 'application/octet-stream');
      res.end(fs.readFileSync(file));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser, n = 0;
  const pass = name => { n += 1; console.log(`PASS ${n}. ${name}`); };
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : {}) });
    const open = async (viewport) => {
      const page = await browser.newPage({ viewport });
      page.errors = []; page.on('pageerror', e => page.errors.push(e.message));
      await page.route(/googletagmanager|googlesyndication|google-analytics/, route => route.abort());
      if (process.env.TAILWIND_LOCAL_CSS) await page.route(/cdn\.tailwindcss\.com/, route => route.fulfill({ contentType: 'text/javascript', body: `document.head.appendChild(Object.assign(document.createElement('style'),{textContent:${JSON.stringify(fs.readFileSync(process.env.TAILWIND_LOCAL_CSS, 'utf8'))}}));` }));
      await page.route('**/scripts/game-ranking.js*', route => route.fulfill({ contentType: 'text/javascript', body: 'export function initializeGameRanking(o){window.__ranking=o}' }));
      await page.addInitScript(() => { window.__scores = []; window.addEventListener('partygame:score', e => window.__scores.push(e.detail)); });
      await page.goto(`http://127.0.0.1:${server.address().port}/arcade/space-shooter.html`);
      await page.waitForFunction(() => window.ShooterGame);
      return page;
    };
    const page = await open({ width: 1280, height: 1000 });
    const run = (fn, arg) => page.evaluate(fn, arg);

    assert.equal(await run(() => ShooterGame.state), 'title');
    assert.deepEqual(await run(() => ({ gameId: window.__ranking.gameId, gameName: window.__ranking.gameName })), { gameId: 'space-shooter', gameName: '1945EX' });
    assert.equal(await page.locator('h1').count(), 1);
    assert.equal(await page.locator('#gameOverlay').isVisible(), true);
    pass('대기 화면과 순위 연결');

    // FLUX 그림: 기체·이펙트 그림이 모두 받아지고, 기체 그림 캐시가 그 그림으로 만들어진다.
    await page.waitForFunction(() => window.ShooterArt && ShooterArt.ready, null, { timeout: 15000 });
    assert.deepEqual(await run(() => [...ShooterArt.planes, ...ShooterArt.effects].filter(name => !ShooterArt.get(name))), []);
    assert.equal(await run(() => ShooterArt.planes.every(name => ShooterSprites.has(name))), true);
    pass('FLUX 기체·이펙트 그림을 모두 불러온다');

    await page.locator('.ship-choice[data-ship="speed"]').click();
    await page.locator('#overlayStartBtn').click();
    assert.deepEqual(await run(() => [ShooterGame.state, ShooterGame.run.ship, ShooterGame.run.wave, ShooterGame.run.lives]), ['playing', 'speed', 1, 3]);
    assert.equal(await page.locator('#gameOverlay').isVisible(), false);
    pass('기체를 고르고 출격');

    await run(() => ShooterGame.freeze(true));   // 이후는 직접 시간을 진행한다
    const tick = (seconds) => run(s => { for (let i = 0; i < Math.round(s * 60); i += 1) ShooterGame.update(1 / 60); ShooterGame.draw(); }, seconds);

    await run(() => { const G = ShooterGame.run; G.plan.events = []; G.planI = 0; G.enemies = []; ShooterGame.spawn('grunt', G.player.x, 300, { move: 'hover', holdY: 300 }).hp = 3; });
    await tick(1.5);
    assert.deepEqual(await run(() => { const G = ShooterGame.run; return [G.kills, G.chain >= 1, G.score > 0, G.shots.length > 0]; }), [1, true, true, true]);
    pass('자동 발사로 격추하면 점수와 연쇄가 오른다');

    await run(() => { const G = ShooterGame.run; G.plan = { boss: false, events: [{ t: 99, type: 'grunt', x: 0, y: 0 }] }; G.planI = 0; G.planT = 0; G.gems = []; G.items = [{ x: G.player.x, y: G.player.y - 30, kind: 'power', age: 0, cycle: ['spread'] }]; });
    await tick(.5);
    assert.equal(await run(() => ShooterGame.run.level), 2);
    await run(() => { const G = ShooterGame.run; G.runes = [null, null, null, null, null]; G.items = [{ x: G.player.x, y: G.player.y - 30, kind: 'rune', age: 1.5, cycle: ['frost', 'shock', 'acid'] }]; });   // 1.4초가 지나 두 번째 속성으로 바뀐 상자
    await tick(.4);
    assert.deepEqual(await run(() => [ShooterGame.run.runes[0]?.id, ShooterGame.run.weapon]), ['shock', 'chain']);   // 전격 미사일이 된다
    await run(() => { ShooterGame.run.runes = [null, null, null, null, null]; });
    pass('파워 아이템과 속성 상자');

    await run(() => { const G = ShooterGame.run; G.player.invuln = 0; G.level = 3; G.chain = 9; G.bullets = [{ x: G.player.x, y: G.player.y, vx: 0, vy: 0, r: 5 }]; });
    await tick(.05);
    assert.deepEqual(await run(() => { const G = ShooterGame.run; return [G.lives, G.level, G.chain, G.bullets.length, G.player.invuln > 1]; }), [2, 2, 0, 0, true]);
    await run(() => { const G = ShooterGame.run; G.bullets = [{ x: G.player.x, y: G.player.y, vx: 0, vy: 0, r: 5 }]; });
    await tick(.05);
    assert.equal(await run(() => ShooterGame.run.lives), 2);
    pass('피격하면 라이프와 화력이 줄고 잠시 무적이 된다');

    await run(() => { const G = ShooterGame.run; G.player.invuln = 0; G.shield = true; ShooterGame.hitPlayer(); });
    assert.deepEqual(await run(() => [ShooterGame.run.lives, ShooterGame.run.shield]), [2, false]);
    pass('방어막은 한 번 막아 준다');

    await run(() => { const G = ShooterGame.run; G.player.invuln = 0; G.gems = []; G.bullets = Array.from({ length: 12 }, (_, i) => ({ x: 40 + i * 30, y: 200, vx: 0, vy: 0, r: 5 })); ShooterGame.spawn('grunt', 100, 200, { move: 'hover', holdY: 200 }); });
    await page.keyboard.press('KeyB');
    assert.deepEqual(await run(() => { const G = ShooterGame.run; return [G.bombs, G.bullets.length, G.gems.length >= 12, G.player.invuln > 0]; }), [1, 0, true, true]);
    assert.match(await page.locator('#bombBtn').textContent(), /1/);
    pass('봄은 적탄을 보석으로 바꾼다');

    // 파워 6단계는 EX(날개 미사일)
    await run(() => { const G = ShooterGame.run; G.enemies = []; G.level = 5; G.runes = [null, null, null, null, null]; ShooterGame.give('power'); });
    assert.equal(await run(() => ShooterGame.run.level), 6);
    await run(() => ShooterGame.give('power'));
    assert.equal(await run(() => ShooterGame.run.level), 6);
    pass('파워 단계와 EX');

    // 속성 특성이 한 발에 겹친다: 전격은 옆 적으로, 화염은 폭발로 닿는다.
    await run(() => { const G = ShooterGame.run; G.shots = []; G.level = 1; G.pilotLevel = 6; G.runes = [{ id: 'shock', at: 1, lv: 2 }, null, null, null, null]; G.player.x = 240; const a = ShooterGame.spawn('armored', 240, 300, { move: 'hover', holdY: 300, leaveAt: 99 }), b = ShooterGame.spawn('armored', 300, 280, { move: 'hover', holdY: 280, leaveAt: 99 }); a.hp = a.maxHp = b.hp = b.maxHp = 900; a.fire = b.fire = 99; });
    await tick(1);
    assert.ok(await run(() => ShooterGame.run.enemies.every(e => e.hp < 900)));   // 전류가 옆의 적으로 옮겨 붙었다
    await run(() => { const G = ShooterGame.run; G.runes = [{ id: 'fire', at: 1, lv: 3 }, null, null, null, null]; G.shots = []; G.enemies.forEach((e, i) => { e.hp = 900; e.burn = null; e.chill = null; e.acid = null; e.x = 240 + i * 45; e.y = 300; e.move = 'still'; e.speed = 0; }); });
    await tick(1.5);
    assert.ok(await run(() => ShooterGame.run.enemies.every(e => e.hp < 900)));   // 폭발이 옆의 적까지 닿았다
    await run(() => { const G = ShooterGame.run; G.runes = [{ id: 'fire', at: 1, lv: 1 }, { id: 'frost', at: 2, lv: 2 }, { id: 'acid', at: 3, lv: 1 }, null, null]; });
    assert.deepEqual(await run(() => { const s = ShooterCore.missiles(1, ShooterGame.runeSetup())[0]; return [s.splash > 0, s.pierce, s.homing > 0]; }), [true, 2, true]);
    pass('속성 특성이 한 미사일에 겹친다');

    for (const rune of [null, ...await run(() => ShooterCore.RUNE_KEYS)]) {
      const left = await run(r => { const G = ShooterGame.run; G.runes = [r ? { id: r, at: 1, lv: 1 } : null, null, null, null, null]; G.bombs = 1; G.shots = []; G.player.invuln = 0; G.player.x = 240; G.player.y = 540; G.enemies = []; for (const x of [200, 280]) { const e = ShooterGame.spawn('armored', x, 300, { move: 'hover', holdY: 300 }); e.hp = e.maxHp = 900; e.fire = 99; } ShooterGame.useBomb(); return G.bombs; }, rune);
      assert.equal(left, 0, rune);
      assert.ok(await run(() => ShooterGame.run.fx.some(f => f.name === 'fx_bomb')), rune);   // 봄 그림 이펙트
      await tick(1.6);
      assert.ok(await run(() => ShooterGame.run.enemies.some(e => e.hp < 885)), rune);   // 기본 피해 15보다 더 들어갔다
    }
    await run(() => { const G = ShooterGame.run; G.enemies = []; G.bullets = []; G.bombs = 2; G.gems = []; G.runes = [null, null, null, null, null]; G.beam = null; G.storm = null; });
    pass('속성마다 다른 봄');

    // 비행사 레벨과 속성 각인
    const runeIds = () => run(() => ShooterGame.run.runes.map(r => r && `${r.id}${r.lv}`));
    await run(() => { const G = ShooterGame.run; G.pilotLevel = 1; G.xp = 0; G.runes = [null, null, null, null, null]; ShooterGame.give('rune', 'fire'); ShooterGame.give('rune', 'fire'); });
    assert.deepEqual(await runeIds(), ['fire2', null, null, null, null]);   // 가진 속성은 강화
    await run(() => ShooterGame.give('rune', 'frost'));
    assert.deepEqual(await run(() => [ShooterGame.state, ShooterGame.pendingRune, document.querySelectorAll('#upgradeChoices button').length]), ['socket', 'frost', 2]);   // 칸이 가득: 뺄 속성을 고른다
    await page.locator('#upgradeChoices button').last().click();   // 새 속성 버리기
    assert.deepEqual([await run(() => ShooterGame.state), await runeIds()], ['playing', ['fire2', null, null, null, null]]);
    await run(() => ShooterGame.give('rune', 'frost'));
    await page.keyboard.press('Digit1');   // 화염 빼기
    assert.deepEqual(await runeIds(), ['frost1', null, null, null, null]);
    assert.deepEqual(await run(() => { const G = ShooterGame.run; ShooterGame.xp(ShooterCore.xpToNext(1) + ShooterCore.xpToNext(2)); return [G.pilotLevel, ShooterCore.runeSlotsOpen(G.pilotLevel)]; }), [3, 2]);
    assert.deepEqual(await run(() => { ShooterGame.give('rune', 'fire'); return ShooterGame.runeSetup().synergies; }), ['steam']);
    await run(() => { const G = ShooterGame.run; G.enemies = []; G.shots = []; G.bullets = []; const e = ShooterGame.spawn('armored', G.player.x, 260, { move: 'hover', holdY: 260, leaveAt: 99 }); e.hp = e.maxHp = 400; e.fire = 99; });
    await tick(.6);
    assert.deepEqual(await run(() => { const e = ShooterGame.run.enemies[0]; return [e.burn?.t > 0, e.steamT !== undefined]; }), [true, true]);   // 불타고, 증기 폭발이 났다
    await run(() => { const G = ShooterGame.run; G.enemies = []; G.shots = []; G.runes = [{ id: 'shard', at: 1, lv: 1 }, { id: 'acid', at: 2, lv: 1 }, null, null, null]; const e = ShooterGame.spawn('grunt', G.player.x, 300, { move: 'hover', holdY: 300 }); e.hp = 1; });
    await tick(.4);
    assert.ok(await run(() => ShooterGame.run.shots.some(s => s.runeShard)));   // 파편이 튀었다
    // 다섯 속성: 네 속성 조합(5초)과 다섯 속성 조합(8초)이 저절로 터진다
    await run(() => { const G = ShooterGame.run; G.enemies = []; G.shots = []; G.pilotLevel = 15; G.runes = ShooterCore.RUNE_KEYS.map((id, i) => ({ id, at: i, lv: 3 })); G.quadT = .1; G.quintT = .1; const e = ShooterGame.spawn('armored', 120, 200, { move: 'hover', holdY: 200, leaveAt: 99 }); e.hp = e.maxHp = 5000; e.fire = 99; G.player.x = 400; });
    await tick(.3);
    assert.deepEqual(await run(() => { const G = ShooterGame.run, e = G.enemies[0]; return [G.quadT > 4, G.quintT > 7, e.hp < 5000, e.chill?.t > 0, e.acid?.n > 0]; }), [true, true, true, true, true]);
    await run(() => { const G = ShooterGame.run; G.enemies = []; G.shots = []; G.runes = [null, null, null, null, null]; G.pilotLevel = 1; G.xp = 0; });
    pass('비행사 레벨이 오르면 속성 칸이 열리고 조합 효과가 난다');

    await page.keyboard.press('KeyP');
    assert.equal(await run(() => ShooterGame.state), 'paused');
    assert.equal(await page.locator('#quitBtn').isVisible(), true);
    const before = await run(() => ShooterGame.run.time);
    await tick(.5);
    assert.equal(await run(() => ShooterGame.run.time), before);
    await page.keyboard.press('KeyP');
    assert.equal(await run(() => ShooterGame.state), 'playing');
    pass('일시정지 중에는 시간이 멈춘다');

    await run(() => { const G = ShooterGame.run; G.enemies = []; G.bullets = []; ShooterGame.startWave(5); G.player.invuln = 999; G.level = 1; });
    await tick(6);
    assert.deepEqual(await run(() => { const b = ShooterGame.run.boss; return [b.kind, b.entering]; }), ['destroyer', false]);
    await run(() => { ShooterGame.run.boss.hp = 0; });
    await tick(4);
    assert.equal(await run(() => ShooterGame.state), 'upgrade');
    assert.equal(await page.locator('.upgrade-card').count(), 3);
    const scoreBefore = await run(() => ShooterGame.run.score);
    assert.ok(scoreBefore >= 7500);
    await page.keyboard.press('Digit2');
    assert.deepEqual(await run(() => [ShooterGame.state, ShooterGame.run.wave, Object.keys(ShooterGame.run.owned).length]), ['playing', 6, 1]);
    pass('보스 격파 후 강화를 고르면 다음 웨이브');

    await run(() => { const G = ShooterGame.run; G.enemies = []; G.bullets = []; G.plan = { boss: false, events: [] }; G.planI = 0; G.waveHits = 0; });
    await tick(.1);
    assert.equal(await run(() => ShooterGame.run.wave), 7);
    pass('적을 모두 정리하면 다음 웨이브');

    await run(() => { const G = ShooterGame.run; G.player.invuln = 0; G.shield = false; G.lives = 1; G.score = 4321; ShooterGame.hitPlayer(); });
    await tick(2);
    assert.equal(await run(() => ShooterGame.state), 'over');
    assert.deepEqual(await run(() => window.__scores), [{ gameId: 'space-shooter', score: 4321, wave: 7 }]);
    assert.equal(await run(() => localStorage.getItem('spaceShooterBest')), '4321');
    assert.match(await page.locator('#overlayTitle').textContent(), /게임 오버/);
    pass('게임 오버에 점수를 한 번만 보내고 최고 기록을 저장');

    await page.keyboard.press('Enter');
    assert.deepEqual(await run(() => [ShooterGame.state, ShooterGame.run.score, ShooterGame.run.wave]), ['playing', 0, 1]);
    pass('다시 출격');

    // 세 속성 조합으로 격추를 많이 해도 오류가 나지 않는다(예전에는 조합 폭발에서 오류가 나 게임이 멈췄다).
    const triadKills = await run(() => {
      const S = ShooterGame, G = S.run; let err = null;
      S.xp(3000); while (S.state === 'socket') S.pickSocket(0); for (const id of ['fire', 'frost', 'shock', 'shard']) S.give('rune', id);
      while (S.state === 'socket') S.pickSocket(0);
      for (let i = 0; i < 400 && !err; i += 1) { try { const e = S.spawn('grunt', 60 + (i % 9) * 45, 200, { move: 'still', speed: 0 }); e.hp = 1; G.player.invuln = 5; S.update(1 / 60); } catch (x) { err = String(x && x.stack || x); } }
      const out = { err, triads: S.runeSetup().triads.length, kills: G.kills }; S.start('balanced'); return out;
    });
    assert.equal(triadKills.err, null); assert.ok(triadKills.triads >= 1, JSON.stringify(triadKills));
    pass('세 속성 조합으로 400기 격추해도 오류 없음');
    // 2분 자동 진행: 값이 깨지거나 개체가 한도를 넘지 않는지 본다.
    const sim = await run(() => {
      const S = ShooterGame; let maxBullets = 0, maxParticles = 0, sockets = 0, restarts = 0;
      for (let i = 0; i < 120 * 60; i += 1) {
        if (S.state === 'over') { S.start('balanced'); restarts += 1; }
        if (S.state === 'upgrade') { S.pickUpgrade('damage'); continue; }
        if (S.state === 'socket') { S.pickSocket(0); sockets += 1; continue; }
        const G = S.run; G.player.x = 240 + Math.sin(i / 40) * 180; if (i % 600 === 0) G.player.invuln = 6;
        S.update(1 / 60); if (i % 30 === 0) S.draw();
        maxBullets = Math.max(maxBullets, G.bullets.length); maxParticles = Math.max(maxParticles, G.particles.length);
      }
      const G = S.run; return { maxBullets, maxParticles, finite: [G.player.x, G.player.y, G.score, G.time].every(Number.isFinite), wave: G.wave, sockets, runes: G.runes.filter(Boolean).map(r => r.id + r.lv).join(' '), level: G.pilotLevel, restarts };
    });
    assert.ok(sim.finite && sim.maxBullets <= 260 && sim.maxParticles <= 300, JSON.stringify(sim));
    pass(`2분 자동 진행 (웨이브 ${sim.wave}, 레벨 ${sim.level}, 속성 ${sim.runes || '없음'}, 칸 고르기 ${sim.sockets}번, 다시 시작 ${sim.restarts}번, 적탄 최대 ${sim.maxBullets})`);
    assert.deepEqual(page.errors, []);
    pass('스크립트 오류 없음');

    const phone = await open({ width: 360, height: 740 });
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    const box = await phone.locator('#gameCanvas').boundingBox();
    assert.ok(Math.abs(box.height / box.width - 4 / 3) < .02);
    { const b = await phone.locator('#bombBtn').boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, 'bombBtn'); }
    // Shared game menu (scripts/game-ui.js): pause, sound, ranking, guide, full screen, all finger-sized and on one row.
    const menuBoxes = await phone.locator('game-menu .gm-btn').evaluateAll(list => list.map(b => b.getBoundingClientRect().toJSON()));
    assert.equal(menuBoxes.length, 5);
    for (const b of menuBoxes) assert.ok(b.width >= 44 && b.height >= 44, 'menu button size');
    assert.equal(new Set(menuBoxes.map(b => Math.round(b.top))).size, 1, 'menu on one row');
    await phone.locator('#overlayStartBtn').click();
    await phone.evaluate(() => { ShooterGame.freeze(true); ShooterGame.run.player.x = 240; ShooterGame.run.player.y = 500; });
    await phone.locator('#gameCanvas').dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 7, clientX: box.x + 100, clientY: box.y + 300 });
    await phone.locator('#gameCanvas').dispatchEvent('pointermove', { pointerType: 'touch', pointerId: 7, clientX: box.x + 40, clientY: box.y + 300 });
    await phone.evaluate(() => { for (let i = 0; i < 30; i += 1) ShooterGame.update(1 / 60); });
    const moved = await phone.evaluate(() => ShooterGame.run.player.x);
    assert.ok(Math.abs(moved - (240 - 60 * 480 / box.width)) < 3, String(moved));
    assert.deepEqual(phone.errors, []);
    pass('휴대폰 폭에서 넘침 없이 터치 드래그로 이동');
    console.log(`space-shooter browser: ${n} checks passed`);
  } finally { await browser?.close(); server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
