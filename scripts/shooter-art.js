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
  let off = /[?&]art=0\b/.test(location.search);
  function load(name) {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => { img.ready = true; };
    img.src = `${BASE}${name}.${name.startsWith('fx_') && !NORMAL.has(name) ? 'webp' : 'png'}?v=${VERSION}`;
    images.set(name, img);
  }
  if (!off) [...PLANES, ...FX, ...UI].forEach(load);
  window.ShooterArt = {
    /** 받아진 그림, 없으면 null */
    get(name) { if (off) return null; const img = images.get(name); return img && img.ready && img.naturalWidth ? img : null; },
    additive: name => !NORMAL.has(name),
    get planes() { return PLANES.slice(); }, get effects() { return FX.slice(); }, get icons() { return UI.slice(); },
    /** 전부 받아졌는지(검증용) */
    get ready() { return !off && [...images.values()].every(img => img.ready); },
    setEnabled(value) { off = !value; if (!off && !images.size) [...PLANES, ...FX, ...UI].forEach(load); }
  };
})();
