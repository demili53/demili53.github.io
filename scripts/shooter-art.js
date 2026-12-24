/* 1945EX의 FLUX 그림(기체·이펙트). 그림이 다 받아지기 전이나 받지 못하면 shooter-sprites.js의 코드 그림으로 그린다.
   그림은 assets/games/space-shooter/art/, 만드는 법은 그 폴더의 CREDITS.md. 기체는 모두 기수가 위쪽이다. */
(function () {
  'use strict';
  const VERSION = '20261209b', BASE = '/assets/games/space-shooter/art/';
  const PLANES = ['player-power', 'player-balanced', 'player-speed', 'drone', 'grunt', 'shooter', 'rusher', 'splitter', 'mini', 'sniper', 'carrier', 'elite', 'armored', 'boss-destroyer', 'boss-weaver', 'boss-fortress'];
  const FX = ['fx_boom0', 'fx_boom1', 'fx_boom2', 'fx_muzzle', 'fx_hit', 'fx_shock', 'fx_shield', 'fx_bomb', 'fx_fire', 'fx_frost', 'fx_bolt', 'fx_acid', 'fx_shard', 'fx_combo', 'fx_steam', 'fx_smoke', 'fx_debris'];
  /** 아이템 상자·화면 아이콘(ui-*): 강화 P, 봄, 라이프, 속성 5종. 2026-12-09 무기 7종을 속성 미사일로 바꿔 무기 아이콘(ui-vulcan 등)은 쓰지 않는다. */
  const UI = ['power', 'bomb', 'life', 'fire', 'frost', 'shock', 'acid', 'shard'].map(k => `ui-${k}`);
  /** 보통 합성(나머지 fx는 가산 합성) */
  const NORMAL = new Set(['fx_smoke', 'fx_debris']);
  const images = new Map();
  let off = /[?&]art=0\b/.test(location.search), started = 0, settled = false, locked = new Set();
  /** 기체·아이콘 그림은 한꺼번에 바꾼다: 기체·아이콘 그림이 모두 받아지거나(실패 포함) WAIT ms가 지나기 전에는 get()이 null을 주고 pending이 true다.
      WAIT가 지나도 못 받은 기체는 끝까지 코드 그림으로 둔다(locked). 그래서 게임 도중에 기체 그림이 바뀌어 보이지 않는다.
      시작은 space-shooter.js가 pending을 보고 기다린다. 이펙트·아이콘은 받아지는 대로 쓴다. */
  const WAIT = 10000;
  function load(name) {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => { img.ready = true; }; img.onerror = () => { img.failed = true; };
    img.src = `${BASE}${name}.${name.startsWith('fx_') && !NORMAL.has(name) ? 'webp' : 'png'}?v=${VERSION}`;
    images.set(name, img);
  }
  function pending() {
    if (off || settled || !images.size) return false;
    const planes = [...PLANES, ...UI].map(name => images.get(name));
    if (planes.every(img => img && (img.ready || img.failed))) settled = true;
    else if (performance.now() - started > WAIT) { settled = true; [...PLANES, ...UI].forEach(name => { if (!images.get(name)?.ready) locked.add(name); }); }
    return !settled;
  }
  function loadAll() { started = performance.now(); settled = false; [...PLANES, ...UI, ...FX].forEach(load); }
  if (!off) loadAll();
  window.ShooterArt = {
    /** 받아진 그림, 없으면 null */
    get(name) { if (off || pending() || locked.has(name)) return null; const img = images.get(name); return img && img.ready && img.naturalWidth ? img : null; },
    additive: name => !NORMAL.has(name),
    get planes() { return PLANES.slice(); }, get effects() { return FX.slice(); }, get icons() { return UI.slice(); },
    /** 전부 받아졌는지(검증용) */
    /** 그림을 아직 받는 중인지 */
    get pending() { return pending(); },
    get ready() { return !off && [...images.values()].every(img => img.ready); },
    setEnabled(value) { off = !value; if (!off && !images.size) loadAll(); }
  };
})();
