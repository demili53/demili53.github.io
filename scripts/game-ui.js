// Shared in-game menu bar and online ranking card for every game page.
//
// <game-menu game="lantern-keeper" name="뱀파이어 온라인" pause="lkPause" sound="lkSound"
//            speed="speedBtn" fullscreen="fullscreenBtn" settings="rushMotion" rank="dawn-bastion" best-key="spaceShooterBest">
//   ...the game's own controls (kept with their ids and hidden; the shared buttons drive them)...
// </game-menu>
// <game-rank><b id="bestScore">아직 기록이 없습니다</b></game-rank>
//
// Every menu has the same buttons in the same order: 일시정지 · 배속 · 효과음 · 설정 | 순위 · 방법 · 전체 화면.
// Rankings for every game go through scripts/game-ranking.js (SQLite on fortune.partygame.pe.kr/rank, nickname only, no sign-up).
(() => {
  if (customElements.get('game-menu')) return;
  const style = document.createElement('style');
  style.textContent = `
    game-menu{display:block;position:relative;border-top:1px solid #29384e;background:#111926;font-family:"Pretendard Variable",Pretendard,system-ui,sans-serif}
    game-menu .gm-src{display:none!important}
    game-menu.gm-boxed{margin-top:12px;border:1px solid #29384e;border-radius:12px}game-menu.gm-side{margin-top:0}game-menu.gm-side .gm-bar{display:grid;grid-template-columns:repeat(auto-fit,minmax(36px,1fr));gap:4px;padding:8px}game-menu.gm-side .gm-group{display:contents}game-menu.gm-side .gm-btn{min-width:0;padding:8px 2px;gap:3px}
    p.gm-note{margin:0;padding:0 14px 10px;font-size:12px;line-height:1.6;color:#9fb0c6;text-align:left;background:#111926}p.gm-note:empty{display:none}
    game-menu .gm-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px}
    game-menu .gm-group{display:flex;flex-wrap:wrap;align-items:center;gap:8px}game-menu .gm-right{margin-left:auto}
    game-menu .gm-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;min-width:44px;padding:8px 13px;border:1px solid #35455d;border-radius:10px;background:#1b2639;color:#dfe8f6;font:inherit;font-size:13px;font-weight:700;line-height:1;cursor:pointer;touch-action:manipulation;white-space:nowrap}
    game-menu .gm-btn:hover:not(:disabled){background:#2a3950;color:#fff}game-menu .gm-btn:disabled{opacity:.42;cursor:not-allowed}
    game-menu .gm-btn:focus-visible{outline:2px solid #ffca9d;outline-offset:2px}
    game-menu .gm-btn[aria-pressed="true"]{background:#3a2a1e;border-color:#8a5a36;color:#ffd1a9}
    game-menu .gm-btn .gm-i{font-size:15px;line-height:1}
    game-menu .gm-panel{display:flex;flex-wrap:wrap;gap:8px 18px;margin:0 12px 10px;padding:10px 12px;border:1px solid #2b394e;border-radius:10px;background:#0d1520}
    game-menu .gm-panel label{display:inline-flex;align-items:center;gap:7px;min-height:32px;font-size:13px;color:#c9d6e8;cursor:pointer}
    game-menu .gm-panel input[type=checkbox]{width:17px;height:17px;accent-color:#ffad66;margin:0}
    game-menu{container-type:inline-size}
    @container (max-width:780px){game-menu .gm-right .gm-t{display:none}}
    @container (max-width:480px){game-menu .gm-bar{gap:6px;padding:8px}game-menu .gm-group{gap:6px}game-menu .gm-btn{padding:8px 10px;font-size:12px}}
    @container (max-width:440px){game-menu .gm-t{display:none}game-menu .gm-bar{padding:6px}game-menu .gm-bar,game-menu .gm-group{gap:4px}game-menu .gm-btn{padding:8px 6px}}
    game-rank{display:block;padding:16px 18px;border:1px solid #29384e;border-radius:12px;background:#151e2d;color:#c9d6e8;font-family:"Pretendard Variable",Pretendard,system-ui,sans-serif;scroll-margin-top:var(--site-header-height,90px)}
    game-rank .gm-rank-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 10px}
    game-rank h2{margin:0;font-size:15px;font-weight:800;color:#f1f5fd}game-rank h2 small{margin-left:6px;font-size:11px;font-weight:600;color:#8fa2bd}
    game-rank .gm-name{display:flex;align-items:center;gap:6px;margin:0 0 10px}game-rank .gm-name label{flex-shrink:0;font-size:11px;color:#8fa2bd}
    game-rank .gm-name input{flex:1;width:0;min-width:0;min-height:36px;padding:6px 10px;border:1px solid #35455d;border-radius:8px;background:#0f1724;color:#f1f5fd;font:inherit;font-size:13px;font-weight:700}
    game-rank .gm-name input:focus-visible{outline:2px solid #ffca9d;outline-offset:1px}
    game-rank .gm-name button{flex-shrink:0;min-height:36px;padding:6px 12px;border:1px solid #8a5a36;border-radius:8px;background:#3a2a1e;color:#ffd1a9;font:inherit;font-size:12px;font-weight:800;cursor:pointer}
    game-rank .gm-name button:hover{background:#4a3424}
    game-rank .gm-best{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 10px;padding:10px 12px;border-radius:10px;background:#0f1724;border:1px solid #243246}
    game-rank .gm-best>span{flex-shrink:0;font-size:11px;color:#8fa2bd}game-rank .gm-best>:not(span){min-width:0;text-align:right;font-size:14px;font-weight:800;color:#ffbd86;word-break:keep-all}
    game-rank ol{list-style:none;margin:0;padding:0;display:grid;gap:4px}
    game-rank li{display:grid;grid-template-columns:22px minmax(0,1fr) auto;align-items:center;gap:8px;min-height:32px;padding:4px 10px;border-radius:8px;background:#111a28;font-size:12.5px}
    game-rank li>strong{color:#8fa2bd;font-variant-numeric:tabular-nums}game-rank li:nth-child(-n+3)>strong{color:#ffc27e}
    game-rank li>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}game-rank li>b{font-variant-numeric:tabular-nums;color:#eef3fb}
    game-rank li.gm-me{background:#33261b;box-shadow:inset 0 0 0 1px #8a5a36}
    game-rank li.gm-empty{display:block;padding:12px;text-align:center;color:#8fa2bd}
    game-rank .gm-status{margin:10px 0 0;font-size:11.5px;line-height:1.6;color:#8fa2bd}game-rank .gm-status:empty{display:none}
    game-rank .gm-status[data-tone="success"]{color:#8fe3bd}game-rank .gm-status[data-tone="error"]{color:#ff9f9f}
    game-rank.gm-flash{animation:gm-flash 1.2s ease-out}@keyframes gm-flash{0%{box-shadow:0 0 0 3px #ffad66}100%{box-shadow:0 0 0 0 #ffad6600}}
  `;
  document.head.append(style);

  const make = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  };
  const label = (button, glyph, text, value) => {
    button.replaceChildren(make('span', 'gm-i', glyph), make('span', 'gm-t', text));
    if (value) button.append(make('span', 'gm-v', value));
    button.title = text;
  };
  const textOf = element => `${element.textContent || ''} ${element.getAttribute('aria-label') || ''} ${element.title || ''}`;
  const fromPointer = event => event.detail > 0;

  class GameMenu extends HTMLElement {
    connectedCallback() {
      if (this.built) return;
      this.built = true;
      const byId = name => {
        const id = this.getAttribute(name);
        return id ? document.getElementById(id) : null;
      };
      const src = { pause: byId('pause'), sound: byId('sound'), speed: byId('speed'), fullscreen: byId('fullscreen') };
      const settings = (this.getAttribute('settings') || '').split(/\s+/).filter(Boolean)
        .map(id => document.getElementById(id)).filter(Boolean)
        .map(element => element.closest('label') || element);

      // The game's own controls stay in the page (games find them by id) but out of sight.
      const holder = make('div', 'gm-src');
      holder.setAttribute('aria-hidden', 'true');
      holder.append(...this.childNodes);
      const bar = make('div', 'gm-bar');
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', '게임 메뉴');
      const left = make('div', 'gm-group');
      const right = make('div', 'gm-group gm-right');
      bar.append(left, right);
      this.append(bar, holder);
      const syncs = [];
      const button = (group, onClick) => {
        const element = make('button', 'gm-btn');
        element.type = 'button';
        element.addEventListener('click', event => {
          onClick(event);
          syncAll();
          // A mouse or finger tap hands the keyboard back to the game.
          if (fromPointer(event)) element.blur();
        });
        group.append(element);
        return element;
      };
      const proxy = (group, source, render) => {
        if (!source) return null;
        const element = button(group, () => source.click());
        const sync = () => { element.disabled = source.disabled; render(element, source); };
        syncs.push(sync);
        new MutationObserver(sync).observe(source, { attributes: true, childList: true, characterData: true, subtree: true });
        source.addEventListener('change', sync);
        return element;
      };
      const syncAll = () => syncs.forEach(sync => sync());

      proxy(left, src.pause, (element, source) => {
        const paused = /계속|▶|resume/i.test(textOf(source));
        label(element, paused ? '▶' : '⏸', paused ? '계속하기' : '일시정지');
        element.setAttribute('aria-label', paused ? '계속하기 (P)' : '일시정지 (P)');
      });
      proxy(left, src.speed, (element, source) => {
        const speed = ((source.textContent || '').match(/×\s*[\d.]+/) || ['×1'])[0].replace(/\s+/g, '');
        label(element, '⏩', '배속', speed);
        element.setAttribute('aria-pressed', String(speed !== '×1'));
      });
      proxy(left, src.sound, (element, source) => {
        const on = source.type === 'checkbox' ? source.checked : !/🔇|켜기/.test(textOf(source));
        label(element, on ? '🔊' : '🔇', on ? '효과음 켬' : '효과음 끔');
        element.setAttribute('aria-pressed', String(on));
        element.setAttribute('aria-label', on ? '효과음 끄기' : '효과음 켜기');
      });
      if (settings.length) {
        const panel = make('div', 'gm-panel');
        panel.hidden = true;
        panel.id = `gmSettings${Math.random().toString(36).slice(2, 7)}`;
        panel.append(...settings);
        this.insertBefore(panel, holder);
        const toggle = button(left, () => { panel.hidden = !panel.hidden; });
        label(toggle, '⚙', '설정');
        toggle.setAttribute('aria-controls', panel.id);
        syncs.push(() => toggle.setAttribute('aria-expanded', String(!panel.hidden)));
      }

      const rankButton = button(right, () => {
        const card = document.querySelector('game-rank');
        if (!card) return;
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.classList.remove('gm-flash');
        void card.offsetWidth;
        card.classList.add('gm-flash');
      });
      label(rankButton, '🏆', '순위');
      rankButton.setAttribute('aria-label', '순위 보기');
      const guide = document.querySelector(this.getAttribute('guide') || '#gameGuide, [class$="-guide"], .game-guide');
      if (guide) {
        const guideButton = button(right, () => guide.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        label(guideButton, '❔', '방법');
        guideButton.setAttribute('aria-label', '게임 방법 보기');
      }
      if (src.fullscreen) {
        proxy(right, src.fullscreen, element => { label(element, '⛶', '전체 화면'); element.setAttribute('aria-label', '전체 화면 (F)'); });
      } else if (document.fullscreenEnabled) {
        // The whole page goes full screen (no address bar), then the game is scrolled into view.
        const fullButton = button(right, async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else {
              await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
              (this.closest('section') || this.parentElement).scrollIntoView({ block: 'start' });
            }
          } catch {}
        });
        const syncFull = () => {
          const full = !!document.fullscreenElement;
          label(fullButton, full ? '🗗' : '⛶', full ? '전체 화면 끄기' : '전체 화면');
          fullButton.setAttribute('aria-pressed', String(full));
        };
        syncs.push(syncFull);
        document.addEventListener('fullscreenchange', syncFull);
      }
      bar.addEventListener('keydown', event => {
        // Space and Enter press the focused menu button, not the game's own shortcut.
        if (event.key === ' ' || event.key === 'Enter') event.stopPropagation();
      });
      syncAll();
      // Games set checkbox.checked as a property, which no observer sees.
      addEventListener('load', syncAll, { once: true });
      this.timer = setInterval(syncAll, 1000);
    }
    disconnectedCallback() { clearInterval(this.timer); }
  }

  class GameRank extends HTMLElement {
    connectedCallback() {
      if (this.built) return;
      this.built = true;
      const menu = document.querySelector('game-menu');
      const attr = name => this.getAttribute(name) || menu?.getAttribute(name) || '';
      const gameId = attr('rank') || attr('game');
      const gameName = attr('name') || document.title.split('|')[0].trim();
      const bestKey = attr('best-key');
      const best = this.firstElementChild || make('b', '', '아직 기록이 없습니다');
      const storedBest = () => { try { return Math.max(Number(localStorage.getItem(bestKey || `partygameBest:${gameId}`)) || 0, 0); } catch { return 0; } };
      if (!this.firstElementChild) {
        // Games without their own record line: keep the best score sent with partygame:score.
        let value = 0;
        try { value = Math.max(Number(localStorage.getItem(bestKey || `partygameBest:${gameId}`)) || 0, 0); } catch {}
        const show = () => { best.textContent = value ? `${value.toLocaleString('ko-KR')}점` : '아직 기록이 없습니다'; };
        show();
        addEventListener('partygame:score', event => {
          if (event.detail?.gameId !== gameId) return;
          const score = Math.floor(Number(event.detail.score) || 0);
          if (score <= value) return;
          value = score;
          if (!bestKey) try { localStorage.setItem(`partygameBest:${gameId}`, String(value)); } catch {}
          show();
        });
      }
      const head = make('div', 'gm-rank-head');
      const title = make('h2', '', '🏆 순위');
      title.append(make('small', '', 'TOP 10'));
      head.append(title);
      // Nickname for the ranking (no sign-up); scripts/game-ranking.js saves it and sends scores.
      const nameForm = make('form', 'gm-name');
      nameForm.id = 'rankNameForm';
      const nameLabel = make('label', '', '닉네임');
      nameLabel.htmlFor = 'rankName';
      const nameInput = make('input');
      Object.assign(nameInput, { id: 'rankName', maxLength: 12, placeholder: window.PartyI18n?.t?.('순위에 쓸 이름') ?? '순위에 쓸 이름', autocomplete: 'nickname', enterKeyHint: 'done' });
      nameInput.setAttribute('translate', 'no');
      const nameButton = make('button', '', '저장');
      nameButton.type = 'submit';
      nameForm.append(nameLabel, nameInput, nameButton);
      const mine = make('div', 'gm-best');
      mine.append(make('span', '', '내 최고 기록'), best);
      const list = make('ol');
      list.id = 'rankingList';
      list.setAttribute('aria-label', `${gameName} 점수 순위`);
      list.append(make('li', 'gm-empty', '순위를 불러오는 중…'));
      const status = make('p', 'gm-status');
      status.id = 'rankingStatus';
      status.setAttribute('aria-live', 'polite');
      this.replaceChildren(head, mine, nameForm, list, status);
      this.setAttribute('aria-label', `${gameName} 순위`);
      this.setAttribute('role', 'region');
      import('/scripts/game-ranking.js?v=20261223a')
        .then(module => module.initializeGameRanking({ gameId, gameName, localBest: storedBest }))
        .catch(() => {
          list.replaceChildren(make('li', 'gm-empty', '온라인 순위를 불러올 수 없습니다.'));
        });
    }
  }

  customElements.define('game-menu', GameMenu);
  customElements.define('game-rank', GameRank);
})();
