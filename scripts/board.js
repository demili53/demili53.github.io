// Indie game dev board (/board/). Posts live in SQLite on the shared phone server (fortune.partygame.pe.kr/board,
// C:/claudeSession/partydefence server/src/board.ts). Reading is open; writing needs a sign-in, the same way as
// EXODUS LINE: Google (Google Identity Services button) or a 6-digit code sent to an email address. The server
// checks either one and returns its own 30-day session, kept in localStorage partygame:boardLogin.
// Views are chosen by the query string: (none) list, ?cat=&q=&page=&mine= list filters, ?id=N a post, ?write a new post.
// For tests: ?rank=http://localhost:8080 points at a local server (same switch as the ranking).
import { rankServer, cleanName } from '/scripts/game-ranking.js';

const server = rankServer();
const root = document.getElementById('board');
const profile = document.getElementById('boardProfile');
const baseTitle = document.title;
const boardName = baseTitle.split(' · ')[0];
const t = text => window.PartyI18n?.t(text) ?? text;
const LOGIN_KEY = 'partygame:boardLogin';
let auth = (() => {
  try {
    const a = JSON.parse(localStorage.getItem(LOGIN_KEY) || 'null');
    if (!a?.session) return null;
    // Earlier versions kept the account's email here: drop it, the sign-in stays.
    if ('email' in a) { delete a.email; localStorage.setItem(LOGIN_KEY, JSON.stringify(a)); }
    return a;
  } catch { return null; }
})();
let config = { google: '', email: false, loaded: false };
let google = 'loading'; // loading | ready | off
const CATS = [['notice', '공지'], ['promo', '홍보'], ['feedback', '피드백'], ['devlog', '개발일지'], ['question', '질문'], ['free', '자유']];
const CAT_NAME = Object.fromEntries(CATS);
const ERRORS = {
  'slow-down': '너무 빨리 쓰고 있어요. 잠시 뒤 다시 해 주세요.',
  name: '닉네임은 2~12자로 적어 주세요.',
  cat: '말머리를 골라 주세요.',
  title: '제목을 두 글자 이상 적어 주세요.',
  'title-link': '제목에는 주소를 넣을 수 없어요.',
  body: '내용을 조금 더 적어 주세요.',
  'too-many-links': '링크가 너무 많아요. 본문 링크는 3개(댓글은 1개)까지예요.',
  link: '게임 주소는 http:// 또는 https:// 로 시작하는 주소만 넣을 수 있어요.',
  duplicate: '같은 내용을 이미 올렸어요.',
  'not-found': '글을 찾을 수 없어요. 삭제되었거나 숨겨진 글이에요.',
  spam: '글을 올릴 수 없어요.',
  'too-big': '내용이 너무 길어요.',
  'board-unavailable': '게시판 서버를 잠시 쓸 수 없어요.',
  login: '로그인이 필요해요. 위의 프로필 칸에서 로그인해 주세요.',
  'not-yours': '내가 쓴 글이 아니에요.',
  'login-failed': '구글 로그인을 확인하지 못했어요. 다시 해 주세요.',
  'login-off': '구글 로그인을 아직 쓸 수 없어요.',
  email: '이메일 주소를 확인해 주세요.',
  'code-wait': '코드는 1분에 한 번만 보낼 수 있어요. 메일함을 먼저 확인해 주세요.',
  'code-wrong': '코드가 맞지 않아요.',
  'code-expired': '코드가 만료됐어요. 새 코드를 받아 주세요.',
  'code-tries': '여러 번 틀렸어요. 새 코드를 받아 주세요.',
  'mail-off': '이메일 로그인은 아직 쓸 수 없어요. 구글로 로그인해 주세요.',
  'mail-failed': '메일을 보내지 못했어요. 잠시 뒤 다시 해 주세요.'
};
const errorText = error => ERRORS[error?.code] || (error?.code === 'timeout' || error instanceof TypeError
  ? '게시판 서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.' : '요청을 처리하지 못했어요. 잠시 뒤 다시 해 주세요.');

function timeout(promise, ms = 12000) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms))]);
}
async function api(path, body) {
  if (body && auth && body.session === undefined) body = { ...body, session: auth.session };
  const response = await timeout(fetch(`${server}/board/${path}`, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body)
  }));
  const data = await response.json();
  if (!data.ok) {
    // A session the server no longer knows (expired or signed out elsewhere): sign out here too.
    if (data.error === 'login' && auth && body?.session === auth.session) setAuth(null);
    throw Object.assign(new Error(data.error || `HTTP ${response.status}`), { code: data.error });
  }
  return data;
}

// ---- small DOM helpers ----
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && typeof value !== 'string') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
  return node;
}
// User text with its web addresses as links (rel ugc nofollow); everything goes in as text, never HTML.
function linked(text) {
  const parts = [];
  const re = /https?:\/\/[^\s<>"']+[^\s<>"'.,!?)\]]/g;
  let last = 0;
  for (const match of text.matchAll(re)) {
    parts.push(text.slice(last, match.index));
    parts.push(el('a', { href: match[0], rel: 'ugc nofollow noopener', target: '_blank', text: match[0], translate: 'no' }));
    last = match.index + match[0].length;
  }
  parts.push(text.slice(last));
  return parts;
}
const pad = n => String(n).padStart(2, '0');
function when(ms) {
  const d = new Date(ms), now = new Date();
  if (d.toDateString() === now.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
}
const fullTime = ms => { const d = new Date(ms); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const chip = cat => el('span', { class: `chip ${cat}`, text: CAT_NAME[cat] || cat });
const who = (name, tag) => el('span', { class: 'who' }, el('span', { text: name, translate: 'no' }),
  el('small', { text: tag === '운영자' ? '운영자' : `(${tag})`, translate: tag === '운영자' ? undefined : 'no' }));
const mine = item => Boolean(auth && (auth.admin || (item.gid && item.gid === auth.gid)));
const owned = item => Boolean(auth && item.gid && item.gid === auth.gid);
const status = (text = '', tone = 'normal') => el('p', { class: 'status', 'data-tone': tone, role: tone === 'error' ? 'alert' : undefined, text });
function busy(button, task) {
  return async (...args) => {
    button.disabled = true;
    try { await task(...args); } finally { if (button.isConnected) button.disabled = false; }
  };
}

// ---- navigation ----
function go(params, push = true) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== '' && value !== undefined && value !== null && !(key === 'page' && Number(value) === 1)) query.set(key, value);
  if (new URLSearchParams(location.search).get('rank')) query.set('rank', new URLSearchParams(location.search).get('rank'));
  const url = location.pathname + (query.toString() ? `?${query}` : '');
  if (push) history.pushState(null, '', url); else history.replaceState(null, '', url);
  route();
}
function linkTo(params) {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined));
  const keep = new URLSearchParams(location.search).get('rank');
  if (keep) query.set('rank', keep);
  return location.pathname + (query.toString() ? `?${query}` : '');
}
// Plain clicks on our own links stay in the page.
root.addEventListener('click', event => {
  const a = event.target.closest('a[data-nav]');
  if (!a || event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
  event.preventDefault();
  history.pushState(null, '', a.getAttribute('href'));
  route();
});
addEventListener('popstate', route);
const show = (...nodes) => root.replaceChildren(...nodes.filter(Boolean));

// Shown instead of a form when nobody is signed in.
function loginNeeded(what) {
  return el('div', { class: 'login-needed' },
    el('p', { text: what }),
    el('button', { class: 'btn primary small', type: 'button', text: '로그인하러 가기', onclick: () => {
      profile.scrollIntoView({ behavior: 'smooth', block: 'center' });
      profile.classList.remove('flash'); void profile.offsetWidth; profile.classList.add('flash');
      setTimeout(() => profile.querySelector('input[name=email]')?.focus({ preventScroll: true }), 400);
    } }));
}

// ---- list ----
async function showList(params) {
  const cat = CAT_NAME[params.get('cat')] ? params.get('cat') : '';
  const q = (params.get('q') || '').slice(0, 30);
  const page = Math.max(1, Number(params.get('page')) || 1);
  const mineOnly = params.has('mine') && auth?.gid ? auth.gid : '';
  const search = el('form', { class: 'search', role: 'search', onsubmit: event => {
    event.preventDefault();
    go({ cat, q: search.elements.q.value.trim(), mine: mineOnly ? '1' : '' });
  } }, el('input', { name: 'q', type: 'search', value: q, placeholder: '제목·닉네임 검색', 'aria-label': '제목·닉네임 검색', maxLength: 30 }), el('button', { class: 'btn', type: 'submit', text: '검색' }));
  const cats = el('div', { class: 'cats', role: 'group', 'aria-label': '말머리' },
    [['', '전체'], ...CATS].map(([id, label]) => el('button', { type: 'button', 'aria-pressed': String(id === cat), text: label, onclick: () => go({ cat: id, q, mine: mineOnly ? '1' : '' }) })));
  const bar = el('div', { class: 'bar' }, cats, el('div', { class: 'tools' }, search,
    el('a', { class: 'btn primary', href: linkTo({ write: '1', cat: cat === 'notice' ? '' : cat }), 'data-nav': '', text: '✏️ 글쓰기' })));
  const list = el('ul', { class: 'posts' }, el('li', { class: 'empty', text: '불러오는 중…' }));
  const pager = el('nav', { class: 'pager', 'aria-label': '쪽 번호' });
  const heading = mineOnly ? el('div', { class: 'filter-note' }, el('span', { text: '내가 쓴 글만 보는 중' }), el('a', { class: 'btn small ghost', href: linkTo({}), 'data-nav': '', text: '전체 보기' })) : null;
  show(bar, heading, el('div', { class: 'panel' }, list), pager);
  try {
    const data = await api(`list?${new URLSearchParams({ cat, q, page: String(page), ...(mineOnly ? { gid: mineOnly } : {}) })}`);
    const row = (post, notice) => el('li', { class: notice ? 'notice' : undefined },
      el('a', { href: linkTo({ id: post.id }), 'data-nav': '' },
        chip(post.cat),
        el('span', { class: 'title' }, el('span', { text: post.title, translate: 'no' }), post.comments ? el('span', { class: 'count', text: `[${post.comments}]` }) : null),
        el('span', { class: 'meta' }, who(post.name, post.tag), ` · ${when(post.at)} · 조회 ${post.views}`)));
    const notices = mineOnly ? [] : data.notices;
    const rows = [...notices.map(post => row(post, true)), ...data.posts.filter(post => !notices.some(n => n.id === post.id)).map(post => row(post, false))];
    list.replaceChildren(...(rows.length ? rows : [el('li', { class: 'empty', text: q ? '검색 결과가 없어요.' : mineOnly ? '아직 쓴 글이 없어요.' : '아직 글이 없어요. 첫 글을 남겨 보세요!' })]));
    if (data.pages > 1) {
      const from = Math.max(1, Math.min(data.page - 4, data.pages - 9));
      for (let n = from; n <= Math.min(data.pages, from + 9); n++) {
        pager.append(el('button', { class: 'btn small', type: 'button', 'aria-current': n === data.page ? 'page' : undefined, text: String(n), onclick: () => go({ cat, q, page: n, mine: mineOnly ? '1' : '' }) }));
      }
    }
  } catch (error) {
    list.replaceChildren(el('li', { class: 'empty', text: errorText(error) }));
  }
}

// ---- one post ----
async function showPost(id) {
  show(status('불러오는 중…'));
  let data;
  try { data = await api(`post?id=${id}`); } catch (error) {
    show(status(errorText(error), 'error'), el('a', { class: 'btn', href: linkTo({}), 'data-nav': '', text: '목록으로' }));
    return;
  }
  const { post, comments } = data;
  document.title = `${post.title} | ${boardName}`;
  const note = el('div');
  const report = (body, text, where) => async () => {
    if (!confirm(text)) return;
    try { const r = await api('report', body); where.replaceChildren(status(r.hidden ? '신고가 쌓여 숨겨졌어요.' : '신고했어요. 고마워요.', 'success')); }
    catch (error) { where.replaceChildren(status(errorText(error), 'error')); }
  };
  const article = el('article', { class: 'panel post' },
    chip(post.cat),
    el('h2', { text: post.title, translate: 'no' }),
    el('div', { class: 'meta' }, who(post.name, post.tag), el('span', { text: fullTime(post.at) }), el('span', { text: `조회 ${post.views}` }), post.edited ? el('span', { text: '수정됨' }) : null),
    post.link ? el('a', { class: 'game-link', href: post.link, rel: 'ugc nofollow noopener', target: '_blank' }, '🎮 ', el('span', { text: '게임 보러 가기' }), el('small', { text: post.link.replace(/^https?:\/\//, '').slice(0, 60), translate: 'no' })) : null,
    el('div', { class: 'body', translate: 'no' }, linked(post.body)),
    el('div', { class: 'actions' },
      el('a', { class: 'btn small', href: linkTo({}), 'data-nav': '', text: '목록' }),
      mine(post) ? el('button', { class: 'btn small right', type: 'button', text: '수정', onclick: async () => {
        try { const checked = await api('check', { id: post.id }); showWrite({ id: post.id, ...checked.post }); } catch (error) { note.replaceChildren(status(errorText(error), 'error')); }
      } }) : null,
      mine(post) ? el('button', { class: 'btn small', type: 'button', text: '삭제', onclick: async () => {
        if (!confirm('이 글을 삭제할까요? 되돌릴 수 없어요.')) return;
        try { await api('delete', { id: post.id }); go({}, false); } catch (error) { note.replaceChildren(status(errorText(error), 'error')); }
      } }) : null,
      auth && !owned(post) ? el('button', { class: `btn small ghost${mine(post) ? '' : ' right'}`, type: 'button', text: '신고', onclick: report({ id: post.id }, '이 글을 신고할까요? 신고가 3번 쌓이면 숨겨져요.', note) }) : null),
    note);

  const list = el('ul', {}, comments.map(c => {
    const cslot = el('div');
    return el('li', {},
      el('div', { class: 'line' }, who(c.name, c.tag), el('span', { text: when(c.at) }),
        el('span', { class: 'line-tools' },
          mine(c) ? el('button', { class: 'btn small ghost', type: 'button', text: '삭제', onclick: async () => {
            if (!confirm('이 댓글을 삭제할까요?')) return;
            try { await api('delete', { comment: c.id }); showPost(post.id); } catch (error) { cslot.replaceChildren(status(errorText(error), 'error')); }
          } }) : null,
          auth && !owned(c) ? el('button', { class: 'btn small ghost', type: 'button', text: '신고', onclick: report({ comment: c.id }, '이 댓글을 신고할까요?', cslot) }) : null)),
      el('p', { translate: 'no' }, linked(c.body)), cslot);
  }));
  let cform;
  if (auth) {
    cform = el('form', { class: 'form' },
      el('label', {}, el('span', {}, el('span', { text: '댓글' }), el('span', { class: 'as', translate: 'no', text: ` · ${auth.name}` })),
        el('textarea', { name: 'body', maxLength: 500, required: true, style: 'min-height:90px', placeholder: '응원, 플레이 소감, 버그 제보를 남겨 주세요.' })),
      el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabIndex: -1, autocomplete: 'off' })),
      el('div', {}, el('button', { class: 'btn primary', type: 'submit', text: '댓글 달기' })), status());
    cform.addEventListener('submit', async event => {
      event.preventDefault();
      const button = cform.querySelector('[type=submit]');
      button.disabled = true;
      try {
        await api('comment', { post: post.id, body: cform.elements.body.value, hp: cform.elements.website.value });
        showPost(post.id);
      } catch (error) {
        cform.replaceChild(status(errorText(error), 'error'), cform.lastChild);
        button.disabled = false;
      }
    });
  } else {
    cform = loginNeeded('댓글을 달려면 로그인해 주세요. 구글 계정이나 이메일 코드로 바로 로그인할 수 있어요.');
  }
  show(article, el('section', { class: 'panel comments', 'aria-label': '댓글' }, el('h3', { text: `댓글 ${comments.length}` }), list, cform));
}

// ---- write / edit ----
function showWrite(edit = null, preset = '') {
  const editing = Boolean(edit);
  document.title = `${t(editing ? '글 수정' : '글쓰기')} | ${boardName}`;
  if (!auth) {
    show(el('section', { class: 'panel write' }, el('h2', { text: '새 글 쓰기' }),
      loginNeeded('글을 쓰려면 로그인해 주세요. 구글 계정이나 이메일 코드로 바로 로그인할 수 있어요.'),
      el('a', { class: 'btn ghost', href: linkTo({}), 'data-nav': '', text: '목록으로' })));
    return;
  }
  const choices = CATS.filter(([id]) => id !== 'notice' || auth.admin || (editing && edit.cat === 'notice'));
  const selected = edit?.cat || (CAT_NAME[preset] && preset !== 'notice' ? preset : 'promo');
  const form = el('form', { class: 'form' },
    el('div', { class: 'row' },
      el('label', {}, '말머리', el('select', { name: 'cat', required: true }, choices.map(([id, label]) => el('option', { value: id, selected: id === selected, text: label })))),
      el('label', {}, '게임 주소 (선택)', el('input', { name: 'link', type: 'url', maxLength: 300, placeholder: 'https://…', value: edit?.link || '', inputMode: 'url' }))),
    el('label', {}, '제목', el('input', { name: 'title', maxLength: 60, required: true, value: edit?.title || '' })),
    el('label', {}, '내용', el('textarea', { name: 'body', maxLength: 5000, required: true, placeholder: '게임 소개, 받고 싶은 피드백, 개발하면서 겪은 일 등을 자유롭게 적어 주세요.' }, edit?.body || '')),
    el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabIndex: -1, autocomplete: 'off' })),
    el('p', { class: 'hint' }, el('span', { text: '욕설은 자동으로 가려져요. 본문 링크는 3개까지예요.' }), ' ',
      editing ? null : el('span', {}, el('span', { text: '글쓴이:' }), ' ', el('strong', { text: auth.name, translate: 'no' }))),
    el('div', { class: 'actions', style: 'border:0;padding:0;margin-top:4px' },
      el('button', { class: 'btn primary', type: 'submit', text: editing ? '수정 완료' : '올리기' }),
      el('a', { class: 'btn ghost', href: linkTo(editing ? { id: edit.id } : {}), 'data-nav': '', text: '취소' })),
    status());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const f = form.elements;
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    const fields = { cat: f.cat.value, title: f.title.value, body: f.body.value, link: f.link.value.trim() };
    try {
      if (editing) {
        await api('edit', { id: edit.id, ...fields });
        go({ id: edit.id }, false);
      } else {
        const result = await api('write', { ...fields, hp: f.website.value });
        go({ id: result.id }, false);
      }
    } catch (error) {
      form.replaceChild(status(errorText(error), 'error'), form.lastChild);
      button.disabled = false;
    }
  });
  show(el('section', { class: 'panel write' }, el('h2', { text: editing ? '글 수정' : '새 글 쓰기' }), form));
  window.scrollTo({ top: 0 });
}

// ---- Profile card (top right): sign-in, or the signed-in account ----
let pending = null;   // a sign-in waiting for a nickname: { path, body, extra }
let codeFor = '';     // the email a code was just sent to
let profileNote = null;
function setAuth(next) {
  auth = next;
  try { if (next) localStorage.setItem(LOGIN_KEY, JSON.stringify(next)); else localStorage.removeItem(LOGIN_KEY); } catch {}
  renderProfile();
}
// Only the photo is read from the Google ID token, in this browser; the email is neither shown nor kept (the server keeps a hash of it).
function tokenInfo(credential) {
  try {
    const part = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), ch => ch.charCodeAt(0))));
    return { picture: /^https:[/][/][a-z0-9.-]+[.]googleusercontent[.]com[/]/.test(data.picture || '') ? data.picture : '' };
  } catch { return { picture: '' }; }
}
async function signIn(path, body, extra = {}) {
  try {
    const result = await api(path, { ...body, session: null });
    pending = null; codeFor = ''; profileNote = null;
    setAuth({ session: result.session, gid: result.gid, admin: result.admin, name: result.name, picture: extra.picture || '', via: path === 'login' ? 'google' : 'email' });
    route();
  } catch (error) {
    if (error.code === 'need-name') { pending = { path, body, extra }; profileNote = null; renderProfile(); return; }
    profileNote = status(errorText(error), 'error');
    renderProfile();
  }
}
const onGoogle = response => signIn('login', { credential: response.credential }, tokenInfo(response.credential));
function avatar() {
  if (auth?.picture) return el('img', { class: 'avatar', src: auth.picture, alt: '', referrerpolicy: 'no-referrer', width: 44, height: 44 });
  return el('span', { class: 'avatar', 'aria-hidden': 'true', text: auth?.name ? [...auth.name][0].toUpperCase() : '?' });
}
async function sendCode(email, button) {
  button.disabled = true;
  try {
    await api('email-code', { email, session: null });
    codeFor = email;
    profileNote = status('메일로 코드를 보냈어요. 스팸함도 확인해 주세요.', 'success');
  } catch (error) {
    profileNote = status(errorText(error), 'error');
    if (error.code === 'code-wait') codeFor = email;
  }
  renderProfile();
}
function emailForm() {
  if (!config.email) return null;
  if (codeFor) {
    const form = el('form', { class: 'code-form' },
      el('p', { class: 'why' }, el('span', { text: '아래 주소로 보낸 6자리 코드를 적어 주세요.' }), el('strong', { class: 'sent-to', text: codeFor, translate: 'no' })),
      el('div', { class: 'inline' },
        el('input', { name: 'code', inputMode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9]{6}', maxLength: 6, required: true, placeholder: '123456', 'aria-label': '로그인 코드' }),
        el('button', { class: 'btn small primary', type: 'submit', text: '로그인' })),
      el('div', { class: 'inline links' },
        el('button', { class: 'linkish', type: 'button', text: '코드 다시 받기', onclick: event => sendCode(codeFor, event.currentTarget) }),
        el('button', { class: 'linkish', type: 'button', text: '다른 방법으로 로그인', onclick: () => { codeFor = ''; profileNote = null; renderProfile(); } })));
    form.addEventListener('submit', event => {
      event.preventDefault();
      busy(form.querySelector('[type=submit]'), () => signIn('email-login', { email: codeFor, code: form.elements.code.value.trim() }))();
    });
    setTimeout(() => form.elements.code?.focus({ preventScroll: true }), 0);
    return form;
  }
  const form = el('form', { class: 'email-form' },
    el('div', { class: 'inline' },
      el('input', { name: 'email', type: 'email', autocomplete: 'email', required: true, maxLength: 254, placeholder: '이메일 주소', 'aria-label': '이메일 주소' }),
      el('button', { class: 'btn small', type: 'submit', text: '코드 받기' })));
  form.addEventListener('submit', event => {
    event.preventDefault();
    sendCode(form.elements.email.value.trim().toLowerCase(), form.querySelector('[type=submit]'));
  });
  return form;
}
function nameForm() {
  const form = el('form', { class: 'name-form' },
    el('p', { class: 'why', text: '처음 오셨네요! 게시판에서 쓸 닉네임을 정해 주세요. 나중에 바꿀 수 있어요.' }),
    el('div', { class: 'inline' },
      el('input', { name: 'nick', maxLength: 12, minLength: 2, required: true, placeholder: '닉네임 (2~12자)', 'aria-label': '닉네임', autocomplete: 'nickname' }),
      el('button', { class: 'btn small primary', type: 'submit', text: '시작하기' })),
    el('div', { class: 'inline links' }, el('button', { class: 'linkish', type: 'button', text: '취소', onclick: () => { pending = null; profileNote = null; renderProfile(); } })));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const name = cleanName(form.elements.nick.value);
    busy(form.querySelector('[type=submit]'), () => signIn(pending.path, { ...pending.body, name }, pending.extra))();
  });
  setTimeout(() => form.elements.nick?.focus({ preventScroll: true }), 0);
  return form;
}
function renderProfile() {
  if (!profile) return;
  const parts = [];
  let gsiButton = null;
  if (auth) {
    parts.push(el('div', { class: 'me' }, avatar(), el('div', { class: 'me-text' },
      el('div', { class: 'who-am-i' }, el('strong', { text: auth.name || '', translate: 'no' }), auth.admin ? el('span', { class: 'chip notice', text: '운영자' }) : null),
      el('div', { class: 'sub', text: auth.via === 'email' ? '이메일 로그인' : '구글 로그인' }))));
    const renameForm = el('form', { class: 'inline rename', hidden: true },
      el('input', { name: 'nick', maxLength: 12, minLength: 2, required: true, value: auth.name || '', 'aria-label': '새 닉네임', autocomplete: 'nickname' }),
      el('button', { class: 'btn small primary', type: 'submit', text: '저장' }));
    renameForm.addEventListener('submit', event => {
      event.preventDefault();
      busy(renameForm.querySelector('[type=submit]'), async () => {
        try {
          const result = await api('rename', { name: cleanName(renameForm.elements.nick.value) });
          profileNote = status('닉네임을 바꿨어요. 이미 쓴 글에도 새 닉네임이 보여요.', 'success');
          setAuth({ ...auth, name: result.name });
          route();
        } catch (error) { profileNote = status(errorText(error), 'error'); renderProfile(); }
      })();
    });
    parts.push(el('div', { class: 'profile-actions' },
      el('a', { class: 'btn small', href: linkTo({ mine: '1' }), text: '내 글', onclick: event => { event.preventDefault(); go({ mine: '1' }); } }),
      el('button', { class: 'btn small ghost', type: 'button', text: '닉네임 바꾸기', onclick: () => { renameForm.hidden = !renameForm.hidden; if (!renameForm.hidden) renameForm.elements.nick.select(); } }),
      el('button', { class: 'btn small ghost', type: 'button', text: '로그아웃', onclick: async () => {
        const session = auth?.session;
        profileNote = null;
        setAuth(null);
        window.google?.accounts.id.disableAutoSelect();
        try { await api('logout', { session }); } catch {}
        route();
      } })), renameForm);
  } else if (pending) {
    parts.push(el('div', { class: 'me' }, avatar(), el('div', { class: 'me-text' }, el('div', { class: 'who-am-i' }, el('strong', { text: '닉네임 정하기' })))), nameForm());
  } else {
    parts.push(el('div', { class: 'me' }, avatar(), el('div', { class: 'me-text' },
      el('div', { class: 'who-am-i' }, el('strong', { text: '로그인' })),
      el('div', { class: 'sub', text: '로그인하면 글과 댓글을 쓸 수 있어요' }))));
    const login = el('div', { class: 'login' });
    if (!codeFor) {
      if (google === 'ready') {
        gsiButton = el('div', { class: 'gsi' });
        login.append(gsiButton);
      } else if (google === 'loading') {
        login.append(el('p', { class: 'why', text: '로그인 준비 중…' }));
      }
    }
    const mail = emailForm();
    if (mail) {
      if (!codeFor && google === 'ready') login.append(el('div', { class: 'or', text: '또는 이메일 코드로' }));
      login.append(mail);
    }
    if (config.loaded && google === 'off' && !config.email) login.append(el('p', { class: 'why', text: '로그인을 잠시 쓸 수 없어요. 글 읽기는 그대로 돼요.' }));
    parts.push(login);
  }
  if (profileNote) parts.push(profileNote);
  profile.replaceChildren(...parts);
  // Google draws a fixed-width button, so render it once the box is on the page and its width is known.
  if (gsiButton) {
    const width = Math.min(400, Math.max(200, Math.floor(gsiButton.clientWidth)));
    // Keep 'medium': Google personalises the 'large' button with a returning visitor's name and email.
    window.google?.accounts.id.renderButton(gsiButton, { theme: 'outline', size: 'medium', shape: 'rectangular', text: 'signin_with', logo_alignment: 'center', width, locale: document.documentElement.lang === 'en' ? 'en' : 'ko' });
  }
}
async function startLogin() {
  try { config = { ...(await api('config')), loaded: true }; } catch { config = { google: '', email: false, loaded: true }; }
  if (auth) {
    // Refresh the account (name, admin) and drop a session the server no longer knows.
    api('me', {}).then(me => { if (auth) setAuth({ ...auth, name: me.name, admin: me.admin, gid: me.gid }); }).catch(() => {});
  }
  if (!config.google) { google = 'off'; renderProfile(); return; }
  const script = el('script', { src: 'https://accounts.google.com/gsi/client', async: true });
  script.addEventListener('error', () => { google = 'off'; renderProfile(); });
  script.addEventListener('load', () => {
    window.google.accounts.id.initialize({ client_id: config.google, callback: onGoogle, auto_select: false, cancel_on_tap_outside: true });
    google = 'ready';
    renderProfile();
  });
  document.head.append(script);
  renderProfile();
}

function route() {
  const params = new URLSearchParams(location.search);
  document.title = baseTitle;
  if (params.get('id')) showPost(Math.floor(Number(params.get('id'))) || 0);
  else if (params.has('write')) showWrite(null, params.get('cat') || '');
  else showList(params);
}
renderProfile();
route();
startLogin();
