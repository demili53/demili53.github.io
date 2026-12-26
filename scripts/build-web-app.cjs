// Builds the web app files: manifest.webmanifest, manifests/*.webmanifest and assets/app/*.png.
// Run after adding or renaming an app: NODE_PATH must provide Playwright (icons are drawn in Chromium).
//   --manifests-only  rewrite the manifests and leave icons and screenshots alone
//   --only=<id>       redraw only that app's icons (partygame also rewrites favicon.ico)
//   --screenshots     also take the install-dialog screenshots (assets/app/shots/*.jpg) from the live pages
// Keep APPS in step with the `apps` table and menu icons in scripts/site-layout.js.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

const APPS = [
  { id: 'partygame', url: '/', name: '파티게임', short: '파티게임', description: '심리테스트, 소통 게임, 방탈출, 보드게임, 카드게임, 글쓰기를 브라우저에서 바로', bg: '#ffad62', glyph: 'dots' },
  { id: 'tarot', url: '/fortune/tarot.html', name: '무료 타로점', short: '무료 타로점', description: '타로 카드 78장 무료 해석', bg: ['#5c3aa0', '#1d1240'], fg: '#f6e2ff', paths: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="m12 8 1.2 2.6 2.8.3-2.1 1.9.6 2.8L12 14.2l-2.5 1.4.6-2.8L8 10.9l2.8-.3L12 8Z"/>' }
];

const manifestPath = app => app.id === 'partygame' ? 'manifest.webmanifest' : `manifests/${app.id}.webmanifest`;
// Bump ICON_VERSION when icons are redrawn: browsers and home screens cache icons by URL.
const ICON_VERSION = '20261227';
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
    categories: ['entertainment', 'lifestyle'],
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
    form_factor: shot.kind, label: `${app.name} 화면`
  }));
  // Long-pressing the PartyGame icon lists the other apps.
  if (app.id === 'partygame') data.shortcuts = APPS.slice(1).map(game => ({
    name: game.name, short_name: game.short, description: game.description, url: game.url,
    icons: [{ src: iconUrl(game, '192'), sizes: '192x192', type: 'image/png' }]
  }));
  return JSON.stringify(data, null, 2).replace(/\n/g, '\r\n') + '\r\n';
}

// The site logo: six dots, the last one lit, on a 120 x 120 tile. The header in scripts/site-layout.js draws the same dots.
const DOTS = '<path fill="#151a26" d="M30.7 29.5a12.8 12.8 0 1 0 25.6 0a12.8 12.8 0 1 0-25.6 0ZM63.7 29.5a12.8 12.8 0 1 0 25.6 0a12.8 12.8 0 1 0-25.6 0ZM30.7 60a12.8 12.8 0 1 0 25.6 0a12.8 12.8 0 1 0-25.6 0ZM63.7 60a12.8 12.8 0 1 0 25.6 0a12.8 12.8 0 1 0-25.6 0ZM30.7 90.5a12.8 12.8 0 1 0 25.6 0a12.8 12.8 0 1 0-25.6 0Z"/><circle cx="76.5" cy="90.5" r="12.8" fill="#ee8533"/>';

// kind: any = rounded tile with transparent corners, favicon = the same with a bigger glyph, full = square tile (maskable, Apple).
function iconHtml(app, size, kind) {
  // The site logo is flat and fills the tile; its dots already sit inside the maskable safe zone. The favicon crops in so the dots read at 16 px.
  if (app.glyph === 'dots') return `<!doctype html><html><body style="margin:0;background:transparent">
    <svg viewBox="${kind === 'favicon' ? '10 10 100 100' : '0 0 120 120'}" width="${size}" height="${size}" style="display:block;background:${app.bg};border-radius:${kind === 'full' ? 0 : size * 0.22}px">${DOTS}</svg></body></html>`;
  const tile = kind !== 'full';
  const glyphScale = kind === 'favicon' ? 0.76 : kind === 'any' ? 0.56 : 0.48; // favicon reads at 16 px; maskable stays in the 80% safe zone
  const radius = tile ? size * 0.22 : 0;
  const inset = kind === 'any' ? size * 0.04 : 0;
  const g = size * glyphScale;
  const glyph = `<svg viewBox="0 0 24 24" width="${g}" height="${g}" fill="none" stroke="${app.fg}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${app.paths}</svg>`;
  return `<!doctype html><html><body style="margin:0;width:${size}px;height:${size}px;background:transparent">
    <div style="position:absolute;inset:${inset}px;border-radius:${radius}px;overflow:hidden;display:grid;place-items:center;
      background:radial-gradient(circle at 30% 22%,${app.bg[0]},${app.bg[1]} 78%);box-shadow:inset 0 0 0 ${size * 0.012}px #ffffff22">
      <div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 50%,#ffffff1f,#0000 55%)"></div>
      <div style="filter:drop-shadow(0 ${size * 0.02}px ${size * 0.03}px #0007);display:grid">${glyph}</div>
    </div></body></html>`;
}

// Opens each page from the working folder (ads and the ranking server blocked) and saves a phone and a desktop screenshot.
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
      await context.route(/googlesyndication|googletagmanager|doubleclick|googleapis|ship\.partygame\.pe\.kr/, route => route.abort());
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

