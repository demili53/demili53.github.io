const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const origin = 'https://partygame.pe.kr';
// Our sites on other subdomains: 사각지대 and 심리테스트 모음.
const sites = ['https://zombie.partygame.pe.kr/', 'https://fortune.partygame.pe.kr/'];
const games = [['arcade/rift-blade.html', '/arcade/rift-blade.html'], ['arcade/random-defense.html', '/arcade/random-defense.html'], ['arcade/space-shooter.html', '/arcade/space-shooter.html'], ['arcade/shadow-sniper.html', '/arcade/shadow-sniper.html'], ['arcade/missile-rush.html', '/arcade/missile-rush.html'], ['arcade/lantern-keeper.html', '/arcade/lantern-keeper.html'], ['arcade/fog-front.html', '/arcade/fog-front.html'], ['arcade/exam-sneak.html', '/arcade/exam-sneak.html'], ['arcade/navy-defense.html', '/arcade/navy-defense.html'], ['arcade/town-defense.html', '/arcade/town-defense.html']];
for (const [file, url] of games) {
  const html = read(file);
  assert(html.includes(`rel="canonical" href="${origin}${url}"`), file);
  assert.match(html, /<html lang="ko">/);
  assert.match(html, /<meta name="description" content="[^"]{30,}"/);
  assert.equal((html.match(/<h1\b/g) || []).length, 1, file);
  assert(!html.includes('noindex'), file);
  const data = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
  const entities = data.flatMap(d => d['@graph'] || [d]);
  assert(entities.some(d => d['@type'] === 'VideoGame' && d.url === origin + url), file);
  assert(!entities.some(d => d.aggregateRating || d.review), 'Do not invent ratings');
}
assert.match(read('arcade/random-defense.html'), /<script id="gameLogic">/);
assert.match(read('arcade/random-defense.html'), /id="gameGuide"/);
assert.match(read('arcade/random-defense.html'), /<details>/);
// The home page is the game list with the open-room list (no redirect).
{ const home = read('index.html');
  assert(!home.includes('http-equiv="refresh"'), 'home does not redirect');
  assert(home.includes(`rel="canonical" href="${origin}/"`));
  assert.equal((home.match(/<h1\b/g) || []).length, 1);
  assert.match(home, /<meta name="description" content="[^"]{30,}"/);
  assert.match(home, /CoopNet\.roomList\(/, 'home shows open rooms');
  for (const [, url] of games) assert(home.includes(`href="${url}"`), `home lists ${url}`);
  assert(home.includes('href="/fortune/tarot.html"'));
  for (const site of sites) assert(home.includes(`href="${site}"`), `home lists ${site}`);
  assert.match(home, /href="https:\/\/yagame\.partygame\.pe\.kr\/"(?:(?!<\/a>).)*19\+/, 'home lists 섹시 고스톱 포커 with a 19+ label'); }
for (const file of ['arcade/index.html', 'arcade/dawn-bastion.html']) {
  assert.match(read(file), /http-equiv="refresh" content="0;url=\/arcade\/random-defense.html"/);
  assert(read(file).includes(`rel="canonical" href="${origin}/arcade/random-defense.html"`));
}
// sitemap.xml is an index of one sitemap per game in sitemaps/ (scripts/build-sitemap.cjs).
const sitemapIndex = read('sitemap.xml');
assert.match(sitemapIndex, /<sitemapindex /);
const sitemapFiles = [...sitemapIndex.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => { assert(m[1].startsWith(origin + '/sitemaps/'), m[1]); return m[1].slice(origin.length + 1); });
assert.deepEqual(fs.readdirSync(path.join(root, 'sitemaps')).map(name => 'sitemaps/' + name).sort(), [...sitemapFiles].sort(), 'no stray sitemap files');
const sitemaps = sitemapFiles.map(read).join('\n');
for (const [, url] of games) assert(read('sitemaps/' + url.match(/([^/]+)\.html$/)[1] + '.xml').includes(`<loc>${origin}/en${url}</loc>`), `own sitemap for ${url}`);
const urls = [...sitemaps.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const tarot = read('fortune/tarot.html');
assert(tarot.includes(`rel="canonical" href="${origin}/fortune/tarot.html"`));
assert.match(tarot, /<meta name="description" content="[^"]{30,}"/);
assert.equal((tarot.match(/<h1\b/g) || []).length, 1);
assert([...tarot.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const d = JSON.parse(m[1]); return d['@graph'] || [d]; }).some(d => { return d['@type'] === 'WebApplication' && d.url === origin + '/fortune/tarot.html' && !d.aggregateRating; }));
const english = [...games.map(([, url]) => url), '/', '/board/'];
assert.deepEqual(urls.sort(), [...games.map(([, url]) => origin + url), origin + '/', origin + '/board/', origin + '/exaone/', origin + '/rotate-tube/', origin + '/fortune/tarot.html', ...sites, 'https://yagame.partygame.pe.kr/', ...english.map(url => origin + '/en' + url)].sort());
assert(!read('robots.txt').includes('blog'));
assert.match(read('404.html'), /noindex, follow/);
for (const dir of ['blog', 'ai-ranking', 'game-ranking', 'webtoon-ranking', 'downloads']) assert(!fs.existsSync(path.join(root, dir)), dir);
for (const file of ['2048.html', 'send-volume-calculator.html', 'ffmpeg-video-joiner.html', 'arcade/zombi-shot.html', 'arcade/vampire-survival.html', 'account.html', 'en/account.html']) assert(!fs.existsSync(path.join(root, file)), file);
for (const file of ['fortune/tarot.html', 'arcade/navy-defense.html', 'arcade/town-defense.html', 'arcade/exam-sneak.html', 'arcade/fog-front.html', 'arcade/missile-rush.html', 'arcade/lantern-keeper.html', 'arcade/rift-blade.html', 'arcade/random-defense.html', 'index.html', 'arcade/space-shooter.html', 'arcade/shadow-sniper.html', 'privacy.html', 'terms.html', 'contact.html', '404.html', 'board/index.html']) {
  const html = read(file);
  for (const match of html.matchAll(/(?:href|src)="(\/[^"#?]*)[^\"]*"/g)) {
    const url = match[1];
    const target = path.join(root, url.endsWith('/') ? url + 'index.html' : url);
    assert(fs.existsSync(target), `${file}: broken local link ${url}`);
  }
}
for (const [file, url] of [...games, ['fortune/tarot.html', '/fortune/tarot.html']]) {
  const html = read(file);
  assert.match(html, /<meta property="og:locale" content="ko_KR">/, file);
  const image = (html.match(/<meta property="og:image" content="([^"]+)">/) || [])[1];
  assert(image && image.startsWith(origin + '/') && image !== origin + '/site-share.png', `${file}: own share image`);
  assert(fs.existsSync(path.join(root, image.slice(origin.length))), `${file}: share image file`);
  assert.match(html, /<meta property="og:image:width" content="1200">/, file);
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, file);
  assert.match(html, /<meta name="twitter:image" content="https:\/\/partygame\.pe\.kr\/[^"]+">/, file);
  const more = html.match(/<section class="pg-more"[\s\S]*?<\/section>/);
  assert(more, `${file}: static links to other games`);
  const linked = [...more[0].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  assert.equal(linked.filter(href => href.startsWith('/')).length, games.length, file);
  assert.match(more[0], /href="https:\/\/yagame\.partygame\.pe\.kr\/"(?:(?!<\/a>).)*19\+/, `${file}: 섹시 고스톱 포커 with a 19+ label`);
  assert(!linked.some(href => /ship\.partygame/.test(href)), `${file}: links to a removed game`);
  for (const site of sites) assert(linked.includes(site), `${file}: links to ${site}`);
  assert(!linked.includes(url), `${file}: links to itself`);
  const entities = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const d = JSON.parse(m[1]); return d['@graph'] || [d]; });
  const main = entities.find(d => d.url === origin + url && /VideoGame|WebApplication/.test(d['@type']));
  assert(main.image && main.publisher && main.offers, `${file}: schema image/publisher/offers`);
  assert(entities.some(d => d['@type'] === 'BreadcrumbList'), `${file}: breadcrumb`);
}
assert.equal((sitemaps.match(/<image:loc>/g) || []).length, (games.length + 2) * 2 + 2); // games, home and board in both languages + tarot + rotate-tube
// ROTATE TUBE (/rotate-tube/): YouTube player page, plays a pasted link; own share image and schema.
{ const html = read('rotate-tube/index.html');
  assert(html.includes(`rel="canonical" href="${origin}/rotate-tube/"`));
  assert.match(html, /<meta name="description" content="[^"]{30,}"/);
  assert.equal((html.match(/<h1\b/g) || []).length, 1, 'rotate-tube h1');
  assert.match(html, /<meta property="og:image" content="https:\/\/partygame\.pe\.kr\/rotate-tube\/share\.png">/);
  assert(fs.existsSync(path.join(root, 'rotate-tube/share.png')), 'rotate-tube share image');
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  const entities = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => { const d = JSON.parse(m[1]); return d['@graph'] || [d]; });
  assert(entities.some(d => d['@type'] === 'WebApplication' && d.url === origin + '/rotate-tube/' && d.offers && !d.aggregateRating), 'rotate-tube schema');
  assert(entities.some(d => d['@type'] === 'BreadcrumbList'), 'rotate-tube breadcrumb'); }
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
for (const [file, url] of [...games, ['index.html', '/'], ['board/index.html', '/board/'], ['contact.html', '/contact.html'], ['privacy.html', '/privacy.html'], ['terms.html', '/terms.html']]) {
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
// RSS feeds (scripts/build-rss.cjs): every game is in both, the home and board pages link to them, no removed game or adult site.
for (const [file, prefix] of [['rss.xml', ''], ['en/rss.xml', '/en']]) {
  const feed = read(file);
  assert(feed.includes(`<atom:link href="${origin}/${file}" rel="self"`), file);
  const links = [...feed.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>[\s\S]*?<\/item>/g)].map(m => m[1]);
  assert.equal(new Set(links).size, links.length, `${file}: repeated item`);
  for (const [, url] of games) assert(links.includes(origin + prefix + url), `${file}: ${url}`);
  const dates = [...feed.matchAll(/<pubDate>([^<]+)<\/pubDate>/g)].map(m => Date.parse(m[1]));
  assert.equal(dates.length, links.length, `${file}: pubDate on every item`);
  assert.deepEqual(dates, [...dates].sort((a, b) => b - a), `${file}: newest first`);
  assert(!/ship\.partygame|yagame\.partygame|EXODUS/.test(feed), file);
  if (prefix) assert(!/[가-힣]/.test(feed), `${file}: Korean left`);
  for (const page of ['index.html', 'board/index.html']) assert(read((prefix ? 'en/' : '') + page).includes(`type="application/rss+xml" title="${prefix ? 'Free' : '무료'}`) && read((prefix ? 'en/' : '') + page).includes(`href="/${file}"`), `${page}: link to ${file}`);
}
const shell = read('scripts/site-layout.js');
assert(!/\/blog\/|\/ai-ranking\/|\/webtoon-ranking\//.test(shell));
console.log('PASS: share images, og/twitter, schema, cross links, image sitemap, game-list homepage, games and tarot sitemap, metadata/schema, legacy redirects, removed content, local links and 404');
