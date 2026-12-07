// Korean / English for the whole site. Load it first in <head>, before every other script.
//
// - Korean pages live at their usual address, English pages at /en/... (made by scripts/build-en.cjs).
// - A Korean page sends the visitor to its English page when they chose English before, or on a first visit
//   when the browser has no Korean in its languages (search bots and test browsers are never sent).
// - English pages load word lists (scripts/i18n/en/*.js, PartyI18n.add({ '한국어': 'English' })) and this file
//   translates on the fly: page text and shadow DOM, title/aria-label/placeholder/alt, canvas text, alert/confirm.
//   Games keep writing Korean; nothing in a game needs to change. A key may hold {0}..{9}: '{0}초 남음': '{0}s left'.
//   What is captured is translated again, so '{0} 처치' works when {0} is a Korean monster name.
//   Text found nowhere is split into lines, then at ' · ' and ', ', and each piece is looked up.
// - Put translate="no" (or class "notranslate") on an element to keep its Korean.
(() => {
  if (window.PartyI18n) return;
  const KEY = 'partygame:lang';
  // Pages that have an English copy. Keep in step with PAGES in scripts/build-en.cjs.
  const PAGES = ['/', '/arcade/space-shooter.html', '/arcade/navy-defense.html', '/arcade/random-defense.html',
    '/arcade/town-defense.html', '/arcade/exam-sneak.html', '/arcade/fog-front.html', '/arcade/missile-rush.html',
    '/arcade/lantern-keeper.html', '/arcade/rift-blade.html', '/arcade/shadow-sniper.html',
    '/account.html', '/contact.html', '/privacy.html', '/terms.html'];
  const lang = (document.documentElement.lang || 'ko').slice(0, 2) === 'en' ? 'en' : 'ko';
  const basePath = location.pathname.replace(/^\/en(?=\/|$)/, '').replace(/index\.html$/, '') || '/';
  const hasEnglish = path => PAGES.includes(path.replace(/index\.html$/, '') || '/');
  const urlFor = (target, path = basePath) => {
    if (target === 'en' && hasEnglish(path)) return '/en' + path;
    return path;
  };
  const store = value => { try { localStorage.setItem(KEY, value); } catch {} };
  const stored = (() => { try { return localStorage.getItem(KEY); } catch { return null; } })();
  const robot = /bot|crawl|spider|slurp|lighthouse|headless|mediapartners|facebookexternalhit|kakaotalk-scrap|yeti|daum/i.test(navigator.userAgent) || navigator.webdriver;
  const wantsKorean = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'ko'])
    .some(code => /^ko\b/i.test(code));

  if (lang === 'ko' && hasEnglish(basePath) && !/[?&]lang=ko\b/.test(location.search)
    && (stored === 'en' || (!stored && !robot && !wantsKorean))) {
    store('en');
    location.replace(urlFor('en') + location.search + location.hash);
    return;
  }
  // The language of the last page read is the one remembered (pages without an English copy change nothing).
  if (lang === 'en' || hasEnglish(basePath)) store(lang);

  const api = {
    lang, basePath, pages: PAGES, hasEnglish, urlFor,
    // Switch language: remember it and open the same page (with its ?join= and #) in the other language.
    switchTo(target) { store(target); location.href = urlFor(target) + location.search + location.hash; },
    t: text => text, add() {}, translateNode() {}
  };
  window.PartyI18n = api;
  if (lang !== 'en') return;

  // ---- English: word lists and the translator ----
  const exact = new Map();
  const patterns = [];
  const HANGUL = /[가-힣ㄱ-ㆎ]/;
  const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let cache = new Map();
  api.add = (words) => {
    for (const [ko, en] of Object.entries(words)) {
      if (/\{\d\}/.test(ko)) {
        const order = [];
        const source = escape(ko).replace(/\\\{(\d)\\\}/g, (_, n) => { order.push(Number(n)); return '([\\s\\S]+?)'; });
        patterns.push({ re: new RegExp(`^${source}$`), order, en, size: ko.replace(/\{\d\}/g, '').length });
      } else exact.set(ko, en);
    }
    patterns.sort((a, b) => b.size - a.size); // the most specific pattern wins
    cache = new Map();
  };
  const translateCore = (text, depth) => {
    if (exact.has(text)) return exact.get(text);
    for (const { re, order, en } of patterns) {
      const match = re.exec(text);
      if (!match) continue;
      const parts = [];
      order.forEach((n, index) => { parts[n] = match[index + 1]; });
      return en.replace(/\{(\d)\}/g, (_, n) => (parts[n] == null ? '' : translate(parts[n], depth + 1)));
    }
    return null;
  };
  // Leading/trailing spaces, emoji and symbols stay; lines are translated one by one.
  const translate = (text, depth = 0) => {
    if (!text || depth > 4 || !HANGUL.test(text)) return text;
    if (depth === 0 && cache.has(text)) return cache.get(text);
    let result = translateCore(text, depth);
    if (result == null) {
      const [, lead, core, tail] = text.match(/^([^\p{L}\p{N}]*)([\s\S]*?)([^\p{L}\p{N}]*)$/u);
      if ((lead || tail) && core) {
        const inner = translateCore(core, depth);
        if (inner != null) result = lead + inner + tail;
      }
    }
    // Lines, then ' · ' lists, then ', ' lists are translated piece by piece.
    for (const glue of ['\n', ' · ', ', ']) {
      if (result != null || !text.includes(glue)) continue;
      const parts = text.split(glue).map(part => translate(part, depth + 1));
      if (parts.join(glue) !== text) result = parts.join(glue);
    }
    if (result == null) result = text;
    if (depth === 0) {
      if (cache.size > 4000) cache = new Map();
      cache.set(text, result);
    }
    return result;
  };
  api.t = text => translate(String(text));

  // ---- Page text ----
  const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'aria-description', 'aria-roledescription', 'data-tip'];
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT', 'CODE', 'PRE']);
  const keep = element => element.closest?.('[translate="no"],.notranslate,.gm-src,[contenteditable="true"]');
  const fixText = node => {
    const parent = node.parentElement;
    if (!parent || SKIP.has(parent.tagName) || keep(parent)) return;
    const value = node.nodeValue;
    if (!HANGUL.test(value)) return;
    const next = translate(value);
    if (next !== value) node.nodeValue = next;
  };
  const LOCAL = /^\/(?!en\/|scripts\/|assets\/|styles\/|manifests\/)/;
  const fixElement = element => {
    if (keep(element)) return;
    for (const name of ATTRS) {
      const value = element.getAttribute(name);
      if (value && HANGUL.test(value)) {
        const next = translate(value);
        if (next !== value) element.setAttribute(name, next);
      }
    }
    if (element.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(element.type) && HANGUL.test(element.value)) element.value = translate(element.value);
    if (element.tagName === 'A') {
      const href = element.getAttribute('href');
      if (href && LOCAL.test(href)) {
        const [path, rest = ''] = href.split(/(?=[?#])/);
        if (hasEnglish(path)) element.setAttribute('href', '/en' + path + rest);
      }
    }
  };
  const walk = root => {
    if (root.nodeType === 3) return fixText(root);
    if (root.nodeType === 1) {
      if (SKIP.has(root.tagName)) return;
      fixElement(root);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: node => (node.nodeType === 1 && SKIP.has(node.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)
    });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === 3) fixText(node); else fixElement(node);
    }
  };
  api.translateNode = walk;
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') fixText(record.target);
      else if (record.type === 'attributes') fixElement(record.target);
      else record.addedNodes.forEach(walk);
    }
  });
  const watch = root => {
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS, 'href', 'value'] });
    walk(root);
  };
  watch(document.documentElement);
  // Shadow DOM (site header, footer): every shadow root is watched as it is made.
  const attachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (options) {
    const root = attachShadow.call(this, options);
    watch(root);
    return root;
  };
  document.addEventListener('DOMContentLoaded', () => walk(document.documentElement));

  // ---- Canvas text, dialogs ----
  for (const Context of [window.CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D]) {
    if (!Context) continue;
    for (const name of ['fillText', 'strokeText', 'measureText']) {
      const original = Context.prototype[name];
      Context.prototype[name] = function (text, ...rest) {
        return original.call(this, typeof text === 'string' && HANGUL.test(text) ? translate(text) : text, ...rest);
      };
    }
  }
  for (const name of ['alert', 'confirm', 'prompt']) {
    const original = window[name];
    if (original) window[name] = function (message, ...rest) { return original.call(this, message == null ? message : translate(String(message)), ...rest); };
  }
})();
