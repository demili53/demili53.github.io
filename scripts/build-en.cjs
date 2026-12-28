// Builds the English pages: node scripts/build-en.cjs  (add --check to only report, without writing)
//
// Each Korean page in PAGES gets an English copy at /en/<same path>. Run this after changing a Korean page
// or a word list, and commit the /en/ files with it.
// - i18n/pages/<name>.txt (shared.txt for every page) holds the page's own text: a Korean line, then the English on the next line,
//   blocks separated by a blank line (write \n for a line break inside the text). The Korean must be copied
//   exactly from the page (tags included); the longest pieces are replaced first.
// - Text that scripts make at run time is translated in the browser from scripts/i18n/en/<name>.js
//   (common.js on every page), see scripts/i18n.js.
// - The Korean page also gets i18n.js and the ko/en/x-default alternate links, so search engines link the pair.
// When it finishes it lists any Korean left in an English page (outside scripts): add those lines to the .txt.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const origin = 'https://partygame.pe.kr';
const check = process.argv.includes('--check');

// Keep the URL list in step with PAGES in scripts/i18n.js.
const PAGES = [
  { file: 'index.html', url: '/', name: 'home' },
  { file: 'board/index.html', url: '/board/', name: 'board' },
  ...['contact', 'privacy', 'terms'].map(id => ({ file: `${id}.html`, url: `/${id}.html`, name: id }))
];
const URLS = new Set(PAGES.map(page => page.url));
// Services with an English version: English pages link there (menu: `en` in scripts/site-layout.js), and use
// assets/services/<name>-en.webp when it exists. 심리테스트 모음 was linked on request before its /en/ opened (2026-12-27).
const EN_SITES = {
  'https://fortune.partygame.pe.kr/': 'https://fortune.partygame.pe.kr/en/',
  'https://board.partygame.pe.kr/': 'https://board.partygame.pe.kr/en/',
  'https://zombie.partygame.pe.kr/': 'https://zombie.partygame.pe.kr/en/',
  'https://room.partygame.pe.kr/': 'https://room.partygame.pe.kr/en/',
  'https://puzzle.partygame.pe.kr/': 'https://puzzle.partygame.pe.kr/en/',
  'https://ntf.partygame.pe.kr/': 'https://ntf.partygame.pe.kr/en',
  'https://yagame.partygame.pe.kr/': 'https://yagame.partygame.pe.kr/?lang=en'
};
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const hash = file => crypto.createHash('sha1').update(read(file).replace(/\r\n/g, '\n')).digest('hex').slice(0, 8);
const enUrl = url => (URLS.has(url) || url === '/rss.xml' ? '/en' + url : url); // rss.xml: scripts/build-rss.cjs

function pairs(name) {
  const file = path.join(root, 'i18n/pages', `${name}.txt`);
  if (!fs.existsSync(file)) return [];
  const list = [];
  for (const block of fs.readFileSync(file, 'utf8').replace(/\r/g, '').split(/\n\s*\n/)) {
    const lines = block.split('\n').filter(line => line.trim() && !line.startsWith('#'));
    if (!lines.length) continue;
    if (lines.length !== 2) throw new Error(`i18n/pages/${name}.txt: a block needs a Korean line and an English line:\n${block}`);
    list.push(lines.map(line => line.replace(/\\n/g, '\n')));
  }
  return list;
}

// The browser word lists (exact entries only) also serve the page text, so a game name is written once.
function runtimeWords(name) {
  const file = path.join(root, `scripts/i18n/en/${name}.js`);
  if (!fs.existsSync(file)) return [];
  const list = [];
  new Function('PartyI18n', fs.readFileSync(file, 'utf8'))({ add: words => list.push(...Object.entries(words).filter(([ko]) => !/\{\d\}/.test(ko))) });
  return list;
}

const BLOCK = /<script src="\/scripts\/i18n\.js[^"]*"><\/script>(?:<script src="\/scripts\/i18n\/[^"]*"><\/script>)*(?:<link rel="alternate" hreflang="[^"]*" href="[^"]*">)*(?:<meta property="og:locale:alternate" content="[^"]*">)?\n?/;
function block(page, lang) {
  const ko = origin + page.url, en = origin + '/en' + page.url;
  const words = lang === 'en'
    ? ['common', page.name].filter(name => fs.existsSync(path.join(root, `scripts/i18n/en/${name}.js`)))
      .map(name => `<script src="/scripts/i18n/en/${name}.js?v=${hash(`scripts/i18n/en/${name}.js`)}"></script>`).join('')
    : '';
  return `<script src="/scripts/i18n.js?v=${hash('scripts/i18n.js')}"></script>${words}`
    + `<link rel="alternate" hreflang="ko" href="${ko}"><link rel="alternate" hreflang="en" href="${en}"><link rel="alternate" hreflang="x-default" href="${ko}">`
    + `<meta property="og:locale:alternate" content="${lang === 'en' ? 'ko_KR' : 'en_US'}">\n`;
}
function withBlock(html, page, lang) {
  html = html.replace(BLOCK, '');
  const at = html.search(/<meta charset="UTF-8">\s*/i);
  if (at < 0) throw new Error(`${page.file}: no <meta charset="UTF-8">`);
  const end = html.indexOf('>', at) + 1;
  return html.slice(0, end) + block(page, lang) + html.slice(end);
}

// Text between tags and inside attribute values is looked up whole (spaces around it stay); scripts are left alone
// (their text is translated in the browser), except JSON-LD.
const SCRIPT = /(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/;
const LD = /^<script type="application\/ld\+json">/;
function english(html, page) {
  const words = new Map([...runtimeWords('common'), ...pairs('shared'), ...runtimeWords(page.name), ...pairs(page.name)]);
  const swap = (text, escape) => text.replace(/[^<>"]*[가-힣][^<>"]*/g, piece => {
    const [, lead, core, tail] = piece.match(/^(\s*)([\s\S]*?)(\s*)$/);
    return words.has(core) ? lead + escape(words.get(core)) + tail : piece;
  });
  const htmlText = text => text.replace(/&(?![a-z]+;|#\d+;)/gi, '&amp;').replace(/"/g, '&quot;');
  const jsonText = text => JSON.stringify(text).slice(1, -1);
  html = html.split(SCRIPT).map((part, index) => (index % 2 === 0 ? swap(part, htmlText) : LD.test(part) ? swap(part, jsonText) : part)).join('');
  html = html.replace(/<html lang="ko"/, '<html lang="en"')
    .replace(/<meta property="og:locale" content="ko_KR">/, '<meta property="og:locale" content="en_US">')
    .replace(/"inLanguage":"ko"/g, '"inLanguage":"en"')
    // Links to pages with an English copy go to that copy; canonical, og:url and JSON-LD follow.
    .replace(/(href=")(\/[^"#?]*)/g, (all, start, url) => start + enUrl(url))
    .replace(new RegExp(`${origin.replace(/\./g, '\\.')}(/[^"#?\\s]*)`, 'g'), (all, url) => origin + enUrl(url));
  for (const [ko, en] of Object.entries(EN_SITES)) html = html.split(`"${ko}"`).join(`"${en}"`);
  html = html.replace(/(\/assets\/services\/[a-z]+)(\.webp)/g, (all, start, end) => (fs.existsSync(path.join(root, `${start}-en${end}`)) ? `${start}-en${end}` : all));
  return withBlock(html, page, 'en');
}

const leftovers = [];
for (const page of PAGES) {
  const source = read(page.file);
  // A Windows checkout (core.autocrlf) gives CRLF; work in LF so the block and multi-line page texts still match.
  const ko = withBlock(source.replace(/\r\n/g, '\n'), page, 'ko');
  const en = english(ko, page);
  const out = path.join(root, 'en', page.file);
  if (!check) {
    if (ko !== source) fs.writeFileSync(path.join(root, page.file), ko);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, en);
  }
  const visible = en.split(SCRIPT).filter((part, index) => index % 2 === 0 || LD.test(part)).join('');
  const pieces = [...new Set(visible.match(/[^<>"]*[\uAC00-\uD7A3][^<>"]*/g) || [])].map(piece => piece.trim());
  if (pieces.length) leftovers.push(`${page.file}: ${pieces.length} pieces\n` + pieces.map(piece => '  ' + piece).join('\n'));
}
console.log(`${check ? 'checked' : 'built'} ${PAGES.length} English pages`);
if (leftovers.length) {
  console.log('\nKorean left in English pages (add these to i18n/pages/*.txt):\n' + leftovers.join('\n'));
  if (check) process.exitCode = 1;
}
