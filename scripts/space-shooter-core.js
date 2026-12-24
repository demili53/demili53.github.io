/* 비행기 게임 규칙. 화면·입력과 무관한 순수 계산만 담아 node로 검증한다. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShooterCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const W = 480, H = 640, MAX_LEVEL = 6;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  const SHIPS = {
    power: { name: '파워형', note: '공격 +35% · 느림', speed: 270, damage: 1.35, rate: 1.1, lives: 3 },
    balanced: { name: '균형형', note: '라이프 +1', speed: 330, damage: 1, rate: 1, lives: 4 },
    speed: { name: '스피드형', note: '속도·연사 +20%', speed: 400, damage: .85, rate: .82, lives: 3 }
  };
  /** 미사일 모양 6가지. 무기를 고르는 게 아니라, 가장 높은 단계의 속성이 미사일 모양과 봄 마무리를 정한다(속성이 없으면 vulcan). */
  const WEAPONS = {
    vulcan: { name: '발칸', letter: 'V', color: '#67e8f9', interval: .11, note: '정면 집중 연사', ex: '날개 사격 추가', bomb: '전방위 탄막' },
    spread: { name: '스프레드', letter: 'S', color: '#fde047', interval: .17, note: '넓게 퍼지는 산탄', ex: '벽에 튕기는 탄', bomb: '도탄 산탄' },
    laser: { name: '레이저', letter: 'L', color: '#86efac', interval: .16, note: '적을 꿰뚫는 광선', ex: '굵은 무한 관통', bomb: '레이저 포격' },
    missile: { name: '미사일', letter: 'M', color: '#fda4af', interval: .3, note: '적을 쫓는 유도탄', ex: '명중 시 폭발', bomb: '미사일 일제 사격' },
    plasma: { name: '플라즈마', letter: 'Z', color: '#c4b5fd', interval: .42, note: '느리지만 넓게 터지는 구체', ex: '폭발이 파편으로 갈라짐', bomb: '플라즈마 붕괴' },
    chain: { name: '번개', letter: 'C', color: '#7dd3fc', interval: .2, note: '주변 적으로 옮겨 붙는 전격', ex: '5번 연쇄', bomb: '번개 폭풍' },
    wave: { name: '파동', letter: 'W', color: '#f0abfc', interval: .26, note: '폭넓게 훑는 관통 파동', ex: '적탄을 지움', bomb: '대파동' }
  };
  const WEAPON_KEYS = Object.keys(WEAPONS);

  // ---------- 적 ----------
  const ENEMIES = {
    grunt: { hp: 3, score: 100, r: 17, size: 50 },
    shooter: { hp: 6, score: 200, r: 19, size: 58 },
    rusher: { hp: 4, score: 150, r: 16, size: 56 },
    sniper: { hp: 5, score: 300, r: 18, size: 58 },
    splitter: { hp: 10, score: 250, r: 22, size: 62 },
    mini: { hp: 2, score: 60, r: 11, size: 30 },
    armored: { hp: 16, score: 350, r: 20, size: 56 },
    carrier: { hp: 14, score: 400, r: 23, size: 66 },
    elite: { hp: 12, score: 500, r: 21, size: 62 }
  };
  function makeEnemy(type, wave, x, y, extra) {
    const base = ENEMIES[type], hp = Math.round(base.hp * (1 + (Math.max(1, wave) - 1) * .12));
    return Object.assign({ type, x, y, hp, maxHp: hp, r: base.r, score: base.score, age: 0, vx: 0, vy: 0, move: 'down', speed: 95 + wave * 3, fire: type === 'grunt' ? .6 + (Math.abs(Math.round(x * 13)) % 19) / 10 : .9 }, extra);
  }
  const aimed = (x, y, px, py, speed, count, spread, extra) => {
    const base = Math.atan2(py - y, px - x), out = [];
    for (let i = 0; i < count; i += 1) { const a = base + (i - (count - 1) / 2) * spread; out.push(Object.assign({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 5, kind: 'orb', color: '#fda4af', age: 0 }, extra)); }
    return out;
  };
  const ringOf = (x, y, count, speed, offset, extra) => {
    const out = [];
    for (let i = 0; i < count; i += 1) { const a = offset + i * Math.PI * 2 / count; out.push(Object.assign({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: 5, kind: 'orb', color: '#fda4af', age: 0 }, extra)); }
    return out;
  };

  // ---------- 적 사격: 웨이브가 오를수록 더 자주, 더 많이 쏜다 ----------
  const FIRES = { grunt: 2.6, shooter: 1.25, elite: 1.05, armored: 1.35, rusher: 0, splitter: 2.2, carrier: 1.6 };
  const fireScale = wave => Math.max(.55, 1 - (Math.max(1, wave) - 1) * .035);
  /** 적 종류별 한 번의 사격. */
  function enemyVolley(e, player, wave, speed) {
    const lv = Math.max(1, wave);
    if (e.type === 'grunt') return aimed(e.x, e.y, player.x, player.y, speed * .9, lv >= 8 ? 2 : 1, .14, { color: '#fda4af' });
    if (e.type === 'shooter') return e.volley % 3 === 0
      ? ringOf(e.x, e.y, 8 + Math.min(6, Math.floor(lv / 3)), speed * .7, e.volley * .3, { color: '#e879f9' })
      : aimed(e.x, e.y, player.x, player.y, speed, 3 + Math.min(4, Math.floor(lv / 3)), .17, { color: '#e879f9' });
    if (e.type === 'elite') return e.volley % 2
      ? aimed(e.x, e.y, player.x, player.y, speed * 1.1, 5 + Math.min(4, Math.floor(lv / 4)), .13, { color: '#fde047' })
      : ringOf(e.x, e.y, 12 + Math.min(8, Math.floor(lv / 3)), speed * .75, e.volley * .2, { color: '#fde047' });
    if (e.type === 'armored') return aimed(e.x, e.y, e.x, e.y + 100, speed * .9, 5 + Math.min(4, Math.floor(lv / 4)), .28, { color: '#cbd5e1' });
    if (e.type === 'splitter') return ringOf(e.x, e.y, 6, speed * .65, e.volley * .5, { color: '#fdba74' });
    if (e.type === 'carrier') return ringOf(e.x, e.y, 10, speed * .6, e.volley * .3, { color: '#a5f3fc' });
    return [];
  }

  /** 적 한 기를 dt만큼 움직인다. 새로 쏜 탄 목록을 돌려준다. */
  function stepEnemy(e, dt, player, wave) {
    const bullets = [], bulletSpeed = 150 + wave * 5;
    e.age += dt;
    if (e.move === 'sine') { e.y += e.speed * dt; e.x = e.baseX + Math.sin(e.age * 2.2 + (e.phase || 0)) * (e.amp || 60); }
    else if (e.move === 'swoop') {
      // 옆에서 들어와 호를 그리며 반대편으로 빠져나간다.
      const t = e.age * (e.speed / 260); e.x = e.fromX + (e.toX - e.fromX) * t / 2.6; e.y = -30 + Math.sin(Math.min(Math.PI, t * 1.2)) * (e.depth || 300);
      if (t * 1.2 >= Math.PI) e.gone = true;
    } else if (e.move === 'hover') {
      if (e.y < e.holdY) e.y += e.speed * 1.3 * dt;
      else if (e.age < e.leaveAt) e.x = clamp(e.x + Math.sin(e.age * 1.4 + (e.phase || 0)) * 55 * dt, 30, W - 30);
      else e.y += e.speed * 1.6 * dt;
    } else if (e.move === 'dive') {
      if (e.y < 80 && !e.locked) e.y += e.speed * 1.6 * dt;
      else if (!e.locked) { e.locked = true; e.wait = .6; bullets.push(...aimed(e.x, e.y, player.x, player.y, bulletSpeed, 3, .22, { color: '#fda4af' })); e.aimX = player.x; e.aimY = player.y; const dx = player.x - e.x, dy = Math.max(120, player.y - e.y), d = Math.hypot(dx, dy); e.vx = dx / d * (400 + wave * 6); e.vy = dy / d * (400 + wave * 6); }
      else if (e.wait > 0) e.wait -= dt;
      else { e.x += e.vx * dt; e.y += e.vy * dt; }
    } else if (e.move === 'cross') { e.x += e.vx * dt; e.y += Math.sin(e.age * 2) * 12 * dt; }
    else if (e.move === 'bounce') { e.x += e.vx * dt; e.y += e.speed * dt; if (e.x < 16 || e.x > W - 16) { e.vx *= -1; e.x = clamp(e.x, 16, W - 16); } }
    else e.y += e.speed * dt;

    const onScreen = e.y > 10 && e.y < H * .7;
    if (e.type === 'sniper') {
      if (e.aim > 0) { e.aim -= dt; if (e.aim <= 0) { bullets.push({ x: e.x, y: e.y, vx: Math.cos(e.aimAngle) * 470, vy: Math.sin(e.aimAngle) * 470, r: 4, kind: 'needle', color: '#f87171', age: 0 }); if (wave >= 8) for (const side of [-1, 1]) { const a = e.aimAngle + side * .12; bullets.push({ x: e.x, y: e.y, vx: Math.cos(a) * 440, vy: Math.sin(a) * 440, r: 4, kind: 'needle', color: '#f87171', age: 0 }); } e.fire = 1.6 * fireScale(wave); } }
      else if (onScreen && e.y >= e.holdY) { e.fire -= dt; if (e.fire <= 0) { e.aim = .7; e.aimAngle = Math.atan2(player.y - e.y, player.x - e.x); } }
    } else if (onScreen && FIRES[e.type]) {
      e.fire -= dt;
      if (e.fire <= 0) {
        e.volley = (e.volley || 0) + 1;
        bullets.push(...enemyVolley(e, player, wave, bulletSpeed));
        e.fire = FIRES[e.type] * fireScale(wave);
      }
    }
    if (e.y > H + 40 || e.x < -70 || e.x > W + 70) e.gone = true;
    return bullets;
  }

  // ---------- 편대: 무작위 낱개가 아니라 짜인 대형으로 등장한다 ----------
  const FORMATIONS = {
    line: { from: 1, weight: 3, build(w, r, t) { const out = []; for (let i = 0; i < 5; i += 1) out.push({ t, type: 'grunt', x: 80 + i * 80, y: -30, move: 'down' }); return out; } },
    vee: { from: 2, weight: 3, build(w, r, t) { const c = 150 + r() * 180, out = []; for (let i = -2; i <= 2; i += 1) out.push({ t, type: w >= 3 && i === 0 ? 'elite' : 'grunt', x: c + i * 50, y: -30 - Math.abs(i) * 30, move: 'sine', baseX: c + i * 50, amp: 26, speed: 80 + w * 2 }); return out; } },
    stream: { from: 1, weight: 3, build(w, r, t) { const base = 110 + r() * 260, out = []; for (let i = 0; i < 6; i += 1) out.push({ t: t + i * .32, type: 'grunt', x: base, y: -30, move: 'sine', baseX: base, amp: 80, phase: 0, speed: 120 + w * 3 }); return out; } },
    swoop: { from: 2, weight: 3, build(w, r, t) { const left = r() < .5, out = []; for (let i = 0; i < 5; i += 1) out.push({ t: t + i * .3, type: 'grunt', x: left ? -30 : W + 30, y: -30, move: 'swoop', fromX: left ? -30 : W + 30, toX: left ? W + 30 : -30, depth: 260 + r() * 80, speed: 150 + w * 3 }); return out; } },
    gunline: { from: 2, weight: 2, build(w, r, t) { const n = w >= 6 ? 3 : 2, out = []; for (let i = 0; i < n; i += 1) out.push({ t: t + i * .2, type: 'shooter', x: W * (i + 1) / (n + 1), y: -30, move: 'hover', holdY: 90 + r() * 90, leaveAt: 8, phase: i * 2 }); return out; } },
    pincer: { from: 3, weight: 2, build(w, r, t) { const n = w >= 7 ? 4 : 2, out = []; for (let i = 0; i < n; i += 1) out.push({ t: t + Math.floor(i / 2) * .5, type: 'rusher', x: i % 2 ? W - 50 - r() * 60 : 50 + r() * 60, y: -30, move: 'dive' }); return out; } },
    splitters: { from: 4, weight: 2, build(w, r, t) { return [0, 1].map(i => ({ t: t + i * .4, type: 'splitter', x: 130 + i * 220, y: -30, move: 'down', speed: 60 + w * 2 })); } },
    bulwark: { from: 6, weight: 2, build(w, r, t) { const c = 140 + r() * 200; return [{ t, type: 'armored', x: c - 60, y: -30, move: 'down', speed: 50 + w }, { t, type: 'armored', x: c + 60, y: -30, move: 'down', speed: 50 + w }, { t: t + .6, type: 'shooter', x: c, y: -30, move: 'hover', holdY: 80, leaveAt: 9 }]; } },
    snipers: { from: 7, weight: 2, build(w, r, t) { return [0, 1].map(i => ({ t: t + i * .5, type: 'sniper', x: 90 + i * 300, y: -30, move: 'hover', holdY: 70 + r() * 50, leaveAt: 9, phase: i * 3 })); } }
  };
  const isBossWave = wave => wave > 0 && wave % 5 === 0;
  /** 웨이브 편성표. 같은 웨이브 번호는 항상 같은 편성이다. */
  function wavePlan(wave) {
    if (isBossWave(wave)) return { boss: true, events: [{ t: 1.6, type: 'boss' }] };
    const r = rng(wave * 7919 + 13), names = Object.keys(FORMATIONS).filter(name => FORMATIONS[name].from <= wave);
    const count = Math.min(9, 3 + Math.floor(wave / 2)), gap = Math.max(1.9, 3.3 - wave * .07), events = [];
    let t = 1.2, last = '';
    for (let i = 0; i < count; i += 1) {
      const pool = names.filter(name => name !== last), total = pool.reduce((sum, name) => sum + FORMATIONS[name].weight, 0);
      let pick = r() * total, chosen = pool[0];
      for (const name of pool) { pick -= FORMATIONS[name].weight; if (pick <= 0) { chosen = name; break; } }
      events.push(...FORMATIONS[chosen].build(wave, r, t)); last = chosen; t += gap;
    }
    // 세 웨이브마다 보급 수송기가 화면 위를 가로지른다.
    if (wave % 3 === 2) events.push({ t: 4, type: 'carrier', x: -40, y: 70, move: 'cross', vx: 70 });
    events.sort((a, b) => a.t - b.t);
    return { boss: false, events };
  }

  // ---------- 보스 ----------
  const BOSSES = [
    { id: 'destroyer', name: '파괴자', color: '#f0abfc', hp: 1, speed: 1, attacks: ['fan', 'missiles', 'rain'] },
    { id: 'weaver', name: '직조자', color: '#5eead4', hp: .9, speed: 1.5, attacks: ['spiral', 'cross', 'rings'] },
    { id: 'fortress', name: '요새', color: '#fbbf24', hp: 1.3, speed: .55, attacks: ['wall', 'mines', 'beam'] }
  ];
  const ATTACK_NAMES = { fan: '부채꼴 탄막', missiles: '추적 미사일', rain: '탄막 비', spiral: '나선 탄막', cross: '교차 탄막', rings: '연속 고리', wall: '탄막 벽', mines: '기뢰 살포', beam: '레이저' };
  const ATTACK_TIME = { fan: 2.4, missiles: 2, rain: 2.6, spiral: 2.6, cross: 2.4, rings: 2.6, wall: 3.6, mines: 2.2, beam: 3.4 };
  const bossTier = wave => Math.max(1, Math.floor(wave / 5));
  const bossKindFor = wave => BOSSES[(bossTier(wave) - 1) % BOSSES.length];
  function makeBoss(wave) {
    const tier = bossTier(wave), kind = bossKindFor(wave), hp = Math.round((260 + tier * 190) * kind.hp);
    return { type: 'boss', kind: kind.id, tier, x: W / 2, y: -80, r: 46, w: 150, hp, maxHp: hp, score: 5000 + tier * 2500, age: 0, entering: true, attack: -1, attackT: 0, rest: 1.2, emit: 0, volley: 0, beam: null, wallGap: null, dir: 1 };
  }
  const bossKind = boss => BOSSES.find(kind => kind.id === boss.kind) || BOSSES[0];
  const bossEnraged = boss => boss.hp <= boss.maxHp * .5;
  const nextAttack = boss => bossKind(boss).attacks[(boss.attack + 1) % 3];

  /** 보스를 dt만큼 진행한다. 새 탄 목록을 돌려주고, 레이저와 벽의 틈은 boss.beam / boss.wallGap으로 알린다. */
  function stepBoss(boss, dt, player, random) {
    const out = [], kind = bossKind(boss), rage = bossEnraged(boss), speed = (150 + boss.tier * 12) * (rage ? 1.15 : 1), pace = rage ? .75 : 1;
    boss.age += dt;
    if (boss.entering) { boss.y += 70 * dt; if (boss.y >= 96) { boss.y = 96; boss.entering = false; } return out; }
    boss.x += boss.dir * 62 * kind.speed * dt;
    if (boss.x < 90) { boss.x = 90; boss.dir = 1; } else if (boss.x > W - 90) { boss.x = W - 90; boss.dir = -1; }
    if (kind.id === 'weaver') boss.y = 96 + Math.sin(boss.age * 1.5) * 18;

    if (boss.rest > 0) {
      boss.rest -= dt;
      // 벽은 쏘기 전에 틈의 위치를 먼저 알려 준다.
      if (boss.rest <= .6 && nextAttack(boss) === 'wall' && boss.wallGap === null) boss.wallGap = clamp(player.x + (random() - .5) * 200, 70, W - 70);
      if (boss.rest <= 0) { boss.attack = (boss.attack + 1) % 3; boss.attackT = ATTACK_TIME[kind.attacks[boss.attack]]; boss.emit = 0; boss.volley = 0; }
      return out;
    }
    const attack = kind.attacks[boss.attack], x = boss.x, y = boss.y + 30;
    boss.attackT -= dt; boss.emit -= dt;
    const every = interval => { if (boss.emit > 0) return false; boss.emit += interval * pace; boss.volley += 1; return true; };
    if (attack === 'fan') { if (every(.5)) out.push(...aimed(x, y, player.x, player.y, speed, 9 + Math.min(8, boss.tier * 2), .14, { color: '#f0abfc' })); }
    else if (attack === 'missiles') { if (every(.7)) for (let i = 0; i < Math.min(6, 2 + boss.tier); i += 1) out.push({ x: x + (i - Math.min(4, boss.tier) / 2) * 22, y, vx: 0, vy: speed * .75, r: 7, kind: 'missile', color: '#fb923c', homing: 1.3 + boss.tier * .1, age: 0 }); }
    else if (attack === 'rain') { if (every(.05)) out.push({ x: 20 + random() * (W - 40), y: boss.y - 10, vx: (random() - .5) * 40, vy: speed * (.9 + random() * .4), r: 4.5, kind: 'orb', color: '#f0abfc', age: 0 }); }
    else if (attack === 'spiral') { if (every(.055)) { const swing = Math.sin(boss.volley * .32) * 1.0; for (const side of [-1, 1]) out.push({ x: x + side * 18, y, vx: Math.cos(Math.PI / 2 + side * swing) * speed * .85, vy: Math.sin(Math.PI / 2 + side * swing) * speed * .85, r: 5, kind: 'orb', color: '#5eead4', age: 0 }); } }
    else if (attack === 'cross') { if (every(.42)) for (const side of [-1, 1]) for (let k = 0; k < 7; k += 1) { const a = Math.PI / 2 + side * (.1 + k * .15) * (boss.volley % 2 ? 1 : .7); out.push({ x: x + side * 60, y: y - 10, vx: Math.cos(a) * speed * .9, vy: Math.sin(a) * speed * .9, r: 5, kind: 'orb', color: '#99f6e4', age: 0 }); } }
    else if (attack === 'rings') { if (every(.45)) out.push(...ringOf(x, y, 16 + Math.min(10, boss.tier * 2), speed * .75, boss.volley * .26, { color: '#5eead4' })); }
    else if (attack === 'wall') {
      if (every(.95)) {
        const gap = boss.wallGap === null ? W / 2 : boss.wallGap;
        for (let bx = 15; bx <= W - 15; bx += 30) if (Math.abs(bx - gap) >= 50) out.push({ x: bx, y: boss.y + 20, vx: 0, vy: speed * .72, r: 6, kind: 'orb', color: '#fbbf24', age: 0 });
        boss.wallGap = clamp(gap + (random() < .5 ? -1 : 1) * (70 + random() * 50), 70, W - 70);   // 다음 벽의 틈을 미리 알린다
      }
    } else if (attack === 'mines') { if (every(.7)) for (let i = 0; i < Math.min(6, 3 + boss.tier); i += 1) { const tx = 40 + random() * (W - 80), ty = 230 + random() * 230; out.push({ x, y, vx: (tx - x) * 1.4, vy: (ty - y) * 1.4, r: 9, kind: 'mine', color: '#fb923c', fuse: 1.5, burst: speed * .65, age: 0 }); } }
    else if (attack === 'beam') {
      if (!boss.beam && every(1.6)) boss.beam = { x: clamp(player.x, 40, W - 40), width: 54, phase: 'warning', t: .9 };
      else if (boss.beam) { boss.beam.t -= dt; if (boss.beam.t <= 0) { if (boss.beam.phase === 'warning') { boss.beam.phase = 'active'; boss.beam.t = .5; } else boss.beam = null; } }
    }
    if (boss.attackT <= 0) { boss.rest = rage ? .5 : .85; boss.beam = null; if (attack === 'wall') boss.wallGap = null; }
    return out;
  }
  /** 적탄 한 발을 진행한다. 기뢰가 터지면 새 탄 목록을 돌려주고 bullet.dead를 세운다. */
  function stepBullet(b, dt, player) {
    b.age += dt;
    if (b.kind === 'missile' && b.age < 2.2) {
      const speed = Math.hypot(b.vx, b.vy), current = Math.atan2(b.vy, b.vx), target = Math.atan2(player.y - b.y, player.x - b.x);
      const delta = ((target - current + Math.PI * 3) % (Math.PI * 2)) - Math.PI, next = current + clamp(delta, -b.homing * dt, b.homing * dt);
      b.vx = Math.cos(next) * speed; b.vy = Math.sin(next) * speed;
    } else if (b.kind === 'mine') {
      const drag = Math.max(0, 1 - 2.6 * dt); b.vx *= drag; b.vy *= drag; b.fuse -= dt;
      if (b.fuse <= 0) { b.dead = true; return ringOf(b.x, b.y, 8, b.burst, Math.PI / 8, { color: '#fb923c' }); }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y > H + 24 || b.y < -40 || b.x < -24 || b.x > W + 24) b.dead = true;
    return null;
  }


  // ---------- 속성 각인: 아군 탄에 붙이는 속성 5칸과 조합 효과 ----------
  /** 속성 5종. 가진 속성의 상자를 또 먹으면 칸을 더 쓰지 않고 그 속성이 강해진다(1~5단계, ×1 ~ ×2.4). */
  const RUNES = {
    fire: { name: '화염', letter: '화', color: '#fb923c', note: '맞은 적이 2초 동안 불탄다', trait: '크고 느린 탄이 터지며 주변까지 태운다', shape: 'plasma', bomb: '화염 붕괴' },
    frost: { name: '서리', letter: '서', color: '#7dd3fc', note: '맞은 적이 1.5초 동안 느려진다', trait: '빠른 얼음 창이 단계만큼 적을 꿰뚫는다', shape: 'laser', bomb: '빙결 포격' },
    shock: { name: '전격', letter: '전', color: '#fde047', note: '맞힌 적에서 가까운 적에게 전류가 옮겨 붙는다', trait: '단계만큼 주변 적에게 연쇄', shape: 'chain', bomb: '번개 폭풍' },
    acid: { name: '부식', letter: '부', color: '#a3e635', note: '맞을수록 적이 받는 피해가 커진다 (최대 5중첩)', trait: '적을 쫓아가는 유도탄', shape: 'missile', bomb: '부식 유도탄 일제 사격' },
    shard: { name: '파편', letter: '파', color: '#f0abfc', note: '적을 격추하면 파편이 사방으로 튄다', trait: '탄 수가 늘고 부채꼴로 퍼진다', shape: 'spread', bomb: '파편 폭풍' }
  };
  const RUNE_KEYS = Object.keys(RUNES);
  const RUNE_POWER = [0, 1, 1.35, 1.7, 2.05, 2.4];
  const RUNE_SLOTS = 5, RUNE_MAX = 5;
  /** 두 속성을 함께 넣으면 생기는 조합 효과 10종. */
  const SYNERGIES = [
    { id: 'steam', pair: ['fire', 'frost'], name: '증기 폭발', note: '불타면서 느려진 적을 맞히면 작은 폭발' },
    { id: 'overheat', pair: ['fire', 'shock'], name: '과열', note: '불타는 적이 격추되면 폭발' },
    { id: 'acidfire', pair: ['fire', 'acid'], name: '산성 불길', note: '부식된 적은 2배로 불탄다' },
    { id: 'embers', pair: ['fire', 'shard'], name: '불씨 파편', note: '파편이 적을 불태운다' },
    { id: 'superconduct', pair: ['frost', 'shock'], name: '초전도', note: '느려진 적을 맞히면 전류가 2번 더 옮겨 붙는다' },
    { id: 'frostbite', pair: ['frost', 'acid'], name: '동상', note: '느려진 적에게 부식이 2중첩씩 쌓인다' },
    { id: 'iceshard', pair: ['frost', 'shard'], name: '얼음 파편', note: '파편이 적을 느리게 하고 2기를 꿰뚫는다' },
    { id: 'corrode', pair: ['shock', 'acid'], name: '부식 전류', note: '옮겨 붙는 전류가 부식을 쌓고 피해 +50%' },
    { id: 'stormshard', pair: ['shock', 'shard'], name: '번개 파편', note: '파편이 맞힌 적에게서 전류가 튄다' },
    { id: 'collapse', pair: ['acid', 'shard'], name: '붕괴', note: '부식 3중첩 이상인 적은 파편을 2배로 뿌린다' }
  ];
  /** 세 속성 조합 10종: 격추할 때 25% 확률로 세 속성이 한꺼번에 터지는 폭발. 효과는 들어 있는 속성마다 다르다. */
  const TRIADS = [
    { id: 'stormfront', set: ['fire', 'frost', 'shock'], name: '폭풍전선', note: '불·얼음·번개가 함께 터진다' },
    { id: 'acidrain', set: ['fire', 'frost', 'acid'], name: '산성비', note: '불·얼음·부식이 함께 터진다' },
    { id: 'meteor', set: ['fire', 'frost', 'shard'], name: '운석우', note: '불·얼음·파편이 함께 터진다' },
    { id: 'furnace', set: ['fire', 'shock', 'acid'], name: '용광로', note: '불·번개·부식이 함께 터진다' },
    { id: 'fireworks', set: ['fire', 'shock', 'shard'], name: '불꽃놀이', note: '불·번개·파편이 함께 터진다' },
    { id: 'volcanic', set: ['fire', 'acid', 'shard'], name: '화산탄', note: '불·부식·파편이 함께 터진다' },
    { id: 'toxicstorm', set: ['frost', 'shock', 'acid'], name: '독성 폭풍', note: '얼음·번개·부식이 함께 터진다' },
    { id: 'hailstorm', set: ['frost', 'shock', 'shard'], name: '우박 폭풍', note: '얼음·번개·파편이 함께 터진다' },
    { id: 'glacier', set: ['frost', 'acid', 'shard'], name: '빙하 붕괴', note: '얼음·부식·파편이 함께 터진다' },
    { id: 'electrolysis', set: ['shock', 'acid', 'shard'], name: '전해 폭발', note: '번개·부식·파편이 함께 터진다' }
  ];
  /** 네 속성 조합 5종: 5초마다 화면에서 가장 단단한 적에게 네 속성 폭발이 떨어진다. */
  const QUADS = [
    { id: 'cataclysm', set: ['fire', 'frost', 'shock', 'acid'], name: '대재앙', note: '5초마다 가장 단단한 적에게 불·얼음·번개·부식 폭발' },
    { id: 'starfall', set: ['fire', 'frost', 'shock', 'shard'], name: '별똥별 폭풍', note: '5초마다 가장 단단한 적에게 불·얼음·번개·파편 폭발' },
    { id: 'primal', set: ['fire', 'frost', 'acid', 'shard'], name: '원시 대지', note: '5초마다 가장 단단한 적에게 불·얼음·부식·파편 폭발' },
    { id: 'thunderpeak', set: ['fire', 'shock', 'acid', 'shard'], name: '화산 뇌우', note: '5초마다 가장 단단한 적에게 불·번개·부식·파편 폭발' },
    { id: 'polar', set: ['frost', 'shock', 'acid', 'shard'], name: '극지 폭풍', note: '5초마다 가장 단단한 적에게 얼음·번개·부식·파편 폭발' }
  ];
  /** 다섯 속성 모두: 8초마다 화면 전체에 다섯 속성이 터진다. */
  const QUINT = { id: 'dawn', set: RUNE_KEYS.slice(), name: '오색 개벽', note: '8초마다 화면의 모든 적에게 다섯 속성 폭발' };

  /** 비행사 레벨: 격추하면 경험치가 쌓이고, 레벨 3과 6에서 속성 칸이 하나씩 열린다. */
  const PILOT_MAX = 20;
  const xpToNext = level => 20 + (level - 1) * 15;
  const xpFor = type => type === 'boss' ? 0 : Math.max(1, Math.round(ENEMIES[type].score / 100));
  const bossXp = tier => 30 + tier * 10;
  const SLOT_LEVELS = [1, 3, 6, 10, 15];
  const runeSlotsOpen = level => SLOT_LEVELS.filter(need => level >= need).length;
  const pilotDamage = level => 1 + (Math.min(PILOT_MAX, level) - 1) * .02;
  /** 경험치를 더하고 오른 레벨 수를 돌려준다. state는 { pilotLevel, xp }. */
  function gainXp(state, amount) {
    let ups = 0; state.xp += amount;
    while (state.pilotLevel < PILOT_MAX && state.xp >= xpToNext(state.pilotLevel)) { state.xp -= xpToNext(state.pilotLevel); state.pilotLevel += 1; ups += 1; }
    if (state.pilotLevel >= PILOT_MAX) state.xp = 0;
    return ups;
  }
  // ---------- 속성 미사일: 무기 대신 속성과 파워 단계로 미사일이 정해진다 ----------
  const BASE_MISSILE = { name: '기본', color: '#67e8f9', interval: .11 };
  /** 미사일 모양을 정하는 속성: 단계가 가장 높은 것, 같으면 속성 순서. 없으면 null. */
  function dominantRune(setup) {
    let best = null;
    for (const key of RUNE_KEYS) if ((setup && setup.count[key] || 0) > (best ? setup.count[best] : 0)) best = key;
    return best;
  }
  const missileKind = setup => { const d = dominantRune(setup); return d ? RUNES[d].shape : 'vulcan'; };
  const missileColor = setup => { const d = dominantRune(setup); return d ? RUNES[d].color : BASE_MISSILE.color; };
  /**
   * 한 번 발사할 때 나가는 미사일 목록. 넣은 속성의 특성이 한 발에 모두 겹친다.
   * 파워(1~5, 6은 EX)는 줄 수와 피해, 속성 단계(1~5)는 그 속성 특성의 세기를 정한다.
   */
  /** 발사 형태: 속성 하나는 그 속성 모양, 둘 이상은 단계가 높은 두 속성의 조합 모양. 세·네·다섯 속성 조합은 덧붙는 사격이 생긴다. */
  const PATTERNS = {
    none: '일자 사격', fire: '중탄 집중', frost: '평행 광선', shock: '지그재그', acid: '측면 발사', shard: '부채꼴',
    steam: 'X자 교차', overheat: '3연 점사', acidfire: '화염 날개', embers: '불씨 부채', superconduct: '파동 사격',
    frostbite: '호위 유도', iceshard: '얼음 장벽', corrode: '회전 나선', stormshard: '흩뿌리기', collapse: '앞뒤 파편'
  };
  const PATTERN_EXTRA = { triad: '삼지창', quad: '사방 사격', quint: '오색 회오리' };
  function firePattern(setup) {
    const keys = RUNE_KEYS.filter(key => setup && setup.count[key]).sort((a, b) => setup.count[b] - setup.count[a] || RUNE_KEYS.indexOf(a) - RUNE_KEYS.indexOf(b));
    let base = 'none';
    if (keys.length === 1) base = keys[0];
    else if (keys.length >= 2) base = SYNERGIES.find(sy => sy.pair.includes(keys[0]) && sy.pair.includes(keys[1])).id;
    const extra = !setup ? null : setup.quint ? 'quint' : setup.quad ? 'quad' : setup.triads && setup.triads.length ? 'triad' : null;
    return { base, extra, name: extra ? `${PATTERN_EXTRA[extra]} + ${PATTERNS[base]}` : PATTERNS[base] };
  }
  const aimShot = (angle, speed) => ({ vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed });
  /**
   * 한 번 발사할 때 나가는 미사일 목록. 넣은 속성의 특성이 한 발에 모두 겹친다.
   * 파워(1~5, 6은 EX)는 줄 수와 피해, 속성 단계(1~5)는 그 속성 특성의 세기, 속성 조합은 발사 형태를 정한다.
   * volley는 몇 번째 발사인지(흔들리거나 도는 형태에 쓴다).
   */
  function missiles(level, setup, volley) {
    const lv = clamp(Math.round(level), 1, MAX_LEVEL), ex = lv >= MAX_LEVEL, L = key => (setup && setup.count[key]) || 0, out = [], v = Math.max(0, Math.floor(volley || 0));
    const total = RUNE_KEYS.reduce((sum, key) => sum + L(key), 0), kind = missileKind(setup), color = missileColor(setup);
    const fire = L('fire'), frost = L('frost'), shock = L('shock'), acid = L('acid'), shard = L('shard');
    const lanes = Math.min(lv, 5) + (shard ? Math.ceil(shard / 2) : 0), fan = shard ? 22 + shard * 10 : 14;
    const dmg = (1 + total * .08) * (fire ? 1.25 : 1) * (ex ? 1.15 : 1), speed = 680 * (fire ? .75 : 1) * (frost ? 1.15 : 1);
    const trait = {
      kind, color, pierce: frost, r: 4 + (fire ? 2 + fire * .6 : 0),
      splash: fire ? 26 + fire * 6 : 0, chain: shock, range: shock ? 100 + shock * 12 : 0,
      homing: acid ? 1.5 + acid * .7 : 0, speed: acid ? speed * .85 : 0
    };
    const pattern = firePattern(setup), add = (dx, vel, scale) => out.push(Object.assign({ dx, vx: vel.vx, vy: vel.vy, dmg: dmg * (scale || 1) }, trait));
    const straight = (dx, vx, vy, scale) => add(dx, { vx, vy: vy === undefined ? -speed : vy }, scale);
    for (let i = 0; i < lanes; i += 1) {
      const k = i - (lanes - 1) / 2, side = k === 0 ? 0 : Math.sign(k), odd = i % 2 ? 1 : -1;
      switch (pattern.base) {
        case 'fire': straight(k * 5, k * 6); break;
        case 'frost': straight(k * 16, 0); break;
        case 'shock': straight(k * 9, k * 14 + (v % 2 ? 90 : -90)); break;
        case 'acid': if (side) straight(k * 10, side * (150 + Math.abs(k) * 40), -speed * .55); else straight(0, 0); break;
        case 'shard': straight(k * 9, k * fan, -speed + Math.abs(k) * 14); break;
        case 'steam': straight(k * 16, -k * 55); break;
        case 'overheat': if (v % 3 !== 2) straight(k * 6, k * 8, undefined, 1.5); break;
        case 'acidfire': if (Math.abs(k) <= .5) straight(k * 5, 0, undefined, 1.3); else straight(k * 10, side * (170 + Math.abs(k) * 30), -speed * .5); break;
        case 'embers': if (Math.abs(k) <= 1) straight(k * 5, k * 8, undefined, 1.2); else straight(k * 9, k * fan, -speed + Math.abs(k) * 14); break;
        case 'superconduct': straight(k * 10, k * 10 + Math.sin(v * .6) * 170); break;
        case 'frostbite': straight(k * 14, 0); break;
        case 'iceshard': straight(k * 20, 0); break;
        case 'corrode': add(k * 6, aimShot(Math.sin(v * .35) * .8 + k * .12, speed)); break;
        case 'stormshard': add(k * 6, aimShot((((v * 7 + i * 13) % 17) / 16 - .5) * .9, speed * (.85 + ((v + i) % 3) * .08))); break;
        case 'collapse': straight(k * 9, k * fan, -speed + Math.abs(k) * 14); break;
        default: straight(k * 9, k * 14);
      }
    }
    // 조합 모양에 딸린 추가 사격
    if (pattern.base === 'frostbite') for (const sd of [-1, 1]) straight(sd * 26, sd * 130, -speed * .6, .5);
    if (pattern.base === 'collapse') for (const sd of [-1, 1]) straight(sd * 14, sd * 220, speed * .35, .5);
    if (pattern.extra) for (const sd of [-1, 1]) add(sd * 10, aimShot(sd * .5, speed * .9), .6);
    if (pattern.extra === 'quad' || pattern.extra === 'quint') for (const sd of [-1, 1]) add(sd * 16, aimShot(sd * 1.2, speed * .8), .6);
    if (pattern.extra === 'quint') for (let j = 0; j < 4; j += 1) add(0, aimShot(v * .45 + j * Math.PI / 2, speed * .7), .6);
    if (ex) for (const sd of [-1, 1]) out.push(Object.assign({ dx: sd * 22, vx: sd * 210, vy: -speed * .95, dmg }, trait));
    return out;
  }
  /** 발사 간격: 화염이 있으면 조금 느려진다. */
  function missileInterval(setup, ship, rateBonus) {
    return BASE_MISSILE.interval * ((setup && setup.count.fire) ? 1.18 : 1) * SHIPS[ship].rate * Math.pow(.92, rateBonus || 0);
  }
  /** 지금 켜진 조합 이름: 큰 조합부터. */
  function comboNames(rs) {
    const out = [];
    if (rs.quint) out.push(QUINT.name);
    if (rs.quad) out.push(QUADS.find(q => q.id === rs.quad).name);
    for (const id of rs.triads) out.push(TRIADS.find(t => t.id === id).name);
    for (const id of rs.synergies) out.push(SYNERGIES.find(t => t.id === id).name);
    return out;
  }
  /** 서로 다른 조합 효과의 총수: 두 속성 10 + 세 속성 10 + 네 속성 5 + 다섯 속성 1 = 26. */
  const COMBO_TOTAL = SYNERGIES.length + TRIADS.length + QUADS.length + 1;
  /** 속성 상자를 먹었을 때 쓸 칸. 이미 가진 속성이면 그 칸(강화), 아니면 열린 빈칸, 다 차면 열린 칸 가운데 가장 오래된 칸을 바꾼다. */
  function runeSlotFor(slots, open, id) {
    for (let i = 0; i < open; i += 1) if (slots[i] && slots[i].id === id) return i;
    for (let i = 0; i < open; i += 1) if (!slots[i]) return i;
    let oldest = 0;
    for (let i = 1; i < open; i += 1) if (slots[i].at < slots[oldest].at) oldest = i;
    return oldest;
  }
  /** 열린 칸의 속성으로 지금 켜진 효과를 계산한다. */
  function runeSetup(slots, open) {
    const count = {}, power = {};
    for (let i = 0; i < Math.min(RUNE_SLOTS, open); i += 1) if (slots[i]) count[slots[i].id] = Math.max(count[slots[i].id] || 0, clamp(slots[i].lv || 1, 1, RUNE_MAX));
    for (const key of RUNE_KEYS) power[key] = RUNE_POWER[count[key] || 0];
    /** 조합의 세기: 들어간 속성 단계의 평균을 배율로 쓴다. */
    const comboPower = set => set.reduce((sum, key) => sum + power[key], 0) / set.length;
    const all = set => set.every(key => count[key]);
    const synergies = SYNERGIES.filter(s => all(s.pair)).map(s => s.id);
    const triads = TRIADS.filter(t => all(t.set)).map(t => t.id), quad = (QUADS.find(q => all(q.set)) || {}).id || null, quint = all(QUINT.set);
    return { count, power, synergies, triads, quad, quint, comboPower, has: id => synergies.includes(id), empty: !Object.keys(count).length };
  }

  // ---------- 점수와 강화 ----------
  const chainMultiplier = chain => 1 + Math.min(35, Math.max(0, chain)) * .2;
  const UPGRADES = [
    { id: 'damage', name: '화력 증폭', note: '공격력 +15%', max: 4 },
    { id: 'rate', name: '연사 가속', note: '발사 간격 -8%', max: 4 },
    { id: 'life', name: '긴급 수리', note: '라이프 +1', max: 99 },
    { id: 'bomb', name: '봄 보급', note: '봄 +2', max: 99 },
    { id: 'shield', name: '방어막', note: '다음 피격 1회 방어', max: 99 },
    { id: 'magnet', name: '회수 자석', note: '아이템 흡수 범위 2배', max: 1 },
    { id: 'option', name: '지원기', note: '함께 사격하는 지원기 +1 (최대 2)', max: 2 },
    { id: 'pierce', name: '관통탄', note: '모든 탄이 적 1기를 더 꿰뚫음', max: 2 },
    { id: 'crit', name: '치명타', note: '15% 확률로 2배 피해 (중첩 +10%)', max: 3 },
    { id: 'runeup', name: '각인 강화', note: '가장 낮은 속성 +1단계', max: 99 },
    { id: 'keep', name: '화력 보존', note: '피격해도 화력이 내려가지 않음', max: 1 }
  ];
  /** 보스 격파 후 고를 강화 세 가지. 이미 한도에 닿은 것은 빼고 고른다. */
  function upgradeChoices(owned, state, random) {
    const pool = UPGRADES.filter(u => (owned[u.id] || 0) < u.max && !(u.id === 'runeup' && !state.canRuneUp) && !(u.id === 'life' && state.lives >= 6) && !(u.id === 'shield' && state.shield) && !(u.id === 'bomb' && state.bombs >= 5));
    const picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
    return picks;
  }
  const grade = score => score >= 200000 ? 'S' : score >= 80000 ? 'A' : score >= 25000 ? 'B' : 'C';

  return Object.freeze({ W, H, MAX_LEVEL, SHIPS, WEAPONS, WEAPON_KEYS, ENEMIES, BOSSES, ATTACK_NAMES, UPGRADES, clamp, rng, makeEnemy, stepEnemy, wavePlan, isBossWave,
    makeBoss, bossKind, bossKindFor, bossTier, bossEnraged, nextAttack, stepBoss, stepBullet, chainMultiplier, upgradeChoices, grade, aimed, ringOf,
    BASE_MISSILE, dominantRune, missileKind, missileColor, missiles, missileInterval, firePattern, PATTERNS, PATTERN_EXTRA, RUNES, RUNE_KEYS, RUNE_POWER, RUNE_SLOTS, RUNE_MAX, SYNERGIES, TRIADS, QUADS, QUINT, COMBO_TOTAL, comboNames, SLOT_LEVELS, PILOT_MAX, xpToNext, xpFor, bossXp, runeSlotsOpen, pilotDamage, gainXp, runeSlotFor, runeSetup });
});
