// Rebuilds the RSS feeds: node scripts/build-rss.cjs
// rss.xml (Korean) lists every page plus the operator's own board posts; en/rss.xml lists the pages that have an
// English copy. The home and board pages link to them in <head> (build-en.cjs points the English pages at en/rss.xml).
// Title, description and image come from each page's own meta tags. pubDate is the date already in the feed, or the page's first commit
// date for a new item, so an edit does not make an old item look new (git history was reset on 2026-12-24). Members' board posts are left out: this file is static, so a post deleted later would stay in it.
// The board server must be reachable; otherwise the script stops and leaves the feeds as they are.
// Add new pages to PAGES (keep test-site-seo.cjs in step), run build-en.cjs first and build-sitemap.cjs last.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const origin = 'https://partygame.pe.kr';
const board = 'https://fortune.partygame.pe.kr/board';

const PAGES = [
  { file: 'board/index.html', url: '/board/', english: true },
  { file: 'fortune/tarot.html', url: '/fortune/tarot.html' },
  { file: 'rotate-tube/index.html', url: '/rotate-tube/' },
  { file: 'exaone/index.html', url: '/exaone/' }
];
// Board posts about a removed service stay on the board but not in the feed.
const REMOVED_POST = /^\[저는 괜찮습니다\]/;
const FEEDS = {
  ko: { file: 'rss.xml', home: '/', site: '파티게임', language: 'ko',
    description: '파티게임의 새 서비스와 게시판 소식' },
  en: { file: 'en/rss.xml', home: '/en/', site: 'PartyGame', language: 'en',
    description: 'News from the PartyGame services, right in your browser' }
};
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

const decode = text => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const escape = text => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const firstCommit = file => new Date(execFileSync('git', ['log', '--diff-filter=A', '--format=%cI', '--', file], { cwd: root, encoding: 'utf8' })
  .trim().split('\n').pop() || Date.now());

// Dates already published, by link.
const published = new Map(Object.values(FEEDS).filter(feed => fs.existsSync(path.join(root, feed.file))).flatMap(feed =>
  [...fs.readFileSync(path.join(root, feed.file), 'utf8').matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>[\s\S]*?<pubDate>([^<]+)<\/pubDate>/g)].map(m => [m[1], new Date(m[2])])));

function pageItem(page, lang) {
  const file = lang === 'en' ? `en/${page.file}` : page.file;
  const html = fs.readFileSync(path.join(root, file), 'utf8');
  const find = pattern => decode((html.match(pattern) || [])[1] || '');
  const title = find(/<title>([^<]+)<\/title>/).replace(new RegExp(`\\s*[·|]\\s*${FEEDS[lang].site}$`), '');
  const description = find(/<meta name="description" content="([^"]+)">/);
  if (!title || !description) throw new Error(`${file}: no title or description`);
  const image = find(/<meta property="og:image" content="([^"]+)">/);
  const link = origin + (lang === 'en' ? '/en' : '') + page.url;
  return { title, description, link, date: published.get(link) || firstCommit(page.file),
    image: image.startsWith(origin + '/') ? image : '' };
}

async function boardItems() {
  const get = async query => {
    const response = await fetch(`${board}/${query}`, { signal: AbortSignal.timeout(15000) });
    const data = await response.json();
    if (!data.ok) throw new Error(`board ${query}: ${data.error || response.status}`);
    return data;
  };
  const { posts, notices } = await get('list?page=1');
  const own = [...new Map([...notices, ...posts].filter(post => post.tag === '운영자' && !REMOVED_POST.test(post.title)).map(post => [post.id, post])).values()];
  return Promise.all(own.map(async ({ id }) => {
    const { post } = await get(`post?id=${id}`);
    const text = post.body.replace(/\s+/g, ' ').trim();
    return { title: post.title, description: text.length > 300 ? text.slice(0, 299) + '…' : text, link: `${origin}/board/?id=${id}`, date: new Date(post.at) };
  }));
}

function write(lang, items) {
  const feed = FEEDS[lang];
  items.sort((a, b) => b.date - a.date || (a.link < b.link ? -1 : 1));
  const xml = items.map(item => {
    const image = item.image && item.image.slice(origin.length).split('?')[0];
    return ['    <item>',
      `      <title>${escape(item.title)}</title>`,
      `      <link>${escape(item.link)}</link>`,
      `      <guid isPermaLink="true">${escape(item.link)}</guid>`,
      `      <pubDate>${item.date.toUTCString()}</pubDate>`,
      `      <description>${escape(item.description)}</description>`,
      ...(image ? [`      <enclosure url="${escape(item.image)}" length="${fs.statSync(path.join(root, image)).size}" type="${TYPES[path.extname(image)]}"/>`] : []),
      '    </item>'].join('\n');
  });
  fs.writeFileSync(path.join(root, feed.file), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escape(feed.site)}</title>
    <link>${origin}${feed.home}</link>
    <description>${escape(feed.description)}</description>
    <language>${feed.language}</language>
    <lastBuildDate>${items[0].date.toUTCString()}</lastBuildDate>
    <atom:link href="${origin}/${feed.file}" rel="self" type="application/rss+xml"/>
${xml.join('\n')}
  </channel>
</rss>
`);
  console.log(`${feed.file}: ${items.length} items`);
}

(async () => {
  const posts = await boardItems();
  write('ko', [...PAGES.map(page => pageItem(page, 'ko')), ...posts]);
  write('en', PAGES.filter(page => page.english).map(page => pageItem(page, 'en')));
})().catch(error => { console.error(`RSS not rebuilt: ${error.message}`); process.exitCode = 1; });
