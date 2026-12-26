// Web app check: share button, home-screen button, manifests/icons and offline play through sw.js.
// NODE_PATH must provide Playwright; PLAYWRIGHT_EXECUTABLE_PATH may select a browser.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.ico': 'image/x-icon' };
const pages = { partygame: '/', tarot: '/fortune/tarot.html' };

// Static checks: every app has a manifest whose icons exist and are the stated size.
const pngSize = file => { const b = fs.readFileSync(file); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
for (const [id, url] of Object.entries(pages)) {
  const file = id === 'partygame' ? 'manifest.webmanifest' : `manifests/${id}.webmanifest`;
  const manifest = JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
  assert.equal(manifest.start_url, url, file);
  assert.equal(manifest.id, url, file);
  assert.equal(manifest.scope, '/', file);
  assert.equal(manifest.display, 'standalone', file);
  assert(manifest.icons.some(icon => icon.purpose === 'maskable'), `${file}: maskable icon`);
  for (const icon of manifest.icons) assert.equal(pngSize(path.join(root, icon.src.split('?')[0])), icon.sizes, icon.src);
  assert.equal(pngSize(path.join(root, `assets/app/${id}-180.png`)), '180x180', `${id} apple icon`);
  assert.deepEqual(manifest.launch_handler?.client_mode, ['focus-existing', 'auto'], `${file}: reopening keeps the running game`);
  for (const kind of ['narrow', 'wide']) {
    const shot = manifest.screenshots?.find(item => item.form_factor === kind);
    assert(shot, `${file}: ${kind} screenshot`);
    const b = fs.readFileSync(path.join(root, shot.src));
    let i = 2; while (b[i + 1] !== 0xc0 && b[i + 1] !== 0xc2) i += 2 + b.readUInt16BE(i + 2); // JPEG SOF marker
    assert.equal(`${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`, shot.sizes, shot.src);
  }
  const layout = fs.readFileSync(path.join(root, 'scripts/site-layout.js'), 'utf8');
  if (id !== 'partygame') assert(layout.includes(`'${url}': ['${id}', '${manifest.name}']`), `${id}: site-layout.js apps table matches manifest name`);
}

(async () => {
  const server = http.createServer((req, res) => {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const file = path.join(root, pathname);
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    res.end(fs.readFileSync(file));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch(process.env.PLAYWRIGHT_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH } : undefined);
  const errors = [];
  const open = async (options, url = '/fortune/tarot.html') => {
    const context = await browser.newContext({ ...options, permissions: ['clipboard-read', 'clipboard-write'] });
    await context.route(/googlesyndication|googletagmanager|gstatic\.com|googleapis|ship\.partygame\.pe\.kr/, route => route.abort());
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(`${error.message} @ ${page.url()}`));
    await page.goto(origin + url);
    await page.waitForFunction(() => document.querySelector('site-header')?.shadowRoot?.querySelector('#shareButton'));
    return { context, page };
  };
  const header = '#appSheet';
  try {
    // PC: share opens the copy-link sheet, install stays hidden until Chrome offers it.
    let { context, page } = await open({ viewport: { width: 1280, height: 800 } });
    assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'), '/manifests/tarot.webmanifest');
    assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'), '/assets/app/tarot-180.png?v=20261227');
    assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'), '무료 타로점');
    assert.equal(await page.locator('site-header #installButton').isVisible(), false);
    await page.locator('site-header #shareButton').click();
    await page.locator(`site-header ${header}`).waitFor();
    assert.equal(await page.locator('site-header #shareUrl').inputValue(), 'https://partygame.pe.kr/fortune/tarot.html');
    await page.locator('site-header [data-copy]').click();
    await page.locator('site-header .sheet-status', { hasText: '복사했어요' }).waitFor();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'https://partygame.pe.kr/fortune/tarot.html');
    // Keys inside the sheet must not reach game shortcuts.
    await page.evaluate(() => { window.gameKeys = 0; document.addEventListener('keydown', () => window.gameKeys++); });
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => window.gameKeys), 0);
    await page.keyboard.press('Escape');
    await page.locator(`site-header ${header}`).waitFor({ state: 'hidden' });
    // Chrome's install offer shows the button and the button calls prompt().
    await page.evaluate(() => {
      const event = new Event('beforeinstallprompt', { cancelable: true });
      event.prompt = () => { window.prompted = true; return Promise.resolve(); };
      event.userChoice = Promise.resolve({ outcome: 'accepted' });
      dispatchEvent(event);
    });
    await page.locator('site-header #installButton').click();
    assert.equal(await page.evaluate(() => window.prompted), true);
    await page.screenshot({ path: path.join(root, 'test-results/web-app-pc.png') });
    // Offline: one visit is enough. The page loaded before sw.js ran, so it hands sw.js its own files to save.
    await page.waitForFunction(async () => {
      const cache = await caches.open('partygame-runtime');
      return !!(await cache.match(location.href)) && !!(await cache.match(new URL('/scripts/site-layout.js', location.href).href));
    }, null, { polling: 250 });
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => document.querySelector('site-header')?.shadowRoot?.querySelector('#shareButton'));
    assert.equal(await page.locator('main#mainContent').count(), 1, 'game page loads offline');
    await page.goto(origin + '/contact.html'); // not visited and not precached 
    await page.getByText('인터넷에 연결되어 있지 않아요').waitFor();
    assert(await page.getByRole('link', { name: '무료 타로점' }).count(), 'offline page lists saved pages');
    await context.close();

    // A visitor who played before the games were removed: sw.js deletes the saved copies when it starts.
    context = await browser.newContext();
    page = await context.newPage();
    await page.goto(origin + '/assets/tarot/cards.json');
    await page.evaluate(async () => { const cache = await caches.open('partygame-runtime'); for (const url of ['/arcade/rift-blade.html', '/en/arcade/rift-blade.html', '/assets/games/old.png', '/board/']) await cache.put(url, new Response('old')); });
    await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
    await page.waitForFunction(async () => (await (await caches.open('partygame-runtime')).keys()).length === 1, null, { polling: 250 });
    assert.deepEqual(await page.evaluate(async () => (await (await caches.open('partygame-runtime')).keys()).map(request => new URL(request.url).pathname)), ['/board/']);
    await context.close();

    // iPhone Safari: home-screen guide with the Share → 홈 화면에 추가 steps; share uses the system sheet.
    ({ context, page } = await open(devices['iPhone 13']));
    await page.evaluate(() => { navigator.share = data => { window.shared = data; return Promise.resolve(); }; });
    await page.locator('site-header #shareButton').click();
    assert.equal((await page.evaluate(() => window.shared)).url, 'https://partygame.pe.kr/fortune/tarot.html');
    await page.locator('site-header #installButton').click();
    await page.locator('site-header ol.steps', { hasText: '홈 화면에 추가' }).waitFor();
    await page.screenshot({ path: path.join(root, 'test-results/web-app-iphone-guide.png') });
    await context.close();

    // KakaoTalk in-app browser: offer to open the page in the phone's own browser.
    ({ context, page } = await open({ ...devices['Galaxy S9+'], userAgent: devices['Galaxy S9+'].userAgent + ' KAKAOTALK 10.8.0' }, '/contact.html'));
    assert.equal(await page.locator('link[rel="manifest"]').getAttribute('href'), '/manifest.webmanifest');
    await page.locator('site-header #installButton').click();
    assert.match(await page.locator('site-header #sheetBody a.primary').getAttribute('href'), /^kakaotalk:\/\/web\/openExternal\?url=/);
    await page.locator('site-header .sheet-close').click();
    await page.locator('site-header #shareButton').click(); // in-app: copy-link sheet, not the system sheet
    await page.locator('site-header [data-copy]').waitFor();
    await page.screenshot({ path: path.join(root, 'test-results/web-app-kakao-share.png') });
    await context.close();

    // Narrow phones: buttons fit without horizontal scroll or overlap.
    for (const width of [320, 360, 390]) {
      ({ context, page } = await open({ viewport: { width, height: 700 }, isMobile: true, hasTouch: true, userAgent: devices['Galaxy S9+'].userAgent }));
      const boxes = await page.evaluate(() => {
        const root = document.querySelector('site-header').shadowRoot;
        return ['.brand', '#shareButton', '#installButton'].map(selector => root.querySelector(selector).getBoundingClientRect().toJSON());
      });
      for (let i = 1; i < boxes.length; i++) assert(boxes[i].left >= boxes[i - 1].right, `${width}px: header items overlap`);
      assert(boxes.at(-1).right <= width, `${width}px: header fits`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      await context.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS: share sheet, home-screen guides and prompt, manifests with icons, offline page, removed games cleared from the cache');
  } finally {
    await browser.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
