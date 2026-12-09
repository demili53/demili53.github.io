// Builds the web app files: manifest.webmanifest, manifests/*.webmanifest and assets/app/*.png.
// Run after adding or renaming a game: NODE_PATH must provide Playwright (icons are drawn in Chromium).
//   --manifests-only  rewrite the manifests and leave icons and screenshots alone
//   --only=<id>       redraw only that app's icons (partygame also rewrites favicon.ico)
//   --screenshots     also take the install-dialog screenshots (assets/app/shots/*.jpg) from the live pages
// Keep APPS in step with the `apps` table and menu icons in scripts/site-layout.js.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

const APPS = [
  { id: 'partygame', url: '/', name: 'PartyGame 무료 게임', short: 'PartyGame', description: '무료 브라우저 게임 모음과 함께 할 열린 방', bg: ['#ffbe82', '#e5772e'], fg: '#231a14', glyph: 'gamepad' },
  { id: 'space-shooter', url: '/arcade/space-shooter.html', name: '1945EX', short: '1945EX', description: '세로 스크롤 비행기 슈팅', bg: ['#2c66b0', '#0e2244'], fg: '#d6ecff', paths: '<path d="m12 3 8 17-8-4-8 4 8-17Zm0 0v13"/>' },
  { id: 'navy-defense', url: '/arcade/navy-defense.html', name: '학익진 디펜스', short: '학익진 디펜스', description: '조선 수군 함대 디펜스', bg: ['#2f6f9a', '#0f2238'], fg: '#ffe2a8', paths: '<path d="M4 15h16l-2.5 4.5h-11L4 15Z"/><path d="M12 3v12M12 4l6 7h-6M12 6 7 11h5"/>' },
  { id: 'rift-blade', url: '/arcade/rift-blade.html', name: '던전엔드레곤', short: '던전엔드레곤', description: '횡스크롤 액션 로그라이트', bg: ['#7b2f45', '#2a1220'], fg: '#ffd1a9', paths: '<path d="m4 3 7 7m2 3 7 7M3 3l1 5 12 12 4-4L8 4 3 3Zm0 18 5-5m8-8 5-5m-5 0h5v5M3 16l5 5"/>' },
  { id: 'missile-rush', url: '/arcade/missile-rush.html', name: '구글광고에나오는게임', short: '구글광고에나오는게임', description: '연산 관문 함대 증식 슈팅', bg: ['#d0532f', '#5e1a10'], fg: '#ffe7bf', paths: '<path d="M12 2c2 2 3 5 3 9v6H9v-6c0-4 1-7 3-9Zm-3 11-3 3v4l3-2m6-5 3 3v4l-3-2m-5 2v4m4-4v4"/>' },
  { id: 'fog-front', url: '/arcade/fog-front.html', name: '운빨좆망겜', short: '운빨좆망겜', description: '안개 정찰 타워 디펜스', bg: ['#337383', '#0f262d'], fg: '#c4fff0', paths: '<path d="M3 10h18M3 15h18M7 5v14M17 5v14"/><path d="M4 7c2-2 4 0 6-1s3-2 5-1 3 1 5 0"/>' },
  { id: 'lantern-keeper', url: '/arcade/lantern-keeper.html', name: '뱀파이어 온라인', short: '뱀파이어 온라인', description: '10분 생존 로그라이트', bg: ['#5d3487', '#1c0f2e'], fg: '#ffd88a', paths: '<path d="M9 3h6M12 3v2M7 9a5 5 0 0 1 10 0v7a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3V9Zm0 0h10M12 12c1.4 1.3 1.4 3 0 4-1.4-1-1.4-2.7 0-4ZM9 21h6"/>' },
  { id: 'exam-sneak', url: '/arcade/exam-sneak.html', name: '들키면 재수', short: '들키면 재수', description: 'AI 수능 컨닝 게임', bg: ['#3a8048', '#13301a'], fg: '#eaffd6', paths: '<path d="M6 3h9l3 3v15H6z"/><path d="M9 9h6M9 12h6M9 15h3"/><circle cx="17" cy="17" r="3.2"/><path d="m19.3 19.3 2 2"/>' },
  { id: 'town-defense', url: '/arcade/town-defense.html', name: '우리동네 디펜스', short: '우리동네 디펜스', description: '골목 타워 디펜스', bg: ['#5f8f4e', '#1f3320'], fg: '#ffe9a8', paths: '<path d="M3 10 12 3l9 7"/><path d="M5 9v12h14V9"/><path d="M10 21v-6h4v6M8 12h2m4 0h2"/>' },
  { id: 'random-defense', url: '/arcade/random-defense.html', name: '랜덤타워디펜스', short: '랜덤타워디펜스', description: '랜덤 합성 타워 디펜스', bg: ['#3f8a76', '#11272a'], fg: '#ffe2a8', paths: '<path d="M4 21V7h4V3h8v4h4v14M3 21h18M8 11h1m6 0h1M10 21v-6h4v6"/>' },
  { id: 'shadow-sniper', url: '/arcade/shadow-sniper.html', name: '윌리를 찾아 보자', short: '윌리를 찾아 보자', description: '군중 속 숨은 그림 저격', bg: ['#a56a16', '#3a2406'], fg: '#fff0c4', paths: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>' },
  { id: 'tarot', url: '/fortune/tarot.html', name: '무료 타로점', short: '무료 타로점', description: '타로 카드 78장 무료 해석', bg: ['#5c3aa0', '#1d1240'], fg: '#f6e2ff', paths: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="m12 8 1.2 2.6 2.8.3-2.1 1.9.6 2.8L12 14.2l-2.5 1.4.6-2.8L8 10.9l2.8-.3L12 8Z"/>' }
];

const manifestPath = app => app.id === 'partygame' ? 'manifest.webmanifest' : `manifests/${app.id}.webmanifest`;
// Bump ICON_VERSION when icons are redrawn: browsers and home screens cache icons by URL.
const ICON_VERSION = '20261209';
const iconUrl = (app, kind) => `/assets/app/${app.id}-${kind}.png?v=${ICON_VERSION}`;
// Install-dialog screenshots: Chrome shows a larger app sheet when a manifest has them.
const SHOTS = [
  { kind: 'narrow', width: 390, height: 844, scale: 2 },
  { kind: 'wide', width: 1280, height: 800, scale: 1 }
];
const shotUrl = (app, shot) => `/assets/app/shots/${app.id}-${shot.kind}.jpg`;

function manifest(app) {
  const data = {
    id: app.url,
    name: app.name,
    short_name: app.short,
    description: app.description,
    lang: 'ko',
    dir: 'ltr',
    start_url: app.url,
    scope: '/',
    display: 'standalone',
    display_override: ['fullscreen', 'standalone'],
    background_color: '#0c1117',
    theme_color: '#101722',
    categories: ['games', 'entertainment'],
    launch_handler: { client_mode: ['focus-existing', 'auto'] }, // reopening the app returns to the running game instead of reloading it
    prefer_related_applications: false,
    icons: [
      { src: iconUrl(app, '192'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: iconUrl(app, '512'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: iconUrl(app, 'maskable'), sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ]
  };
  const shots = SHOTS.filter(shot => fs.existsSync(path.join(root, shotUrl(app, shot))));
  if (shots.length) data.screenshots = shots.map(shot => ({
    src: shotUrl(app, shot), sizes: `${shot.width * shot.scale}x${shot.height * shot.scale}`, type: 'image/jpeg',
    form_factor: shot.kind, label: `${app.name} 게임 화면`
  }));
  // Long-pressing the PartyGame icon lists the games.
  if (app.id === 'partygame') data.shortcuts = APPS.slice(1).map(game => ({
    name: game.name, short_name: game.short, description: game.description, url: game.url,
    icons: [{ src: iconUrl(game, '192'), sizes: '192x192', type: 'image/png' }]
  }));
  return JSON.stringify(data, null, 2).replace(/\n/g, '\r\n') + '\r\n';
}

const GAMEPAD = 'M7 6.5h10a5 5 0 0 1 4.9 4l1 5.4a2.7 2.7 0 0 1-4.7 2.3l-1.8-2.2H7.6l-1.8 2.2a2.7 2.7 0 0 1-4.7-2.3l1-5.4A5 5 0 0 1 7 6.5Z';

// kind: any = rounded tile with transparent corners, favicon = the same with a bigger glyph, full = square tile (maskable, Apple).
function iconHtml(app, size, kind) {
  const tile = kind !== 'full';
  const glyphScale = kind === 'favicon' ? 0.76 : kind === 'any' ? 0.56 : 0.48; // favicon reads at 16 px; maskable stays in the 80% safe zone
  const radius = tile ? size * 0.22 : 0;
  const inset = kind === 'any' ? size * 0.04 : 0;
  const g = size * glyphScale;
  // PartyGame itself: a gamepad, the sign for "games". The D-pad and buttons are cut in the tile's dark colour.
  const glyph = app.glyph === 'gamepad'
    ? `<svg viewBox="0 0 24 24" width="${g}" height="${g}"><path fill="${app.fg}" d="${GAMEPAD}"/>
        <path fill="${app.bg[1]}" d="M6.4 9.6h1.7v1.7h1.7V13H8.1v1.7H6.4V13H4.7v-1.7h1.7Z"/>
        <circle cx="16.1" cy="13.1" r="1.15" fill="${app.bg[1]}"/><circle cx="18.4" cy="10.8" r="1.15" fill="${app.bg[1]}"/></svg>`
    : `<svg viewBox="0 0 24 24" width="${g}" height="${g}" fill="none" stroke="${app.fg}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${app.paths}</svg>`;
  return `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;background:transparent">
    <div style="position:absolute;inset:${inset}px;border-radius:${radius}px;overflow:hidden;display:grid;place-items:center;
      background:radial-gradient(circle at 30% 22%,${app.bg[0]},${app.bg[1]} 78%);box-shadow:inset 0 0 0 ${size * 0.012}px #ffffff22">
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,#ffffff1f,#0000 55%)"></div>
      <div style="filter:drop-shadow(0 ${size * 0.02}px ${size * 0.03}px #0007);display:grid">${glyph}</div>
    </div></body></html>`;
}

// Opens each page from the working folder (ads and Firebase blocked) and saves a phone and a desktop screenshot.
async function takeScreenshots(browser) {
  const http = require('node:http');
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.mp3': 'audio/mpeg' };
  const server = http.createServer((req, res) => {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = path.join(root, pathname);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  fs.mkdirSync(path.join(root, 'assets/app/shots'), { recursive: true });
  try {
    for (const shot of SHOTS) {
      const context = await browser.newContext({ viewport: { width: shot.width, height: shot.height }, deviceScaleFactor: shot.scale, serviceWorkers: 'block' });
      await context.route(/googlesyndication|googletagmanager|doubleclick|firebaseio|googleapis|gstatic\.com\/firebasejs/, route => route.abort());
      await context.route('**/scripts/firebase-client.js', route => route.fulfill({ contentType: 'text/javascript', body: 'export const auth={currentUser:null};export const authReady=Promise.resolve();export function onAuthStateChanged(a,cb){cb(null);return()=>{}};export async function signOut(){}' }));
      const page = await context.newPage();
      for (const app of APPS) {
        await page.goto(`http://127.0.0.1:${server.address().port}${app.url}`, { waitUntil: 'load' });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: path.join(root, shotUrl(app, shot)), type: 'jpeg', quality: 72 });
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
}

(async () => {
  fs.mkdirSync(path.join(root, 'manifests'), { recursive: true });
  fs.mkdirSync(path.join(root, 'assets/app'), { recursive: true });
  const { chromium } = require('playwright');
  const launch = () => chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : undefined);
  if (process.argv.includes('--screenshots')) await takeScreenshots(await launch());
  for (const app of APPS) fs.writeFileSync(path.join(root, manifestPath(app)), manifest(app));
  if (process.argv.includes('--manifests-only')) return console.log(`Built ${APPS.length} manifests`);
  const browser = await launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const only = (process.argv.find(arg => arg.startsWith('--only=')) || '').slice(7);
  const drawn = only ? APPS.filter(app => app.id === only) : APPS;
  if (!drawn.length) throw new Error(`--only: no app ${only}`);
  for (const app of drawn) {
    for (const [file, size, kind] of [['192', 192, 'any'], ['512', 512, 'any'], ['maskable', 512, 'full'], ['180', 180, 'full']]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(iconHtml(app, size, kind));
      await page.screenshot({ path: path.join(root, `assets/app/${app.id}-${file}.png`), omitBackground: kind === 'any' });
    }
  }
  // favicon.ico: PNG images in an ICO wrapper (16, 32, 48 and 256 px), drawn like the 192 px icon.
  if (drawn.some(app => app.id === 'partygame')) {
    const images = [];
    for (const size of [16, 32, 48, 256]) {
      await page.setViewportSize({ width: size, height: size });
      await page.setContent(iconHtml(APPS[0], size, size > 48 ? 'any' : 'favicon'));
      images.push({ size, png: await page.screenshot({ omitBackground: true }) });
    }
    const header = Buffer.alloc(6 + 16 * images.length);
    header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
    let offset = header.length;
    images.forEach(({ size, png }, i) => {
      const at = 6 + 16 * i;
      header[at] = size % 256; header[at + 1] = size % 256;
      header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
      header.writeUInt32LE(png.length, at + 8); header.writeUInt32LE(offset, at + 12);
      offset += png.length;
    });
    fs.writeFileSync(path.join(root, 'favicon.ico'), Buffer.concat([header, ...images.map(image => image.png)]));
  }
  await browser.close();
  console.log(`Built ${APPS.length} manifests and ${drawn.length * 4} icons`);
})().catch(error => { console.error(error); process.exit(1); });

