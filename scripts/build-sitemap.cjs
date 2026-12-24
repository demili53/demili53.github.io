// Rebuilds the sitemaps: node scripts/build-sitemap.cjs
// sitemap.xml is a sitemap index (robots.txt points to it). Each game has its own file in sitemaps/ with its Korean
// and English page, so Search Console shows index status per game; sitemaps/main.xml holds the home page
// and sitemaps/sites.xml our sites on other subdomains (apart, so a "URL not allowed" error there does not mark the home page's file).
// lastmod is the page's last commit date, or today when the page has uncommitted changes.
// The image of each page is its own og:image. Add new games to PAGES (keep test-site-seo.cjs in step).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const origin = 'https://partygame.pe.kr';

// group = the file name in sitemaps/ (without .xml).
const PAGES = [
  { group: 'main', file: 'index.html', url: '/', changefreq: 'daily', priority: '1.0' }, // game list and open rooms
  { group: 'space-shooter', file: 'arcade/space-shooter.html', url: '/arcade/space-shooter.html', changefreq: 'weekly', priority: '0.9' },
  { group: 'exaone', file: 'exaone/index.html', url: '/exaone/', changefreq: 'weekly', priority: '0.9', image: false },
  { group: 'board', file: 'board/index.html', url: '/board/', changefreq: 'daily', priority: '0.7' },
  { group: 'rotate-tube', file: 'rotate-tube/index.html', url: '/rotate-tube/', changefreq: 'monthly', priority: '0.7' },
  ...['navy-defense', 'random-defense', 'town-defense', 'exam-sneak', 'fog-front', 'missile-rush', 'lantern-keeper', 'rift-blade', 'shadow-sniper']
    .map(id => ({ group: id, file: `arcade/${id}.html`, url: `/arcade/${id}.html`, changefreq: 'monthly', priority: '0.8' })),
  { group: 'tarot', file: 'fortune/tarot.html', url: '/fortune/tarot.html', changefreq: 'monthly', priority: '0.8' },
  // 사각지대, 심리테스트 모음 and 섹시 고스톱 포커 (19+) live on their own subdomains (other repositories). Search engines may skip a URL on another host
  // unless that host is verified in the same Search Console property; listed on request.
  { group: 'sites', href: 'https://zombie.partygame.pe.kr/', changefreq: 'weekly', priority: '0.8', image: false },
  { group: 'sites', href: 'https://fortune.partygame.pe.kr/', changefreq: 'weekly', priority: '0.8', image: false },
  { group: 'sites', href: 'https://yagame.partygame.pe.kr/', changefreq: 'weekly', priority: '0.8', image: false },
  { group: 'sites', href: 'https://ntf.partygame.pe.kr/', changefreq: 'weekly', priority: '0.8', image: false }
];

const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const lastmod = file => git(['status', '--porcelain', '--', file]) ? today : git(['log', '-1', '--format=%cs', '--', file]) || today;

// Pages with an English copy at /en/<same path> (see scripts/build-en.cjs) get an English entry too, and both
// entries list each other as hreflang alternates.
const ENGLISH = new Set(['/', '/board/', ...['space-shooter', 'navy-defense', 'random-defense', 'town-defense', 'exam-sneak', 'fog-front',
  'missile-rush', 'lantern-keeper', 'rift-blade', 'shadow-sniper'].map(id => `/arcade/${id}.html`)]);

const groups = new Map(); // group -> { entries: [], dates: [] }
for (const page of PAGES) {
  const html = page.file ? fs.readFileSync(path.join(root, page.file), 'utf8') : '';
  const image = page.image === false ? null : (html.match(/<meta property="og:image" content="([^"]+)">/) || [])[1];
  if (page.image !== false && !image) throw new Error(`${page.file}: no og:image`);
  const english = Boolean(page.file) && ENGLISH.has(page.url);
  const alternates = english ? [
    `    <xhtml:link rel="alternate" hreflang="ko" href="${origin + page.url}"/>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${origin}/en${page.url}"/>`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${origin + page.url}"/>`
  ] : [];
  if (!groups.has(page.group)) groups.set(page.group, { entries: [], dates: [] });
  const group = groups.get(page.group);
  const entry = (loc, file) => {
    const date = file && lastmod(file);
    if (date) group.dates.push(date);
    group.entries.push([
      '  <url>',
      `    <loc>${loc}</loc>`,
      ...(date ? [`    <lastmod>${date}</lastmod>`] : []),
      `    <changefreq>${page.changefreq}</changefreq>`,
      `    <priority>${page.priority}</priority>`,
      ...alternates,
      ...(image ? ['    <image:image>', `      <image:loc>${image}</image:loc>`, '    </image:image>'] : []),
      '  </url>'
    ].join('\n'));
  };
  entry(page.href || origin + page.url, page.file);
  if (english) entry(`${origin}/en${page.url}`, `en/${page.file}`);
}

const dir = path.join(root, 'sitemaps');
fs.mkdirSync(dir, { recursive: true });
for (const name of fs.readdirSync(dir)) if (name.endsWith('.xml') && !groups.has(name.slice(0, -4))) fs.unlinkSync(path.join(dir, name));
const index = [];
let total = 0;
for (const [name, { entries, dates }] of groups) {
  fs.writeFileSync(path.join(dir, `${name}.xml`), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`);
  const newest = dates.sort().pop();
  index.push(['  <sitemap>', `    <loc>${origin}/sitemaps/${name}.xml</loc>`, ...(newest ? [`    <lastmod>${newest}</lastmod>`] : []), '  </sitemap>'].join('\n'));
  total += entries.length;
}
fs.writeFileSync(path.join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${index.join('\n')}
</sitemapindex>
`);
console.log(`sitemap.xml: index of ${groups.size} sitemaps, ${total} URLs`);
