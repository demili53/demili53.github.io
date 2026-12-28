// Online ranking for every game page, kept in SQLite on the shared phone server (fortune.partygame.pe.kr/rank).
// No sign-up: the browser keeps a random token (partygame:rankToken) and the player picks a nickname
// (partygame:rankName, shared by all games). The server stores only the token's SHA-256 hash and each
// player's best score per game. Loaded by <game-rank> in scripts/game-ui.js.
//   GET  /rank/top?game=<id>&limit=10           -> { ok, rows: [{ rank, pid, name, score, wave }] }
//   POST /rank/submit {game, token, name, score, wave} -> { ok, saved, best, rank, pid }
// For tests: ?rank=http://localhost:8080 (or localStorage rankServer); only local or partygame.pe.kr addresses.
const DEFAULT_SERVER = 'https://fortune.partygame.pe.kr';
const TOKEN_KEY = 'partygame:rankToken';
const NAME_KEY = 'partygame:rankName';
const NAME_MAX = 12;

const allowed = url => typeof url === 'string'
  && /^(https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)(:\d+)?|https:\/\/([a-z0-9-]+\.)*partygame\.pe\.kr)$/.test(url);
export function rankServer() {
  const fromQuery = new URLSearchParams(location.search).get('rank');
  if (allowed(fromQuery)) return fromQuery;
  try { const stored = localStorage.getItem('rankServer'); if (allowed(stored)) return stored; } catch {}
  return DEFAULT_SERVER;
}

const load = key => { try { return localStorage.getItem(key) || ''; } catch { return ''; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
export const cleanName = value => String(value || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>]/g, '')
  .replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();

function playerToken() {
  let token = load(TOKEN_KEY);
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    token = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    save(TOKEN_KEY, token);
  }
  return token;
}
// The server's public id for a row is the first 16 hex digits of sha256(token).
async function publicId(token) {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
  } catch { return ''; }
}

function withTimeout(promise, ms = 8000) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms))]);
}

function setStatus(element, message, tone = 'normal') {
  if (!element) return;
  element.textContent = message;
  element.dataset.tone = tone;
}
function emptyRow(text) {
  const item = document.createElement('li');
  item.className = 'gm-empty';
  item.textContent = text;
  return item;
}

export function initializeGameRanking({ gameId, gameName, localBest = () => 0 }) {
  const list = document.getElementById('rankingList');
  const status = document.getElementById('rankingStatus');
  const form = document.getElementById('rankNameForm');
  const input = document.getElementById('rankName');
  const server = rankServer();
  const token = playerToken();
  const myId = publicId(token);
  let name = cleanName(load(NAME_KEY));
  let pending = 0; // best score of this visit not yet on the ranking (no nickname, or the server was away)
  if (input) input.value = name;

  function render(rows, me) {
    if (!list) return;
    list.replaceChildren();
    if (!rows.length) { list.append(emptyRow('아직 등록된 기록이 없습니다. 첫 번째 주인공이 되어 보세요!')); return; }
    for (const row of rows) {
      const item = document.createElement('li');
      if (me && row.pid === me) item.className = 'gm-me';
      const rank = document.createElement('strong');
      rank.textContent = String(row.rank);
      const who = document.createElement('span');
      who.textContent = String(row.name || '플레이어');
      who.translate = false;
      const result = document.createElement('b');
      result.textContent = `${Number(row.score || 0).toLocaleString('ko-KR')}점`;
      item.append(rank, who, result);
      list.append(item);
    }
  }

  async function refresh() {
    try {
      const response = await withTimeout(fetch(`${server}/rank/top?game=${encodeURIComponent(gameId)}&limit=10`, { cache: 'no-store' }));
      const data = await response.json();
      if (!data.ok) throw new Error(data.error || `HTTP ${response.status}`);
      render(data.rows || [], await myId);
    } catch (error) {
      console.warn(`[${gameId}] 순위를 불러오지 못했습니다.`, error);
      list?.replaceChildren(emptyRow(error.code === 'timeout' ? '온라인 순위 서버에 연결하지 못했습니다.' : '온라인 순위를 불러올 수 없습니다.'));
      setStatus(status, '순위 서버가 응답하지 않습니다. 잠시 뒤 다시 열어 주세요.', 'error');
    }
  }

  async function submit(score, wave = 0) {
    score = Math.max(0, Math.floor(Number(score) || 0));
    if (!name) {
      if (score > 0) {
        pending = Math.max(pending, score);
        setStatus(status, '닉네임을 정하면 이 점수가 순위에 올라갑니다.');
        input?.focus({ preventScroll: true });
      }
      return;
    }
    try {
      const response = await withTimeout(fetch(`${server}/rank/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, // a "simple" request: no CORS preflight
        body: JSON.stringify({ game: gameId, token, name, score, wave: Math.max(0, Math.floor(Number(wave) || 0)) })
      }));
      const data = await response.json();
      if (!data.ok) throw new Error(data.error || `HTTP ${response.status}`);
      pending = 0;
      if (data.saved) setStatus(status, `${gameName} 최고 점수 ${data.best.toLocaleString('ko-KR')}점이 순위 ${data.rank}위로 저장됐습니다.`, 'success');
      else if (data.best > 0) setStatus(status, `순위에 올라간 내 최고 점수(${data.best.toLocaleString('ko-KR')}점, ${data.rank}위)가 더 높습니다.`);
      await refresh();
    } catch (error) {
      console.warn(`[${gameId}] 점수를 저장하지 못했습니다.`, error);
      if (score > 0) pending = Math.max(pending, score);
      setStatus(status, '점수를 순위에 올리지 못했습니다. 다음 판에 다시 시도합니다.', 'error');
    }
  }

  form?.addEventListener('submit', event => {
    event.preventDefault();
    const next = cleanName(input?.value);
    if (!next) { setStatus(status, '닉네임을 한 글자 이상 적어 주세요.', 'error'); return; }
    name = next;
    if (input) input.value = name;
    save(NAME_KEY, name);
    setStatus(status, `닉네임을 ‘${name}’(으)로 정했습니다.`, 'success');
    // Put this visit's best (or the best kept in this browser) on the ranking; also renames an existing row.
    submit(Math.max(pending, Number(localBest()) || 0));
  });

  const onScore = event => {
    if (event.detail?.gameId !== gameId) return;
    submit(Math.max(Number(event.detail.score) || 0, pending), event.detail.wave);
  };
  addEventListener('partygame:score', onScore);
  addEventListener('pagehide', () => removeEventListener('partygame:score', onScore), { once: true });

  setStatus(status, name ? `‘${name}’ 닉네임으로 최고 점수를 올립니다.` : '닉네임을 정하면 내 최고 점수가 순위에 올라갑니다.');
  refresh();
  return { refresh, submit };
}
