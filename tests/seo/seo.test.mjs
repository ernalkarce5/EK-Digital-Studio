// Technical SEO tests: shared metadata, generated static HTML, sitemap function,
// Netlify routing (status codes and redirects) and security regressions.
//
//   npm run test:seo        (node --experimental-strip-types tests/seo/seo.test.mjs)
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const seo = await import(pathToFileURL(join(root, 'src/lib/seo.ts')).href);
const { buildSite } = await import(pathToFileURL(join(root, 'scripts/prerender.mjs')).href);
const sitemapFn = await import(pathToFileURL(join(root, 'netlify/functions/sitemap.mts')).href);

const ORIGIN = 'https://ernalkarce.netlify.app';
let passed = 0;
let failed = 0;
const failures = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    failures.push(name);
    console.log(`  ✗ ${name}\n      ${err.message}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

// ── Fixtures ────────────────────────────────────────────────────────
const TEMPLATE = readFileSync(join(root, 'index.html'), 'utf8').replaceAll('__SITE_URL__', ORIGIN);
const DATA = {
  settings: { ...seo.DEFAULT_SEO_SETTINGS, updated_at: '2026-11-30T10:00:00Z' },
  profile: { full_name: 'Ernal Karce', professional_title: 'Web Developer', short_intro: 'I build websites.', avatar_path: 'profile/me.png', updated_at: '2026-11-29T10:00:00Z' },
  projects: [
    { slug: 'harbor-apartments', title: 'Harbor <Apartments>', short_description: 'Booking site & calendar.', cover_image_path: 'projects/a/cover.webp', technologies: ['React'], status: 'published', updated_at: '2026-11-28T09:00:00Z' },
    { slug: 'studio-barber', title: 'Studio Barber', short_description: 'Barber "site".', cover_image_path: null, technologies: [], status: 'published', updated_at: '2026-11-20T09:00:00Z' },
    { slug: 'secret-draft', title: 'SECRET DRAFT', short_description: 'Not public', status: 'draft', updated_at: '2026-11-30T09:00:00Z' },
    { slug: '../../etc/passwd', title: 'Traversal', short_description: 'x', status: 'published' },
  ],
  services: [{ title: 'Website Design', summary: 'Design that fits.', updated_at: '2026-11-25T09:00:00Z' }],
};
const site = buildSite({ template: TEMPLATE, data: DATA, origin: ORIGIN, supabaseUrl: 'https://abc.supabase.co', bucket: 'media' });
const files = site.files;
const head = (html) => html.slice(0, html.indexOf('</head>'));
const tag = (html, re) => (head(html).match(re) ?? [])[1] ?? null;
const titleOf = (html) => tag(html, /<title>([^<]*)<\/title>/);
const descOf = (html) => tag(html, /<meta name="description" content="([^"]*)"/);
const canonicalOf = (html) => tag(html, /<link rel="canonical" href="([^"]*)"/);
const robotsOf = (html) => tag(html, /<meta name="robots" content="([^"]*)"/);
const count = (html, re) => (html.match(re) ?? []).length;

// ── Shared SEO module ───────────────────────────────────────────────
console.log('\nShared SEO module');
await test('canonical URLs: no trailing slash, no query/hash, single slashes, root keeps its slash', () => {
  const cases = [
    ['/', `${ORIGIN}/`], ['', `${ORIGIN}/`], ['/about/', `${ORIGIN}/about`], ['/about?utm_source=x#top', `${ORIGIN}/about`],
    ['//projects//harbor/', `${ORIGIN}/projects/harbor`], ['projects', `${ORIGIN}/projects`],
  ];
  for (const [input, out] of cases) assert(seo.canonicalUrl(`${ORIGIN}/`, input) === out, `${input} → ${seo.canonicalUrl(ORIGIN, input)}`);
});
await test('origin comes from configuration only (custom domain = config change)', () => {
  assert(seo.canonicalUrl('https://www.example-studio.com', '/projects/x/') === 'https://www.example-studio.com/projects/x', 'custom origin');
  const m = seo.buildMeta({ path: '/about' }, seo.DEFAULT_SEO_SETTINGS, 'https://www.example-studio.com');
  assert(m.canonical.startsWith('https://www.example-studio.com/') && m.image === 'https://www.example-studio.com/og-image.png', 'meta origin');
});
await test('descriptions are at most 160 characters, cut at a word', () => {
  const long = 'word '.repeat(80);
  const t = seo.truncateDescription(long);
  assert(t.length <= 160 && t.endsWith('…') && !t.includes('  '), t);
  assert(seo.truncateDescription('Short text.') === 'Short text.', 'short unchanged');
});
await test('private paths are recognised', () => {
  for (const p of ['/admin', '/admin/projects', '/moderator', '/moderator/leads/1', '/questionnaire']) assert(seo.isPrivatePath(p), p);
  for (const p of ['/', '/about', '/projects/admin', '/administration']) assert(!seo.isPrivatePath(p), p);
});

// ── Generated static HTML ───────────────────────────────────────────
console.log('\nGenerated static HTML');
const pageFiles = Object.keys(files).filter((f) => f.endsWith('.html') && (f === 'index.html' || f.startsWith('_seo/')));
await test('one file per public page and per PUBLISHED project only', () => {
  assert(JSON.parse(files['_seo/pages.json']).projects.join() === 'harbor-apartments,studio-barber', 'page manifest');
  const expected = ['index.html', '_seo/about.html', '_seo/projects.html', '_seo/services.html', '_seo/process.html', '_seo/contact.html', '_seo/privacy.html',
    '_seo/projects/harbor-apartments.html', '_seo/projects/studio-barber.html'];
  assert(JSON.stringify([...pageFiles].sort()) === JSON.stringify(expected.sort()), pageFiles.join(', '));
  const all = Object.values(files).join('\n');
  assert(!all.includes('SECRET DRAFT') && !all.includes('secret-draft'), 'draft project leaked');
  assert(!Object.keys(files).some((f) => f.includes('..')) && !all.includes('etc/passwd'), 'unsafe slug used');
});
await test('every page has unique title, description and canonical, index,follow, and one H1', () => {
  const titles = new Set();
  const canonicals = new Set();
  for (const f of pageFiles) {
    const html = files[f];
    assert(titleOf(html) && descOf(html) && canonicalOf(html), `${f}: missing tag`);
    assert(robotsOf(html) === 'index, follow', `${f}: robots ${robotsOf(html)}`);
    assert(count(head(html), /<title>/g) === 1 && count(head(html), /name="description"/g) === 1, `${f}: duplicate tags`);
    assert(count(html, /<h1>/g) === 1, `${f}: H1 count`);
    assert(descOf(html).length <= 160, `${f}: description too long`);
    titles.add(titleOf(html));
    canonicals.add(canonicalOf(html));
    for (const p of ['og:title', 'og:description', 'og:url', 'og:image', 'og:type', 'twitter:card', 'twitter:image']) {
      assert(new RegExp(`(property|name)="${p}"`).test(head(html)), `${f}: ${p}`);
    }
    assert(tag(html, /property="og:url" content="([^"]*)"/) === canonicalOf(html), `${f}: og:url ≠ canonical`);
  }
  assert(titles.size === pageFiles.length && canonicals.size === pageFiles.length, 'titles or canonicals not unique');
});
await test('canonicals use the configured origin, no trailing slash, and match the URL', () => {
  assert(canonicalOf(files['index.html']) === `${ORIGIN}/`, 'home');
  assert(canonicalOf(files['_seo/about.html']) === `${ORIGIN}/about`, 'about');
  assert(canonicalOf(files['_seo/projects/harbor-apartments.html']) === `${ORIGIN}/projects/harbor-apartments`, 'project');
});
await test('the generic template metadata is replaced, not duplicated', () => {
  for (const f of pageFiles) {
    assert(count(head(files[f]), /property="og:title"/g) === 1 && count(head(files[f]), /name="twitter:image"/g) === 1, `${f}: duplicated OG/Twitter`);
    assert(!files[f].includes('__SITE_URL__'), `${f}: placeholder left`);
    assert(files[f].includes('<script type="module"'), `${f}: app script missing (React would not start)`);
  }
});
await test('fallback content matches the visible page content (headings, intros, data)', () => {
  const body = (f) => files[f].slice(files[f].indexOf('<div id="root">'));
  assert(body('index.html').includes(`<h1>${seo.escapeHtml(DATA.settings.hero_heading)}</h1>`), 'home H1');
  assert(body('_seo/projects.html').includes(`<h1>${seo.PAGE_SEO.projects.heading}</h1>`) && body('_seo/projects.html').includes('href="/projects/harbor-apartments"'), 'projects list');
  assert(body('_seo/services.html').includes('<h2>Website Design</h2>'), 'services');
  assert(body('_seo/about.html').includes('<h1>Ernal Karce. Web Developer</h1>'), 'about H1');
  for (const k of ['process', 'contact', 'privacy']) assert(body(`_seo/${k}.html`).includes(`<h1>${seo.escapeHtml(seo.PAGE_SEO[k].heading)}</h1>`), k);
  for (const n of seo.MAIN_NAV) assert(body('index.html').includes(`href="${n.to}"`), `nav ${n.to}`);
});
await test('values are HTML-escaped (no markup or attribute injection)', () => {
  const html = files['_seo/projects/harbor-apartments.html'];
  assert(html.includes('<h1>Harbor &lt;Apartments&gt;</h1>') && !html.includes('<Apartments>'), 'title not escaped');
  assert(html.includes('content="Barber &quot;site&quot;.') || files['_seo/projects/studio-barber.html'].includes('Barber &quot;site&quot;.'), 'attribute not escaped');
});
await test('project pages use the cover as share image and og:type article; default image keeps its size tags', () => {
  const p = files['_seo/projects/harbor-apartments.html'];
  assert(tag(p, /property="og:image" content="([^"]*)"/) === 'https://abc.supabase.co/storage/v1/object/public/media/projects/a/cover.webp', 'cover');
  assert(tag(p, /property="og:type" content="([^"]*)"/) === 'article' && !/og:image:width/.test(head(p)), 'type / size');
  assert(/og:image:width" content="1200"/.test(head(files['_seo/projects/studio-barber.html'])), 'default image size');
});
await test('404.html is noindex without canonical; app.html is the untouched, noindex app shell', () => {
  assert(robotsOf(files['404.html']) === 'noindex, nofollow' && !canonicalOf(files['404.html']), '404 meta');
  assert(files['404.html'].includes('<h1>This page could not be found</h1>'), '404 H1');
  const shell = files['app.html'];
  assert(shell.includes('<div id="root"></div>') && /name="robots" content="noindex, nofollow"/.test(shell), 'shell');
  assert(shell.includes('<script type="module"'), 'shell keeps the app script');
  assert(shell.replace('    <meta name="robots" content="noindex, nofollow" />\n', '') === TEMPLATE, 'shell differs from the template beyond the robots tag');
});
await test('generated pages hide the splash without JavaScript; CSP-safe (no inline scripts)', () => {
  for (const f of [...pageFiles, '404.html']) {
    assert(files[f].includes('<noscript><style>#ek-splash{display:none}</style></noscript>'), `${f}: no-JS splash`);
    const inline = (files[f].match(/<script(?![^>]*\bsrc=)[^>]*>/g) ?? []).length;
    assert(inline === 0, `${f}: ${inline} inline script(s)`);
  }
});
await test('no private routes, questionnaire tokens, keys or admin links in any generated file', () => {
  const all = Object.entries(files).filter(([f]) => f !== 'app.html').map(([, v]) => v).join('\n');
  for (const bad of ['/admin', '/moderator', '/questionnaire', '#t=', 'service_role', 'eyJ']) assert(!all.includes(bad), `found ${bad}`);
});
await test('redirect rewrites: one per generated page (except home), pointing at its file', () => {
  for (const f of pageFiles.filter((f) => f !== 'index.html')) {
    const url = f === '_seo/projects.html' ? '/projects' : `/${f.replace(/^_seo\//, '').replace(/\.html$/, '')}`;
    assert(site.rewrites.includes(`${url}  /${f}  200`), `missing rewrite for ${f}`);
  }
  assert(site.rewrites.length === pageFiles.length - 1, `rewrites: ${site.rewrites.length}`);
});

// ── Sitemap function ────────────────────────────────────────────────
console.log('\nSitemap function');
await test('lists static pages and published projects only, with real lastmod values', () => {
  const xml = sitemapFn.renderSitemap(ORIGIN, DATA);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = [...seo.PUBLIC_ROUTES.map((r) => seo.canonicalUrl(ORIGIN, r.path)), `${ORIGIN}/projects/harbor-apartments`, `${ORIGIN}/projects/studio-barber`];
  assert(JSON.stringify(locs) === JSON.stringify(expected), locs.join(' '));
  assert(xml.includes(`<loc>${ORIGIN}/</loc>\n    <lastmod>2026-11-30</lastmod>`), 'home lastmod = settings');
  assert(xml.includes(`<loc>${ORIGIN}/projects</loc>\n    <lastmod>2026-11-28</lastmod>`), 'projects lastmod = latest published project');
  assert(xml.includes(`<loc>${ORIGIN}/services</loc>\n    <lastmod>2026-11-25</lastmod>`), 'services lastmod');
  assert(!xml.includes(`${ORIGIN}/contact</loc>\n    <lastmod>`), 'no invented lastmod');
  for (const bad of ['secret-draft', 'passwd', '/admin', '/moderator', '/questionnaire', 'priority', 'changefreq']) assert(!xml.includes(bad), `contains ${bad}`);
  assert(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && xml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'), 'not a sitemap');
});
await test('handler: public anon reads only (published filter), XML 200; failures give 503, never a partial sitemap', async () => {
  const saved = { ...process.env };
  const realFetch = globalThis.fetch;
  Object.assign(process.env, { VITE_SITE_URL: ORIGIN, VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: 'service-secret' });
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u === `${ORIGIN}/_seo/pages.json`) return new Response(JSON.stringify({ projects: ['harbor-apartments'] }), { status: 200 });
    calls.push({ url: u, headers: init?.headers });
    const body = u.includes('site_settings') ? [{ updated_at: '2026-11-30T10:00:00Z' }] : u.includes('profiles') ? [{ updated_at: '2026-11-29T00:00:00Z' }]
      : u.includes('projects')
        ? [{ slug: 'harbor-apartments', status: 'published', updated_at: '2026-11-28T00:00:00Z' }, { slug: 'published-after-build', status: 'published', updated_at: '2026-12-01T00:00:00Z' }]
        : [{ updated_at: '2026-11-25T00:00:00Z' }];
    return new Response(JSON.stringify(body), { status: 200 });
  };
  try {
    const res = await sitemapFn.default();
    const xml = await res.text();
    assert(res.status === 200 && /application\/xml/.test(res.headers.get('content-type')), `status ${res.status}`);
    assert(xml.includes(`${ORIGIN}/projects/harbor-apartments`), 'project missing');
    assert(!xml.includes('published-after-build'), 'lists a project whose page is not built yet (would be a 404)');
    assert(calls.every((c) => c.headers.apikey === 'anon-key' && c.headers.authorization === 'Bearer anon-key'), 'not the anon key');
    assert(!JSON.stringify(calls).includes('service-secret') && !xml.includes('service-secret'), 'service key used');
    assert(calls.find((c) => c.url.includes('/projects?')).url.includes('status=eq.published'), 'published filter missing');
    globalThis.fetch = async () => new Response('nope', { status: 500 });
    const down = await sitemapFn.default();
    assert(down.status === 503 && down.headers.get('retry-after'), 'failure not 503');
    delete process.env.VITE_SUPABASE_URL;
    delete process.env.SUPABASE_URL;
    assert((await sitemapFn.default()).status === 503, 'unconfigured not 503');
    assert(sitemapFn.config.path === '/sitemap.xml', 'function path');
  } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
});

// ── Netlify routing (status codes and redirects) ────────────────────
// Emulates Netlify for these rules: an existing static file wins; otherwise the first matching
// rule in _redirects (":placeholder" and "*" splat); otherwise /404.html with HTTP 404.
// Like Netlify, rule matching ignores a trailing slash on both the rule and the request
// ("/about/" in a rule also matches "/about", and "/about" also matches "/about/").
const stripSlash = (p) => (p.length > 1 ? p.replace(/\/+$/, '') : p);
function netlify(fileSet, redirectsText) {
  const rules = redirectsText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [from, to, status] = l.split(/\s+/);
      const re = new RegExp(`^${stripSlash(from).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\/\*$/, '(?:/(?<splat>.*))?').replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`);
      return { from, to, status: Number(status), re };
    });
  return (path) => {
    if (path === '/sitemap.xml') return { status: 200, served: 'function:sitemap' };
    const filePath = path.endsWith('/') ? `${path}index.html` : path;
    if (fileSet.has(filePath.replace(/^\//, ''))) return { status: 200, served: filePath.replace(/^\//, '') };
    for (const r of rules) {
      const m = stripSlash(path).match(r.re);
      if (!m) continue;
      const target = r.to.replace(/:(\w+)/g, (_, k) => m.groups?.[k] ?? '').replace(':splat', m.groups?.splat ?? '');
      if (r.status === 301 || r.status === 302) {
        // A redirect to the same path (with or without the slash) loops forever in a browser.
        if (stripSlash(target) === stripSlash(path)) return { status: r.status, location: target, loop: true };
        return { status: r.status, location: target };
      }
      const file = target.replace(/^\//, '');
      return fileSet.has(file) ? { status: r.status, served: file } : { status: 404, served: '404.html' };
    }
    return { status: 404, served: '404.html' };
  };
}
const STATIC_REDIRECTS = readFileSync(join(root, 'public/_redirects'), 'utf8');
const routeTable = (route) => [
  ['/', 200, 'index.html'],
  ['/about', 200, '_seo/about.html'],
  ['/projects', 200, '_seo/projects.html'],
  [`/projects/${route.validProject}`, 200, `_seo/projects/${route.validProject}.html`],
  ['/projects/nonexistent-project', 404, '404.html'],
  ['/projects/secret-draft', 404, '404.html'],
  ['/services', 200, '_seo/services.html'],
  ['/process', 200, '_seo/process.html'],
  ['/contact', 200, '_seo/contact.html'],
  ['/privacy', 200, '_seo/privacy.html'],
  ['/no-such-page', 404, '404.html'],
  ['/services/web-design', 404, '404.html'],
  ['/admin', 200, 'app.html'],
  ['/admin/', 200, 'app.html'],
  ['/admin/login', 200, 'app.html'],
  ['/admin/reset-password', 200, 'app.html'],
  ['/admin/projects/123', 200, 'app.html'],
  ['/admin/leads/abc?tab=brief', 200, 'app.html'],
  ['/moderator', 200, 'app.html'],
  ['/moderator/login', 200, 'app.html'],
  ['/moderator/set-password', 200, 'app.html'],
  ['/moderator/leads/abc', 200, 'app.html'],
  ['/questionnaire', 200, 'app.html'],
  ['/sitemap.xml', 200, 'function:sitemap'],
  ['/robots.txt', 200, 'robots.txt'],
];
function checkRoutes(label, fileSet, redirectsText, validProject, read, origin = ORIGIN) {
  const route = netlify(fileSet, redirectsText);
  for (const [path, status, served] of routeTable({ validProject })) {
    const r = route(path.split('?')[0]);
    assert(!r.loop, `${label} ${path}: redirect loop to ${r.location}`);
    assert(r.status === status && r.served === served, `${label} ${path}: got ${r.status} ${r.served ?? r.location}`);
  }
  // Both URL variants answer 200 (no redirect, no loop) with the same page, whose canonical URL
  // has no trailing slash. The home page's canonical keeps its single slash.
  const pages = ['/', '/about', '/projects', '/services', '/process', '/contact', '/privacy', `/projects/${validProject}`];
  for (const p of pages) {
    const variants = p === '/' ? ['/'] : [p, `${p}/`];
    const expected = p === '/' ? `${origin}/` : `${origin}${p}`;
    for (const v of variants) {
      const r = route(v);
      assert(r.status === 200 && r.served && !r.location, `${label} ${v}: got ${r.status} ${r.served ?? r.location}`);
      assert(canonicalOf(read(r.served)) === expected, `${label} ${v}: canonical ${canonicalOf(read(r.served))}, expected ${expected}`);
    }
    if (variants.length === 2) assert(route(variants[0]).served === route(variants[1]).served, `${label} ${p} and ${p}/ serve different files`);
  }
  // Unknown pages stay genuine 404s with or without the slash.
  for (const p of ['/projects/nonexistent-project/', '/projects/secret-draft/', '/no-such-page/', '/services/web-design/']) {
    const r = route(p);
    assert(r.status === 404 && r.served === '404.html', `${label} ${p}: got ${r.status} ${r.served ?? r.location}`);
  }
}
console.log('\nRouting and status codes');
await test('emulator models Netlify trailing-slash matching: "/about/ /about 301" loops on /about', () => {
  const route = netlify(new Set(['_seo/about.html']), '/about/ /about 301\n/about /_seo/about.html 200');
  const r = route('/about');
  assert(r.status === 301 && r.loop, `expected a self-redirect loop, got ${r.status} ${r.location}`);
});
await test('no redirect rule points a URL at itself (with or without a trailing slash)', () => {
  const rules = [STATIC_REDIRECTS, ...site.rewrites]
    .join('\n')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/\s+/));
  for (const [from, to, status] of rules) {
    if (!/^30\d$/.test(status)) continue;
    assert(stripSlash(from) !== stripSlash(to), `self-redirect: ${from} -> ${to} ${status}`);
  }
});
await test('fixture build: 200 for public pages and app routes (with or without trailing slash), genuine 404 for unknown pages/projects', () => {
  const fileSet = new Set([...Object.keys(files), 'robots.txt']);
  checkRoutes('fixture', fileSet, `${STATIC_REDIRECTS}\n${site.rewrites.join('\n')}`, 'harbor-apartments', (f) => files[f]);
});
const dist = join(root, 'dist');
const realBuild = existsSync(join(dist, '_redirects')) && existsSync(join(dist, '_seo'));
await test('real dist/ build (if present): same routing guarantees with the generated files', () => {
  if (!realBuild) return console.log('      (skipped: run npm run build first)');
  const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [relative(dist, join(d, n)).replaceAll('\\', '/')]));
  const fileSet = new Set(walk(dist));
  const valid = readdirSync(join(dist, '_seo/projects'))[0]?.replace(/\.html$/, '');
  assert(valid, 'no project page generated');
  assert(!fileSet.has('sitemap.xml'), 'static sitemap.xml would shadow the function');
  // The build's origin (VITE_SITE_URL) as written to robots.txt; a local build uses a local origin.
  const builtOrigin = readFileSync(join(dist, 'robots.txt'), 'utf8').match(/^Sitemap: (\S+)\/sitemap\.xml$/m)?.[1];
  assert(builtOrigin, 'dist/robots.txt has no absolute Sitemap line');
  checkRoutes('dist', fileSet, readFileSync(join(dist, '_redirects'), 'utf8'), valid, (f) => readFileSync(join(dist, f), 'utf8'), builtOrigin);
});

// ── Security regressions ────────────────────────────────────────────
console.log('\nSecurity regressions');
await test('netlify.toml security headers are byte-for-byte unchanged (CSP, HSTS, noindex, questionnaire)', () => {
  const headersOf = (toml) => toml.slice(toml.indexOf('[[headers]]'));
  const current = headersOf(readFileSync(join(root, 'netlify.toml'), 'utf8'));
  const committed = headersOf(execSync('git show HEAD:netlify.toml', { cwd: root, encoding: 'utf8' }));
  assert(current.replace(/\r\n/g, '\n') === committed.replace(/\r\n/g, '\n'), 'security headers changed');
  for (const must of ['Content-Security-Policy', 'for = "/admin/*"', 'for = "/moderator/*"', 'for = "/questionnaire"', 'Referrer-Policy = "no-referrer"', 'Cache-Control = "no-store"']) {
    assert(current.includes(must), `missing ${must}`);
  }
});
await test('robots.txt blocks private areas and internal files, allows the public site', () => {
  const robots = readFileSync(join(root, 'public/robots.txt'), 'utf8');
  for (const d of ['Disallow: /admin', 'Disallow: /moderator', 'Disallow: /questionnaire', 'Disallow: /_seo/', 'Disallow: /app.html', 'Allow: /']) assert(robots.includes(d), d);
  assert(/^Sitemap: /m.test(robots), 'sitemap line');
  if (realBuild) assert(readFileSync(join(dist, 'robots.txt'), 'utf8').includes('Sitemap: https://') || readFileSync(join(dist, 'robots.txt'), 'utf8').includes('Sitemap: http'), 'absolute sitemap URL');
});
await test('no catch-all rewrite (it would turn every unknown URL into HTTP 200)', () => {
  const rules = STATIC_REDIRECTS.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  assert(!rules.some((l) => /^\/\*\s/.test(l.trim())), 'catch-all present');
  assert(!/\[\[redirects\]\]/.test(readFileSync(join(root, 'netlify.toml'), 'utf8')), 'netlify.toml still has redirects');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) {
  console.log('Failed:\n - ' + failures.join('\n - '));
  process.exit(1);
}
