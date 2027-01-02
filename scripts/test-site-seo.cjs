const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const origin = 'https://partygame.pe.kr';
// Our services on other subdomains: 심리테스트 모음, 좀비 스트라이크 (zombie, Korean only), 방탈출 (room), 놀이기구 시뮬레이터 (board), 조각퍼즐나라 (puzzle), 온라인 절 (meta, Korean only), 오늘하루 좋은생각 (ntf).
const sites = ['https://fortune.partygame.pe.kr/', 'https://zombie.partygame.pe.kr/', 'https://room.partygame.pe.kr/', 'https://board.partygame.pe.kr/', 'https://puzzle.partygame.pe.kr/', 'https://meta.partygame.pe.kr/', 'https://ntf.partygame.pe.kr/'];
const enSites = ['https://fortune.partygame.pe.kr/en/', 'https://zombie.partygame.pe.kr/en/', 'https://room.partygame.pe.kr/en/', 'https://board.partygame.pe.kr/en/', 'https://puzzle.partygame.pe.kr/en/', 'https://meta.partygame.pe.kr/', 'https://ntf.partygame.pe.kr/en'];
// The home page is the landing page of the services.
for (const file of ['index.html', 'en/index.html']) {
  const home = read(file);
  assert(home.includes(`rel="canonical" href="${origin}/${file.startsWith('en') ? 'en/' : ''}"`), file);
  assert.equal((home.match(/<h1\b/g) || []).length, 1, file);
  assert.match(home, /<meta name="description" content="[^"]{30,}"/, file);
  assert.deepEqual([...home.match(/<ul class="services">[\s\S]*?<\/ul>/)[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]), file.startsWith('en') ? enSites : sites, `${file}: the services`);
  for (const url of ['/fortune/tarot.html', '/board/']) assert(home.includes(`href="${url}"`) || home.includes(`href="/en${url}"`), `${file}: ${url}`);
}
// The games were removed on 2026-12-24: no file, link or feed entry may point at them.
for (const dir of ['arcade', 'en/arcade', 'assets/games', 'rules/games']) assert(!fs.existsSync(path.join(root, dir)), dir);
for (const file of ['sitemap.xml', 'rss.xml', 'en/rss.xml', 'manifest.webmanifest', 'scripts/site-layout.js', 'scripts/i18n.js']) assert(!/\/arcade\//.test(read(file)), `${file}: link to a removed game`);
// ROTATE TUBE and EXAONE Agent were deleted on 2026-12-28 (last in commit 487e523): no file or link may remain.
for (const dir of ['rotate-tube', 'exaone', '.well-known']) assert(!fs.existsSync(path.join(root, dir)), dir);
for (const file of ['index.html', 'en/index.html', 'terms.html', 'en/terms.html', 'sitemap.xml', 'rss.xml', 'en/rss.xml', 'scripts/site-layout.js']) assert(!/rotate[- ]tube|exaone/i.test(read(file)), `${file}: lists a removed tool`);
// The card game service (yagame) was taken down on 2026-12-29: nothing may link to it.
for (const file of ['index.html', 'en/index.html', 'terms.html', 'en/terms.html', 'fortune/tarot.html', 'sitemaps/sites.xml', 'rss.xml', 'en/rss.xml', 'scripts/site-layout.js']) assert(!/yagame/i.test(read(file)), `${file}: lists the removed card game service`);
// 첫차까지 (zombie) was closed on 2026-12-29: no page or sitemap may list it (the privacy policy still names it).
// Its address now serves 좀비 스트라이크, so only the old name and picture are checked.
for (const file of ['index.html', 'en/index.html', 'terms.html', 'en/terms.html', 'fortune/tarot.html', 'sitemaps/sites.xml', 'scripts/site-layout.js', 'sw.js']) assert(!/zombie\.webp|첫차까지|First Train Home/.test(read(file)), `${file}: lists the closed game`);
// sitemap.xml is an index of one sitemap per page in sitemaps/ (scripts/build-sitemap.cjs).
const sitemapIndex = read('sitemap.xml');
assert.match(sitemapIndex, /<sitemapindex /);
const sitemapFiles = [...sitemapIndex.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => { assert(m[1].startsWith(origin + '/sitemaps/'), m[1]); return m[1].slice(origin.length + 1); });
assert.deepEqual(fs.readdirSync(path.join(root, 'sitemaps')).map(name => 'sitemaps/' + name).sort(), [...sitemapFiles].sort(), 'no stray sitemap files');
const sitemaps = sitemapFiles.map(read).join('\n');
const urls = [...sitemaps.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const tarot = read('fortune/tarot.html');
assert(tarot.includes(`rel="canonical" href="${origin}/fortune/tarot.html"`));
assert.match(tarot, /<meta name="description" content="[^"]{30,}"/);
assert.equal((tarot.match(/<h1\b/g) || []).length, 1);
assert([...tarot.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const d = JSON.parse(m[1]); return d['@graph'] || [d]; }).some(d => { return d['@type'] === 'WebApplication' && d.url === origin + '/fortune/tarot.html' && !d.aggregateRating; }));
const english = ['/', '/board/'];
assert.deepEqual(urls.sort(), [origin + '/', origin + '/board/', origin + '/fortune/tarot.html', ...sites, ...english.map(url => origin + '/en' + url)].sort());
assert(!read('robots.txt').includes('blog'));
assert.match(read('404.html'), /noindex, follow/);
for (const dir of ['blog', 'ai-ranking', 'game-ranking', 'webtoon-ranking', 'downloads']) assert(!fs.existsSync(path.join(root, dir)), dir);
for (const file of ['2048.html', 'send-volume-calculator.html', 'ffmpeg-video-joiner.html', 'arcade/zombi-shot.html', 'arcade/vampire-survival.html', 'account.html', 'en/account.html']) assert(!fs.existsSync(path.join(root, file)), file);
for (const file of ['fortune/tarot.html', 'index.html', 'privacy.html', 'terms.html', 'contact.html', '404.html', 'board/index.html']) {
  const html = read(file);
  for (const match of html.matchAll(/(?:href|src)="(\/[^"#?]*)[^\"]*"/g)) {
    const url = match[1];
    const target = path.join(root, url.endsWith('/') ? url + 'index.html' : url);
    assert(fs.existsSync(target), `${file}: broken local link ${url}`);
  }
}
for (const [file, url] of [['fortune/tarot.html', '/fortune/tarot.html']]) {
  const html = read(file);
  assert.match(html, /<meta property="og:locale" content="ko_KR">/, file);
  const image = (html.match(/<meta property="og:image" content="([^"]+)">/) || [])[1];
  assert(image && image.startsWith(origin + '/') && image !== origin + '/site-share.png', `${file}: own share image`);
  assert(fs.existsSync(path.join(root, image.slice(origin.length))), `${file}: share image file`);
  assert.match(html, /<meta property="og:image:width" content="1200">/, file);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, file);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/partygame\.pe\.kr\/[^"]+">/, file);
  const more = html.match(/<section class="pg-more"[\s\S]*?<\/section>/);
  assert(more, `${file}: static links to the services`);
  const linked = [...more[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  assert(!linked.some(href => /ship\.partygame/.test(href)), `${file}: links to a removed game`);
  for (const site of sites) assert(linked.includes(site), `${file}: links to ${site}`);
  assert(!linked.includes(url), `${file}: links to itself`);
  const entities = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const d = JSON.parse(m[1]); return d['@graph'] || [d]; });
  const main = entities.find(d => d.url === origin + url && /VideoGame|WebApplication/.test(d['@type']));
  assert(main.image && main.publisher && main.offers, `${file}: schema image/publisher/offers`);
  assert(entities.some(d => d['@type'] === 'BreadcrumbList'), `${file}: breadcrumb`);
}
assert.equal((sitemaps.match(/<image:loc>/g) || []).length, 2 * 2 + 1); // home and board in both languages + tarot
// Indie game board (/board/): posts come from the server at run time; the page itself is indexable with its own schema.
{ const html = read('board/index.html');
  assert(html.includes(`rel="canonical" href="${origin}/board/"`));
  assert.match(html, /<meta name="description" content="[^"]{30,}"/);
  assert.equal((html.match(/<h1[ >]/g) || []).length, 1, 'board h1');
  assert(html.includes('/scripts/board.js'), 'board script');
  const entities = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const d = JSON.parse(m[1]); return d['@graph'] || [d]; });
  assert(entities.some(d => d['@type'] === 'CollectionPage' && d.url === origin + '/board/'), 'board schema');
  assert(read('scripts/site-layout.js').includes("url: '/board/'"), 'board in the site menu'); }
// English copies (scripts/build-en.cjs): same page at /en/<path>, linked both ways with hreflang, no Korean left outside scripts.
for (const [file, url] of [['index.html', '/'], ['board/index.html', '/board/'], ['contact.html', '/contact.html'], ['privacy.html', '/privacy.html'], ['terms.html', '/terms.html']]) {
  const ko = read(file), en = read('en/' + file);
  for (const html of [ko, en]) {
    assert(html.includes(`<link rel="alternate" hreflang="ko" href="${origin}${url}">`), file);
    assert(html.includes(`<link rel="alternate" hreflang="en" href="${origin}/en${url}">`), file);
    assert(html.includes(`<link rel="alternate" hreflang="x-default" href="${origin}${url}">`), file);
  }
  assert.match(en, /<html lang="en"/, file);
  assert.equal(en.includes('GTM-T2KDKBN8'), ko.includes('GTM-T2KDKBN8'), `en/${file}: same tag manager as the Korean page`);
  if (ko.includes('rel="canonical"')) assert(en.includes(`rel="canonical" href="${origin}/en${url}"`), `en/${file}: canonical`);
  if (ko.includes('property="og:locale" content')) assert.match(en, /<meta property="og:locale" content="en_US">/, `en/${file}`);
  for (const m of en.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
  const visible = en.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  assert(!/[가-힣]/.test(visible), `en/${file}: Korean left (run node scripts/build-en.cjs --check)`);
  for (const match of en.matchAll(/(?:href|src)="(\/[^"#?]*)[^"]*"/g)) {
    const target = path.join(root, match[1].endsWith('/') ? match[1] + 'index.html' : match[1]);
    assert(fs.existsSync(target), `en/${file}: broken local link ${match[1]}`);
  }
}
// RSS feeds (scripts/build-rss.cjs): the home and board pages link to them, no removed game.
for (const [file, prefix] of [['rss.xml', ''], ['en/rss.xml', '/en']]) {
  const feed = read(file);
  assert(feed.includes(`<atom:link href="${origin}/${file}" rel="self"`), file);
  const links = [...feed.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>[\s\S]*?<\/item>/g)].map(m => m[1]);
  assert.equal(new Set(links).size, links.length, `${file}: repeated item`);
  const dates = [...feed.matchAll(/<pubDate>([^<]+)<\/pubDate>/g)].map(m => Date.parse(m[1]));
  assert.equal(dates.length, links.length, `${file}: pubDate on every item`);
  assert.deepEqual(dates, [...dates].sort((a, b) => b - a), `${file}: newest first`);
  assert(!/ship\.partygame|EXODUS/.test(feed), file);
  if (prefix) assert(!/[가-힣]/.test(feed), `${file}: Korean left`);
  for (const page of ['index.html', 'board/index.html']) assert(read((prefix ? 'en/' : '') + page).includes(`type="application/rss+xml" title="${prefix ? 'PartyGame' : '파티게임'}`) && read((prefix ? 'en/' : '') + page).includes(`href="/${file}"`), `${page}: link to ${file}`);
}
const shell = read('scripts/site-layout.js');
assert(!/\/blog\/|\/ai-ranking\/|\/webtoon-ranking\//.test(shell));
console.log('PASS: landing page, services, removed games, share images, schema, sitemaps, feeds, English pages, local links and 404');
