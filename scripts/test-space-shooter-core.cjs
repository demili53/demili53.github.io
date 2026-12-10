// 비행기 게임 규칙 모듈 검증: node scripts/test-space-shooter-core.cjs
const assert = require('node:assert/strict');
const C = require('./space-shooter-core.js');
const Sprites = require('./shooter-sprites.js');
let n = 0;
const check = (name, fn) => { fn(); n += 1; console.log(`PASS ${n}. ${name}`); };
const player = { x: 240, y: 560 };

check('웨이브 편성은 같은 번호면 항상 같다', () => assert.deepEqual(C.wavePlan(7), C.wavePlan(7)));
check('5웨이브마다 보스만 등장한다', () => { for (const w of [5, 10, 15, 20]) { const p = C.wavePlan(w); assert.equal(p.boss, true); assert.deepEqual(p.events.map(e => e.type), ['boss']); } assert.ok(!C.wavePlan(4).boss); });
check('편성표는 시간순이고 뒤 웨이브일수록 적이 많다', () => {
  for (let w = 1; w <= 24; w += 1) { const p = C.wavePlan(w); if (p.boss) continue; assert.ok(p.events.length >= 6); for (let i = 1; i < p.events.length; i += 1) assert.ok(p.events[i].t >= p.events[i - 1].t); p.events.forEach(e => assert.ok(C.ENEMIES[e.type], e.type)); }
  assert.ok(C.wavePlan(12).events.length > C.wavePlan(1).events.length);
});
check('수송기는 3웨이브 주기로 나온다', () => { assert.ok(C.wavePlan(2).events.some(e => e.type === 'carrier')); assert.ok(!C.wavePlan(3).events.some(e => e.type === 'carrier')); });
const setup = list => C.runeSetup(list.map(([id, lv], i) => ({ id, lv, at: i })), 5);
check('속성이 없으면 기본 미사일이고 파워 단계마다 화력이 줄지 않는다', () => {
  assert.equal(C.MAX_LEVEL, 6); assert.equal(C.missileKind(setup([])), 'vulcan');
  for (const list of [[], [['fire', 2]], [['shard', 3], ['acid', 1]]]) { let before = 0; for (let level = 1; level <= C.MAX_LEVEL; level += 1) { const rs = setup(list), total = C.missiles(level, rs).reduce((sum, s) => sum + s.dmg, 0) / C.missileInterval(rs, 'balanced', 0); assert.ok(total >= before, `${list} ${level}`); before = total; } }
  assert.ok(C.missiles(6, setup([])).length > C.missiles(5, setup([])).length);   // EX 날개 미사일
});
check('속성마다 미사일 특성이 있고 단계가 오를수록 세진다', () => {
  const one = (id, lv) => C.missiles(1, setup([[id, lv]]))[0];
  assert.ok(one('fire', 1).splash > 0 && one('fire', 5).splash > one('fire', 1).splash && one('fire', 1).r > one('fire', 1).r - 1);
  assert.equal(one('frost', 1).pierce, 1); assert.equal(one('frost', 5).pierce, 5);
  assert.equal(one('shock', 2).chain, 2); assert.ok(one('shock', 5).range > one('shock', 1).range);
  assert.ok(one('acid', 1).homing > 0 && one('acid', 5).homing > one('acid', 1).homing);
  assert.ok(C.missiles(1, setup([['shard', 5]])).length > C.missiles(1, setup([['shard', 1]])).length && C.missiles(1, setup([['shard', 1]])).length > 1);
  for (const key of C.RUNE_KEYS) for (const field of ['name', 'letter', 'color', 'note', 'trait', 'shape', 'bomb']) assert.ok(C.RUNES[key][field], `${key}.${field}`);
});
check('속성을 더하면 특성이 한 발에 겹치고, 가장 높은 단계의 속성이 모양을 정한다', () => {
  const rs = setup([['fire', 1], ['frost', 3], ['shock', 2], ['acid', 1]]), s = C.missiles(1, rs)[0];
  assert.ok(s.splash > 0 && s.pierce === 3 && s.chain === 2 && s.homing > 0);
  assert.equal(C.dominantRune(rs), 'frost'); assert.equal(C.missileKind(rs), 'laser'); assert.equal(s.color, C.RUNES.frost.color);
});
check('강화 선택지: 무기 대신 각인 강화가 있다', () => { for (const id of ['option', 'pierce', 'crit', 'keep', 'runeup']) assert.ok(C.UPGRADES.some(u => u.id === id), id); assert.ok(!C.UPGRADES.some(u => u.id === 'sub')); });
check('연사 강화와 기체 특성이 발사 간격에 반영된다', () => { const rs = setup([]); assert.ok(C.missileInterval(rs, 'speed', 0) < C.missileInterval(rs, 'balanced', 0)); assert.ok(C.missileInterval(rs, 'balanced', 2) < C.missileInterval(rs, 'balanced', 0)); });
check('적 체력은 웨이브에 따라 오른다', () => assert.ok(C.makeEnemy('grunt', 10, 0, 0).hp > C.makeEnemy('grunt', 1, 0, 0).hp));
check('모든 적 종류가 움직이고 화면 밖으로 나가면 사라진다', () => {
  for (const type of Object.keys(C.ENEMIES)) { const e = C.makeEnemy(type, 3, 240, -20); for (let i = 0; i < 1800 && !e.gone; i += 1) C.stepEnemy(e, 1 / 60, player, 3); assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y), type); }
  const e = C.makeEnemy('grunt', 1, 240, -20); for (let i = 0; i < 1200; i += 1) C.stepEnemy(e, 1 / 60, player, 1); assert.equal(e.gone, true);
});
check('저격기는 조준선을 보여 준 뒤에 쏜다', () => {
  const e = C.makeEnemy('sniper', 4, 240, -20, { move: 'hover', holdY: 100 }); let aimedFirst = false, fired = false;
  for (let i = 0; i < 900 && !fired; i += 1) { const out = C.stepEnemy(e, 1 / 60, player, 4); if (e.aim > 0) aimedFirst = true; if (out.length) fired = true; }
  assert.ok(aimedFirst && fired);
});
check('보스는 파괴자 → 직조자 → 요새 순서로 돌아온다', () => assert.deepEqual([5, 10, 15, 20].map(w => C.bossKindFor(w).id), ['destroyer', 'weaver', 'fortress', 'destroyer']));
check('보스는 등장 후 세 가지 공격을 모두 쓴다', () => {
  for (const wave of [5, 10, 15]) { const boss = C.makeBoss(wave), seen = new Set(); let bullets = 0; for (let i = 0; i < 60 * 60; i += 1) { if (boss.rest > 0) seen.add(C.nextAttack(boss)); bullets += C.stepBoss(boss, 1 / 60, player, Math.random).length; } assert.equal(boss.entering, false); assert.ok(bullets > 50); assert.deepEqual([...seen].sort(), [...C.bossKindFor(wave).attacks].sort()); }
});
check('보스 체력은 단계가 오를수록 늘고 절반 이하에서 과부하가 된다', () => { const a = C.makeBoss(5), b = C.makeBoss(20); assert.ok(b.maxHp > a.maxHp); assert.equal(C.bossEnraged(a), false); a.hp = a.maxHp * .5; assert.equal(C.bossEnraged(a), true); });
check('요새의 탄막 벽에는 지나갈 틈이 있다', () => {
  const boss = C.makeBoss(15); let wall = null;
  for (let i = 0; i < 60 * 90 && !wall; i += 1) { const gap = boss.wallGap, out = C.stepBoss(boss, 1 / 60, player, Math.random); if (gap !== null && out.length >= 6) wall = { gap, out }; }
  assert.ok(wall); assert.ok(wall.out.every(b => Math.abs(b.x - wall.gap) > 30));
});
check('기뢰는 시간이 지나면 여덟 방향으로 터진다', () => { const mine = { x: 100, y: 100, vx: 0, vy: 30, r: 8, kind: 'mine', fuse: .1 }; let out = null; for (let i = 0; i < 30 && !out; i += 1) out = C.stepBullet(mine, 1 / 60, player); assert.equal(out.length, 8); assert.equal(mine.dead, true); });
check('화면 밖 적탄은 정리된다', () => { const b = { x: 100, y: 630, vx: 0, vy: 300, r: 4 }; for (let i = 0; i < 30; i += 1) C.stepBullet(b, 1 / 60, player); assert.equal(b.dead, true); });
check('연쇄 배율은 오르다가 한도에서 멈춘다', () => { assert.equal(C.chainMultiplier(0), 1); assert.ok(C.chainMultiplier(10) > C.chainMultiplier(5)); assert.equal(C.chainMultiplier(35), C.chainMultiplier(500)); });
check('강화 선택지는 서로 다른 세 개이고 한도에 닿은 것은 빠진다', () => {
  const picks = C.upgradeChoices({}, { lives: 3, bombs: 2, shield: false }, Math.random); assert.equal(new Set(picks.map(p => p.id)).size, 3);
  for (let i = 0; i < 40; i += 1) { const ids = C.upgradeChoices({ magnet: 1, damage: 4 }, { lives: 6, bombs: 5, shield: true }, Math.random).map(p => p.id); for (const id of ['magnet', 'damage', 'life', 'bomb', 'shield']) assert.ok(!ids.includes(id)); }
});
check('등급은 점수가 높을수록 좋아진다', () => { const order = ['D', 'C', 'B', 'A', 'S']; assert.ok(order.indexOf(C.grade(10000000)) >= order.indexOf(C.grade(0))); assert.notEqual(C.grade(10000000), C.grade(0)); });
check('비행사 레벨: 경험치가 차면 오르고 레벨 1·3·6·10·15에서 속성 칸이 열린다', () => {
  const st = { pilotLevel: 1, xp: 0 };
  assert.equal(C.gainXp(st, C.xpToNext(1) - 1), 0); assert.equal(st.pilotLevel, 1);
  assert.equal(C.gainXp(st, 1), 1); assert.equal(st.pilotLevel, 2);
  assert.deepEqual([1, 2, 3, 6, 9, 10, 15, 20].map(C.runeSlotsOpen), [1, 1, 2, 3, 3, 4, 5, 5]);
  C.gainXp(st, 1e6); assert.equal(st.pilotLevel, C.PILOT_MAX); assert.equal(st.xp, 0);
  assert.ok(C.pilotDamage(10) > C.pilotDamage(1)); assert.ok(C.xpFor('elite') > C.xpFor('grunt'));
});
check('속성 5종의 모든 조합(2·3·4·5개, 26종)이 서로 다른 이름과 효과를 갖는다', () => {
  assert.equal(C.RUNE_KEYS.length, 5); assert.equal(C.RUNE_SLOTS, 5);
  const key = set => set.slice().sort().join('+'), want = new Set();
  const subsets = (from, size, pick = []) => { if (pick.length === size) { want.add(key(pick)); return; } from.forEach((k, i) => subsets(from.slice(i + 1), size, [...pick, k])); };
  for (const size of [2, 3, 4, 5]) subsets(C.RUNE_KEYS, size);
  const have = [...C.SYNERGIES.map(s => key(s.pair)), ...C.TRIADS.map(t => key(t.set)), ...C.QUADS.map(q => key(q.set)), key(C.QUINT.set)];
  assert.equal(want.size, 26); assert.equal(C.COMBO_TOTAL, 26); assert.deepEqual(new Set(have), want); assert.equal(have.length, 26);
  assert.equal(new Set([...C.SYNERGIES, ...C.TRIADS, ...C.QUADS, C.QUINT].map(c => c.name)).size, 26);
});
check('열린 칸의 속성만 효과를 내고, 속성이 늘면 작은 조합도 함께 켜진다', () => {
  const slots = C.RUNE_KEYS.map((id, i) => ({ id, at: i, lv: 1 }));
  assert.deepEqual(C.runeSetup(slots, 1).synergies, []);
  assert.deepEqual(C.runeSetup(slots, 2).synergies, ['steam']);
  const three = C.runeSetup(slots, 3); assert.deepEqual(three.synergies.sort(), ['overheat', 'steam', 'superconduct']); assert.deepEqual(three.triads, ['stormfront']); assert.equal(three.quad, null);
  const four = C.runeSetup(slots, 4); assert.equal(four.triads.length, 4); assert.equal(four.quad, 'cataclysm'); assert.equal(four.quint, false);
  const five = C.runeSetup(slots, 5); assert.equal(five.synergies.length, 10); assert.equal(five.triads.length, 10); assert.equal(five.quint, true);
  assert.equal(C.comboNames(five)[0], C.QUINT.name);
  assert.ok(C.runeSetup([null, null, null, null, null], 5).empty);
});
check('속성은 1~5단계로 강해지고 조합 세기는 단계 평균을 따른다', () => {
  const at = lv => C.runeSetup([{ id: 'acid', at: 1, lv }, { id: 'fire', at: 2, lv: 1 }], 2);
  for (let lv = 2; lv <= 5; lv += 1) assert.ok(at(lv).power.acid > at(lv - 1).power.acid);
  assert.equal(at(9).power.acid, at(5).power.acid);
  assert.ok(at(5).comboPower(['acid', 'fire']) > at(1).comboPower(['acid', 'fire']));
});
check('가진 속성은 같은 칸을 강화하고, 새 속성은 빈칸부터, 다 차면 가장 오래된 칸에 들어간다', () => {
  const full = [{ id: 'fire', at: 5, lv: 1 }, { id: 'frost', at: 2, lv: 1 }, { id: 'acid', at: 9, lv: 1 }];
  assert.equal(C.runeSlotFor([null, null, null], 1, 'fire'), 0);
  assert.equal(C.runeSlotFor([{ id: 'fire', at: 1 }, null, null], 2, 'frost'), 1);
  assert.equal(C.runeSlotFor([{ id: 'fire', at: 1 }, null, null], 2, 'fire'), 0);
  assert.equal(C.runeSlotFor(full, 3, 'acid'), 2);
  assert.equal(C.runeSlotFor(full, 3, 'shock'), 1);
  assert.equal(C.runeSlotFor(full, 1, 'shock'), 0);
});
check('모든 기체, 적, 보스에 그림이 있다', () => { for (const key of [...Object.keys(C.SHIPS).map(s => `player-${s}`), ...Object.keys(C.ENEMIES), ...C.BOSSES.map(b => `boss-${b.id}`)]) assert.ok(Sprites.has(key), key); });
check('속성 조합마다 발사 형태가 다르고, 어떤 조합·단계·발사 순번에서도 값이 깨지지 않는다', () => {
  const keys = C.RUNE_KEYS, names = new Set();
  for (let mask = 0; mask < 32; mask += 1) {
    const list = keys.filter((k, i) => mask & (1 << i)).map((k, i) => [k, 1 + (i % 3)]), rs = setup(list), pat = C.firePattern(rs);
    assert.ok(pat.name && C.PATTERNS[pat.base], `${mask}`);
    if (list.length <= 2) names.add(pat.base);
    for (let level = 1; level <= C.MAX_LEVEL; level += 1) for (let v = 0; v < 12; v += 1) for (const s of C.missiles(level, rs, v)) assert.ok([s.dx, s.vx, s.vy, s.dmg].every(Number.isFinite), `${mask} ${level} ${v}`);
  }
  assert.equal(names.size, 16);   // 없음 1 + 한 속성 5 + 두 속성 10
  assert.equal(C.firePattern(setup([['fire', 1], ['frost', 1], ['shock', 1]])).extra, 'triad');
  assert.equal(C.firePattern(setup([['fire', 1], ['frost', 1], ['shock', 1], ['acid', 1]])).extra, 'quad');
  assert.equal(C.firePattern(setup(keys.map(k => [k, 1]))).extra, 'quint');
  // 단계가 높은 두 속성이 모양을 정한다
  assert.equal(C.firePattern(setup([['fire', 1], ['frost', 3], ['shock', 2]])).base, 'superconduct');
  // 회전 나선은 발사할 때마다 방향이 바뀐다
  const rs = setup([['shock', 2], ['acid', 2]]); assert.notEqual(C.missiles(3, rs, 1)[0].vx, C.missiles(3, rs, 5)[0].vx);
});
console.log(`space-shooter core: ${n} checks passed`);
