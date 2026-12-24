/* 1945EX(비행기 게임) 본체: 진행, 입력, 그리기, 소리. 규칙은 space-shooter-core.js, 기체 그림은 shooter-sprites.js. */
(function () {
  'use strict';
  const C = window.ShooterCore, Sprites = window.ShooterSprites, Art = window.ShooterArt, { W, H, clamp } = C;
  const el = id => document.getElementById(id);
  const canvas = el('gameCanvas'), ctx = canvas.getContext('2d');
  const overlay = el('gameOverlay'), overlayTitle = el('overlayTitle'), overlayText = el('overlayText');
  const shipPanel = el('shipChoicePanel'), upgradePanel = el('upgradeChoices'), startBtn = el('overlayStartBtn'), quitBtn = el('quitBtn');
  const rand = (a, b) => a + Math.random() * (b - a);
  const store = {
    get(key, fallback) { try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem(key, String(value)); } catch {} }
  };

  let state = 'title';            // title | playing | paused | upgrade | over
  let G = null, clock = 0, pixelScale = 1;
  let selectedShip = C.SHIPS[store.get('spaceShooterShip', '')] ? store.get('spaceShooterShip') : 'balanced';
  let best = Math.max(0, Number(store.get('spaceShooterBest', 0)) || 0);
  let muted = store.get('spaceShooterMuted', 'false') === 'true';
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduced = motionQuery.matches;
  motionQuery.addEventListener?.('change', event => { reduced = event.matches; });
  const keys = {};
  const pointer = { active: false, touch: false, id: null, x: 0, y: 0, anchorX: 0, anchorY: 0, shipX: 0, shipY: 0 };
  const stars = Array.from({ length: 80 }, () => { const layer = Math.floor(Math.random() * 3); return { x: Math.random() * W, y: Math.random() * H, speed: 28 + layer * 46, size: 1 + layer }; });

  // ---------- 소리: 파일 없이 합성음만 쓴다 ----------
  let audio = null, master = null, voices = 0, lastShot = 0, lastGem = 0;
  function ensureAudio() {
    if (audio || muted) return;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try { audio = new Ctor(); master = audio.createGain(); master.gain.value = .3; master.connect(audio.destination); } catch { audio = null; }
  }
  const SOUNDS = { shot: [700, .04, .012, 'square'], gem: [1250, .05, .03, 'sine'], hit: [95, .3, .1, 'sawtooth'], kill: [210, .1, .05, 'triangle'], power: [660, .2, .06, 'sine'], bomb: [70, .6, .12, 'sawtooth'], boss: [55, .9, .12, 'sawtooth'], pick: [520, .08, .04, 'sine'] };
  function sfx(kind) {
    if (kind !== 'shot' && kind !== 'gem') rec('sfx', arguments);
    if (muted || !audio || audio.state !== 'running' || voices >= 8) return;
    const t = audio.currentTime;
    if (kind === 'shot') { if (t - lastShot < .09) return; lastShot = t; }
    if (kind === 'gem') { if (t - lastGem < .05) return; lastGem = t; }
    const [frequency, duration, volume, type] = SOUNDS[kind], osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type; osc.frequency.setValueAtTime(frequency, t);
    osc.frequency.exponentialRampToValueAtTime(frequency * (kind === 'power' || kind === 'gem' ? 1.6 : .45), t + duration);
    gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(volume, t + .008); gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(gain); gain.connect(master); voices += 1;
    osc.onended = () => { voices -= 1; osc.disconnect(); gain.disconnect(); };
    osc.start(t); osc.stop(t + duration + .02);
  }

  // ---------- 함께 하기(2인 협동): 기체마다 자기 몫(위치·무기·단계·봄)을 갖고, 규칙은 G.player 등을 바꿔 끼워 그대로 돌린다 ----------
  let net = null;   // { conn, host, me, ev[], last, posT }
  const PER = ['player', 'ship', 'weapon', 'level', 'optionT', 'muzzle', 'ghostT', 'beam', 'storm', 'bombs', 'shield', 'runes', 'quadT', 'quintT'];
  function swapTo(c) { const o = G.curPilot; if (o) for (const k of PER) o[k] = G[k]; G.curPilot = c; for (const k of PER) G[k] = c[k]; }
  function asPilot(c, fn) { if (!G.pilots || !c || c === G.curPilot) return fn(); const prev = G.curPilot; swapTo(c); try { return fn(); } finally { swapTo(prev); } }
  function eachPilot(fn) { if (!G.pilots) return fn(); for (const c of G.pilots) if (!c.gone) asPilot(c, fn); }
  const myPid = () => net && !net.host ? net.me : 0;
  const isLocal = () => !G.pilots || G.curPilot.pid === myPid();
  function nearestShip(x, y) { if (!G.pilots) return G.player; let best = G.player, bd = Infinity; eachPilot(() => { const q = G.player; if (q.dead > 0) return; const d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q; } }); return best; }
  /** 손님 화면에서도 같은 효과가 나도록 방장 쪽 효과 호출을 적어 둔다. */
  function rec(name, args) { if (net && net.host && net.ev.length < 260) net.ev.push([name, ...args]); }

  // ---------- 진행 ----------
  function newRun(ship) {
    return {
      ship, score: 0, wave: 0, lives: C.SHIPS[ship].lives, bombs: 2, weapon: 'vulcan', level: 1, shield: false, owned: {},
      pilotLevel: 1, xp: 0, runes: [null, null, null, null, null], runeAt: 0, quadT: 5, quintT: 8,
      chain: 0, chainT: 0, bestChain: 0, kills: 0, hits: 0, grazes: 0, time: 0, drought: 0, waveHits: 0,
      player: { x: W / 2, y: H - 90, invuln: 2, cooldown: 0, tilt: 0, dead: 0 },
      shots: [], enemies: [], bullets: [], items: [], gems: [], particles: [], blasts: [], rings: [], texts: [], arcs: [], fx: [], scorePop: 0, muzzle: 0, optionT: 0, delayed: [], ghosts: [], hitstop: 0, ghostT: 0, critT: 0, beam: null, storm: null,
      boss: null, bossDeath: 0, plan: null, planT: 0, planI: 0, pause: 0, banner: '', bannerT: 0, shake: 0, flash: 0, hurt: 0, ended: false
    };
  }
  function announce(text) { rec('announce', arguments); G.banner = text; G.bannerT = 2.2; }
  function startWave(number) {
    G.wave = number; G.plan = C.wavePlan(number); G.planT = 0; G.planI = 0; G.waveHits = 0;
    announce(G.plan.boss ? `WARNING · ${C.bossKindFor(number).name}` : `WAVE ${number}`);
    if (G.plan.boss) sfx('boss');
    say(G.plan.boss ? `웨이브 ${number} 보스 ${C.bossKindFor(number).name} 등장` : `웨이브 ${number}`);
  }
  // 그림을 받는 중이면 다 받아질 때까지(최대 10초) 시작을 미룬다.
  let startWaiting = false;
  function startGame() {
    if (Art && Art.pending) {
      if (startWaiting) return;
      startWaiting = true; const label = startBtn.textContent; startBtn.textContent = '⏳ …'; startBtn.disabled = true;
      const wait = () => { if (Art.pending) { setTimeout(wait, 100); return; } startWaiting = false; startBtn.textContent = label; startBtn.disabled = false; if (state === 'title' || state === 'over') startGame(); };
      wait(); return;
    }
    ensureAudio(); audio?.resume?.();
    G = newRun(selectedShip); state = 'playing'; pointer.active = false;
    Object.keys(keys).forEach(key => delete keys[key]);
    startWave(1); showOverlay(null); syncControls();
    canvas.focus({ preventScroll: true });
  }
  function togglePause() {
    if (net) return;
    if (state === 'playing') { state = 'paused'; showOverlay('pause'); }
    else if (state === 'paused') { state = 'playing'; showOverlay(null); canvas.focus({ preventScroll: true }); }
    syncControls();
  }
  function toTitle() { if (net) leaveNet(); state = 'title'; G = null; showOverlay('title'); syncControls(); }
  function endRun() {
    if (!G || G.ended) return;
    G.ended = true; state = 'over';
    if (G.score > best) { best = G.score; store.set('spaceShooterBest', best); }
    window.dispatchEvent(new CustomEvent('partygame:score', { detail: { gameId: 'space-shooter', score: G.score, wave: G.wave } }));
    showOverlay('over'); syncControls();
  }

  function addScore(points, x, y, color) {
    const earned = Math.round(points * C.chainMultiplier(G.chain));
    G.score += earned;
    if (x !== undefined) floatText(`+${earned.toLocaleString('en-US')}`, x, y, color || '#fde68a');
    return earned;
  }
  function floatText(text, x, y, color) { rec('floatText', arguments); if (G.texts.length >= 24) G.texts.shift(); G.texts.push({ text, x: clamp(x, 50, W - 50), y, color, life: .9 }); }
  function burst(x, y, color, count, speed = 200) {
    rec('burst', arguments);
    const n = Math.min(reduced ? Math.min(count, 4) : count, 280 - G.particles.length);
    for (let i = 0; i < n; i += 1) { const a = rand(0, Math.PI * 2), s = rand(40, speed); G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(.3, .7), color, size: rand(2, 4) }); }
    if (count >= 10 && !reduced) {
      const r = Math.min(110, 16 + count * 1.3);
      if (G.blasts.length >= 30) G.blasts.shift(); G.blasts.push({ x, y, color, r, life: .28 });
      // 폭발 그림: 섬광 → 불덩이 → 불꽃 고리 → 연기
      addFx('fx_boom0', x, y, r * 1.2, { life: .14, grow: .7 });
      addFx('fx_boom1', x, y, r * 1.35, { life: .4, grow: .55 });
      if (count >= 16) { addFx('fx_boom2', x, y, r * 1.5, { life: .5, grow: .8, delay: .07 }); addFx('fx_smoke', x, y, r * 1.1, { life: .95, grow: .9, alpha: .5, delay: .14, vy: -16 }); }
    }
  }
  /** FLUX 이펙트 그림 하나를 띄운다(그림이 없으면 아무것도 안 한다). o: life 초, grow 커지는 비율, spin 회전, alpha, delay 대기, vy 떠오름 */
  function addFx(name, x, y, size, o = {}) {
    if (reduced || !Art || !Art.get(name) || !G) return;
    if (G.fx.length >= 80) G.fx.shift();
    const life = o.life || .4;
    G.fx.push({ name, x, y, size, life, max: life, grow: o.grow ?? .5, spin: o.spin ?? 0, rot: o.rot ?? rand(0, Math.PI * 2), alpha: o.alpha ?? 1, delay: o.delay || 0, vy: o.vy || 0 });
  }
  /** addFx를 손님 화면에도 보낸다. burst처럼 이미 보내는 효과 안에서는 addFx를 쓴다. */
  function fxAt(name, x, y, size, o) { rec('fxAt', arguments); addFx(name, x, y, size, o); }
  const RUNE_FX = { fire: 'fx_fire', frost: 'fx_frost', shock: 'fx_bolt', acid: 'fx_acid', shard: 'fx_shard' };
  function stepFx(dt) { for (const f of G.fx) { if (f.delay > 0) f.delay -= dt; else f.life -= dt; f.y += f.vy * dt; } G.fx = G.fx.filter(f => f.life > 0); }
  function debris(x, y, count) {
    rec('debris', arguments);
    if (reduced) return;
    for (let i = 0; i < count && G.particles.length < 280; i += 1) { const a = rand(0, Math.PI * 2), s = rand(50, 170); G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(.5, .95), color: i % 2 ? '#94a3b8' : '#475569', size: rand(3, 6), shard: true, spin: rand(-9, 9) }); }
    if (count >= 5) addFx('fx_debris', x, y, 30 + count * 4, { life: .75, grow: 1, spin: rand(-2.5, 2.5), alpha: .95 });
  }
  function ring(x, y, max, color) { rec('ring', arguments); if (reduced) return; if (G.rings.length >= 24) G.rings.shift(); G.rings.push({ x, y, max, color, life: .35 }); if (max >= 80) addFx('fx_shock', x, y, max * .45, { life: .38, grow: 3.6, alpha: .75 }); }
  function shake(amount) { rec('shake', arguments); if (!reduced) G.shake = Math.max(G.shake, amount); }
  function dropItem(x, y, kind) {
    // 속성 상자는 속성 5종 가운데 세 가지를 돌아가며 보여 준다.
    const pool = C.RUNE_KEYS.slice(), cycle = [];
    while (cycle.length < 3 && pool.length) cycle.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    G.items.push({ x, y, kind, age: 0, cycle });
  }
  function sparks(x, y, color, count, angle, spread, speed = 220) {
    if (reduced) return;
    for (let i = 0; i < count && G.particles.length < 280; i += 1) { const a = angle + rand(-spread, spread), v = rand(speed * .4, speed); G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(.12, .3), color, size: rand(1.5, 3) }); }
  }
  function arc(x1, y1, x2, y2, color) {
    rec('arc', arguments);
    if (G.arcs.length >= 24) G.arcs.shift();
    const points = [[x1, y1]], d = Math.hypot(x2 - x1, y2 - y1), n = Math.max(2, Math.round(d / 22));
    for (let i = 1; i < n; i += 1) { const t = i / n; points.push([x1 + (x2 - x1) * t + rand(-9, 9), y1 + (y2 - y1) * t + rand(-9, 9)]); }
    points.push([x2, y2]); G.arcs.push({ points, color, life: .16 });
    if (G.fx.length < 60) addFx('fx_bolt', x2, y2, 38, { life: .18, grow: .4 });
  }
  /** 폭발: 반경 안의 적에게 피해를 준다. */
  function explode(x, y, radius, damage, color, targets, skip) {
    for (const e of targets) { if (e === skip || e.hp <= 0) continue; const reach = radius + (e.type === 'boss' ? 46 : e.r); if ((e.x - x) ** 2 + (e.y - y) ** 2 < reach * reach) damageEnemy(e, damage); }
    ring(x, y, radius, color); if (!reduced && G.blasts.length < 30) G.blasts.push({ x, y, color, r: radius * 1.1, life: .28 }); sparks(x, y, color, 6, 0, Math.PI, 260);
    fxAt('fx_boom1', x, y, radius * 1.7, { life: .32, grow: .45, alpha: .85 });
  }
  function dropGems(x, y, count) { for (let i = 0; i < count && G.gems.length < 90; i += 1) G.gems.push({ x, y, vx: rand(-90, 90), vy: rand(-90, 90), age: rand(0, .12) }); }

  function killEnemy(e) {
    G.kills += 1; G.chain += 1; G.chainT = 2.6; G.bestChain = Math.max(G.bestChain, G.chain);
    addScore(e.score, e.x, e.y);
    const big = C.ENEMIES[e.type].hp >= 10, tint = C.missileColor(runeNow());
    burst(e.x, e.y, '#fca5a5', e.type === 'mini' ? 10 : 18); debris(e.x, e.y, e.type === 'mini' ? 2 : 5); ring(e.x, e.y, e.type === 'mini' ? 26 : 48, '#fecaca');
    sparks(e.x, e.y, tint, e.type === 'mini' ? 3 : 7, 0, Math.PI, 300);
    if (!reduced && G.blasts.length < 30) G.blasts.push({ x: e.x, y: e.y, color: '#ffffff', r: e.r * 1.6, life: .1, small: true });
    if (big) {
      // 큰 적은 연달아 터지고 화면이 아주 잠깐 멈춘다.
      for (let i = 1; i <= 3; i += 1) G.delayed.push({ t: i * .09, x: e.x + rand(-e.r, e.r), y: e.y + rand(-e.r, e.r), color: i % 2 ? '#fbbf24' : tint });
      ring(e.x, e.y, 90, tint); shake(5); G.hitstop = Math.max(G.hitstop, .045);
    }
    if (G.chain > 0 && G.chain % 10 === 0) { floatText(`${G.chain} CHAIN!`, e.x, e.y - 26, '#fb923c'); ring(G.player.x, G.player.y, 130, '#fb923c'); sfx('power'); }
    addXp(C.xpFor(e.type), e.x, e.y);
    runeDeath(e);
    dropGems(e.x, e.y, e.type === 'mini' ? 1 : e.type === 'grunt' ? 2 : 4); sfx('kill');
    if (e.type === 'splitter') for (const side of [-1, 1]) G.enemies.push(C.makeEnemy('mini', G.wave, clamp(e.x + side * 16, 16, W - 16), e.y, { move: 'bounce', vx: side * 80, speed: 130 + G.wave * 3 }));
    // 보급: 수송기와 정예기는 확정, 그 밖에는 낮은 확률. 강화가 오래 안 나오면 보장한다.
    let power = e.type === 'carrier' || e.type === 'elite';
    if (e.type === 'carrier') dropItem(e.x + 18, e.y, 'bomb');
    const roll = Math.random();
    if (!power && roll < .05) power = true;
    else if (roll < .11) dropItem(e.x, e.y, 'rune');
    else if (roll < .125 && G.lives < 6) dropItem(e.x, e.y, 'life');
    G.drought = power ? 0 : G.drought + 1;
    if (G.drought >= 14) { power = true; G.drought = 0; }
    if (power) dropItem(e.x - (e.type === 'carrier' ? 18 : 0), e.y, 'power');
    // 속성 상자: 수송기는 확정, 정예기 35% (그 밖은 위의 6%).
    if (e.type === 'carrier' || (e.type === 'elite' && Math.random() < .35)) dropItem(e.x, e.y - 22, 'rune');
  }
  // ---------- 비행사 레벨과 속성 각인 ----------
  function addXp(amount, x, y) {
    const before = C.runeSlotsOpen(G.pilotLevel), ups = C.gainXp(G, amount);
    if (!ups) return;
    const p = G.player, open = C.runeSlotsOpen(G.pilotLevel);
    floatText(`LEVEL ${G.pilotLevel}`, p.x, p.y - 70, '#a7f3d0'); ring(p.x, p.y, 120, '#6ee7b7'); sfx('power');
    if (open > before) { announce(`속성 칸 ${open}개 열림`); say(`비행사 레벨 ${G.pilotLevel}. 속성 칸이 ${open}개가 되었습니다`); }
    else say(`비행사 레벨 ${G.pilotLevel}`);
  }
  const runeOpen = () => C.runeSlotsOpen(G.pilotLevel);
  const runeNow = () => C.runeSetup(G.runes, runeOpen());
  /** 속성 상자를 먹었을 때. 가진 속성이면 강화, 빈칸이면 넣고, 칸이 다 찼으면 혼자 할 때는 뺄 속성을 고른다(협동은 가장 오래된 칸). */
  function addRune(id) {
    const p = G.player, rune = C.RUNES[id], open = runeOpen(), list = G.runes.slice(0, open);
    const has = list.findIndex(r => r && r.id === id), empty = list.findIndex(r => !r);
    if (has >= 0) {
      if (G.runes[has].lv >= C.RUNE_MAX) { addScore(2000, p.x, p.y - 40, rune.color); return; }
      placeRune(has, id); return;
    }
    if (empty >= 0) { placeRune(empty, id); return; }
    if (!G.pilots && state === 'playing') { openSocket(id); return; }
    placeRune(C.runeSlotFor(G.runes, open, id), id);
  }
  function placeRune(i, id) {
    const p = G.player, rune = C.RUNES[id], before = C.comboNames(runeNow()), cur = G.runes[i];
    G.runes = G.runes.slice();
    G.runes[i] = cur && cur.id === id ? { id, at: cur.at, lv: Math.min(C.RUNE_MAX, cur.lv + 1) } : { id, at: ++G.runeAt, lv: 1 };
    const lv = G.runes[i].lv, now = runeNow(), fresh = C.comboNames(now).filter(name => !before.includes(name));
    floatText(lv > 1 ? `${rune.name} ${lv}단계` : `${rune.name} 각인`, p.x, p.y - 40, rune.color); ring(p.x, p.y, 90 + lv * 10, rune.color); sparks(p.x, p.y, rune.color, 10 + lv * 3, 0, Math.PI, 300); fxAt(RUNE_FX[id], p.x, p.y, 110 + lv * 14, { life: .65, grow: .5, spin: 1 });
    if (fresh.length) { announce(`조합 · ${fresh[0]}`); say(`새 조합 ${fresh.join(', ')}`); }
    else say(lv > 1 ? `${rune.name} ${lv}단계` : `${rune.name} 각인. ${rune.trait}`);
  }
  /** 칸이 다 찼을 때(혼자 하기): 잠시 멈추고 뺄 속성을 고르거나 새 속성을 버린다. */
  function openSocket(id) {
    state = 'socket'; G.pendingRune = id;
    const rune = C.RUNES[id], choices = G.runes.slice(0, runeOpen()).map((r, i) => ({ id: i, name: `${C.RUNES[r.id].name} ${r.lv}단계 빼기`, note: `대신 ${rune.name} 1단계를 넣습니다` }));
    choices.push({ id: -1, name: `${rune.name} 버리기`, note: '지금 속성을 그대로 둡니다' });
    buildUpgradeCards(choices, pickSocket, 'socket');
  }
  function pickSocket(i) {
    if (state !== 'socket' || !G.pendingRune) return;
    const id = G.pendingRune; G.pendingRune = null; state = 'playing'; showOverlay(null);
    if (i >= 0 && G.runes[i]) { G.runes = G.runes.slice(); G.runes[i] = null; placeRune(i, id); }
    else floatText(`${C.RUNES[id].name} 버림`, G.player.x, G.player.y - 40, '#94a3b8');
    G.player.invuln = Math.max(G.player.invuln, .8); syncControls(); canvas.focus({ preventScroll: true });
  }
  /** 조합 폭발: 들어 있는 속성마다 효과가 붙는다. 세 속성 · 네 속성 · 다섯 속성 조합이 쓴다. */
  function elementBurst(x, y, set, base, radius, targets, label) {
    const colors = set.map(key => C.RUNES[key].color);
    explode(x, y, radius, base, colors[0], targets, null);
    colors.forEach((color, i) => ring(x, y, radius * (1 + i * .18), color));
    set.forEach((key, i) => fxAt(RUNE_FX[key], x, y, radius * (1.7 + i * .2), { life: .55, grow: .4, spin: i % 2 ? -1.2 : 1.2, delay: i * .04 }));
    if (set.length >= 4) fxAt('fx_combo', x, y, radius * 2.3, { life: .7, grow: .3, spin: 1.6 });
    for (const e of targets) {
      if (e.hp <= 0) continue; const reach = radius + (e.type === 'boss' ? 46 : e.r);
      if ((e.x - x) ** 2 + (e.y - y) ** 2 >= reach * reach) continue;
      if (set.includes('fire')) addBurn(e, base * .35, set.includes('acid'));
      if (set.includes('frost')) addChill(e, 1.5);
      if (set.includes('acid')) addAcid(e, 2, 1.3);
    }
    if (set.includes('shock')) { const struck = []; let from = { x, y }; for (let k = 0; k < 3; k += 1) { const next = nearestOther(from, targets, 170, struck); if (!next) break; damageEnemy(next, base * .7 * acidTaken(next)); arc(from.x, from.y, next.x, next.y, C.RUNES.shock.color); struck.push(next); from = next; } }
    if (set.includes('shard')) for (let k = 0; k < 8 && G.shots.length < 400; k += 1) { const a = k / 8 * Math.PI * 2; G.shots.push({ x, y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, r: 3.5, dmg: base * .4, pierce: 1, kind: 'plasma', shard: true, color: C.RUNES.shard.color, runeShard: {}, age: 0, hit: [] }); }
    if (label) floatText(label, x, y - 34, '#fde68a');
  }
  /** 네 속성 조합(5초마다)과 다섯 속성 조합(8초마다). 기체마다 따로 돈다. */
  function stepCombos(dt, rs, power) {
    if (!rs.quad && !rs.quint) return;
    const targets = (G.boss && !G.boss.entering && G.bossDeath <= 0 ? [...G.enemies, G.boss] : G.enemies).filter(e => e.hp > 0 && e.y > 0);
    if (rs.quad) {
      G.quadT -= dt;
      if (G.quadT <= 0 && targets.length) {
        G.quadT = 5; const quad = C.QUADS.find(q => q.id === rs.quad), target = targets.reduce((a, b) => (b.hp > a.hp ? b : a));
        elementBurst(target.x, target.y, quad.set, 10 * power * rs.comboPower(quad.set), 90, targets, quad.name); shake(4);
      }
    }
    if (rs.quint) {
      G.quintT -= dt;
      if (G.quintT <= 0 && targets.length) {
        G.quintT = 8; const base = 14 * power * rs.comboPower(C.QUINT.set);
        for (const e of targets) { damageEnemy(e, base * acidTaken(e)); addBurn(e, base * .3, true); addChill(e, 1.5); addAcid(e, 2, 1.3); arc(G.player.x, G.player.y, e.x, e.y, C.RUNES.shock.color); }
        announce(C.QUINT.name); G.flash = Math.max(G.flash, .25); shake(8); fxAt('fx_combo', G.player.x, G.player.y, 380, { life: 1, grow: .6, spin: 2 }); C.RUNE_KEYS.forEach((key, i) => ring(G.player.x, G.player.y, 200 + i * 60, C.RUNES[key].color));
      }
    }
  }
  const itemRune = item => item.cycle[Math.floor(item.age / 1.4) % item.cycle.length];
  /** 부식 중첩만큼 받는 피해가 늘어난다. */
  const acidTaken = e => e.acid && e.acid.t > 0 ? 1 + e.acid.n * .05 * e.acid.p : 1;
  function nearestOther(e, targets, range, skip) {
    let next = null, nearest = range * range;
    for (const other of targets) { if (other === e || other.hp <= 0 || (skip && skip.includes(other))) continue; const d = (other.x - e.x) ** 2 + (other.y - e.y) ** 2; if (d < nearest) { nearest = d; next = other; } }
    return next;
  }
  function addAcid(e, n, p) { const cur = e.acid && e.acid.t > 0 ? e.acid.n : 0; e.acid = { n: Math.min(5, cur + n), p: Math.max(p, e.acid?.p || 0), t: 3 }; }
  function addChill(e, p) { const slow = Math.min(.6, .3 * p) * (e.type === 'boss' ? .5 : 1); e.chill = { t: 1.5, slow: Math.max(slow, e.chill && e.chill.t > 0 ? e.chill.slow : 0) }; }
  function addBurn(e, dps, double) { if (!e.burn || e.burn.t <= 0 || e.burn.dps < dps) e.burn = { dps, t: 2, double }; else { e.burn.t = 2; e.burn.double = e.burn.double || double; } }
  function shockArc(e, dealt, targets, boost, acidP) {
    const next = nearestOther(e, targets, 130); if (!next) return;
    damageEnemy(next, dealt * boost * acidTaken(next)); arc(e.x, e.y, next.x, next.y, C.RUNES.shock.color);
    if (acidP) addAcid(next, 1, acidP);
  }
  /** 속성이 붙은 탄이 적을 맞혔을 때. rs는 쏜 순간의 속성 구성이다. */
  function applyRunes(e, s, dealt, targets) {
    const rs = s.rune;
    if (rs) {
      const pw = rs.power; e.runeBy = rs; e.lastHit = dealt;
      const chilled = e.chill && e.chill.t > 0;
      if (pw.fire) addBurn(e, dealt * .3 * pw.fire, rs.has('acidfire'));
      if (pw.acid) addAcid(e, rs.has('frostbite') && chilled ? 2 : 1, pw.acid);
      if (pw.frost) addChill(e, pw.frost);
      if (rs.has('steam') && e.burn?.t > 0 && e.chill?.t > 0 && !(e.steamT > 0)) {
        e.steamT = .6; e.chill.t = 0; fxAt('fx_steam', e.x, e.y, 120, { life: .6, grow: .6, alpha: .8 }); explode(e.x, e.y, 50, dealt * 1.2 * rs.comboPower(['fire', 'frost']), '#e0f2fe', targets, null);
      }
    } else if (s.runeShard) {
      // 파편의 조합 효과: 불씨 · 얼음 · 번개
      const f = s.runeShard;
      if (f.fire) addBurn(e, s.dmg * .4, false);
      if (f.frost) addChill(e, 1);
      if (f.shock && Math.random() < .5) shockArc(e, s.dmg, targets, 1, 0);
    }
  }
  /** 속성이 붙은 적이 격추될 때: 파편, 과열 폭발. */
  function runeDeath(e) {
    const rs = e.runeBy; if (!rs) return;
    const targets = G.boss && !G.boss.entering && G.bossDeath <= 0 ? [...G.enemies, G.boss] : G.enemies;
    if (rs.has('overheat') && e.burn && e.burn.t > 0) explode(e.x, e.y, 64, (e.burn.dps * 2.5 + (e.lastHit || 2) * 1.5) * rs.comboPower(['fire', 'shock']), '#fb923c', targets, e);
    // 세 속성 조합: 격추할 때 25% 확률로 켜진 세 속성 조합 하나가 터진다.
    if (rs.triads.length && Math.random() < .25) { const pick = rs.triads[Math.floor(Math.random() * rs.triads.length)], triad = C.TRIADS.find(t => t.id === pick); if (triad) elementBurst(e.x, e.y, triad.set, Math.max(2, e.lastHit || 2) * 1.2 * rs.comboPower(triad.set), 80, targets, triad.name); }
    if (rs.power.shard) {
      const n = (3 + rs.count.shard) * (rs.has('collapse') && e.acid && e.acid.t > 0 && e.acid.n >= 3 ? 2 : 1), dmg = Math.max(1.5, (e.lastHit || 2) * .5) * rs.power.shard;
      const flags = { fire: rs.has('embers'), frost: rs.has('iceshard'), shock: rs.has('stormshard') };
      for (let i = 0; i < n && G.shots.length < 400; i += 1) { const a = i / n * Math.PI * 2 + Math.random() * .5; G.shots.push({ x: e.x, y: e.y, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, r: 3.5, dmg, pierce: flags.frost ? 2 : 0, kind: 'plasma', shard: true, color: C.RUNES.shard.color, runeShard: flags, age: 0, hit: [e] }); }
    }
  }
  /** 불탐·느려짐·부식 시간을 줄이고 불탄 피해를 준다. 느려진 만큼 줄어든 시간을 돌려준다. */
  function tickStatus(e, dt) {
    if (e.burn && e.burn.t > 0) { e.burn.t -= dt; damageEnemy(e, e.burn.dps * dt * (e.burn.double && e.acid?.t > 0 ? 2 : 1) * acidTaken(e), true); if (!reduced && Math.random() < dt * 14 && G.particles.length < 280) G.particles.push({ x: e.x + rand(-10, 10), y: e.y + rand(-8, 8), vx: rand(-20, 20), vy: -70, life: rand(.2, .4), color: Math.random() < .5 ? '#fb923c' : '#fde047', size: rand(2, 3.5) }); }
    if (e.acid && e.acid.t > 0) e.acid.t -= dt;
    if (e.steamT > 0) e.steamT -= dt;
    if (e.chill && e.chill.t > 0) { e.chill.t -= dt; return dt * (1 - e.chill.slow); }
    return dt;
  }
  function damageEnemy(e, amount, quiet) { e.hp -= amount; if (!quiet) e.flash = .07; }
  function hitPlayer() {
    const p = G.player;
    if (p.invuln > 0 || p.dead > 0 || G.bossDeath > 0) return;
    G.waveHits += 1; G.bullets = []; shake(12); sfx('hit');
    if (G.shield) { G.shield = false; p.invuln = 1.4; burst(p.x, p.y, '#67e8f9', 26); floatText('방어막 소멸', p.x, p.y - 40, '#a5f3fc'); return; }
    G.hits += 1; G.lives -= 1; G.chain = 0; if (!G.owned.keep) G.level = Math.max(1, G.level - 1); G.hurt = .45;
    burst(p.x, p.y, '#fca5a5', 34, 260); debris(p.x, p.y, 8); ring(p.x, p.y, 90, '#fecaca');
    if (G.lives <= 0) { p.dead = 1.1; say(G.pilots ? '함께 쓰던 라이프가 모두 떨어졌습니다' : '격추되었습니다'); } else { p.invuln = 2.2; say(`피격. 남은 라이프 ${G.lives}`); }
    if (G.boss) G.boss.beam = null;
  }
  function useBomb() {
    if (net && !net.host) { if (state === 'playing' && G && G.bombs > 0 && G.player.dead <= 0) net.conn.send({ t: 'bomb' }); return; }
    if (state !== 'playing' || !G || G.bombs <= 0 || G.player.dead > 0 || G.bossDeath > 0) return;
    const p = G.player, dom = C.dominantRune(runeNow()), color = C.missileColor(runeNow()), bombName = dom ? C.RUNES[dom].bomb : '전방위 탄막';
    G.weapon = C.missileKind(runeNow());   // 봄 마무리는 미사일 모양(가장 높은 속성)을 따른다
    G.bombs -= 1; p.invuln = Math.max(p.invuln, 1.8); G.flash = .35; shake(10); sfx('bomb');
    G.bullets.forEach(b => { dropGems(b.x, b.y, 1); sparks(b.x, b.y, '#fde047', 2, -Math.PI / 2, Math.PI, 120); }); G.bullets = [];   // 적탄은 점수 보석으로 바뀐다
    const targets = G.boss && !G.boss.entering ? [...G.enemies, G.boss] : G.enemies;
    targets.forEach(e => damageEnemy(e, 15));
    if (G.boss) G.boss.beam = null;
    const power = C.SHIPS[G.ship].damage * (1 + (G.owned.damage || 0) * .15);
    const fire = (vx, vy, extra) => { if (G.shots.length < 400) G.shots.push(Object.assign({ x: p.x, y: p.y, vx, vy, r: 5, dmg: 6 * power, pierce: 2, kind: G.weapon, color, age: 0, hit: [] }, extra)); };
    // 봄의 마무리는 지금 무기에 따라 달라진다.
    if (G.weapon === 'vulcan') for (let i = 0; i < 48; i += 1) { const a = i / 48 * Math.PI * 2; fire(Math.cos(a) * 620, Math.sin(a) * 620, { pierce: 3 }); }
    else if (G.weapon === 'spread') for (let wave = 0; wave < 3; wave += 1) for (let i = 0; i < 15; i += 1) { const a = -Math.PI / 2 + (i - 7) * .13; fire(Math.cos(a) * (480 + wave * 90), Math.sin(a) * (480 + wave * 90), { bounce: 3, pierce: 1 }); }
    else if (G.weapon === 'laser') G.beam = { t: 1.3, tick: 0, dmg: 9 * power };
    else if (G.weapon === 'missile') for (let i = 0; i < 20; i += 1) { const a = i / 20 * Math.PI * 2; fire(Math.cos(a) * 240, Math.sin(a) * 240, { kind: 'missile', homing: 7, speed: 520, splash: 46, pierce: 0, dmg: 8 * power }); }
    else if (G.weapon === 'plasma') { explode(p.x, p.y - 150, 190, 45 * power, color, targets, null); ring(p.x, p.y - 150, 260, '#ffffff'); for (let i = 0; i < 14; i += 1) { const a = i / 14 * Math.PI * 2; G.shots.push({ x: p.x, y: p.y - 150, vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, r: 6, dmg: 6 * power, pierce: 0, kind: 'plasma', splash: 40, color, age: 0, hit: [] }); } }
    else if (G.weapon === 'chain') G.storm = { t: 1.2, tick: 0, dmg: 14 * power };
    else if (G.weapon === 'wave') for (let i = 0; i < 4; i += 1) G.shots.push({ x: W / 2, y: p.y + 20 + i * 70, vx: 0, vy: -560, r: 6, dmg: 12 * power, pierce: 99, width: W / 2, cancel: true, kind: 'wave', color, age: 0, hit: [] });
    fxAt('fx_bomb', p.x, p.y, 220, { life: .85, grow: 1.7 });
    announce(bombName); ring(p.x, p.y, 430, color); ring(p.x, p.y, 260, '#ffffff'); burst(p.x, p.y, color, 40, 320);
    syncControls();
  }
  /** 지속형 봄: 레이저 포격과 번개 폭풍. */
  function stepBombs(dt, targets) {
    const p = G.player;
    if (G.beam) {
      G.beam.t -= dt; G.beam.tick -= dt;
      if (G.beam.tick <= 0) { G.beam.tick += .08; for (const e of targets) if (e.hp > 0 && e.y < p.y && Math.abs(e.x - p.x) < 34 + (e.type === 'boss' ? 62 : e.r)) { damageEnemy(e, G.beam.dmg); sparks(e.x, e.y, '#86efac', 3, Math.PI / 2, 1.4); } for (const b of G.bullets) if (b.y < p.y && Math.abs(b.x - p.x) < 34 + b.r) b.dead = true; shake(3); }
      if (G.beam.t <= 0) G.beam = null;
    }
    if (G.storm) {
      G.storm.t -= dt; G.storm.tick -= dt;
      if (G.storm.tick <= 0) { G.storm.tick += .3; let from = p; for (const e of targets) if (e.hp > 0 && e.y > -10) { damageEnemy(e, G.storm.dmg); arc(from.x, from.y, e.x, e.y, '#7dd3fc'); from = e; } if (from === p) arc(p.x, p.y, p.x + rand(-120, 120), p.y - rand(120, 300), '#7dd3fc'); G.flash = Math.max(G.flash, .08); }
      if (G.storm.t <= 0) G.storm = null;
    }
  }
  function powerUp() {
    const p = G.player, color = C.missileColor(runeNow());
    if (G.level >= C.MAX_LEVEL) { addScore(2000, p.x, p.y - 40, '#67e8f9'); return; }
    G.level += 1; ring(p.x, p.y, 80, color); sparks(p.x, p.y, color, 12, -Math.PI / 2, Math.PI, 280);
    if (G.level === C.MAX_LEVEL) { announce('EX · 미사일'); floatText('날개 미사일 추가', p.x, p.y - 40, '#fef08a'); ring(p.x, p.y, 200, '#fef08a'); G.flash = .2; sfx('boss'); say('미사일 EX 단계. 날개 미사일 추가'); }
    else floatText('POWER UP', p.x, p.y - 40, '#67e8f9');
  }
  const masteryBonus = () => 1;
  function optionSpots() {
    const p = G.player, count = Math.min(2, G.owned.option || 0), bob = reduced ? 0 : Math.sin(clock * 4) * 3;
    return [-1, 1].slice(0, count).map(side => ({ x: clamp(p.x + side * 34 - p.tilt * 6, 8, W - 8), y: p.y + 14 + bob * side }));
  }
  function collect(item) {
    const p = G.player; sfx('power');
    if (item.kind === 'power') powerUp();
    else if (item.kind === 'bomb') { if (G.bombs < 5) { G.bombs += 1; floatText('BOMB +1', p.x, p.y - 40, '#c084fc'); } else addScore(2000, p.x, p.y - 40); }
    else if (item.kind === 'life') { G.lives = Math.min(6, G.lives + 1); floatText('LIFE +1', p.x, p.y - 40, '#fb7185'); }
    else if (item.kind === 'rune') addRune(itemRune(item));
    ring(p.x, p.y, 64, ({ power: '#22d3ee', life: '#fb7185', bomb: '#c084fc' })[item.kind] || '#fde68a');
    syncControls();
  }

  function openUpgrade() {
    state = 'upgrade';
    const choices = C.upgradeChoices(G.owned, Object.assign({}, G, { canRuneUp: G.runes.some(r => r && r.lv < C.RUNE_MAX) }), Math.random);
    G.upChoices = choices.map(c => c.id);
    buildUpgradeCards(choices);
  }
  function buildUpgradeCards(choices, onPick, mode = 'upgrade') {
    upgradePanel.replaceChildren(...choices.map((choice, index) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'upgrade-card';
      const name = document.createElement('strong'); name.textContent = `${index + 1}. ${choice.name}`;
      const note = document.createElement('span'); note.textContent = choice.note;
      button.append(name, note);
      button.addEventListener('click', () => { if (onPick) { onPick(choice.id); return; } if (net && !net.host) { net.conn.send({ t: 'pick', id: choice.id }); return; } pickUpgrade(choice.id); });
      return button;
    }));
    showOverlay(mode); syncControls();
    upgradePanel.querySelector('button')?.focus({ preventScroll: true });
  }
  function pickUpgrade(id) {
    if (state !== 'upgrade') return;
    G.owned[id] = (G.owned[id] || 0) + 1;
    if (id === 'life') G.lives = Math.min(6, G.lives + 1);
    else if (id === 'bomb') G.bombs = Math.min(5, G.bombs + 2);
    else if (id === 'shield') G.shield = true;
    else if (id === 'runeup') eachPilot(() => { const list = G.runes.map((r, i) => [r, i]).filter(([r]) => r && r.lv < C.RUNE_MAX); if (!list.length) return; const [r, i] = list.reduce((a, b) => (b[0].lv < a[0].lv ? b : a)); G.runes = G.runes.slice(); G.runes[i] = Object.assign({}, r, { lv: r.lv + 1 }); });
    state = 'playing'; eachPilot(() => { G.player.invuln = Math.max(G.player.invuln, 1.5); }); sfx('power');
    showOverlay(null); startWave(G.wave + 1); syncControls(); canvas.focus({ preventScroll: true });
  }

  // ---------- 한 걸음 ----------
  function step(dt) {
    clock += dt;
    if (!reduced) stars.forEach(s => { s.y += s.speed * dt; if (s.y > H) { s.y = -2; s.x = Math.random() * W; } });
    if (!G || state !== 'playing') return;
    if (G.hitstop > 0) { G.hitstop -= dt; return; }
    const p = G.player, ship = C.SHIPS[G.ship];
    G.critT = Math.max(0, G.critT - dt);
    G.delayed = G.delayed.filter(d => { d.t -= dt; if (d.t > 0) return true; burst(d.x, d.y, d.color, 12, 240); return false; });
    for (const ghost of G.ghosts) ghost.life -= dt; G.ghosts = G.ghosts.filter(ghost => ghost.life > 0);
    G.time += dt; G.bannerT = Math.max(0, G.bannerT - dt); G.shake = Math.max(0, G.shake - dt * 30); G.flash = Math.max(0, G.flash - dt); G.hurt = Math.max(0, G.hurt - dt);
    for (const list of [G.particles, G.blasts, G.rings, G.texts]) { for (const item of list) item.life -= dt; }
    G.particles = G.particles.filter(q => { q.x += q.vx * dt; q.y += q.vy * dt; return q.life > 0; });
    G.blasts = G.blasts.filter(q => q.life > 0); G.rings = G.rings.filter(q => q.life > 0);
    G.texts = G.texts.filter(q => { q.y -= 26 * dt; return q.life > 0; }); stepFx(dt);
    if (G.chainT > 0) { G.chainT -= dt; if (G.chainT <= 0) G.chain = 0; }

    // 격추 연출이 끝나면 결과 화면으로 (협동은 라이프를 함께 쓰니 한 기체만 떨어져도 끝)
    let dying = null; eachPilot(() => { if (G.player.dead > 0) dying = G.player; });
    if (dying) { const q = dying; q.dead -= dt; if (Math.random() < dt * 14) burst(q.x + rand(-18, 18), q.y + rand(-18, 18), '#fb923c', 10); if (q.dead <= 0) endRun(); return; }
    eachPilot(() => pilotStep(dt));
    stepWorld(dt);
  }
  /** 이동: 키보드가 우선, 아니면 마우스 따라가기 / 터치는 끈 만큼. 이 화면의 기체만 움직인다. */
  function moveLocal(p, ship, dt) {
    const focus = keys.ShiftLeft || keys.ShiftRight, speed = ship.speed * (focus ? .45 : 1), beforeX = p.x;
    const kx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0), ky = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    if (kx || ky) { const n = kx && ky ? Math.SQRT1_2 : 1; p.x += kx * speed * n * dt; p.y += ky * speed * n * dt; pointer.active = false; }
    else if (pointer.active) {
      const tx = pointer.touch ? pointer.shipX + pointer.x - pointer.anchorX : pointer.x, ty = pointer.touch ? pointer.shipY + pointer.y - pointer.anchorY : pointer.y;
      const dx = tx - p.x, dy = ty - p.y, distance = Math.hypot(dx, dy), limit = (pointer.touch ? ship.speed * 2.2 : speed) * dt;
      if (distance > .5) { const move = Math.min(distance, limit); p.x += dx / distance * move; p.y += dy / distance * move; }
    }
    p.x = clamp(p.x, 16, W - 16); p.y = clamp(p.y, 24, H - 24);
    p.tilt += (clamp((p.x - beforeX) / dt / 380, -1, 1) - p.tilt) * Math.min(1, dt * 11);
  }
  function pilotStep(dt) {
    const p = G.player, ship = C.SHIPS[G.ship];
    if (isLocal()) moveLocal(p, ship, dt);
    p.invuln = Math.max(0, p.invuln - dt);
    // EX 단계에서는 빠르게 움직일 때 잔상이 남는다.
    G.ghostT -= dt;
    if (!reduced && G.level >= C.MAX_LEVEL && G.ghostT <= 0 && Math.abs(p.tilt) > .35) { G.ghostT = .05; if (G.ghosts.length < 8) G.ghosts.push({ x: p.x, y: p.y, life: .22 }); }

    // 자동 발사
    p.cooldown -= dt; G.muzzle = Math.max(0, G.muzzle - dt);
    const power = ship.damage * (1 + (G.owned.damage || 0) * .15) * C.pilotDamage(G.pilotLevel), rs = runeNow(), rune = rs.empty ? null : rs;
    const launch = (x, y, shot, scale) => G.shots.push({ rune, x: x + shot.dx, y, vx: shot.vx, vy: shot.vy, r: shot.r, dmg: shot.dmg * power * scale, pierce: shot.pierce + (G.owned.pierce || 0), homing: shot.homing, speed: shot.speed, kind: shot.kind, splash: shot.splash, shards: shot.shards, chain: shot.chain, range: shot.range, width: shot.width, bounce: shot.bounce, cancel: shot.cancel, color: shot.color || C.WEAPONS[shot.kind].color, age: 0, hit: [] });
    if (p.cooldown <= 0 && G.bossDeath <= 0) {
      G.weapon = C.missileKind(rs); p.cooldown += C.missileInterval(rs, G.ship, G.owned.rate);
      p.volley = (p.volley || 0) + 1; for (const shot of C.missiles(G.level, rs, p.volley)) launch(p.x, p.y - 22, shot, 1);
      G.muzzle = .06; sfx('shot');
    }
    if (G.bossDeath <= 0 && p.dead <= 0) stepCombos(dt, rs, power);
    // 지원기: 기체 양옆을 따라다니며 발칸을 쏜다.
    if (G.owned.option && G.bossDeath <= 0) {
      G.optionT -= dt;
      if (G.optionT <= 0) { G.optionT += .2; for (const o of optionSpots()) launch(o.x, o.y - 10, { dx: 0, vx: 0, vy: -700, r: 3.5, dmg: .7, pierce: 0, kind: 'vulcan' }, 1); }
    }
  }
  function stepWorld(dt) {

    // 웨이브 편성표대로 등장
    if (G.plan && G.bossDeath <= 0) {
      G.planT += dt;
      while (G.planI < G.plan.events.length && G.plan.events[G.planI].t <= G.planT) {
        const event = G.plan.events[G.planI++];
        if (event.type === 'boss') G.boss = C.makeBoss(G.wave);
        else if (G.enemies.length < 44) G.enemies.push(C.makeEnemy(event.type, G.wave, event.x, event.y, event));
      }
      if (!G.plan.boss && G.planI >= G.plan.events.length && !G.enemies.length) {
        // 웨이브 돌파: 무피격이면 보너스
        if (!G.waveHits) { const bonus = 300 * G.wave; G.score += bonus; floatText(`NO MISS +${bonus.toLocaleString('en-US')}`, W / 2, H * .42, '#a5f3fc'); }
        startWave(G.wave + 1);
      }
    }

    // 아군 탄
    const targets = G.boss && !G.boss.entering && G.bossDeath <= 0 ? [...G.enemies, G.boss] : G.enemies;
    eachPilot(() => stepBombs(dt, targets));
    const fresh = [];
    for (const s of G.shots) {
      s.age += dt;
      if (s.homing && s.age < 2.2) {
        let target = null, nearest = Infinity;
        for (const e of targets) { if (e.hp <= 0 || e.y > s.y + 40) continue; const d = (e.x - s.x) ** 2 + (e.y - s.y) ** 2; if (d < nearest) { nearest = d; target = e; } }
        const current = Math.atan2(s.vy, s.vx), wanted = target ? Math.atan2(target.y - s.y, target.x - s.x) : -Math.PI / 2;
        const delta = ((wanted - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI, next = current + clamp(delta, -s.homing * dt, s.homing * dt), v = Math.min(s.speed, Math.hypot(s.vx, s.vy) + 600 * dt);
        s.vx = Math.cos(next) * v; s.vy = Math.sin(next) * v;
      }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.bounce > 0 && (s.x < 4 || s.x > W - 4)) { s.vx = -s.vx; s.x = clamp(s.x, 4, W - 4); s.bounce -= 1; sparks(s.x, s.y, s.color, 3, s.vx > 0 ? 0 : Math.PI, .8); }
      if (s.cancel) for (const b of G.bullets) if (!b.dead && Math.abs(b.x - s.x) < s.width + b.r && Math.abs(b.y - s.y) < 12 + b.r) { b.dead = true; G.score += 10; sparks(b.x, b.y, s.color, 3, -Math.PI / 2, Math.PI, 140); }
      for (const e of targets) {
        if (e.hp <= 0 || s.hit.includes(e)) continue;
        const halfW = s.width || s.r, halfH = s.width ? 10 : s.r;
        const touching = e.type === 'boss' ? Math.abs(s.x - e.x) < 62 + halfW && Math.abs(s.y - e.y) < 34 + halfH : s.width ? Math.abs(s.x - e.x) < e.r + halfW && Math.abs(s.y - e.y) < e.r + halfH : (s.x - e.x) ** 2 + (s.y - e.y) ** 2 < (e.r + s.r) ** 2;
        if (!touching) continue;
        const crit = G.owned.crit && Math.random() < .05 + G.owned.crit * .1, dealt = s.dmg * (crit ? 2 : 1), hx = s.width ? clamp(s.x, e.x - e.r, e.x + e.r) : s.x;
        damageEnemy(e, dealt * masteryBonus() * acidTaken(e)); s.hit.push(e); applyRunes(e, s, dealt, targets);
        if (crit && G.critT <= 0) { G.critT = .25; floatText('CRIT', hx, s.y - 12, '#fef08a'); }
        if (!reduced && G.blasts.length < 30) G.blasts.push({ x: hx, y: s.y, color: crit ? '#fef08a' : s.color, r: crit ? 22 : 12, life: .1, small: true });
        sparks(hx, s.y, crit ? '#fef08a' : s.color, crit ? 6 : 2, Math.PI / 2, 1.1);
        if (G.fx.length < 50) addFx('fx_hit', hx, s.y + rand(-4, 4), crit ? 40 : 22, { life: crit ? .16 : .1, grow: .5 });
        if (s.chain) {
          // 번개: 가까운 적으로 차례로 옮겨 붙는다.
          // 초전도: 느려진 적이면 2번 더. 부식 전류: 옮겨 붙을 때 부식을 쌓고 피해 +50%.
          const rs = s.rune, corrode = rs && rs.has('corrode'), boost = corrode ? 1.5 : 1;
          let from = e, left = s.chain + (rs && rs.has('superconduct') && e.chill?.t > 0 ? 2 : 0); const struck = [e];
          while (left > 0) {
            let next = null, nearest = s.range * s.range;
            for (const other of targets) { if (other.hp <= 0 || struck.includes(other)) continue; const d = (other.x - from.x) ** 2 + (other.y - from.y) ** 2; if (d < nearest) { nearest = d; next = other; } }
            if (!next) break;
            damageEnemy(next, dealt * .7 * boost * acidTaken(next)); if (corrode) addAcid(next, 1, rs.power.acid); arc(from.x, from.y, next.x, next.y, C.RUNES.shock.color); struck.push(next); from = next; left -= 1;
          }
        }
        if (s.splash) {
          explode(s.x, s.y, s.splash, dealt * .6, s.color, targets, e);
          // 서리와 함께면 터진 뒤에도 계속 꿰뚫고 나간다.
          if (s.pierce > 0) { s.pierce -= 1; continue; }
          s.dead = true; break;
        }
        if (s.pierce > 0) s.pierce -= 1; else { s.dead = true; break; }
      }
      if (s.shard && s.age > .35) s.dead = true;
      if (s.y < -30 || s.y > H + 30 || s.x < -30 || s.x > W + 30) s.dead = true;
    }
    if (G.shots.length + fresh.length < 400) G.shots.push(...fresh);
    G.shots = G.shots.filter(s => !s.dead);

    // 적
    for (const e of G.enemies) {
      e.flash = Math.max(0, (e.flash || 0) - dt);
      if (!reduced && e.maxHp >= 6 && e.hp < e.maxHp * .4 && Math.random() < dt * 9 && G.particles.length < 280) G.particles.push({ x: e.x + rand(-6, 6), y: e.y - 8, vx: rand(-14, 14), vy: -50, life: rand(.3, .55), color: Math.random() < .4 ? '#fb923c' : '#64748b', size: rand(2, 4) });
      for (const b of C.stepEnemy(e, tickStatus(e, dt), nearestShip(e.x, e.y), G.wave)) if (G.bullets.length < 420) G.bullets.push(b);
      eachPilot(() => { const p = G.player; if (e.hp > 0 && !e.gone && p.dead <= 0 && (e.x - p.x) ** 2 + (e.y - p.y) ** 2 < (e.r + 9) ** 2) { hitPlayer(); if (p.invuln > 0 || G.lives <= 0) e.hp = Math.min(e.hp, 0); } });
    }
    const dead = G.enemies.filter(e => e.hp <= 0);
    G.enemies = G.enemies.filter(e => e.hp > 0 && !e.gone);
    dead.forEach(killEnemy);

    // 보스
    const boss = G.boss;
    if (boss) {
      boss.flash = Math.max(0, (boss.flash || 0) - dt);
      if (G.bossDeath > 0) {
        G.bossDeath -= dt;
        if (Math.random() < dt * 16) { burst(boss.x + rand(-70, 70), boss.y + rand(-36, 36), Math.random() < .5 ? '#fbbf24' : '#f0abfc', 14); shake(5); }
        if (G.bossDeath <= 0) {
          burst(boss.x, boss.y, '#ffffff', 60, 380); debris(boss.x, boss.y, 26); ring(boss.x, boss.y, 240, '#ffffff'); ring(boss.x, boss.y, 160, C.bossKind(boss).color);
          G.flash = .35; shake(16); sfx('boss'); G.chain += 5; G.chainT = 2.6; addScore(boss.score, boss.x, boss.y, '#f0abfc'); dropGems(boss.x, boss.y, 24);
          dropItem(boss.x - 20, boss.y, 'power'); dropItem(boss.x + 20, boss.y, 'rune'); dropItem(boss.x, boss.y + 26, 'rune'); addXp(C.bossXp(boss.tier), boss.x, boss.y); G.boss = null; G.pause = 1.5;
        }
      } else {
        for (const b of C.stepBoss(boss, boss.entering ? dt : tickStatus(boss, dt), G.pilots ? nearestShip(boss.x, boss.y + 300) : G.player, Math.random)) if (G.bullets.length < 420) G.bullets.push(b);
        eachPilot(() => { const p = G.player; if (p.dead > 0) return;
          if (boss.beam?.phase === 'active' && p.y > boss.y + 20 && Math.abs(p.x - boss.beam.x) < boss.beam.width / 2 + 3) hitPlayer();
          if (!boss.entering && Math.abs(p.x - boss.x) < 66 && Math.abs(p.y - boss.y) < 38) hitPlayer(); });
        if (boss.hp <= 0) { G.bossDeath = 1.5; G.bullets = []; boss.beam = null; boss.wallGap = null; announce('TARGET DESTROYED'); say('보스 격파'); }
      }
    } else if (G.pause > 0) { G.pause -= dt; if (G.pause <= 0 && G.plan.boss) { openUpgrade(); return; } }

    // 적탄
    const extra = [];
    let struck = false;
    for (const b of G.bullets) {
      const spawned = C.stepBullet(b, dt, G.pilots ? nearestShip(b.x, b.y) : G.player);
      if (spawned) extra.push(...spawned);
      if (b.dead || struck) continue;
      eachPilot(() => {
        const p = G.player; if (struck || p.invuln > 0 || p.dead > 0) return;
        const d2 = (b.x - p.x) ** 2 + (b.y - p.y) ** 2;
        if (d2 < (b.r * .7 + 3) ** 2) { hitPlayer(); struck = true; return; }
        if (!b.grazed && d2 < (b.r + 22) ** 2) { b.grazed = true; G.grazes += 1; G.score += 20; if (!reduced && G.particles.length < 280) G.particles.push({ x: p.x, y: p.y, vx: rand(-90, 90), vy: rand(-90, 90), life: .3, color: '#fbbf24', size: 2 }); }
      });
      if (struck) break;
    }
    G.bullets = G.bullets.filter(b => !b.dead).concat(extra);
    for (const a of G.arcs) a.life -= dt; G.arcs = G.arcs.filter(a => a.life > 0);

    // 보석과 아이템
    // 점수 조각: 잠깐 흩어졌다가 화면 왼쪽 위 점수판으로 날아가 점수가 된다. 기체 쪽으로 오지 않으니 탄과 헷갈리지 않는다.
    G.scorePop = Math.max(0, G.scorePop - dt);
    for (const gem of G.gems) {
      gem.age += dt;
      if (gem.age < .4) { gem.x += gem.vx * dt; gem.y += gem.vy * dt; gem.vx *= 1 - dt * 3; gem.vy *= 1 - dt * 3; }
      else { const dx = 46 - gem.x, dy = 20 - gem.y, d = Math.hypot(dx, dy) || 1, v = 260 + (gem.age - .4) * 1500; gem.x += dx / d * Math.min(d, v * dt); gem.y += dy / d * Math.min(d, v * dt); if (d < 14) { gem.dead = true; G.score += Math.round(50 * C.chainMultiplier(G.chain)); G.scorePop = .15; sfx('gem'); } }
    }
    G.gems = G.gems.filter(gem => !gem.dead);
    const reach = 80 * (G.owned.magnet ? 2 : 1);
    for (const item of G.items) {
      item.age += dt; item.y += 70 * dt;
      const p = nearestShip(item.x, item.y), owner = G.pilots ? G.pilots.find(c => (c === G.curPilot ? G.player : c.player) === p) : null;
      const dx = p.x - item.x, dy = p.y - item.y, d = Math.hypot(dx, dy) || 1;
      if (d < reach) { item.x += dx / d * 300 * dt; item.y += dy / d * 300 * dt; }
      if (d < 22) { item.dead = true; asPilot(owner, () => collect(item)); } else if (item.y > H + 20) item.dead = true;
    }
    G.items = G.items.filter(item => !item.dead);
  }
  function update(dt) {
    // 프레임이 밀려도 빠른 탄이 적을 뚫고 지나가지 않게 잘게 나눠 계산한다.
    const steps = Math.max(1, Math.ceil(dt / (1 / 60)));
    for (let i = 0; i < steps; i += 1) step(dt / steps);
  }

  // ---------- 그리기 ----------
  const makeCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
  const glowCache = new Map(), spriteCache = new Map();
  function glowSprite(color) {
    let c = glowCache.get(color);
    if (!c) {
      c = makeCanvas(64, 64); const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, rgba(color, 1)); grad.addColorStop(.35, rgba(color, .45)); grad.addColorStop(1, rgba(color, 0));
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64); glowCache.set(color, c);
    }
    return c;
  }
  function glow(x, y, color, radius, alpha = 1) {
    const before = ctx.globalAlpha, mode = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = before * clamp(alpha, 0, 1);
    ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalAlpha = before; ctx.globalCompositeOperation = mode;
  }
  /** 이펙트 그림 한 장을 (x, y) 가운데에 너비 size로 그린다. */
  function fxImage(name, x, y, size, alpha, rot) {
    const img = Art && Art.get(name); if (!img || alpha <= 0) return false;
    const h = size * img.height / img.width;
    ctx.save(); ctx.globalCompositeOperation = Art.additive(name) ? 'lighter' : 'source-over'; ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.drawImage(img, -size / 2, -h / 2, size, h); ctx.restore();
    return true;
  }
  function drawFx(f) {
    if (f.delay > 0) return;
    const t = 1 - f.life / f.max, fade = t < .2 ? 1 : 1 - (t - .2) / .8;
    fxImage(f.name, f.x, f.y, f.size * (1 + f.grow * t), f.alpha * fade, f.rot + f.spin * t);
  }
  let blankSprite = null;
  function sprite(key, w, h, flash) {
    // 그림을 받는 중에는 아무것도 그리지 않는다(코드 그림 → FLUX 그림으로 바뀌어 보이지 않게).
    if (Art && Art.pending) return blankSprite ||= makeCanvas(2, 2);
    // FLUX 그림이 받아졌으면 그 그림을, 아니면 코드 그림을 쓴다. 적·보스 그림은 위를 보고 있어 뒤집는다.
    const art = Art && Art.get(key), id = `${key}:${w}x${h}:${flash ? 1 : 0}:${art ? 1 : 0}`;
    let c = spriteCache.get(id);
    if (!c) {
      const raw = makeCanvas(w * 2, h * 2), rg = raw.getContext('2d');
      if (art) { rg.imageSmoothingQuality = 'high'; if (Sprites.facesDown(key)) { rg.translate(0, raw.height); rg.scale(1, -1); } rg.drawImage(art, 0, 0, raw.width, raw.height); }
      else Sprites.render(rg, key, raw.width, raw.height);
      c = makeCanvas(w * 2, h * 2); const g = c.getContext('2d'), fill = art ? .98 : .92;
      g.shadowColor = 'rgba(2,6,23,.85)'; g.shadowBlur = 5; g.drawImage(raw, c.width * (1 - fill) / 2, c.height * (1 - fill) / 2, c.width * fill, c.height * fill); g.shadowBlur = 0;
      g.globalCompositeOperation = 'source-atop';
      const shade = g.createLinearGradient(0, 0, 0, c.height);
      shade.addColorStop(0, 'rgba(255,255,255,.14)'); shade.addColorStop(.5, 'rgba(255,255,255,0)'); shade.addColorStop(1, 'rgba(2,6,23,.28)');
      g.fillStyle = flash ? 'rgba(255,255,255,.85)' : shade; g.fillRect(0, 0, c.width, c.height);
      spriteCache.set(id, c);
    }
    return c;
  }
  function rounded(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function bar(x, y, w, h, ratio, from, to) {
    ctx.fillStyle = 'rgba(2,6,23,.72)'; rounded(x, y, w, h, h / 2); ctx.fill();
    const filled = w * clamp(ratio, 0, 1);
    if (filled > 1) { const fill = ctx.createLinearGradient(x, 0, x + w, 0); fill.addColorStop(0, from); fill.addColorStop(1, to); ctx.fillStyle = fill; rounded(x, y, Math.max(h, filled), h, h / 2); ctx.fill(); }
  }
  function flame(x, y, width, length, color) {
    const grad = ctx.createLinearGradient(0, y, 0, y + length);
    grad.addColorStop(0, 'rgba(255,255,255,.95)'); grad.addColorStop(.3, rgba(color, .85)); grad.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(x - width, y); ctx.quadraticCurveTo(x, y + length * 1.25, x + width, y); ctx.closePath(); ctx.fill();
  }

  const nebula = new Image(); nebula.decoding = 'async'; nebula.src = '/assets/games/space-shooter/space-nebula-v2.png?v=20260824';
  let nebulaTile = null;
  const SECTORS = [{ name: '청색 성운', tint: '#164e63', planet: ['#7dd3fc', '#0c4a6e', '#bae6fd'] }, { name: '자홍 전선', tint: '#701a75', planet: ['#f0abfc', '#581c87', null] }, { name: '황금 회랑', tint: '#78350f', planet: ['#fcd34d', '#78350f', '#fde68a'] }];
  const sector = () => SECTORS[Math.floor((Math.max(1, G ? G.wave : 1) - 1) / 5) % SECTORS.length];
  function drawBackground() {
    ctx.drawImage(layer('base', g => { const base = g.createLinearGradient(0, 0, 0, H); base.addColorStop(0, '#0b1026'); base.addColorStop(1, '#05060f'); g.fillStyle = base; g.fillRect(0, 0, W, H); }), 0, 0, W, H);
    if (!nebulaTile && nebula.complete && nebula.naturalWidth) {
      // 원본과 상하 반전본을 이어 붙여 끊김 없이 흐르게 한다.
      const w = W + 36, h = Math.round(w * nebula.naturalHeight / nebula.naturalWidth);
      nebulaTile = makeCanvas(w, h * 2); const g = nebulaTile.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(nebula, 0, 0, w, h); g.translate(0, h * 2); g.scale(1, -1); g.drawImage(nebula, 0, 0, w, h);
    }
    if (nebulaTile) { const scroll = reduced ? 0 : (clock * 12) % nebulaTile.height; ctx.globalAlpha = .8; ctx.drawImage(nebulaTile, -18, scroll - nebulaTile.height); ctx.drawImage(nebulaTile, -18, scroll); ctx.globalAlpha = 1; }
    const look = sector(), span = H + 420, travel = reduced ? 300 : clock * 9, cycle = Math.floor(travel / span), radius = 54 + (cycle * 37) % 34;
    ctx.save(); ctx.globalAlpha = .5; ctx.translate(70 + (cycle * 173) % (W - 140), travel % span - 210);
    const body = ctx.createRadialGradient(-radius * .35, -radius * .4, radius * .1, 0, 0, radius);
    body.addColorStop(0, look.planet[0]); body.addColorStop(.75, look.planet[1]); body.addColorStop(1, '#020617');
    ctx.fillStyle = body; ctx.beginPath(); ctx.arc(0, 0, radius, 0, Math.PI * 2); ctx.fill();
    if (look.planet[2]) { ctx.strokeStyle = look.planet[2]; ctx.globalAlpha = .32; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.7, radius * .34, -.35, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    ctx.drawImage(layer(`mood${look.tint}`, g => { const mood = g.createLinearGradient(0, 0, 0, H); mood.addColorStop(0, rgba(look.tint, .42)); mood.addColorStop(.55, rgba(look.tint, .12)); mood.addColorStop(1, rgba(look.tint, .22)); g.fillStyle = mood; g.fillRect(0, 0, W, H); }), 0, 0, W, H);
    stars.forEach((s, index) => {
      const twinkle = reduced ? 1 : .65 + Math.sin(clock * 3.3 + index * 1.7) * .35;
      if (s.size >= 3) { glow(s.x, s.y, '#a5f3fc', 5, .7 * twinkle); ctx.fillStyle = 'rgba(240,253,255,.95)'; ctx.fillRect(s.x - .75, s.y - (reduced ? .75 : 5), 1.5, reduced ? 1.5 : 7); }
      else { ctx.fillStyle = `rgba(203,213,225,${(.35 + s.size * .18) * twinkle})`; ctx.fillRect(s.x, s.y, s.size * .8, s.size * (reduced ? .8 : 1.6)); }
    });
    ctx.drawImage(layer('vignette', g => { const vignette = g.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, H * .74); vignette.addColorStop(0, 'rgba(2,6,23,0)'); vignette.addColorStop(1, 'rgba(2,6,23,.55)'); g.fillStyle = vignette; g.fillRect(0, 0, W, H); }), 0, 0, W, H);
  }
  /** 매 프레임 같은 그러데이션 판(바탕·색감·가장자리 어둠)은 반 해상도로 한 번만 그려 둔다. */
  const layers = new Map();
  function layer(id, paint) { let c = layers.get(id); if (!c) { c = makeCanvas(W / 2, H / 2); const g = c.getContext('2d'); g.scale(.5, .5); paint(g); layers.set(id, c); } return c; }

  const ENGINES = { power: [[-.14, .8], [0, .9], [.14, .8]], balanced: [[-.1, .6], [0, 1], [.1, .6]], speed: [[-.042, .9], [.042, .9]] };
  const THRUST = { power: '#f97316', balanced: '#38bdf8', speed: '#facc15' };
  function drawPlayer() {
    const p = G.player, size = Art && Art.get(`player-${G.ship}`) ? 70 : 64, flicker = reduced ? .5 : .5 + Math.sin(clock * 26) * .25 + Math.sin(clock * 77) * .12;
    if (p.dead > 0) return;
    const weaponColor = C.WEAPONS[G.weapon].color;
    for (const ghost of G.ghosts) { ctx.globalAlpha = ghost.life / .22 * .35; ctx.drawImage(sprite(`player-${G.ship}`, size, size), ghost.x - size / 2, ghost.y - size / 2, size, size); } ctx.globalAlpha = 1;
    for (const o of optionSpots()) {
      glow(o.x, o.y + 12, THRUST[G.ship], 7, .8);
      ctx.drawImage(sprite('drone', 28, 28), o.x - 14, o.y - 14, 28, 28);
      ctx.strokeStyle = rgba(weaponColor, .7); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(o.x, o.y, 15, reduced ? 0 : clock * 3, (reduced ? 0 : clock * 3) + 4); ctx.stroke();
    }
    if (G.level >= C.MAX_LEVEL) {
      // EX 단계: 기체 둘레에 무기 색 기운이 돈다.
      const spin = reduced ? 0 : clock * 2.6;
      glow(p.x, p.y, weaponColor, 44, .28 + (reduced ? 0 : Math.sin(clock * 6) * .08));
      ctx.save(); ctx.translate(p.x, p.y); ctx.strokeStyle = rgba(weaponColor, .8); ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i += 1) { ctx.beginPath(); ctx.arc(0, 0, 40, spin + i * Math.PI / 2, spin + i * Math.PI / 2 + .7); ctx.stroke(); }
      ctx.restore();
    }
    if (G.muzzle > 0 && !reduced) { glow(p.x, p.y - 30, weaponColor, 20, G.muzzle / .06 * .9); glow(p.x, p.y - 30, '#ffffff', 9, G.muzzle / .06); fxImage('fx_muzzle', p.x, p.y - 42, 22, G.muzzle / .06 * .9); }
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.rotate(p.tilt * .1); ctx.scale(1 - Math.abs(p.tilt) * .16, 1);
    ctx.globalAlpha = p.invuln > 0 && !reduced && Math.floor(clock * 11) % 2 ? .35 : 1;
    ctx.globalCompositeOperation = 'lighter';
    for (const [offset, power] of ENGINES[G.ship]) { flame(offset * size, size * .4, size * .05 * (.7 + power * .5), size * (.3 + flicker * .22) * power, THRUST[G.ship]); glow(offset * size, size * .43, THRUST[G.ship], size * .2 * power, .7); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(sprite(`player-${G.ship}`, size, size), -size / 2, -size / 2, size, size);
    ctx.restore();
    if (G.shield) {
      const spin = reduced ? 0 : clock * 1.7;
      ctx.save(); ctx.translate(p.x, p.y);
      const bubble = ctx.createRadialGradient(0, 0, 18, 0, 0, 36);
      bubble.addColorStop(0, 'rgba(103,232,249,0)'); bubble.addColorStop(.8, 'rgba(103,232,249,.16)'); bubble.addColorStop(1, 'rgba(165,243,252,.55)');
      ctx.fillStyle = bubble; ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.fill();
      if (!reduced) fxImage('fx_shield', 0, 0, 86 + Math.sin(clock * 5) * 3, .45, spin * .4);
      ctx.strokeStyle = '#cffafe'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i += 1) { ctx.beginPath(); ctx.arc(0, 0, 36, spin + i * 2.094, spin + i * 2.094 + 1.2); ctx.stroke(); }
      ctx.restore();
    }
    // 피격 판정은 기체 중심의 작은 점이다. 느린 이동 중에는 또렷하게 보여 준다.
    if (G.pilots && !isLocal() && p.dead <= 0) { ctx.save(); ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = '#020617'; const label = G.curPilot.name || '동료'; ctx.strokeText(label, p.x, p.y + 42); ctx.fillStyle = '#a5f3fc'; ctx.fillText(label, p.x, p.y + 42); ctx.restore(); }
    if (isLocal() && (keys.ShiftLeft || keys.ShiftRight)) { glow(p.x, p.y, '#f8fafc', 9, .9); ctx.fillStyle = '#f43f5e'; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke(); }
  }
  function drawEnemy(e) {
    // FLUX 기체는 날개가 가늘어 코드 그림보다 작아 보이므로 조금 키워 그린다(판정 크기는 그대로).
    const size = Math.round(C.ENEMIES[e.type].size * (Art && Art.get(e.type) ? 1.15 : 1)), pulse = reduced ? .5 : .5 + Math.sin(clock * 9 + e.x) * .5;
    // 옆으로 움직이면 그쪽으로 기울고, 제자리에서도 살짝 떠 있다.
    const bank = reduced ? 0 : clamp((e.vx || 0) / 420, -.32, .32), bob = reduced ? 0 : Math.sin(clock * 4 + (e.nid || e.x) * .7) * 1.6;
    ctx.save(); ctx.translate(e.x, e.y + bob);
    if (e.locked && e.wait > 0 && !reduced) ctx.translate(Math.sin(clock * 55) * 1.5, 0);
    ctx.rotate(-bank); ctx.scale(1 - Math.abs(bank) * .35, 1);
    if (!reduced) { ctx.globalCompositeOperation = 'lighter'; const flick = .75 + pulse * .35; flame(-size * .1, -size * .36, size * .05, -size * .2 * flick, '#fb923c'); flame(size * .1, -size * .36, size * .05, -size * .2 * flick, '#fb923c'); ctx.globalCompositeOperation = 'source-over'; }
    glow(0, -size * .4, '#fb923c', size * .28, .4 + pulse * .3);
    ctx.drawImage(sprite(e.type, size, size), -size / 2, -size / 2, size, size);
    if (e.flash > 0 && !reduced) { ctx.globalAlpha = .8; ctx.drawImage(sprite(e.type, size, size, true), -size / 2, -size / 2, size, size); }
    ctx.restore();
    if (e.locked && e.wait > 0) { ctx.save(); ctx.strokeStyle = 'rgba(251,146,60,.75)'; ctx.lineWidth = 2; ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.aimX, e.aimY); ctx.stroke(); ctx.restore(); }
    if (e.aim > 0) { ctx.save(); ctx.strokeStyle = `rgba(248,113,113,${(1 - e.aim / .8 * .6).toFixed(2)})`; ctx.lineWidth = 1 + (1 - e.aim / .8) * 3; ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.aimAngle) * 900, e.y + Math.sin(e.aimAngle) * 900); ctx.stroke(); ctx.restore(); }
    if (e.hp < e.maxHp && e.maxHp >= 10) bar(e.x - 18, e.y + size / 2 + 2, 36, 4, e.hp / e.maxHp, '#22d3ee', '#a5f3fc');
    drawStatus(e, e.r);
  }
  function drawBoss(boss) {
    const kind = C.bossKind(boss), w = 214, h = 150, pulse = reduced ? .5 : .5 + Math.sin(clock * 8) * .5, rage = C.bossEnraged(boss);
    if (boss.beam) {
      const active = boss.beam.phase === 'active', left = boss.beam.x - boss.beam.width / 2, top = boss.y + 30;
      ctx.save();
      if (active) {
        const core = ctx.createLinearGradient(left, 0, left + boss.beam.width, 0);
        core.addColorStop(0, 'rgba(244,63,94,.15)'); core.addColorStop(.3, 'rgba(251,113,133,.85)'); core.addColorStop(.5, 'rgba(255,255,255,.98)'); core.addColorStop(.7, 'rgba(251,113,133,.85)'); core.addColorStop(1, 'rgba(244,63,94,.15)');
        ctx.fillStyle = core; ctx.fillRect(left, top, boss.beam.width, H - top); glow(boss.beam.x, top + 6, '#fb7185', boss.beam.width * 1.1, .9);
      } else { ctx.fillStyle = 'rgba(251,191,36,.14)'; ctx.fillRect(left, top, boss.beam.width, H - top); ctx.strokeStyle = '#fbbf24'; ctx.setLineDash([8, 6]); ctx.strokeRect(left, top, boss.beam.width, H - top); }
      ctx.restore();
    }
    if (boss.wallGap !== null) {
      ctx.save(); ctx.fillStyle = 'rgba(134,239,172,.14)'; ctx.fillRect(boss.wallGap - 50, boss.y + 50, 100, H);
      ctx.strokeStyle = '#86efac'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.strokeRect(boss.wallGap - 50, boss.y + 50, 100, H);
      ctx.fillStyle = '#bbf7d0'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillText('안전 틈', boss.wallGap, 230); ctx.restore();
    }
    ctx.save(); ctx.translate(boss.x, boss.y);
    if (G.bossDeath > 0 && !reduced) ctx.translate(rand(-3, 3), rand(-3, 3));
    glow(0, -h * .3, kind.color, 60, .4 + pulse * .3);
    if (rage) glow(0, 0, '#ef4444', 130, .3 + pulse * .25);
    ctx.drawImage(sprite(`boss-${kind.id}`, w, h), -w / 2, -h / 2, w, h);
    if (boss.flash > 0 && !reduced) { ctx.globalAlpha = .7; ctx.drawImage(sprite(`boss-${kind.id}`, w, h, true), -w / 2, -h / 2, w, h); ctx.globalAlpha = 1; }
    // 손상 단계: 체력이 줄수록 선체에서 불꽃이 튄다.
    const damage = 1 - clamp(boss.hp / boss.maxHp, 0, 1);
    if (damage > .3 && !reduced) {
      if (Art && Art.get('fx_fire')) {
        // 부서진 자리에서 불길과 연기가 오른다(자리는 고정, 크기만 너울댄다).
        const SPOTS = [[-.3, .05], [.28, -.1], [-.08, .2], [.14, .22], [-.36, -.2], [.38, .16]];
        for (let i = 0; i < Math.min(SPOTS.length, Math.ceil(damage * 6)); i += 1) {
          const [sx, sy] = SPOTS[i], wob = Math.sin(clock * 16 + i * 2.1) * .15;
          fxImage('fx_smoke', sx * w, sy * h - 10 - ((clock * 30 + i * 9) % 18), 34 + i * 2, .35);
          fxImage('fx_fire', sx * w, sy * h - 6, 30 * (1 + wob) + damage * 10, .85);
        }
      } else for (let i = 0; i < Math.ceil(damage * 4); i += 1) { const seed = Math.floor(clock * 7) * 7 + i * 13; glow(Math.sin(seed * 1.7) * w * .32, Math.cos(seed * 2.3) * h * .25, i % 2 ? '#fbbf24' : '#fb7185', 7 + (seed % 5), .8); }
    }
    ctx.restore();
  }
  function drawShot(s) {
    const r = s.r;
    glow(s.x, s.y, s.color, r * 2.2 + 4, .6);
    ctx.fillStyle = s.color;
    if (s.kind === 'laser') { rounded(s.x - r * .5, s.y - 15, r, 30, r * .5); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.fillRect(s.x - r * .17, s.y - 13, r * .34, 24); }
    else if (s.kind === 'missile') {
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vy, s.vx) + Math.PI / 2);
      flame(0, r * .8, r * .5, 9, '#fb923c'); ctx.fillStyle = s.color; ctx.beginPath(); ctx.moveTo(0, -r * 1.8); ctx.lineTo(r * .8, r); ctx.lineTo(-r * .8, r); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -r * .5, r * .3, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    } else if (s.kind === 'plasma') {
      const pulse = reduced ? 1 : 1 + Math.sin(clock * 30 + s.x) * .12;
      glow(s.x, s.y, s.color, r * 3 * pulse, .5); ctx.beginPath(); ctx.arc(s.x, s.y, r * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(s.x - r * .2, s.y - r * .2, r * .5, 0, Math.PI * 2); ctx.fill();
      if (!s.shard) { ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(s.x, s.y, r * 1.5, r * .5, reduced ? .5 : clock * 9, 0, Math.PI * 2); ctx.stroke(); }
    } else if (s.kind === 'chain') {
      ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.shadowColor = s.color; ctx.shadowBlur = 8; ctx.beginPath(); ctx.moveTo(s.x, s.y - 14);
      const jag = reduced ? 0 : Math.floor(clock * 40);
      for (let i = 1; i <= 4; i += 1) ctx.lineTo(s.x + (((i + jag) % 2) * 2 - 1) * 4.5, s.y - 14 + i * 7);
      ctx.stroke(); ctx.restore();
    } else if (s.kind === 'wave') {
      const w = s.width || 20;
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.vx, -s.vy)); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const [width, color, alpha] of [[7, s.color, .45], [3.5, s.color, .9], [1.5, '#ffffff', 1]]) { ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(-w, 9); ctx.quadraticCurveTo(0, -13, w, 9); ctx.stroke(); }
      ctx.restore();
    } else { ctx.beginPath(); ctx.ellipse(s.x, s.y, r * .7, r * 1.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.ellipse(s.x, s.y - r * .2, r * .28, r * .9, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  function drawBullet(b) {
    const color = b.color || '#fda4af';
    ctx.save(); ctx.translate(b.x, b.y); glow(0, 0, color, b.r * 2.4 + 3, .55); ctx.fillStyle = color;
    if (b.kind === 'missile') { ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2); flame(0, b.r * .7, b.r * .45, 9, '#fde047'); ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, -b.r * 1.6); ctx.lineTo(b.r * .75, b.r); ctx.lineTo(0, b.r * .65); ctx.lineTo(-b.r * .75, b.r); ctx.closePath(); ctx.fill(); }
    else if (b.kind === 'mine') {
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 8; k += 1) { ctx.save(); ctx.rotate(Math.PI / 8 + k * Math.PI / 4); ctx.fillRect(b.r - 1, -1.5, 6, 3); ctx.restore(); }
      ctx.fillStyle = b.fuse < .5 || Math.floor(b.fuse * 5) % 2 ? '#fef3c7' : '#7c2d12'; ctx.beginPath(); ctx.arc(0, 0, b.r * .4, 0, Math.PI * 2); ctx.fill();
    } else if (b.kind === 'needle') { ctx.rotate(Math.atan2(b.vy, b.vx)); rounded(-b.r * 3.5, -b.r * .6, b.r * 7, b.r * 1.2, b.r * .6); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.fillRect(-b.r, -b.r * .22, b.r * 4, b.r * .44); }
    else { ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(0, 0, b.r * .48, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = .55; ctx.strokeStyle = '#450a0a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(0, 0, b.r + 1, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  function drawItem(item) {
    if (item.kind === 'rune') { drawRuneItem(item); return; }
    const weapon = null;
    const color = item.kind === 'power' ? '#22d3ee' : weapon ? weapon.color : item.kind === 'life' ? '#fb7185' : '#c084fc';
    const label = item.kind === 'power' ? 'P' : weapon ? weapon.letter : item.kind === 'life' ? '♥' : 'B', pulse = reduced ? .5 : .5 + Math.sin(clock * 4.5 + item.x) * .5;
    ctx.save(); ctx.translate(item.x, item.y); glow(0, 0, color, 22 + pulse * 5, .55);
    ctx.save(); ctx.rotate(reduced ? 0 : clock * 1.4); ctx.strokeStyle = rgba(color, .8); ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    const icon = Art && Art.get(`ui-${item.kind}`);
    if (icon) { iconBox(icon, color, 0, pulse); ctx.restore(); return; }
    const box = ctx.createLinearGradient(0, -11, 0, 11); box.addColorStop(0, '#ffffff'); box.addColorStop(.25, color); box.addColorStop(1, rgba(color, .75));
    ctx.fillStyle = box; rounded(-11, -11, 22, 22, 6); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 1); ctx.restore();
  }
  /** FLUX 아이콘 상자: 어두운 유리판에 색 테두리, 아이콘은 살짝 떠오르며 커졌다 작아진다. turn은 판을 돌리는 각도(속성 상자는 마름모). */
  function iconBox(icon, color, turn, pulse) {
    ctx.save(); ctx.rotate(turn); ctx.fillStyle = 'rgba(2,6,23,.78)'; rounded(-12, -12, 24, 24, 6); ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.stroke(); ctx.restore();
    const size = 25 + pulse * 3; ctx.drawImage(icon, -size / 2, -size / 2 - (reduced ? 0 : pulse * 1.5), size, size);
  }
  /** 속성 상자는 마름모 모양이고 1.4초마다 다른 속성을 보여 준다. */
  function drawRuneItem(item) {
    const rune = C.RUNES[itemRune(item)], pulse = reduced ? .5 : .5 + Math.sin(clock * 5 + item.x) * .5;
    ctx.save(); ctx.translate(item.x, item.y); glow(0, 0, rune.color, 24 + pulse * 6, .6);
    ctx.save(); ctx.rotate(reduced ? 0 : -clock * 1.2); ctx.strokeStyle = rgba(rune.color, .85); ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 6; i += 1) { const a = i * Math.PI / 3; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 18, Math.sin(a) * 18); } ctx.closePath(); ctx.stroke(); ctx.restore();
    const icon = Art && Art.get(`ui-${itemRune(item)}`);
    if (icon) { iconBox(icon, rune.color, Math.PI / 4, pulse); ctx.restore(); return; }
    ctx.rotate(Math.PI / 4); const box = ctx.createLinearGradient(0, -11, 0, 11); box.addColorStop(0, '#ffffff'); box.addColorStop(.3, rune.color); box.addColorStop(1, rgba(rune.color, .7));
    ctx.fillStyle = box; rounded(-10, -10, 20, 20, 4); ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(rune.letter, 0, 1); ctx.restore();
  }
  /** 적에게 걸린 속성 상태(불탐 · 느려짐 · 부식)를 그린다. 손님 화면은 e.fx로 받는다. */
  function drawStatus(e, radius) {
    const fx = e.fx || [e.burn?.t > 0 ? 1 : 0, e.chill?.t > 0 ? 1 : 0, e.acid?.t > 0 ? e.acid.n : 0];
    if (!fx[0] && !fx[1] && !fx[2]) return;
    ctx.save();
    if (!reduced && Art && Art.get('fx_fire')) {
      // FLUX 상태 그림: 불꽃이 너울대고, 얼음 결정이 천천히 돌고, 산이 끓는다.
      const wob = Math.sin(clock * 18 + e.x) * .12;
      if (fx[1]) fxImage('fx_frost', e.x, e.y, radius * 2.8, .45, clock * .8 + e.x);
      if (fx[2]) fxImage('fx_acid', e.x, e.y + 2, radius * (1.6 + fx[2] * .12), .28 + fx[2] * .06, Math.sin(clock * 3 + e.y) * .4);
      if (fx[0]) fxImage('fx_fire', e.x, e.y - radius * .3, radius * (1.25 + wob), .6 + wob);
    }
    if (fx[1]) { ctx.strokeStyle = 'rgba(125,211,252,.75)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(e.x, e.y, radius + 4, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    if (fx[0]) glow(e.x, e.y, '#fb923c', radius * 1.1, reduced ? .35 : .3 + Math.sin(clock * 20 + e.x) * .12);
    for (let i = 0; i < fx[2]; i += 1) { ctx.fillStyle = '#a3e635'; ctx.beginPath(); ctx.arc(e.x - (fx[2] - 1) * 4 + i * 8, e.y - radius - 6, 2.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  /** 오른쪽 아래: 비행사 레벨, 경험치, 속성 칸 5개(속성 단계), 켜진 조합 이름. */
  function drawRunes() {
    const open = runeOpen(), n = C.RUNE_SLOTS, size = 20, gap = 4, right = W - 12, top = H - 36;
    ctx.save(); ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i += 1) {
      const x = right - (n - i) * size - (n - 1 - i) * gap, slot = G.runes[i], locked = i >= open, rune = slot && C.RUNES[slot.id];
      ctx.fillStyle = 'rgba(2,6,23,.7)'; rounded(x, top, size, size, 5); ctx.fill();
      ctx.lineWidth = 1.4; ctx.strokeStyle = locked ? 'rgba(148,163,184,.35)' : rune ? rune.color : 'rgba(148,163,184,.75)'; ctx.stroke();
      ctx.textAlign = 'center';
      if (rune) {
        ctx.globalAlpha = locked ? .35 : 1; if (!locked) glow(x + size / 2, top + size / 2, rune.color, 8 + slot.lv * 2, .5);
        const icon = Art && Art.get(`ui-${slot.id}`); if (icon) ctx.drawImage(icon, x + 1, top + 1, size - 2, size - 2); else { ctx.fillStyle = rune.color; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.fillText(rune.letter, x + size / 2, top + size / 2); }
        for (let k = 0; k < (slot.lv || 1); k += 1) { ctx.fillRect(x + 3 + k * 3.2, top + size - 3.5, 2.2, 2); }
        ctx.globalAlpha = 1;
      } else if (locked) { ctx.fillStyle = 'rgba(148,163,184,.6)'; ctx.font = 'bold 8px system-ui, sans-serif'; ctx.fillText(`Lv${C.SLOT_LEVELS[i]}`, x + size / 2, top + size / 2 + 1); }
    }
    const left = right - n * size - (n - 1) * gap;
    ctx.textAlign = 'right'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillStyle = '#a7f3d0'; ctx.fillText(`Lv ${G.pilotLevel}`, left - 6, top + 7);
    const need = C.xpToNext(G.pilotLevel); bar(left - 40, top + 15, 34, 3, G.pilotLevel >= C.PILOT_MAX ? 1 : G.xp / need, '#059669', '#6ee7b7');
    const names = C.comboNames(runeNow());
    if (names.length) { ctx.font = 'bold 10px system-ui, sans-serif'; ctx.fillStyle = '#fde68a'; ctx.fillText(names.slice(0, 3).join(' · ') + (names.length > 3 ? ` 외 ${names.length - 3}` : ''), right, top - 9); }
    ctx.restore();
  }
  function drawHud() {
    const scrim = ctx.createLinearGradient(0, 0, 0, 62); scrim.addColorStop(0, 'rgba(2,6,23,.78)'); scrim.addColorStop(1, 'rgba(2,6,23,0)');
    ctx.fillStyle = scrim; ctx.fillRect(0, 0, W, 62);
    const boss = G.boss;
    if (boss?.entering && !reduced) {
      ctx.save(); ctx.globalAlpha = .7;
      for (const y of [108, H - 78]) { ctx.fillStyle = '#7f1d1d'; ctx.fillRect(0, y, W, 12); ctx.fillStyle = '#fbbf24'; ctx.beginPath(); for (let x = -40 + (clock * 83) % 28; x < W + 20; x += 28) { ctx.moveTo(x, y + 12); ctx.lineTo(x + 10, y); ctx.lineTo(x + 20, y); ctx.lineTo(x + 10, y + 12); ctx.closePath(); } ctx.fill(); }
      ctx.restore();
    }
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    ctx.fillStyle = G.scorePop > 0 ? '#fde68a' : '#f8fafc'; ctx.font = `bold ${G.scorePop > 0 && !reduced ? 22 : 20}px system-ui, sans-serif`; ctx.fillText(G.score.toLocaleString('en-US'), 12, 9);
    if (G.chain > 1) {
      const fresh = clamp(G.chainT / 2.6, 0, 1), pop = reduced ? 0 : Math.max(0, fresh - .9) * 60;
      ctx.font = `bold ${Math.round(14 + pop)}px system-ui, sans-serif`; ctx.fillStyle = G.chain >= 20 ? '#fb923c' : '#fcd34d';
      ctx.fillText(`×${C.chainMultiplier(G.chain).toFixed(1)} · ${G.chain} CHAIN`, 12, 34); bar(12, 53, 96, 3, fresh, '#f59e0b', '#fde68a');
    }
    ctx.textAlign = 'right'; ctx.font = 'bold 13px system-ui, sans-serif';
    const lifeIcon = Art && Art.get('ui-life'), bombIcon = Art && Art.get('ui-bomb');
    for (let i = 0; i < Math.max(G.lives, C.SHIPS[G.ship].lives); i += 1) { if (lifeIcon) { ctx.globalAlpha = i < G.lives ? 1 : .25; ctx.drawImage(lifeIcon, W - 25 - i * 15, 8, 15, 15); ctx.globalAlpha = 1; continue; } ctx.fillStyle = i < G.lives ? '#fb7185' : 'rgba(148,163,184,.35)'; ctx.fillText('♥', W - 12 - i * 14, 10); }
    for (let i = 0; i < G.bombs; i += 1) { if (bombIcon) { ctx.drawImage(bombIcon, W - 26 - i * 15, 28, 16, 16); continue; } glow(W - 18 - i * 14, 36, '#c084fc', 7, .9); ctx.fillStyle = '#e9d5ff'; ctx.beginPath(); ctx.arc(W - 18 - i * 14, 36, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.textAlign = 'center';
    if (boss && !boss.entering) {
      const kind = C.bossKind(boss), rage = C.bossEnraged(boss);
      ctx.fillStyle = 'rgba(2,6,23,.78)'; rounded(96, 20, W - 192, 14, 7); ctx.fill();
      bar(100, 23, W - 200, 8, boss.hp / boss.maxHp, rage ? '#e11d48' : kind.color, rage ? '#fda4af' : '#ffffff');
      ctx.fillStyle = '#fb7185'; ctx.fillRect(100 + (W - 200) * .5 - 1, 21, 2, 12);
      ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillStyle = rage ? '#fecdd3' : kind.color; ctx.fillText(`${kind.name}${rage ? ' · 과부하' : ''}`, W / 2, 6);
      if (boss.rest > 0 && G.bossDeath <= 0) { ctx.fillStyle = '#fde68a'; ctx.fillText(`다음 · ${C.ATTACK_NAMES[C.nextAttack(boss)]}`, W / 2, 38); }
    } else { ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillStyle = '#a5f3fc'; ctx.fillText(`WAVE ${G.wave}`, W / 2, 10); ctx.font = '11px system-ui'; ctx.fillStyle = '#94a3b8'; ctx.fillText(sector().name, W / 2, 28); }
    // 하단: 무기와 강화 단계
    const dom = C.dominantRune(runeNow()), label = `${dom ? C.RUNES[dom].name : '기본'} 미사일`, weapon = { color: C.missileColor(runeNow()) };
    ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.fillStyle = weapon.color; ctx.fillText(label, 12, H - 24); ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = '#cbd5e1'; ctx.fillText(`발사 · ${C.firePattern(runeNow()).name}`, 12, H - 40); ctx.font = 'bold 12px system-ui, sans-serif'; ctx.fillStyle = weapon.color;
    const offset = ctx.measureText(label).width + 20;
    for (let i = 0; i < C.MAX_LEVEL - 1; i += 1) { ctx.fillStyle = i < G.level ? weapon.color : 'rgba(148,163,184,.3)'; rounded(offset + i * 11, H - 22, 8, 8, 2); ctx.fill(); }
    if (G.pilots) for (const c of G.pilots) { if (c === G.curPilot || c.gone) continue; const cs = C.runeSetup(c.runes || [], runeOpen()), cd = C.dominantRune(cs), w = { color: C.missileColor(cs), name: `${cd ? C.RUNES[cd].name : '기본'} 미사일` }; ctx.textAlign = 'right'; ctx.font = 'bold 11px system-ui, sans-serif'; ctx.fillStyle = w.color; ctx.fillText(`${c.name || '동료'} · ${w.name} ${c.level >= C.MAX_LEVEL ? 'EX' : 'Lv' + c.level} · 💣${c.bombs}`, W - 12, H - 66); ctx.textAlign = 'left'; ctx.font = 'bold 12px system-ui, sans-serif'; }
    const ex = G.level >= C.MAX_LEVEL; if (ex) glow(offset + 67, H - 18, '#fef08a', 12, reduced ? .6 : .5 + Math.sin(clock * 6) * .3);
    ctx.fillStyle = ex ? '#fef08a' : 'rgba(148,163,184,.4)'; ctx.fillText('EX', offset + 58, H - 24);
    drawRunes();
    if (!G.plan.boss) { bar(12, H - 9, W - 210, 3, G.planI / Math.max(1, G.plan.events.length), '#0891b2', '#67e8f9'); }
    if (G.bannerT > 0) {
      const alert = G.banner.startsWith('WARNING'), accent = alert ? '#fb7185' : G.banner.startsWith('TARGET') ? '#fbbf24' : '#67e8f9', enter = reduced ? 1 : clamp((2.2 - G.bannerT) / .18, 0, 1);
      ctx.save(); ctx.globalAlpha = Math.min(1, G.bannerT) * enter; ctx.translate(W / 2, 170); ctx.scale(1, .6 + enter * .4);
      const band = ctx.createLinearGradient(-W / 2, 0, W / 2, 0); band.addColorStop(0, 'rgba(2,6,23,0)'); band.addColorStop(.18, 'rgba(2,6,23,.9)'); band.addColorStop(.82, 'rgba(2,6,23,.9)'); band.addColorStop(1, 'rgba(2,6,23,0)');
      ctx.fillStyle = band; ctx.fillRect(-W / 2, -24, W, 48);
      const line = ctx.createLinearGradient(-W / 2, 0, W / 2, 0); line.addColorStop(0, rgba(accent, 0)); line.addColorStop(.5, accent); line.addColorStop(1, rgba(accent, 0));
      ctx.fillStyle = line; ctx.fillRect(-W / 2, -25, W, 2); ctx.fillRect(-W / 2, 23, W, 2);
      ctx.fillStyle = alert ? '#fecdd3' : '#ecfeff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 22px system-ui'; ctx.shadowColor = accent; ctx.shadowBlur = 10; ctx.fillText(G.banner, 0, 1); ctx.restore();
    }
    ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
    G.texts.forEach(n => { const size = reduced ? 13 : 13 + Math.max(0, n.life - .7) * 22; ctx.save(); ctx.globalAlpha = Math.min(1, n.life * 2); ctx.font = `bold ${size.toFixed(1)}px system-ui`; ctx.lineWidth = 3; ctx.strokeStyle = '#020617'; ctx.strokeText(n.text, n.x, n.y); ctx.fillStyle = n.color; ctx.fillText(n.text, n.x, n.y); ctx.restore(); });
  }
  function draw() {
    ctx.setTransform(pixelScale, 0, 0, pixelScale, 0, 0);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    drawBackground();
    if (!G) return;
    ctx.save();
    if (G.shake > 0) ctx.translate(rand(-G.shake, G.shake) * .5, rand(-G.shake, G.shake) * .5);
    // 점수 조각은 작고 옅은 금색 별로 그린다. 탄보다 흐리고, 점수판에 가까워질수록 작아진다.
    ctx.save(); ctx.fillStyle = '#fde68a';
    G.gems.forEach(gem => {
      const fly = clamp((gem.age - .4) / .5, 0, 1), size = 4.5 - fly * 2, spin = reduced ? 0 : gem.age * 3;
      ctx.globalAlpha = .75 - fly * .3; ctx.beginPath();
      for (let i = 0; i < 8; i += 1) { const a = spin + i * Math.PI / 4, r = i % 2 ? size * .4 : size; ctx[i ? 'lineTo' : 'moveTo'](gem.x + Math.cos(a) * r, gem.y + Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
    });
    ctx.restore();
    G.items.forEach(drawItem);
    if (!reduced) { ctx.save(); ctx.globalAlpha = .3; ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter'; G.shots.forEach(s => { ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(1.5, s.r * .7); ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * .035, s.y - s.vy * .035); ctx.stroke(); }); ctx.restore(); }
    eachPilot(() => { if (G.beam) {
      const p = G.player, fade = clamp(G.beam.t / .25, 0, 1), half = 34 * (reduced ? 1 : .9 + Math.sin(clock * 50) * .1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fade;
      const core = ctx.createLinearGradient(p.x - half, 0, p.x + half, 0);
      core.addColorStop(0, 'rgba(134,239,172,0)'); core.addColorStop(.3, 'rgba(134,239,172,.8)'); core.addColorStop(.5, '#ffffff'); core.addColorStop(.7, 'rgba(134,239,172,.8)'); core.addColorStop(1, 'rgba(134,239,172,0)');
      ctx.fillStyle = core; ctx.fillRect(p.x - half, 0, half * 2, p.y - 20); ctx.restore();
      glow(p.x, p.y - 26, '#86efac', 46, fade);
    } });
    G.shots.forEach(drawShot);
    G.enemies.forEach(drawEnemy);
    if (G.boss) { drawBoss(G.boss); drawStatus(G.boss, 56); }
    G.bullets.forEach(drawBullet);
    eachPilot(drawPlayer);
    G.fx.forEach(f => { if (!Art.additive(f.name)) drawFx(f); });
    G.fx.forEach(f => { if (Art.additive(f.name)) drawFx(f); });
    const soft = Art && Art.get('fx_boom1') ? .55 : 1;   // 폭발 그림이 있으면 둥근 빛은 옅게
    G.blasts.forEach(blast => { const span = blast.small ? .1 : .28, t = 1 - blast.life / span, radius = blast.r * (.45 + t * .7); glow(blast.x, blast.y, blast.color, radius, (1 - t) * .9 * soft); glow(blast.x, blast.y, '#ffffff', radius * .5, (1 - t) * (1 - t) * soft); });
    ctx.save(); ctx.lineCap = 'round';
    G.particles.forEach(q => {
      const alpha = clamp(q.life * 2, 0, 1);
      if (q.shard) { ctx.save(); ctx.globalAlpha = alpha; ctx.translate(q.x, q.y); ctx.rotate(q.spin * q.life); ctx.fillStyle = q.color; ctx.beginPath(); ctx.moveTo(-q.size, -q.size * .5); ctx.lineTo(q.size, 0); ctx.lineTo(-q.size * .4, q.size * .7); ctx.closePath(); ctx.fill(); ctx.restore(); return; }
      glow(q.x, q.y, q.color, q.size * 2.4, alpha); ctx.globalAlpha = alpha; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = q.size * .45; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * .025, q.y - q.vy * .025); ctx.stroke();
    });
    ctx.restore();
    if (G.arcs.length) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const a of G.arcs) {
        const alpha = clamp(a.life / .16, 0, 1);
        for (const [width, color] of [[6, a.color], [2, '#ffffff']]) { ctx.globalAlpha = alpha * (width > 3 ? .5 : 1); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); a.points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); }
        const end = a.points[a.points.length - 1]; glow(end[0], end[1], a.color, 16, alpha);
      }
      ctx.restore();
    }
    G.rings.forEach(r => { const t = 1 - r.life / .35; ctx.save(); ctx.globalAlpha = (1 - t) * .8; ctx.strokeStyle = r.color; ctx.lineWidth = 3 * (1 - t) + 1; ctx.beginPath(); ctx.arc(r.x, r.y, 6 + r.max * t, 0, Math.PI * 2); ctx.stroke(); ctx.restore(); });
    ctx.restore();
    if (G.flash > 0 && !reduced) { ctx.fillStyle = `rgba(207,250,254,${(G.flash / .35 * .28).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
    const danger = G.lives === 1 && G.player.dead <= 0 ? (reduced ? .2 : .12 + (.5 + Math.sin(clock * 3.8) * .5) * .16) : 0, edge = Math.max(danger, G.hurt / .45 * .45);
    if (edge > 0) { const grad = ctx.createRadialGradient(W / 2, H / 2, H * .34, W / 2, H / 2, H * .78); grad.addColorStop(0, 'rgba(225,29,72,0)'); grad.addColorStop(1, `rgba(225,29,72,${edge.toFixed(3)})`); ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H); }
    drawHud();
  }

  // ---------- 화면 덮개와 버튼 ----------
  const statusEl = el('statusEl');
  function say(text) { if (statusEl) statusEl.textContent = text; }
  function showOverlay(mode) {
    overlay.classList.toggle('hidden', !mode);
    shipPanel.classList.toggle('hidden', mode !== 'title' && mode !== 'over');
    const picking = mode === 'upgrade' || mode === 'socket';
    upgradePanel.classList.toggle('hidden', !picking);
    startBtn.classList.toggle('hidden', picking);
    quitBtn.classList.toggle('hidden', mode !== 'pause' && !(net && mode === 'over'));
    const coopP = el('coopPanel'), coopB = el('coopBtn');
    el('roomBox')?.classList.toggle('hidden', !!net || (mode !== 'title' && mode !== 'over'));
    if (coopP) { coopP.classList.toggle('hidden', mode !== 'coop'); coopB.classList.toggle('hidden', !!net || (mode !== 'title' && mode !== 'over')); }
    if (mode === 'coop') { shipPanel.classList.add('hidden'); startBtn.classList.add('hidden'); overlayTitle.textContent = '함께 하기'; overlayText.textContent = `내 기체: ${C.SHIPS[selectedShip].name} — 바꾸려면 혼자 하기 화면에서 고르세요.`; return; }
    if (mode !== 'over') { startBtn.disabled = false; quitBtn.textContent = '그만하기'; }
    if (mode === 'title') { overlayTitle.textContent = '1945EX'; overlayText.textContent = `기체를 고르고 출격하세요. 최고 ${best.toLocaleString('en-US')}점`; startBtn.textContent = '출격'; }
    else if (mode === 'pause') { overlayTitle.textContent = '일시정지'; overlayText.textContent = `점수 ${G.score.toLocaleString('en-US')} · 웨이브 ${G.wave}`; startBtn.textContent = '계속하기'; }
    else if (mode === 'upgrade') { overlayTitle.textContent = '보스 격파'; overlayText.textContent = '강화 하나를 고르세요.'; }
    else if (mode === 'socket') { overlayTitle.textContent = '속성 칸이 가득 찼습니다'; overlayText.textContent = `새 속성: ${C.RUNES[G.pendingRune].name} (${C.RUNES[G.pendingRune].trait}). 뺄 속성을 고르세요.`; }
    else if (mode === 'over') {
      overlayTitle.textContent = `게임 오버 · ${C.grade(G.score)}`; startBtn.textContent = net ? (net.host ? '같은 짝으로 다시 출격' : '방장을 기다리는 중') : '다시 출격'; startBtn.disabled = !!net && !net.host; quitBtn.textContent = net ? '방 나가기' : '그만하기';
      if (net) shipPanel.classList.add('hidden');
      overlayText.textContent = `점수 ${G.score.toLocaleString('en-US')} · 최고 ${best.toLocaleString('en-US')} · 웨이브 ${G.wave} · 격추 ${G.kills} · 최대 ${G.bestChain} 연쇄`;
      say(`게임 오버. 점수 ${G.score}`);
    }
    if (mode && !picking) startBtn.focus({ preventScroll: true });
  }
  function syncControls() {
    const playing = state === 'playing';
    el('bombBtn').disabled = !playing || !G || G.bombs <= 0;
    el('bombBtn').textContent = `💣 봄 ${G ? G.bombs : 2}`;
    el('pauseBtn').disabled = !!net || (state !== 'playing' && state !== 'paused');
    el('pauseBtn').textContent = state === 'paused' ? '▶' : '⏸';
    el('pauseBtn').setAttribute('aria-label', state === 'paused' ? '계속하기' : '일시정지');
    el('soundBtn').textContent = muted ? '🔇' : '🔊';
    el('soundBtn').setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기'); el('soundBtn').setAttribute('aria-pressed', String(!muted));
  }
  function toggleSound() {
    muted = !muted; store.set('spaceShooterMuted', muted);
    if (muted) audio?.suspend?.(); else { ensureAudio(); audio?.resume?.(); }
    syncControls();
  }
  const shell = el('gameShell');
  async function toggleFullscreen() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await shell.requestFullscreen(); } catch { say('전체화면을 사용할 수 없습니다.'); } }

  shipPanel.querySelectorAll('.ship-choice').forEach(button => {
    const art = button.querySelector('canvas');
    if (art) {
      // 기체 고르기 카드: 그림을 다 받은 뒤 한 번만 그린다(FLUX 그림, 못 받았으면 코드 그림).
      const key = `player-${button.dataset.ship}`, g = art.getContext('2d');
      const paint = () => { if (Art && Art.pending) { setTimeout(paint, 100); return; } const img = Art && Art.get(key); g.clearRect(0, 0, art.width, art.height); if (img) g.drawImage(img, 0, 0, art.width, art.height); else Sprites.render(g, key, art.width, art.height); };
      paint();
    }
    button.setAttribute('aria-pressed', String(button.dataset.ship === selectedShip));
    button.addEventListener('click', () => {
      selectedShip = button.dataset.ship; store.set('spaceShooterShip', selectedShip);
      shipPanel.querySelectorAll('.ship-choice').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    });
  });
  startBtn.addEventListener('click', () => { if (net) { if (net.host && state === 'over') hostStart(net.conn); return; } if (state === 'paused') togglePause(); else if (state === 'title' || state === 'over') startGame(); });
  quitBtn.addEventListener('click', toTitle);
  el('bombBtn').addEventListener('click', () => { useBomb(); canvas.focus({ preventScroll: true }); });
  el('pauseBtn').addEventListener('click', togglePause);
  el('soundBtn').addEventListener('click', toggleSound);
  el('fullscreenBtn').addEventListener('click', toggleFullscreen);
  if (!document.fullscreenEnabled) el('fullscreenBtn').disabled = true;

  // ---------- 입력 ----------
  document.addEventListener('keydown', event => {
    if (event.target?.matches?.('input, select, textarea')) return;
    if ((state === 'upgrade' || state === 'socket') && /^(Digit|Numpad)[1-6]$/.test(event.code)) { event.preventDefault(); if (!event.repeat) upgradePanel.children[Number(event.code.slice(-1)) - 1]?.click(); return; }
    if (event.target?.closest?.('button') && ['Space', 'Enter'].includes(event.code)) return;
    keys[event.code] = true;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'KeyB' || event.code === 'KeyX') useBomb();
    else if (event.code === 'KeyP' || event.code === 'Escape') togglePause();
    else if (event.code === 'KeyF') toggleFullscreen();
    else if (event.code === 'KeyM') toggleSound();
    else if ((event.code === 'Space' || event.code === 'Enter') && (state === 'title' || state === 'over') && !net && overlay.querySelector('#coopPanel')?.classList.contains('hidden') !== false) startGame();
  });
  document.addEventListener('keyup', event => { keys[event.code] = false; });
  function point(event) { const rect = canvas.getBoundingClientRect(); return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height }; }
  canvas.addEventListener('pointerdown', event => {
    if (state !== 'playing') return;
    if (event.pointerType === 'touch' && pointer.id !== null && event.pointerId !== pointer.id) { useBomb(); return; }   // 두 번째 손가락은 봄
    if (event.pointerType === 'mouse' && event.button === 2) { useBomb(); return; }
    const at = point(event);
    Object.assign(pointer, { active: true, touch: event.pointerType !== 'mouse', id: event.pointerId, x: at.x, y: at.y, anchorX: at.x, anchorY: at.y, shipX: G.player.x, shipY: G.player.y });
    try { canvas.setPointerCapture(event.pointerId); } catch {}
  });
  canvas.addEventListener('pointermove', event => {
    if (state !== 'playing') return;
    if (event.pointerType === 'mouse') { const at = point(event); Object.assign(pointer, { active: true, touch: false, x: at.x, y: at.y }); }
    else if (event.pointerId === pointer.id) { const at = point(event); pointer.x = at.x; pointer.y = at.y; }
  });
  for (const name of ['pointerup', 'pointercancel']) canvas.addEventListener(name, event => { if (event.pointerId === pointer.id) { pointer.id = null; if (pointer.touch) pointer.active = false; } });
  canvas.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') pointer.active = false; });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  function suspend() { Object.keys(keys).forEach(key => delete keys[key]); pointer.active = false; pointer.id = null; if (state === 'playing' && !net) togglePause(); }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });

  // ---------- 함께 하기(2인 협동) 연결 ----------
  // 방장 브라우저가 판을 돌리고 15번/초 화면 상태를 보낸다. 손님은 자기 기체만 직접 움직여 위치를 보내고, 나머지는 받은 대로 그린다.
  const SNAP_MS = 66, PILOT_MAX = 2;
  // 지연 보정(coop-net.js Smooth): 받은 위치를 왕복 지연만큼 앞으로 내다보고 화면은 부드럽게 따라간다.
  const Smooth = window.CoopNet?.Smooth || { track: (o, x, y) => { o.x = x; o.y = y; return o; }, step() {}, lead: () => 0 };
  const coopPanel = document.createElement('div'); coopPanel.id = 'coopPanel'; coopPanel.className = 'hidden';
  shipPanel.after(coopPanel);
  const coopBtn = document.createElement('button'); coopBtn.type = 'button'; coopBtn.className = 'ghost-btn'; coopBtn.id = 'coopBtn'; coopBtn.textContent = '👥 친구와 함께 (2인 협동)';
  startBtn.after(coopBtn);
  let lobby = null;
  coopBtn.addEventListener('click', () => {
    if (!window.CoopNet) { overlayText.textContent = '함께 하기를 불러오지 못했습니다. 새로고침해 주세요.'; return; }
    if (!lobby) lobby = CoopNet.lobby(coopPanel, { game: 'shooter', max: PILOT_MAX, btnClass: 'ghost-btn', primaryClass: 'primary-btn',
      hint: '둘이 함께 출격합니다. 라이프는 함께 쓰고, 무기·강화 단계·봄은 기체마다 따로입니다.',
      onJoin: wireConn, onStart: hostStart, onBack: () => showOverlay('title'),
      onClose: () => { if (net) { net = null; state = 'title'; G = null; } showOverlay('coop'); syncControls(); } });
    showOverlay('coop');
  });
  function openCoop() { coopBtn.click(); }
  const roomBox = document.createElement('div'); roomBox.id = 'roomBox'; coopBtn.parentElement.after(roomBox);
  if (window.CoopNet) CoopNet.roomList(roomBox, { game: 'shooter', onJoin: code => { openCoop(); lobby?.joinCode(code); } });
  if (window.CoopNet && CoopNet.joinParam()) setTimeout(() => { const code = CoopNet.joinParam(); history.replaceState(null, '', location.pathname); openCoop(); lobby?.joinCode(code); }, 0);
  function makePilot(pid, ship, name, x) {
    return { pid, name, ship, weapon: 'vulcan', level: 1, sub: null, subT: 0, optionT: 0, muzzle: 0, ghostT: 0, beam: null, storm: null, bombs: 2, shield: false, runes: [null, null, null, null, null], quadT: 5, quintT: 8,
      player: { x, y: H - 90, invuln: 2, cooldown: 0, tilt: 0, dead: 0 } };
  }
  function coopRun(list) {
    const run = newRun(list[0].ship);
    run.pilots = list.map((q, i) => makePilot(q.pid, q.ship, q.name, W / 2 + (i ? 60 : -60)));
    run.lives = Math.min(6, list.reduce((sum, q) => sum + C.SHIPS[q.ship].lives, 0) - 1);
    run.curPilot = null; G = run; swapTo(run.pilots[0]);
    return run;
  }
  function wireConn(c) {
    const picks = {};
    c.on('roster', () => { if (!c.isHost) c.send({ t: 'ship', ship: selectedShip }); });
    c.on('guest', (slot, d) => {
      if (d.t === 'ship') { picks[slot] = C.SHIPS[d.ship] ? d.ship : 'balanced'; return; }
      if (!net || !net.host || net.conn !== c || !G?.pilots) return;
      const pilot = G.pilots.find(q => q.slot === slot); if (!pilot || pilot.gone) return;
      // 손님 기체 위치는 초당 30번 오므로, 사이 프레임은 손님 시계(d.c) 기준 속도로 이어 그린다(hostSmooth).
      if (d.t === 'pos') { const q = pilot === G.curPilot ? G.player : pilot.player; if (q.dead > 0) return; Smooth.track(q, clamp(Number(d.x) || q.x, 16, W - 16), clamp(Number(d.y) || q.y, 24, H - 24), Number(d.c) / 1000, q, 0); q.tilt = clamp(Number(d.tilt) || 0, -1, 1); }
      else if (d.t === 'bomb') asPilot(pilot, useBomb);
      else if (d.t === 'pick' && state === 'upgrade' && G.upChoices?.includes(d.id)) pickUpgrade(d.id);
    });
    c.on('left', m => { if (net?.host && net.conn === c && G?.pilots) { const pilot = G.pilots.find(q => q.slot === m.slot); if (pilot) { pilot.gone = true; floatText(`${pilot.name || '동료'} 님이 나갔습니다`, W / 2, H * .4, '#fecaca'); } } });
    c.on('start', m => beginGuest(c, m));
    c.on('s', m => { if (net && !net.host && net.conn === c) applySnap(m); });
    c.picks = picks;
  }
  function hostStart(c) {
    ensureAudio(); audio?.resume?.();
    const list = [{ pid: 0, slot: 0, ship: selectedShip, name: c.name(0) }];
    for (const p of c.players.filter(p => p.slot > 0).slice(0, PILOT_MAX - 1)) list.push({ pid: list.length, slot: p.slot, ship: c.picks[p.slot] || 'balanced', name: p.name });
    coopRun(list); G.pilots.forEach((q, i) => { q.slot = list[i].slot; });
    net = { conn: c, host: true, ev: [], last: 0 };
    c.send({ t: 'start', pilots: list });
    state = 'playing'; pointer.active = false; Object.keys(keys).forEach(key => delete keys[key]);
    startWave(1); showOverlay(null); syncControls(); canvas.focus({ preventScroll: true });
  }
  function beginGuest(c, m) {
    const list = Array.isArray(m.pilots) ? m.pilots.slice(0, PILOT_MAX).map(q => ({ pid: q.pid | 0, slot: q.slot | 0, ship: C.SHIPS[q.ship] ? q.ship : 'balanced', name: String(q.name || '') })) : [];
    const mine = list.find(q => q.slot === c.slot); if (!mine) return;
    ensureAudio(); audio?.resume?.();
    coopRun(list); swapTo(G.pilots[list.indexOf(mine)]);
    G.plan = { boss: false, events: { length: 0 } };
    net = { conn: c, host: false, me: mine.pid, posT: 0 };
    state = 'playing'; pointer.active = false; Object.keys(keys).forEach(key => delete keys[key]);
    showOverlay(null); syncControls(); canvas.focus({ preventScroll: true });
  }
  function leaveNet() { if (lobby) lobby.leave(); net = null; }
  const round = (k, v) => k === 'hit' || k === 'curPilot' ? undefined : typeof v === 'number' ? Math.round(v * 10) / 10 : v;
  let serial = 0;
  function snapshot() {
    const pilots = G.pilots.map(c => { const get = k => c === G.curPilot ? G[k] : c[k], q = get('player');
      return { pid: c.pid, gone: !!c.gone, weapon: get('weapon'), level: get('level'), bombs: get('bombs'), shield: get('shield'), runes: get('runes'), beam: get('beam'), storm: get('storm'), muzzle: get('muzzle'),
        p: { x: q.x, y: q.y, tilt: q.tilt, invuln: q.invuln, dead: q.dead } }; });
    for (const e of G.enemies) e.nid ??= ++serial;
    return { tm: Math.round(performance.now()), state, score: G.score, wave: G.wave, lives: G.lives, chain: G.chain, chainT: G.chainT, bestChain: G.bestChain, kills: G.kills, pilotLevel: G.pilotLevel, xp: G.xp, time: G.time, bossDeath: G.bossDeath, flash: G.flash, hurt: G.hurt,
      pb: !!G.plan?.boss, pn: G.plan?.events.length || 0, pi: G.planI, up: state === 'upgrade' ? G.upChoices : null, owned: G.owned,
      pilots, enemies: G.enemies.map(e => { const o = {}; for (const k in e) if (typeof e[k] !== 'object' || e[k] === null) o[k] = e[k]; o.fx = [e.burn?.t > 0 ? 1 : 0, e.chill?.t > 0 ? 1 : 0, e.acid?.t > 0 ? e.acid.n : 0]; return o; }), boss: G.boss,
      bullets: G.bullets.map(b => [b.x, b.y, b.vx, b.vy, b.r, b.kind, b.color, b.fuse || 0]), items: G.items.map(i => ({ x: i.x, y: i.y, kind: i.kind, age: i.age, cycle: i.cycle })),
      gems: G.gems.slice(0, 60).map(g => [g.x, g.y, g.vx, g.vy, g.age]) };
  }
  function netFrame(now) {
    if (!net.host || !net.conn.connected || !G?.pilots || now - net.last < SNAP_MS) return;
    net.last = now; net.conn.send(JSON.stringify({ t: 's', g: snapshot(), ev: net.ev }, round)); net.ev = [];
  }
  const REPLAY = { burst, debris, ring, floatText, arc, shake, announce, sfx, fxAt };
  function applySnap(m) {
    const s = m.g; if (!s || !G?.pilots || !Array.isArray(s.pilots)) return;
    const t = typeof s.tm === 'number' ? s.tm / 1000 : undefined, lead = Smooth.lead(net.conn);
    for (const k of ['score', 'wave', 'lives', 'chain', 'chainT', 'bestChain', 'kills', 'pilotLevel', 'xp', 'time', 'bossDeath', 'flash', 'hurt']) if (typeof s[k] === 'number') G[k] = s[k];
    G.plan = { boss: !!s.pb, events: { length: s.pn | 0 } }; G.planI = s.pi | 0; G.owned = s.owned || {};
    for (const q of s.pilots) {
      const c = G.pilots.find(x => x.pid === q.pid); if (!c) continue; const own = c === G.curPilot, set = (k, v) => { c[k] = v; if (own) G[k] = v; };
      for (const k of ['weapon', 'level', 'bombs', 'shield', 'beam', 'storm', 'muzzle']) set(k, q[k] ?? null);
      set('runes', Array.isArray(q.runes) ? q.runes.slice(0, C.RUNE_SLOTS).map(r => r && C.RUNES[r.id] ? { id: r.id, at: r.at | 0, lv: clamp(r.lv | 0, 1, C.RUNE_MAX) } : null) : [null, null, null, null, null]);
      c.gone = q.gone; const p = own ? G.player : c.player; p.invuln = q.p.invuln; p.dead = q.p.dead;
      if (!own) { Smooth.track(p, q.p.x, q.p.y, t, p, lead); p.tilt = q.p.tilt; }
    }
    if (el('bombBtn').textContent !== `💣 봄 ${G.bombs}`) syncControls();
    const old = new Map(G.enemies.map(e => [e.nid, e]));
    G.enemies = (s.enemies || []).map(e => Smooth.track(e, e.x, e.y, t, old.get(e.nid), lead));
    if (s.boss) G.boss = Smooth.track(s.boss, s.boss.x, s.boss.y, t, G.boss, lead); else G.boss = null;
    // 적 탄은 곧게 날아가므로 왕복 지연만큼 앞으로 옮겨 두면 방장이 판정하는 자리와 맞는다.
    G.bullets = (s.bullets || []).map(([x, y, vx, vy, r, kind, color, fuse]) => ({ x: x + vx * lead, y: y + vy * lead, vx, vy, r, kind, color, fuse, age: 0 }));
    G.items = s.items || []; G.gems = (s.gems || []).map(([x, y, vx, vy, age]) => ({ x, y, vx, vy, age }));
    if (Array.isArray(m.ev)) for (const [name, ...args] of m.ev) if (REPLAY[name]) try { REPLAY[name](...args); } catch {}
    if (s.state !== state) {
      if (s.state === 'upgrade') { state = 'upgrade'; buildUpgradeCards((s.up || []).map(id => C.UPGRADES.find(u => u.id === id)).filter(Boolean)); showOverlay('upgrade'); overlayText.textContent = '강화 하나를 고르세요. 누가 골라도 둘 다에게 적용됩니다.'; }
      else if (s.state === 'playing') { state = 'playing'; showOverlay(null); canvas.focus({ preventScroll: true }); }
      else if (s.state === 'over') { state = 'over'; G.ended = true; if (G.score > best) { best = G.score; store.set('spaceShooterBest', best); } showOverlay('over'); }
      syncControls();
    }
  }
  // 방장 화면: 손님 기체를 받은 위치 사이로 이어 그린다(위치가 0.3초 넘게 안 오면 멈춰 둔다).
  function hostSmooth(dt) {
    if (!G?.pilots || state !== 'playing') return;
    const now = performance.now() / 1000;
    for (const c of G.pilots) { if (!c.slot || c.gone) continue; const q = c === G.curPilot ? G.player : c.player;
      if (q.dead > 0 || q.sAt === undefined || now - q.sAt > .3) continue; Smooth.step(q, dt, 0); q.x = clamp(q.x, 16, W - 16); q.y = clamp(q.y, 24, H - 24); }
  }
  function guestStep(dt) {
    clock += dt;
    if (!reduced) stars.forEach(s => { s.y += s.speed * dt; if (s.y > H) { s.y = -2; s.x = Math.random() * W; } });
    if (!G) return;
    G.bannerT = Math.max(0, G.bannerT - dt); G.shake = Math.max(0, G.shake - dt * 30); G.flash = Math.max(0, G.flash - dt); G.hurt = Math.max(0, G.hurt - dt);
    for (const list of [G.particles, G.blasts, G.rings, G.texts]) { for (const item of list) item.life -= dt; }
    G.particles = G.particles.filter(q => { q.x += q.vx * dt; q.y += q.vy * dt; return q.life > 0; });
    G.blasts = G.blasts.filter(q => q.life > 0); G.rings = G.rings.filter(q => q.life > 0);
    G.texts = G.texts.filter(q => { q.y -= 26 * dt; return q.life > 0; }); stepFx(dt);
    for (const a of G.arcs) a.life -= dt; G.arcs = G.arcs.filter(a => a.life > 0);
    for (const ghost of G.ghosts) ghost.life -= dt; G.ghosts = G.ghosts.filter(ghost => ghost.life > 0);
    if (state !== 'playing') return;
    const lead = Smooth.lead(net.conn), ease = o => Smooth.step(o, dt, lead);
    // 내 기체는 바로 움직이고 위치를 방장에게 보낸다
    const me = G.player;
    if (me.dead <= 0) { moveLocal(me, C.SHIPS[G.ship], dt); me.invuln = Math.max(0, me.invuln - dt); net.posT -= dt; if (net.posT <= 0) { net.posT = .033; net.conn.send({ t: 'pos', c: Math.round(performance.now()), x: Math.round(me.x * 10) / 10, y: Math.round(me.y * 10) / 10, tilt: Math.round(me.tilt * 100) / 100 }); } }
    for (const c of G.pilots) if (c !== G.curPilot) ease(c.player);
    for (const e of G.enemies) ease(e); if (G.boss) ease(G.boss);
    for (const b of G.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const item of G.items) { item.age += dt; item.y += 70 * dt; }
    for (const gem of G.gems) { gem.age += dt; if (gem.age < .4) { gem.x += gem.vx * dt; gem.y += gem.vy * dt; } else { const dx = 46 - gem.x, dy = 20 - gem.y, d = Math.hypot(dx, dy) || 1, v = 260 + (gem.age - .4) * 1500; gem.x += dx / d * Math.min(d, v * dt); gem.y += dy / d * Math.min(d, v * dt); } }
    // 아군 탄은 보내지 않고, 기체마다 같은 무기·단계로 그림만 쏜다(피해는 방장 쪽에서 계산)
    eachPilot(() => {
      const p = G.player; G.muzzle = Math.max(0, G.muzzle - dt); if (p.dead > 0 || G.bossDeath > 0) return;
      p.cooldown -= dt;
      if (p.cooldown <= 0) { const rs = runeNow(); p.cooldown += C.missileInterval(rs, G.ship, G.owned.rate); p.volley = (p.volley || 0) + 1; for (const shot of C.missiles(G.level, rs, p.volley)) if (G.shots.length < 300) G.shots.push({ x: p.x + shot.dx, y: p.y - 22, vx: shot.vx, vy: shot.vy, r: shot.r, kind: shot.kind, pierce: shot.pierce, color: shot.color, age: 0, hit: [] }); G.muzzle = .06; if (isLocal()) sfx('shot'); }
    });
    const targets = G.boss ? [...G.enemies, G.boss] : G.enemies;
    for (const s of G.shots) {
      s.age += dt; s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.y < -30 || s.y > H + 30 || s.x < -30 || s.x > W + 30) { s.dead = true; continue; }
      if (s.pierce > 0 || s.width) continue;
      for (const e of targets) { const r = e.type === 'boss' ? 60 : e.r; if (Math.abs(e.x - s.x) < r + s.r && Math.abs(e.y - s.y) < r + s.r) { s.dead = true; break; } }
    }
    G.shots = G.shots.filter(s => !s.dead);
  }

  // ---------- 화면 크기와 반복 ----------
  function resize() { pixelScale = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.round(W * pixelScale); canvas.height = Math.round(H * pixelScale); }
  window.addEventListener('resize', resize); resize();
  let last = 0, running = true;
  function frame(now) {
    // 한 프레임에서 오류가 나도 다음 프레임은 계속 돈다(예전에는 오류 한 번에 게임이 멈췄다).
    requestAnimationFrame(frame);
    try { if (running) { const dt = Math.min(.05, Math.max(0, (now - last) / 1000) || .016); if (net && !net.host) guestStep(dt); else { if (net) hostSmooth(dt); update(dt); } if (net) netFrame(now); draw(); } }
    catch (err) { if (!frame.reported) { frame.reported = true; console.error('1945EX frame error', err); } }
    finally { last = now; }
  }
  showOverlay('title'); syncControls();
  requestAnimationFrame(now => { last = now; requestAnimationFrame(frame); });

  // 브라우저 검증용 창구. 게임 진행에는 쓰지 않는다.
  window.ShooterGame = {
    get state() { return state; }, get run() { return G; }, get best() { return best; },
    start(ship) { if (ship && C.SHIPS[ship]) selectedShip = ship; startGame(); }, update, draw, startWave, useBomb, hitPlayer, pickUpgrade, togglePause, toTitle,
    pickSocket, get pendingRune() { return G && G.pendingRune; },
    give(kind, pick) { collect({ kind, age: 0, cycle: [pick || (kind === 'rune' ? 'fire' : G.weapon)] }); },
    xp(amount) { addXp(amount, G.player.x, G.player.y); }, runeSetup: () => runeNow(),
    spawn(type, x, y, extra) { const e = C.makeEnemy(type, G.wave, x, y, extra); G.enemies.push(e); return e; },
    freeze(value) { running = !value; }, setReduced(value) { reduced = Boolean(value); }
  };
})();
