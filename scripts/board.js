// Indie game dev board (/board/). Posts live in SQLite on the 리그오브배틀쉽 server (ship.partygame.pe.kr/board,
// C:\claudeSession\partydefence server/src/board.ts). No sign-up: a nickname and a password per post or comment,
// or Google sign-in (Google Identity Services button; the server checks the ID token and returns its own session,
// kept in localStorage partygame:boardLogin) so the writer edits and deletes without a password.
// Views are chosen by the query string: (none) list, ?cat=&q=&page= list filters, ?id=N a post, ?write a new post, ?edit=N.
// For tests: ?rank=http://localhost:8080 points at a local server (same switch as the ranking).
import { rankServer, cleanName } from '/scripts/game-ranking.js';

const server = rankServer();
const root = document.getElementById('board');
const baseTitle = document.title;
const boardName = baseTitle.split(' · ')[0];
const t = text => window.PartyI18n?.t(text) ?? text;
const load = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const NAME_KEY = 'partygame:rankName';
const LOGIN_KEY = 'partygame:boardLogin';
let auth = (() => { try { const a = JSON.parse(load(LOGIN_KEY) || 'null'); return a?.session ? a : null; } catch { return null; } })();
const CATS = [['notice', '공지'], ['promo', '홍보'], ['feedback', '피드백'], ['devlog', '개발일지'], ['question', '질문'], ['free', '자유']];
const CAT_NAME = Object.fromEntries(CATS);
const ERRORS = {
  'slow-down': '너무 빨리 쓰고 있어요. 잠시 뒤 다시 해 주세요.',
  name: '닉네임을 적어 주세요.',
  password: '비밀번호는 4~40자로 적어 주세요.',
  'wrong-password': '비밀번호가 맞지 않아요.',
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
  login: '구글로 로그인해서 쓴 글이에요. 쓴 사람 계정으로 로그인해야 고칠 수 있어요.',
  'not-yours': '내가 쓴 글이 아니에요.',
  'login-failed': '구글 로그인을 확인하지 못했어요. 다시 해 주세요.',
  'login-off': '구글 로그인을 아직 쓸 수 없어요.'
};
const errorText = error => ERRORS[error?.code] || (error?.code === 'timeout' || error instanceof TypeError
  ? '게시판 서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.' : '요청을 처리하지 못했어요. 잠시 뒤 다시 해 주세요.');


function timeout(promise, ms = 9000) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms))]);
}
async function api(path, body) {
  if (body && auth && body.session === undefined) body = { ...body, session: auth.session };
  const response = await timeout(fetch(`${server}/board/${path}`, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(body)
  }));
  const data = await response.json();
  if (!data.ok) {
    // A session the server no longer knows (expired or logged out elsewhere): sign out here too.
    if (auth && body?.session && (data.error === 'password')) setAuth(null);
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
const fullTime = ms => { const d = new Date(ms); return `${when(ms).includes(':') ? `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}` : when(ms)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const chip = cat => el('span', { class: `chip ${cat}`, text: CAT_NAME[cat] || cat });
const who = (name, tag, gid) => el('span', { class: 'who' }, el('span', { text: name, translate: 'no' }),
  gid ? el('span', { class: 'verified', title: '구글 로그인', 'aria-label': '구글 로그인', text: '✓' }) : null,
  el('small', { text: tag === '운영자' ? '운영자' : `(${tag})`, translate: tag === '운영자' ? undefined : 'no' }));
const mine = item => Boolean(auth && (auth.admin || (item.gid && item.gid === auth.gid)));
const status = (text = '', tone = 'normal') => el('p', { class: 'status', 'data-tone': tone, role: tone === 'error' ? 'alert' : undefined, text });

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

function show(...nodes) {
  root.replaceChildren(...nodes);
}

// ---- list ----
async function showList(params) {
  const cat = CAT_NAME[params.get('cat')] ? params.get('cat') : '';
  const q = (params.get('q') || '').slice(0, 30);
  const page = Math.max(1, Number(params.get('page')) || 1);
  const search = el('form', { class: 'search', role: 'search', onsubmit: event => {
    event.preventDefault();
    go({ cat, q: search.elements.q.value.trim() });
  } }, el('input', { name: 'q', type: 'search', value: q, placeholder: '제목·닉네임 검색', 'aria-label': '제목·닉네임 검색', maxLength: 30 }), el('button', { class: 'btn', type: 'submit', text: '검색' }));
  const cats = el('div', { class: 'cats', role: 'group', 'aria-label': '말머리' },
    [['', '전체'], ...CATS].map(([id, label]) => el('button', { type: 'button', 'aria-pressed': String(id === cat), text: label, onclick: () => go({ cat: id, q }) })));
  const bar = el('div', { class: 'bar' }, cats, el('a', { class: 'btn primary', href: linkTo({ write: '1', cat: cat === 'notice' ? '' : cat }), 'data-nav': '', text: '✏️ 글쓰기' }));
  const list = el('ul', { class: 'posts' }, el('li', { class: 'empty', text: '불러오는 중…' }));
  const pager = el('nav', { class: 'pager', 'aria-label': '쪽 번호' });
  show(bar, el('div', { class: 'bar' }, search), el('div', { class: 'panel' }, list), pager);
  try {
    const data = await api(`list?${new URLSearchParams({ cat, q, page: String(page) })}`);
    const row = (post, notice) => el('li', { class: notice ? 'notice' : undefined },
      el('a', { href: linkTo({ id: post.id }), 'data-nav': '' },
        chip(post.cat),
        el('span', { class: 'title' }, el('span', { text: post.title, translate: 'no' }), post.comments ? el('span', { class: 'count', text: `[${post.comments}]` }) : null),
        el('span', { class: 'meta' }, who(post.name, post.tag, post.gid), ` · ${when(post.at)} · 조회 ${post.views}`)));
    const rows = [...data.notices.map(post => row(post, true)), ...data.posts.filter(post => !data.notices.some(n => n.id === post.id)).map(post => row(post, false))];
    list.replaceChildren(...(rows.length ? rows : [el('li', { class: 'empty', text: q ? '검색 결과가 없어요.' : '아직 글이 없어요. 첫 글을 남겨 보세요!' })]));
    if (data.pages > 1) {
      const from = Math.max(1, Math.min(data.page - 4, data.pages - 9));
      for (let n = from; n <= Math.min(data.pages, from + 9); n++) {
        pager.append(el('button', { class: 'btn small', type: 'button', 'aria-current': n === data.page ? 'page' : undefined, text: String(n), onclick: () => go({ cat, q, page: n }) }));
      }
    }
  } catch (error) {
    list.replaceChildren(el('li', { class: 'empty', text: errorText(error) }));
  }
}

// ---- password prompt (inline, no browser dialog) ----
function askPassword(label, onOk) {
  const box = el('form', { class: 'form', style: 'margin-top:12px' },
    el('label', {}, label, el('input', { type: 'password', name: 'pw', autocomplete: 'off', required: true, minLength: 4, maxLength: 40 })),
    el('div', { class: 'actions', style: 'margin-top:0;border:0;padding:0' },
      el('button', { class: 'btn primary small', type: 'submit', text: '확인' }),
      el('button', { class: 'btn small ghost', type: 'button', text: '취소', onclick: () => box.remove() })),
    status());
  box.addEventListener('submit', async event => {
    event.preventDefault();
    const button = box.querySelector('[type=submit]');
    button.disabled = true;
    try { await onOk(box.elements.pw.value); box.remove(); } catch (error) { box.lastChild.replaceWith(status(errorText(error), 'error')); } finally { button.disabled = false; }
  });
  setTimeout(() => box.elements.pw.focus(), 0);
  return box;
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
  const slot = el('div');
  const note = el('div');
  const article = el('article', { class: 'panel post' },
    chip(post.cat),
    el('h2', { text: post.title, translate: 'no' }),
    el('div', { class: 'meta' }, who(post.name, post.tag, post.gid), el('span', { text: fullTime(post.at) }), el('span', { text: `조회 ${post.views}` }), post.edited ? el('span', { text: '수정됨' }) : null),
    post.link ? el('a', { class: 'game-link', href: post.link, rel: 'ugc nofollow noopener', target: '_blank' }, '🎮 ', el('span', { text: '게임 보러 가기' }), el('small', { text: post.link.replace(/^https?:\/\//, '').slice(0, 60), translate: 'no', style: 'color:#c9a487;font-weight:500;margin-left:auto' })) : null,
    el('div', { class: 'body', translate: 'no' }, linked(post.body)),
    el('div', { class: 'actions' },
      el('a', { class: 'btn small', href: linkTo({}), 'data-nav': '', text: '목록' }),
      el('button', { class: 'btn small right', type: 'button', text: '수정', onclick: async () => {
        if (mine(post)) {
          try { const checked = await api('check', { id: post.id }); showWrite({ id: post.id, ...checked.post }); } catch (error) { note.replaceChildren(status(errorText(error), 'error')); }
          return;
        }
        slot.replaceChildren(askPassword('글 비밀번호', async pw => {
          const checked = await api('check', { id: post.id, password: pw });
          showWrite({ id: post.id, password: pw, ...checked.post });
        }));
      } }),
      el('button', { class: 'btn small', type: 'button', text: '삭제', onclick: async () => {
        if (mine(post)) {
          if (!confirm('이 글을 삭제할까요? 되돌릴 수 없어요.')) return;
          try { await api('delete', { id: post.id }); go({}, false); } catch (error) { note.replaceChildren(status(errorText(error), 'error')); }
          return;
        }
        slot.replaceChildren(askPassword('글 비밀번호 (삭제하면 되돌릴 수 없어요)', async pw => {
          await api('delete', { id: post.id, password: pw });
          go({}, false);
        }));
      } }),
      el('button', { class: 'btn small ghost', type: 'button', text: '신고', onclick: async () => {
        if (!confirm('이 글을 신고할까요? 신고가 3번 쌓이면 숨겨져요.')) return;
        try { const r = await api('report', { id: post.id }); note.replaceChildren(status(r.hidden ? '신고가 쌓여 글이 숨겨졌어요.' : '신고했어요. 고마워요.', 'success')); } catch (error) { note.replaceChildren(status(errorText(error), 'error')); }
      } })),
    slot, note);

  const list = el('ul', {}, comments.map(c => {
    const cslot = el('div');
    return el('li', {},
      el('div', { class: 'line' }, who(c.name, c.tag, c.gid), el('span', { text: when(c.at) }),
        el('button', { class: 'btn small ghost', type: 'button', text: '삭제', onclick: async () => {
          if (mine(c)) {
            if (!confirm('이 댓글을 삭제할까요?')) return;
            try { await api('delete', { comment: c.id }); showPost(post.id); } catch (error) { cslot.replaceChildren(status(errorText(error), 'error')); }
            return;
          }
          cslot.replaceChildren(askPassword('댓글 비밀번호', async pw => {
            await api('delete', { comment: c.id, password: pw });
            showPost(post.id);
          }));
        } }),
        el('button', { class: 'btn small ghost', type: 'button', text: '신고', onclick: async () => {
          if (!confirm('이 댓글을 신고할까요?')) return;
          try { const r = await api('report', { comment: c.id }); cslot.replaceChildren(status(r.hidden ? '신고가 쌓여 댓글이 숨겨졌어요.' : '신고했어요.', 'success')); } catch (error) { cslot.replaceChildren(status(errorText(error), 'error')); }
        } })),
      el('p', { translate: 'no' }, linked(c.body)), cslot);
  }));
  const cstatus = status();
  const cform = el('form', { class: 'form' },
    el('div', { class: 'row' },
      el('label', {}, '닉네임', el('input', { name: 'name', maxLength: 12, required: true, value: cleanName(load(NAME_KEY)), autocomplete: 'nickname' })),
      auth ? signedInNote() : el('label', {}, '비밀번호 (삭제할 때 필요)', el('input', { name: 'password', type: 'password', minLength: 4, maxLength: 40, required: true, autocomplete: 'new-password' }))),
    el('label', {}, '댓글', el('textarea', { name: 'body', maxLength: 500, required: true, style: 'min-height:90px', placeholder: '응원, 플레이 소감, 버그 제보를 남겨 주세요.' })),
    el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabIndex: -1, autocomplete: 'off' })),
    el('div', {}, el('button', { class: 'btn primary', type: 'submit', text: '댓글 달기' })), cstatus);
  cform.addEventListener('submit', async event => {
    event.preventDefault();
    const f = cform.elements;
    const button = cform.querySelector('[type=submit]');
    button.disabled = true;
    try {
      await api('comment', { post: post.id, name: f.name.value, password: f.password?.value || undefined, body: f.body.value, hp: f.website.value });
      save(NAME_KEY, cleanName(f.name.value));
      showPost(post.id);
    } catch (error) {
      cform.replaceChild(status(errorText(error), 'error'), cform.lastChild);
      button.disabled = false;
    }
  });
  show(article, el('section', { class: 'panel comments', 'aria-label': '댓글' }, el('h3', { text: `댓글 ${comments.length}` }), list, cform));
}

// ---- write / edit ----
function showWrite(edit = null, preset = '') {
  const editing = Boolean(edit);
  document.title = `${t(editing ? '글 수정' : '글쓰기')} | ${boardName}`;
  const choices = CATS.filter(([id]) => id !== 'notice' || auth?.admin || (editing && edit.cat === 'notice'));
  const selected = edit?.cat || (CAT_NAME[preset] && preset !== 'notice' ? preset : 'promo');
  const form = el('form', { class: 'form' },
    el('div', { class: 'row' },
      el('label', {}, '말머리', el('select', { name: 'cat', required: true }, choices.map(([id, label]) => el('option', { value: id, selected: id === selected, text: label })))),
      el('label', {}, '게임 주소 (선택)', el('input', { name: 'link', type: 'url', maxLength: 300, placeholder: 'https://…', value: edit?.link || '', inputMode: 'url' }))),
    el('label', {}, '제목', el('input', { name: 'title', maxLength: 60, required: true, value: edit?.title || '' })),
    el('label', {}, '내용', el('textarea', { name: 'body', maxLength: 5000, required: true, placeholder: '게임 소개, 받고 싶은 피드백, 개발하면서 겪은 일 등을 자유롭게 적어 주세요.' }, edit?.body || '')),
    editing ? null : el('div', { class: 'row' },
      el('label', {}, '닉네임', el('input', { name: 'name', maxLength: 12, required: true, value: cleanName(load(NAME_KEY)), autocomplete: 'nickname' })),
      auth ? signedInNote() : el('label', {}, '비밀번호 (수정·삭제할 때 필요)', el('input', { name: 'password', type: 'password', minLength: 4, maxLength: 40, required: true, autocomplete: 'new-password' }))),
    el('div', { class: 'hp', 'aria-hidden': 'true' }, el('input', { name: 'website', tabIndex: -1, autocomplete: 'off' })),
    el('p', { class: 'hint', text: '욕설은 자동으로 가려져요. 본문 링크는 3개까지예요. 비밀번호는 다시 찾을 수 없으니 기억해 주세요.' }),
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
        await api('edit', { id: edit.id, password: edit.password, ...fields });
        go({ id: edit.id }, false);
      } else {
        const result = await api('write', { ...fields, name: f.name.value, password: f.password?.value || undefined, hp: f.website.value });
        save(NAME_KEY, cleanName(f.name.value));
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

// ---- Google sign-in ----
const loginBar = el('div', { class: 'login-bar', hidden: true });
root.before(loginBar);
let googleReady = false;
function signedInNote() {
  return el('p', { class: 'hint signed', text: '구글 로그인으로 쓰니 비밀번호가 필요 없어요.' });
}
function setAuth(next) {
  auth = next;
  try { if (next) localStorage.setItem(LOGIN_KEY, JSON.stringify(next)); else localStorage.removeItem(LOGIN_KEY); } catch {}
  renderLogin();
}
// The email is only shown here (read from the ID token in this browser); the server keeps a hash of the account id.
function tokenEmail(credential) {
  try {
    const part = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(part), ch => ch.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    return { email: String(data.email || ''), name: String(data.given_name || data.name || '') };
  } catch { return { email: '', name: '' }; }
}
async function onGoogle(response) {
  try {
    const result = await api('login', { credential: response.credential, session: null });
    const { email, name } = tokenEmail(response.credential);
    if (!cleanName(load(NAME_KEY)) && name) save(NAME_KEY, cleanName(name));
    setAuth({ session: result.session, gid: result.gid, admin: result.admin, email });
    route();
  } catch (error) {
    loginBar.querySelector('.status')?.replaceWith(status(errorText(error), 'error'));
  }
}
function renderLogin() {
  if (!googleReady) return;
  loginBar.hidden = false;
  if (auth) {
    loginBar.replaceChildren(el('span', { class: 'me' }, el('span', { class: 'verified', text: '✓' }), ' ', el('span', { text: auth.email || '구글 계정', translate: 'no' }), ' ', el('span', { text: auth.admin ? '운영자로 로그인됨' : '로그인됨' })),
      el('button', { class: 'btn small ghost', type: 'button', text: '로그아웃', onclick: async () => {
        const session = auth?.session;
        setAuth(null);
        window.google?.accounts.id.disableAutoSelect();
        try { await api('logout', { session }); } catch {}
        route();
      } }));
    return;
  }
  const button = el('div', { class: 'gsi' });
  loginBar.replaceChildren(el('span', { class: 'why', text: '구글로 로그인하면 비밀번호 없이 쓰고, 내 글을 바로 고치고 지울 수 있어요.' }), button, status());
  window.google?.accounts.id.renderButton(button, { theme: 'filled_black', size: 'medium', shape: 'pill', text: 'signin_with', locale: document.documentElement.lang === 'en' ? 'en' : 'ko' });
}
async function startGoogle() {
  let clientId = '';
  try { clientId = (await api('config')).google || ''; } catch { return; }
  if (!clientId) return;
  const script = el('script', { src: 'https://accounts.google.com/gsi/client', async: true });
  script.addEventListener('load', () => {
    window.google.accounts.id.initialize({ client_id: clientId, callback: onGoogle, auto_select: false, cancel_on_tap_outside: true });
    googleReady = true;
    renderLogin();
  });
  document.head.append(script);
}

function route() {
  const params = new URLSearchParams(location.search);
  document.title = baseTitle;
  if (params.get('id')) showPost(Math.floor(Number(params.get('id'))) || 0);
  else if (params.has('write')) showWrite(null, params.get('cat') || '');
  else showList(params);
}
route();
startGoogle();
