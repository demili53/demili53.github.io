// Rebuilds sitemap.xml: node scripts/build-sitemap.cjs
// lastmod is the page's last commit date, or today when the page has uncommitted changes.
// The image of each page is its own og:image. Add new games to PAGES (keep test-site-seo.cjs in step).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const origin = 'https://partygame.pe.kr';

const PAGES = [
  { file: 'index.html', url: '/', changefreq: 'daily', priority: '1.0' }, // game list and open rooms
  { file: 'arcade/space-shooter.html', url: '/arcade/space-shooter.html', changefreq: 'weekly', priority: '0.9' },
  { file: 'exaone/index.html', url: '/exaone/', changefreq: 'weekly', priority: '0.9', image: false },
  ...['navy-defense', 'random-defense', 'town-defense', 'exam-sneak', 'fog-front', 'missile-rush', 'lantern-keeper', 'rift-blade', 'shadow-sniper']
    .map(id => ({ file: `arcade/${id}.html`, url: `/arcade/${id}.html`, changefreq: 'monthly', priority: '0.8' })),
  { file: 'fortune/tarot.html', url: '/fortune/tarot.html', changefreq: 'monthly', priority: '0.8' },
  // 리그오브배틀쉽 lives on its own subdomain (another repository). Search engines may skip a URL on another host
  // unless that host is verified in the same Search Console property; listed on request.
  { href: 'https://ship.partygame.pe.kr/', image: 'https://ship.partygame.pe.kr/og.png', changefreq: 'weekly', priority: '0.8' }
];

const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const lastmod = file => git(['status', '--porcelain', '--', file]) ? today : git(['log', '-1', '--format=%cs', '--', file]) || today;

// Pages with an English copy at /en/<same path> (see scripts/build-en.cjs) get an English entry too, and both
// entries list each other as hreflang alternates.
const ENGLISH = new Set(['/', ...['space-shooter', 'navy-defense', 'random-defense', 'town-defense', 'exam-sneak', 'fog-front',
  'missile-rush', 'lantern-keeper', 'rift-blade', 'shadow-sniper'].map(id => `/arcade/${id}.html`)]);

const entries = PAGES.flatMap(page => {
  const html = page.file ? fs.readFileSync(path.join(root, page.file), 'utf8') : '';
  const image = page.image === false ? null : page.image || (html.match(/<meta property="og:image" content="([^"]+)">/) || [])[1];
  if (page.image !== false && !image) throw new Error(`${page.file}: no og:image`);
  const english = Boolean(page.file) && ENGLISH.has(page.url);
  const alternates = english ? [
    `    <xhtml:link rel="alternate" hreflang="ko" href="${origin + page.url}"/>`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${origin}/en${page.url}"/>`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${origin + page.url}"/>`
  ] : [];
  const entry = (loc, file) => [
    '  <url>',
    `    <loc>${loc}</loc>`,
    ...(file ? [`    <lastmod>${lastmod(file)}</lastmod>`] : []),
    `    <changefreq>${page.changefreq}</changefreq>`,
    `    <priority>${page.priority}</priority>`,
    ...alternates,
    ...(image ? ['    <image:image>', `      <image:loc>${image}</image:loc>`, '    </image:image>'] : []),
    '  </url>'
  ].join('\n');
  return [entry(page.href || origin + page.url, page.file), ...(english ? [entry(`${origin}/en${page.url}`, `en/${page.file}`)] : [])];
});

fs.writeFileSync(path.join(root, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`);
console.log(`sitemap.xml: ${entries.length} URLs`);
