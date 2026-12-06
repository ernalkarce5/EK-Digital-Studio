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
const PHONE = '+38761000111';
const WHATSAPP = '38761000222';
const DATA = {
  settings: {
    ...seo.DEFAULT_SEO_SETTINGS,
    updated_at: '2026-11-30T10:00:00Z',
    logo_path: 'brand/logo.webp',
    contact_email: 'hello@example.com',
    contact_phone: PHONE,
    whatsapp_number: WHATSAPP,
    location: 'Somewhere 1, 71000 City',
    // Personal profiles: two valid, one script URL, one insecure, one unknown key.
    social_links: { github: 'https://github.com/example', linkedin: 'https://www.linkedin.com/in/example', x: 'javascript:alert(1)', instagram: 'http://instagram.com/example', myspace: 'https://myspace.example/x' },
  },
  profile: { full_name: 'Ernal Karce', professional_title: 'Web Developer', short_intro: 'I build websites.', avatar_path: 'profile/me.png', technologies: ['React', 'TypeScript', 'React', ' '], updated_at: '2026-11-29T10:00:00Z' },
  projects: [
    { slug: 'harbor-apartments', title: 'Harbor <Apartments>', short_description: 'Booking site & calendar.', cover_image_path: 'projects/a/cover.webp', technologies: ['React'], project_type: 'demo', published_at: '2026-11-27T08:00:00Z', category: { name: 'Hospitality' }, live_demo_url: 'https://demo.example.com', status: 'published', updated_at: '2026-11-28T09:00:00Z' },
    { slug: 'studio-barber', title: 'Studio Barber', short_description: 'Barber "site".', cover_image_path: null, technologies: [], project_type: 'client', published_at: '2026-11-19T08:00:00Z', category: null, status: 'published', updated_at: '2026-11-20T09:00:00Z' },
    { slug: 'secret-draft', title: 'SECRET DRAFT', short_description: 'Not public', project_type: 'client', status: 'draft', updated_at: '2026-11-30T09:00:00Z' },
    { slug: '../../etc/passwd', title: 'Traversal', short_description: 'x', status: 'published' },
    // Configured as an example of Website Design (SERVICE_PAGES): one published, one draft.
    { slug: 'noir-lounge-shisha-bar', title: 'Noir Lounge', short_description: 'Lounge concept.', full_description: 'First paragraph.\n\nSecond paragraph.', project_type: 'demo', status: 'published', updated_at: '2026-11-21T09:00:00Z' },
    { slug: 'elora-wedding', title: 'ELORA DRAFT', short_description: 'Draft', project_type: 'demo', status: 'draft', updated_at: '2026-11-22T09:00:00Z' },
  ],
  services: [
    { slug: 'website-design', title: 'Website Design', summary: 'Design that fits.', description: 'Design paragraph one.\n\nDesign paragraph two.', features: ['Desktop and mobile layouts'], benefits: ['A distinctive look'], updated_at: '2026-11-25T09:00:00Z' },
    { slug: 'custom-web-apps', title: 'Apps </script><script>alert(1)</script> <!--', summary: 'Tailored & "safe".', updated_at: '2026-11-24T09:00:00Z' },
    // Merged into Website Design: no page, not listed, not linked (its URL redirects).
    { slug: 'responsive-web-design', title: 'Responsive Web Design', summary: 'Merged.', updated_at: '2026-11-26T09:00:00Z' },
    { slug: 'website-development', title: 'Website Development', summary: 'Built properly.', updated_at: '2026-11-23T09:00:00Z' },
  ],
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
await test('one file per public page and per PUBLISHED project and active service only', () => {
  const manifest = JSON.parse(files['_seo/pages.json']);
  assert(manifest.projects.join() === 'harbor-apartments,studio-barber,noir-lounge-shisha-bar', `project manifest ${manifest.projects}`);
  assert(manifest.services.join() === 'website-design,custom-web-apps,website-development', `service manifest ${manifest.services}`);
  const expected = ['index.html', '_seo/about.html', '_seo/projects.html', '_seo/services.html', '_seo/process.html', '_seo/contact.html', '_seo/privacy.html',
    '_seo/projects/harbor-apartments.html', '_seo/projects/studio-barber.html', '_seo/projects/noir-lounge-shisha-bar.html',
    '_seo/services/website-design.html', '_seo/services/custom-web-apps.html', '_seo/services/website-development.html'];
  assert(JSON.stringify([...pageFiles].sort()) === JSON.stringify(expected.sort()), pageFiles.join(', '));
  const all = Object.values(files).join('\n');
  assert(!all.includes('SECRET DRAFT') && !all.includes('secret-draft'), 'draft project leaked');
  assert(!all.includes('ELORA DRAFT') && !all.includes('elora-wedding'), 'draft example project leaked');
  assert(!all.includes('responsive-web-design') && !all.includes('Responsive Web Design'), 'merged service listed or linked');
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
  assert(body('_seo/services.html').includes('<a href="/services/website-design">Website Design</a>'), 'services link to their pages');
  assert(body('_seo/about.html').includes('<h1>Ernal Karce. Web Developer</h1>'), 'about H1');
  for (const k of ['process', 'contact', 'privacy']) assert(body(`_seo/${k}.html`).includes(`<h1>${seo.escapeHtml(seo.PAGE_SEO[k].heading)}</h1>`), k);
  for (const n of seo.MAIN_NAV) assert(body('index.html').includes(`href="${n.to}"`), `nav ${n.to}`);
});
await test('service pages: breadcrumb, one H1, details, published examples and related services only, contact link', () => {
  const body = (f) => files[f].slice(files[f].indexOf('<div id="root">'));
  const design = body('_seo/services/website-design.html');
  assert(design.includes('<nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/services">Services</a></nav>'), 'breadcrumb');
  assert(design.includes('<h1>Website Design</h1><p>Design that fits.</p><p>Design paragraph one.</p><p>Design paragraph two.</p>'), 'H1, summary, paragraphs');
  assert(design.includes('<li>Desktop and mobile layouts</li>') && design.includes('<li>A distinctive look</li>'), 'included / benefits');
  assert(design.includes('href="/process"') && design.includes('href="/contact"'), 'process and contact links');
  // Examples: Shrek's BBQ (not in the data), Élora (draft) and Noir (published): only Noir is linked.
  assert(design.includes('<a href="/projects/noir-lounge-shisha-bar">Noir Lounge</a>') && !design.includes('elora'), 'example projects');
  // Related: development (published), redesign and portfolio (not published): only development is linked.
  assert(design.includes('<a href="/services/website-development">Website Development</a>'), 'related service');
  assert(!design.includes('/services/website-redesign') && !design.includes('/services/portfolio-website-design'), 'unpublished related service linked');
  const t = titleOf(files['_seo/services/website-design.html']);
  assert(t === 'Website Design Services — EK Digital Studio', `title ${t}`);
  assert(descOf(files['_seo/services/website-design.html']) === seo.SERVICE_PAGES['website-design'].description, 'description');
  // A service added later in the admin uses its own title and summary.
  assert(titleOf(files['_seo/services/website-development.html']) === 'Website Development Services — EK Digital Studio', 'configured title');
  assert(descOf(files['_seo/services/custom-web-apps.html']) === 'Tailored &amp; &quot;safe&quot;.', 'unconfigured service falls back to its summary');
  // Project pages link back to the services they are an example of.
  const noir = body('_seo/projects/noir-lounge-shisha-bar.html');
  assert(noir.includes('<a href="/services/website-design">Website Design</a>'), 'project → service link');
  assert(noir.includes('<p>First paragraph.</p><p>Second paragraph.</p>'), 'project overview paragraphs');
  assert(!body('_seo/projects/harbor-apartments.html').includes('/services/'), 'unmapped project links to services');
});
await test('service configuration: valid slugs, real targets, unique and reasonably sized titles and descriptions', () => {
  const known = Object.keys(seo.SERVICE_PAGES);
  const titles = new Set([seo.DEFAULT_SEO_SETTINGS.seo_title, ...Object.values(seo.PAGE_SEO).map((x) => x.title)]);
  const descriptions = new Set([seo.DEFAULT_SEO_SETTINGS.seo_description, ...Object.values(seo.PAGE_SEO).map((x) => x.description).filter(Boolean)]);
  for (const [slug, c] of Object.entries(seo.SERVICE_PAGES)) {
    assert(seo.isActiveService(slug), `${slug}: not an active service slug`);
    assert(`${c.title} — EK Digital Studio`.length <= 60 && c.description.length <= 160 && c.description.length >= 70, `${slug}: title/description length`);
    assert(!titles.has(c.title) && !descriptions.has(c.description), `${slug}: duplicate title or description`);
    titles.add(c.title);
    descriptions.add(c.description);
    for (const r of c.related) assert(known.includes(r) && r !== slug, `${slug}: related ${r}`);
    for (const p of c.projects) assert(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p), `${slug}: project ${p}`);
  }
  assert(known.length === 7, `${known.length} service pages configured`);
  for (const [from, to] of Object.entries(seo.MERGED_SERVICES)) {
    assert(!known.includes(from) && known.includes(to) && !seo.isActiveService(from), `merged ${from}`);
    assert(new RegExp(`^/services/${from}\\s+/services/${to}\\s+301\\s*$`, 'm').test(readFileSync(join(root, 'public/_redirects'), 'utf8')), `no 301 for ${from}`);
  }
  for (const [k, v] of Object.entries(seo.PAGE_SEO)) if (v.description) assert(`${v.title} — EK Digital Studio`.length <= 60 && v.description.length <= 160, `${k} length`);
});
await test('titles use the studio suffix "— EK Digital Studio"; the home page uses the Site Settings SEO title', () => {
  for (const f of pageFiles.filter((f) => f !== 'index.html')) assert(titleOf(files[f]).endsWith(' — EK Digital Studio'), `${f}: ${titleOf(files[f])}`);
  assert(titleOf(files['index.html']) === seo.escapeHtml(seo.DEFAULT_SEO_SETTINGS.seo_title), `home title ${titleOf(files['index.html'])}`);
  assert(titleOf(files['_seo/about.html']) === 'About Ernal Karce, Web Developer — EK Digital Studio', 'about title');
  assert(descOf(files['_seo/privacy.html']) === 'How EK Digital Studio handles personal data submitted through this website.', 'privacy description');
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
await test('generated pages hide the splash without JavaScript; CSP-safe (no inline executable scripts)', () => {
  for (const f of [...pageFiles, '404.html']) {
    assert(files[f].includes('<noscript><style>#ek-splash{display:none}</style></noscript>'), `${f}: no-JS splash`);
    const inline = files[f].match(/<script(?![^>]*\bsrc=)[^>]*>/g) ?? [];
    // The only inline <script> allowed is one JSON-LD data block (never executed, so the CSP's
    // script-src 'self' still blocks every inline script).
    const executable = inline.filter((t) => !/^<script type="application\/ld\+json" data-seo-path="[^"]*">$/.test(t));
    assert(executable.length === 0, `${f}: inline executable script(s): ${executable.join(' ')}`);
    assert(inline.length <= 1, `${f}: ${inline.length} JSON-LD blocks`);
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

// ── Structured data (JSON-LD) ───────────────────────────────────────
console.log('\nStructured data (JSON-LD)');
const LD_RE = /<script type="application\/ld\+json" data-seo-path="([^"]*)">([\s\S]*?)<\/script>/g;
/** Every JSON-LD block of a page: { path, raw, data } (data = parsed JSON). */
const ldBlocks = (html) => [...html.matchAll(LD_RE)].map((m) => ({ path: m[1], raw: m[2], data: JSON.parse(m[2]) }));
const nodesOf = (html) => ldBlocks(html).flatMap((b) => b.data['@graph']);

// Schema.org vocabulary actually used: an allowlist, so nothing irrelevant or invented slips in.
const ALLOWED = {
  WebSite: ['@type', '@id', 'url', 'name', 'alternateName', 'inLanguage', 'publisher'],
  Organization: ['@type', '@id', 'name', 'url', 'logo', 'description', 'email', 'founder'],
  Person: ['@type', '@id', 'name', 'url', 'jobTitle', 'description', 'image', 'knowsAbout', 'sameAs', 'worksFor'],
  Service: ['@type', '@id', 'url', 'name', 'description', 'provider'],
  ItemList: ['@type', '@id', 'name', 'itemListElement'],
  CreativeWork: ['@type', '@id', 'url', 'name', 'description', 'image', 'datePublished', 'genre', 'keywords', 'disambiguatingDescription', 'creator'],
  BreadcrumbList: ['@type', '@id', 'itemListElement'],
};
const STUB_KEYS = new Set(['@type', '@id', 'name', 'url']);
const FORBIDDEN = ['address', 'telephone', 'faxNumber', 'contactPoint', 'aggregateRating', 'review', 'offers', 'price', 'priceRange', 'award', 'legalName', 'foundingDate', 'sponsor', 'funder', 'sourceOrganization', 'potentialAction'];
const ENTITY_PAGES = { 'index.html': '/', '_seo/about.html': '/about', '_seo/services.html': '/services' };
const SERVICE_PAGE_SLUGS = ['website-design', 'custom-web-apps', 'website-development'];
const PLAIN_PAGES = ['_seo/projects.html', '_seo/process.html', '_seo/contact.html', '_seo/privacy.html'];

/** Structural validation of one page's JSON-LD; returns a list of problems. */
function validateLd(file, html, origin, { phone, whatsapp } = {}) {
  const errors = [];
  const blocks = ldBlocks(html);
  for (const b of blocks) {
    if (b.data['@context'] !== 'https://schema.org') errors.push(`${file}: @context ${b.data['@context']}`);
    if (!Array.isArray(b.data['@graph']) || !b.data['@graph'].length) errors.push(`${file}: no @graph`);
    if (/[<>&\u2028\u2029]/.test(b.raw)) errors.push(`${file}: unescaped <, >, & or line separator in the script body`);
    if (b.path !== seo.normalizePath(b.path)) errors.push(`${file}: data-seo-path not normalised`);
  }
  const nodes = blocks.flatMap((b) => b.data['@graph'] ?? []);
  const ids = new Set(nodes.map((n) => n['@id']).filter(Boolean));
  const walk = (v, where) => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${where}[${i}]`));
    if (v && typeof v === 'object') {
      const keys = Object.keys(v);
      if (keys.length === 1 && keys[0] === '@id' && !ids.has(v['@id'])) errors.push(`${file}: unresolved reference ${v['@id']} at ${where}`);
      for (const [k, x] of Object.entries(v)) {
        if (FORBIDDEN.includes(k)) errors.push(`${file}: forbidden property ${k}`);
        if (x === null || x === '' || (Array.isArray(x) && !x.length)) errors.push(`${file}: empty ${where}.${k}`);
        walk(x, `${where}.${k}`);
      }
    } else if (typeof v === 'string') {
      if (/^\s*(javascript|data|vbscript):/i.test(v)) errors.push(`${file}: script URL at ${where}`);
      if ((phone && v.includes(phone)) || (whatsapp && v.includes(whatsapp))) errors.push(`${file}: phone/WhatsApp number at ${where}`);
    }
  };
  for (const n of nodes) {
    const type = n['@type'];
    if (!ALLOWED[type]) {
      errors.push(`${file}: unexpected @type ${type}`);
      continue;
    }
    for (const k of Object.keys(n)) if (!ALLOWED[type].includes(k)) errors.push(`${file}: ${type}.${k} not allowed`);
    if (n['@id'] && !n['@id'].startsWith(`${origin}/`)) errors.push(`${file}: @id off-origin ${n['@id']}`);
    if (n.url && !(n.url === `${origin}/` || (n.url.startsWith(`${origin}/`) && !n.url.split('#')[0].endsWith('/')))) errors.push(`${file}: url ${n.url}`);
    if (type === 'ItemList') {
      n.itemListElement.forEach((it, i) => {
        if (it['@type'] !== 'ListItem' || it.position !== i + 1 || !it.name || !it.url?.startsWith(`${origin}/`) || Object.keys(it).length !== 4) errors.push(`${file}: list item ${i + 1}`);
      });
    }
    if (type === 'BreadcrumbList') {
      n.itemListElement.forEach((it, i) => {
        if (it['@type'] !== 'ListItem' || it.position !== i + 1 || !it.name || !it.item?.startsWith(`${origin}/`)) errors.push(`${file}: breadcrumb item ${i + 1}`);
      });
    }
    walk(n, type);
  }
  const counts = new Map();
  for (const n of nodes) if (n['@id']) counts.set(n['@id'], (counts.get(n['@id']) ?? 0) + 1);
  for (const [id, c] of counts) if (c > 1) errors.push(`${file}: ${id} appears ${c} times`);
  return errors;
}
const isFull = (n) => Object.keys(n).some((k) => !STUB_KEYS.has(k));

await test('serializer: "</script>", "<!--", & and U+2028/2029 are escaped and the JSON value is unchanged', () => {
  const value = { name: 'x</script><script>alert(1)</script><!-- & \u2028 \u2029 "q" \\ ü' };
  const out = seo.serializeJsonLd(value);
  assert(!/[<>&\u2028\u2029]/.test(out), out);
  assert(JSON.stringify(JSON.parse(out)) === JSON.stringify(value), 'round trip changed the value');
  assert(seo.renderJsonLd(null, '/') === '', 'null renders nothing');
  assert(seo.renderJsonLd({ a: 1 }, '/about/').startsWith('<script type="application/ld+json" data-seo-path="/about">'), 'path attribute');
});
await test('URL helpers: https only for profiles/logo; only known social keys', () => {
  for (const bad of ['javascript:alert(1)', 'http://x.example', 'data:text/html,x', '/relative', '', null, 42, 'https://']) assert(seo.httpsUrl(bad) === null, String(bad));
  assert(seo.httpsUrl('https://github.com/example') === 'https://github.com/example', 'valid https');
  const urls = seo.socialProfileUrls(DATA.settings.social_links);
  assert(JSON.stringify(urls) === JSON.stringify(['https://www.linkedin.com/in/example', 'https://github.com/example']), urls.join(' '));
  assert(seo.socialProfileUrls(null).length === 0 && seo.socialProfileUrls('x').length === 0, 'non-object');
});
await test('one JSON-LD block on home, about, services and every service and project page; none elsewhere', () => {
  for (const [f, path] of Object.entries(ENTITY_PAGES)) {
    const b = ldBlocks(files[f]);
    assert(b.length === 1 && b[0].path === path, `${f}: ${b.length} block(s), path ${b[0]?.path}`);
    assert(head(files[f]).includes('application/ld+json'), `${f}: JSON-LD not in <head>`);
  }
  for (const slug of ['harbor-apartments', 'studio-barber', 'noir-lounge-shisha-bar']) {
    const b = ldBlocks(files[`_seo/projects/${slug}.html`]);
    assert(b.length === 1 && b[0].path === `/projects/${slug}`, `${slug}: ${b.length}`);
  }
  for (const slug of SERVICE_PAGE_SLUGS) {
    const b = ldBlocks(files[`_seo/services/${slug}.html`]);
    assert(b.length === 1 && b[0].path === `/services/${slug}` && head(files[`_seo/services/${slug}.html`]).includes('application/ld+json'), `${slug}: ${b.length}`);
  }
  for (const f of [...PLAIN_PAGES, '404.html', 'app.html']) assert(!files[f].includes('application/ld+json'), `${f} has JSON-LD`);
  assert(!files['_seo/pages.json'].includes('ld+json'), 'manifest');
});
await test('valid structure: allowed types/properties only, references resolve, URLs on the origin, no empty values', () => {
  const errors = pageFiles.flatMap((f) => validateLd(f, files[f], ORIGIN, { phone: PHONE, whatsapp: WHATSAPP }));
  assert(errors.length === 0, errors.join('\n      '));
});
await test('each entity is described in full on exactly one page (no duplicate or conflicting entities)', () => {
  const full = new Map();
  for (const f of pageFiles) for (const n of nodesOf(files[f])) if (n['@id'] && isFull(n)) full.set(n['@id'], [...(full.get(n['@id']) ?? []), f]);
  for (const [id, where] of full) assert(where.length === 1, `${id} in full on ${where.join(', ')}`);
  const ids = seo.jsonLdIds(ORIGIN);
  assert(full.get(ids.organization)?.[0] === 'index.html' && full.get(ids.website)?.[0] === 'index.html', 'Organization/WebSite not on home');
  assert(full.get(ids.person)?.[0] === '_seo/about.html', 'Person not on about');
  // Stubs never contradict the full entity.
  const byId = new Map([...pageFiles.flatMap((f) => nodesOf(files[f]))].filter((n) => isFull(n)).map((n) => [n['@id'], n]));
  for (const f of pageFiles) for (const n of nodesOf(files[f])) {
    const fullNode = byId.get(n['@id']);
    if (fullNode && !isFull(n)) for (const k of STUB_KEYS) assert(n[k] === fullNode[k], `${f}: stub ${n['@id']}.${k} differs`);
  }
});
await test('home: WebSite + Organization (founder = Person, public email only, logo); no phone, address or social profiles', () => {
  const [site_, org, person] = nodesOf(files['index.html']);
  const ids = seo.jsonLdIds(ORIGIN);
  assert(site_['@type'] === 'WebSite' && site_.url === `${ORIGIN}/` && site_.name === DATA.settings.studio_name && site_.alternateName === DATA.settings.website_name, 'WebSite');
  assert(site_.name === tag(files['index.html'], /property="og:site_name" content="([^"]*)"/), 'WebSite name ≠ og:site_name');
  assert(site_.publisher['@id'] === ids.organization && site_.inLanguage === 'en', 'publisher');
  assert(org['@type'] === 'Organization' && org.name === 'EK Digital Studio' && org.url === `${ORIGIN}/`, 'Organization');
  assert(org.logo === 'https://abc.supabase.co/storage/v1/object/public/media/brand/logo.webp', `logo ${org.logo}`);
  assert(org.email === 'hello@example.com' && org.founder['@id'] === ids.person && org.description === DATA.settings.description, 'org fields');
  assert(!('sameAs' in org) && !('telephone' in org) && !('address' in org), 'org has profiles/phone/address');
  assert(person['@type'] === 'Person' && !isFull(person), 'person stub');
  const raw = ldBlocks(files['index.html'])[0].raw;
  for (const bad of [PHONE, WHATSAPP, 'Somewhere 1']) assert(!raw.includes(bad), `home JSON-LD contains ${bad}`);
});
await test('about: Person (worksFor the studio) with only the valid personal https profiles', () => {
  const [person, org] = nodesOf(files['_seo/about.html']);
  const ids = seo.jsonLdIds(ORIGIN);
  assert(person['@id'] === ids.person && person.url === `${ORIGIN}/about` && person.worksFor['@id'] === ids.organization, 'person ids');
  assert(person.name === 'Ernal Karce' && person.jobTitle === 'Web Developer' && person.description === 'I build websites.', 'person text');
  assert(person.image === 'https://abc.supabase.co/storage/v1/object/public/media/profile/me.png', 'image');
  assert(JSON.stringify(person.knowsAbout) === JSON.stringify(['React', 'TypeScript']), `knowsAbout ${person.knowsAbout}`);
  assert(JSON.stringify(person.sameAs) === JSON.stringify(['https://www.linkedin.com/in/example', 'https://github.com/example']), `sameAs ${person.sameAs}`);
  assert(org['@type'] === 'Organization' && !isFull(org), 'org stub');
  assert(!JSON.stringify(person).includes('hello@example.com'), 'email on the person');
});
await test('services overview: an ItemList linking to the service pages, no Service entities (no duplication)', () => {
  const nodes = nodesOf(files['_seo/services.html']);
  assert(nodes.length === 1 && nodes[0]['@type'] === 'ItemList' && nodes[0]['@id'] === seo.jsonLdIds(ORIGIN).serviceList, 'one ItemList');
  assert(nodes[0].name === seo.PAGE_SEO.services.heading, 'list name = H1');
  const items = nodes[0].itemListElement;
  assert(JSON.stringify(items.map((i) => i.url)) === JSON.stringify(SERVICE_PAGE_SLUGS.map((s) => `${ORIGIN}/services/${s}`)), items.map((i) => i.url).join(' '));
  assert(items.map((i) => i.name).join('|') === SERVICE_PAGE_SLUGS.map((s) => DATA.services.find((x) => x.slug === s).title).join('|'), 'item names');
  assert(!files['_seo/services.html'].includes('"@type":"Service"') && !files['index.html'].includes('"@type":"Service"'), 'Service entities outside their own page');
  assert(seo.servicesJsonLd({ origin: ORIGIN, studioName: 'S', websiteName: 'W', person: { name: 'P' } }, []) === null, 'no services → no block');
});
await test('service pages: Service (canonical URL, stable @id, studio as provider) + BreadcrumbList Home → Services → service', () => {
  const ids = seo.jsonLdIds(ORIGIN);
  for (const slug of SERVICE_PAGE_SLUGS) {
    const f = `_seo/services/${slug}.html`;
    const [service, crumbs, org] = nodesOf(files[f]);
    const src = DATA.services.find((x) => x.slug === slug);
    assert(service['@type'] === 'Service' && service['@id'] === `${ORIGIN}/services/${slug}#service` && service['@id'] === ids.service(slug), `${slug} @id`);
    assert(service.url === `${ORIGIN}/services/${slug}` && service.url === canonicalOf(files[f]), `${slug} url ≠ canonical`);
    assert(service.name === src.title && service.description === src.summary && service.provider['@id'] === ids.organization, `${slug} fields`);
    assert(crumbs['@type'] === 'BreadcrumbList' && crumbs['@id'] === ids.serviceBreadcrumb(slug), `${slug} breadcrumb id`);
    assert(JSON.stringify(crumbs.itemListElement.map((i) => [i.name, i.item])) === JSON.stringify([['Home', `${ORIGIN}/`], ['Services', `${ORIGIN}/services`], [src.title, `${ORIGIN}/services/${slug}`]]), `${slug} breadcrumb`);
    assert(org['@type'] === 'Organization' && !isFull(org), `${slug} org stub`);
    for (const bad of ['offers', 'price', 'aggregateRating', 'review', 'areaServed', 'telephone']) assert(!JSON.stringify(service).includes(`"${bad}"`), `${slug}: ${bad}`);
  }
  const ctx = { origin: ORIGIN, studioName: 'S', websiteName: 'W', person: { name: 'P' } };
  assert(seo.serviceJsonLd(ctx, { slug: 'responsive-web-design', title: 'Merged' }) === null, 'merged service gets markup');
  assert(seo.serviceJsonLd(ctx, { slug: '../x', title: 'T' }) === null && seo.serviceJsonLd(ctx, { slug: 'ok', title: ' ' }) === null, 'invalid service gets markup');
});
await test('projects: CreativeWork + BreadcrumbList; demo/client wording kept; no client claim, live URL or draft', () => {
  const ids = seo.jsonLdIds(ORIGIN);
  const [work, crumbs, person] = nodesOf(files['_seo/projects/harbor-apartments.html']);
  assert(work['@type'] === 'CreativeWork' && work['@id'] === ids.work('harbor-apartments') && work.url === `${ORIGIN}/projects/harbor-apartments`, 'work ids');
  assert(work.name === 'Harbor <Apartments>' && work.description === 'Booking site & calendar.', 'work text');
  assert(work.image === 'https://abc.supabase.co/storage/v1/object/public/media/projects/a/cover.webp' && work.datePublished === '2026-11-27', 'image/date');
  assert(work.genre === 'Hospitality' && work.keywords === 'React' && work.creator['@id'] === ids.person, 'genre/keywords/creator');
  assert(work.disambiguatingDescription === seo.PROJECT_TYPE_HINTS.demo && /Not commissioned client work/.test(work.disambiguatingDescription), 'demo wording');
  assert(!JSON.stringify(work).includes('demo.example.com'), 'live/demo URL used');
  assert(crumbs['@type'] === 'BreadcrumbList' && crumbs.itemListElement.map((i) => i.item).join() === [`${ORIGIN}/`, `${ORIGIN}/projects`, `${ORIGIN}/projects/harbor-apartments`].join(), 'breadcrumb');
  assert(crumbs.itemListElement[2].name === work.name && crumbs.itemListElement[1].name === 'Projects', 'breadcrumb names');
  assert(person['@type'] === 'Person' && !isFull(person), 'person stub');
  const [client] = nodesOf(files['_seo/projects/studio-barber.html']);
  assert(client.disambiguatingDescription === seo.PROJECT_TYPE_HINTS.client && !('genre' in client) && !('image' in client) && !('keywords' in client), 'client project / optional fields');
  const allLd = pageFiles.map((f) => ldBlocks(files[f]).map((b) => b.raw).join('')).join('');
  assert(!allLd.includes('secret-draft') && !allLd.includes('SECRET') && !allLd.includes('passwd'), 'draft or unsafe slug in JSON-LD');
  assert(!/BreadcrumbList/.test(PLAIN_PAGES.concat(Object.keys(ENTITY_PAGES)).map((f) => files[f]).join('')), 'breadcrumbs outside project and service pages');
  assert(projectJsonLdNull(), 'invalid slug must give no block');
});
function projectJsonLdNull() {
  return seo.projectJsonLd({ origin: ORIGIN, studioName: 'S', websiteName: 'W', person: { name: 'P' } }, { slug: '../x', title: 'T' }) === null;
}
await test('JSON-LD matches the visible page (H1, description, service headings)', () => {
  const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const body = (f) => files[f].slice(files[f].indexOf('<div id="root">'));
  for (const slug of ['harbor-apartments', 'studio-barber']) {
    const f = `_seo/projects/${slug}.html`;
    const [work] = nodesOf(files[f]);
    assert(unescape(body(f).match(/<h1>([^<]*)<\/h1>/)[1]) === work.name, `${slug}: name ≠ H1`);
    assert(body(f).includes(`<p>${seo.escapeHtml(work.description)}</p>`), `${slug}: description not visible`);
  }
  const person = nodesOf(files['_seo/about.html'])[0];
  assert(unescape(body('_seo/about.html').match(/<h1>([^<]*)<\/h1>/)[1]).startsWith(`${person.name}. ${person.jobTitle}`), 'about H1');
  for (const it of nodesOf(files['_seo/services.html'])[0].itemListElement) {
    const href = it.url.slice(ORIGIN.length);
    assert(body('_seo/services.html').includes(`<a href="${href}">${seo.escapeHtml(it.name)}</a>`), `service ${it.name} not linked`);
  }
  for (const slug of SERVICE_PAGE_SLUGS) {
    const f = `_seo/services/${slug}.html`;
    const [service] = nodesOf(files[f]);
    assert(unescape(body(f).match(/<h1>([^<]*)<\/h1>/)[1]) === service.name, `${slug}: name ≠ H1`);
    assert(body(f).includes(`<p>${seo.escapeHtml(service.description)}</p>`), `${slug}: summary not visible`);
  }
});
await test('injection: a hostile service title stays data (no early </script>, value preserved)', () => {
  for (const f of ['_seo/services.html', '_seo/services/custom-web-apps.html']) {
    const html = files[f];
    assert(!html.includes('</script><script>alert(1)'), `${f}: raw </script> in the page`);
    assert(count(html, /<\/script>/g) === count(html, /<script\b/g), `${f}: script tags unbalanced`);
  }
  const n = nodesOf(files['_seo/services/custom-web-apps.html']).find((x) => x['@type'] === 'Service');
  assert(n.name === DATA.services[1].title && n.description === 'Tailored & "safe".', 'value changed');
  const item = nodesOf(files['_seo/services.html'])[0].itemListElement.find((x) => x.url.endsWith('/custom-web-apps'));
  assert(item.name === DATA.services[1].title, 'list value changed');
});
await test('minimal data (no settings, profile or content): still valid, no empty properties', () => {
  const minimal = buildSite({ template: TEMPLATE, data: { settings: null, profile: null, projects: [], services: [] }, origin: ORIGIN });
  for (const f of ['index.html', '_seo/about.html']) {
    const errors = validateLd(f, minimal.files[f], ORIGIN);
    assert(errors.length === 0 && ldBlocks(minimal.files[f]).length === 1, `${f}: ${errors.join('; ')}`);
  }
  const org = nodesOf(minimal.files['index.html'])[1];
  assert(!('logo' in org) && !('email' in org), 'logo/email invented');
  assert(!minimal.files['_seo/services.html'].includes('ld+json'), 'services block without services');
});

// ── Sitemap function ────────────────────────────────────────────────
console.log('\nSitemap function');
await test('lists static pages, active service pages and published projects only, with real lastmod values', () => {
  const xml = sitemapFn.renderSitemap(ORIGIN, DATA);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const expected = [
    ...seo.PUBLIC_ROUTES.map((r) => seo.canonicalUrl(ORIGIN, r.path)),
    ...SERVICE_PAGE_SLUGS.map((s) => `${ORIGIN}/services/${s}`),
    `${ORIGIN}/projects/harbor-apartments`, `${ORIGIN}/projects/studio-barber`, `${ORIGIN}/projects/noir-lounge-shisha-bar`,
  ];
  assert(JSON.stringify(locs) === JSON.stringify(expected), locs.join(' '));
  assert(xml.includes(`<loc>${ORIGIN}/</loc>\n    <lastmod>2026-11-30</lastmod>`), 'home lastmod = settings');
  assert(xml.includes(`<loc>${ORIGIN}/projects</loc>\n    <lastmod>2026-11-28</lastmod>`), 'projects lastmod = latest published project');
  assert(xml.includes(`<loc>${ORIGIN}/services</loc>\n    <lastmod>2026-11-26</lastmod>`), 'services lastmod');
  assert(xml.includes(`<loc>${ORIGIN}/services/website-design</loc>\n    <lastmod>2026-11-25</lastmod>`), 'service page lastmod');
  assert(!xml.includes('responsive-web-design') && !xml.includes('elora-wedding'), 'merged service or draft project listed');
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
    if (u === `${ORIGIN}/_seo/pages.json`) return new Response(JSON.stringify({ projects: ['harbor-apartments'], services: ['website-design'] }), { status: 200 });
    calls.push({ url: u, headers: init?.headers });
    const body = u.includes('site_settings') ? [{ updated_at: '2026-11-30T10:00:00Z' }] : u.includes('profiles') ? [{ updated_at: '2026-11-29T00:00:00Z' }]
      : u.includes('projects')
        ? [{ slug: 'harbor-apartments', status: 'published', updated_at: '2026-11-28T00:00:00Z' }, { slug: 'published-after-build', status: 'published', updated_at: '2026-12-01T00:00:00Z' }]
        : [{ slug: 'website-design', updated_at: '2026-11-25T00:00:00Z' }, { slug: 'service-after-build', updated_at: '2026-12-02T00:00:00Z' }, { slug: 'responsive-web-design', updated_at: '2026-11-20T00:00:00Z' }];
    return new Response(JSON.stringify(body), { status: 200 });
  };
  try {
    const res = await sitemapFn.default();
    const xml = await res.text();
    assert(res.status === 200 && /application\/xml/.test(res.headers.get('content-type')), `status ${res.status}`);
    assert(xml.includes(`${ORIGIN}/projects/harbor-apartments`), 'project missing');
    assert(!xml.includes('published-after-build'), 'lists a project whose page is not built yet (would be a 404)');
    assert(xml.includes(`<loc>${ORIGIN}/services/website-design</loc>`), 'service page missing');
    assert(!xml.includes('service-after-build') && !xml.includes('responsive-web-design'), 'lists a service page that is not built, or a merged service');
    assert(xml.includes(`<loc>${ORIGIN}/services</loc>\n    <lastmod>2026-12-02</lastmod>`), '/services lastmod reflects every published service');
    assert(calls.find((c) => c.url.includes('/services?')).url.includes('is_published=eq.true'), 'service published filter missing');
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
  [`/services/${route.validService}`, 200, `_seo/services/${route.validService}.html`],
  ['/services/unpublished-service', 404, '404.html'],
  ['/services/responsive-web-design', 301, '/services/website-design'],
  ['/services/responsive-web-design/', 301, '/services/website-design'],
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
function checkRoutes(label, fileSet, redirectsText, { validProject, validService }, read, origin = ORIGIN) {
  const route = netlify(fileSet, redirectsText);
  for (const [path, status, served] of routeTable({ validProject, validService })) {
    const r = route(path.split('?')[0]);
    assert(!r.loop, `${label} ${path}: redirect loop to ${r.location}`);
    if (status === 301) assert(r.status === 301 && r.location === served, `${label} ${path}: got ${r.status} ${r.served ?? r.location}`);
    else assert(r.status === status && r.served === served, `${label} ${path}: got ${r.status} ${r.served ?? r.location}`);
  }
  // Both URL variants answer 200 (no redirect, no loop) with the same page, whose canonical URL
  // has no trailing slash. The home page's canonical keeps its single slash.
  const pages = ['/', '/about', '/projects', '/services', '/process', '/contact', '/privacy', `/projects/${validProject}`, `/services/${validService}`];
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
  for (const p of ['/projects/nonexistent-project/', '/projects/secret-draft/', '/no-such-page/', '/services/web-design/', '/services/unpublished-service/']) {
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
  checkRoutes('fixture', fileSet, `${STATIC_REDIRECTS}\n${site.rewrites.join('\n')}`, { validProject: 'harbor-apartments', validService: 'website-design' }, (f) => files[f]);
});
const dist = join(root, 'dist');
const realBuild = existsSync(join(dist, '_redirects')) && existsSync(join(dist, '_seo'));
await test('real dist/ build (if present): same routing guarantees with the generated files', () => {
  if (!realBuild) return console.log('      (skipped: run npm run build first)');
  const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [relative(dist, join(d, n)).replaceAll('\\', '/')]));
  const fileSet = new Set(walk(dist));
  const valid = readdirSync(join(dist, '_seo/projects'))[0]?.replace(/\.html$/, '');
  assert(valid, 'no project page generated');
  assert(existsSync(join(dist, '_seo/services/website-design.html')), 'no Website Design service page generated');
  assert(!existsSync(join(dist, '_seo/services/responsive-web-design.html')), 'merged service page generated');
  assert(!fileSet.has('sitemap.xml'), 'static sitemap.xml would shadow the function');
  // The build's origin (VITE_SITE_URL) as written to robots.txt; a local build uses a local origin.
  const builtOrigin = readFileSync(join(dist, 'robots.txt'), 'utf8').match(/^Sitemap: (\S+)\/sitemap\.xml$/m)?.[1];
  assert(builtOrigin, 'dist/robots.txt has no absolute Sitemap line');
  checkRoutes('dist', fileSet, readFileSync(join(dist, '_redirects'), 'utf8'), { validProject: valid, validService: 'website-design' }, (f) => readFileSync(join(dist, f), 'utf8'), builtOrigin);
});

await test('real dist/ build (if present): JSON-LD valid on every public page, none on 404/app shell, entities defined once', () => {
  if (!realBuild) return console.log('      (skipped: run npm run build first)');
  const builtOrigin = readFileSync(join(dist, 'robots.txt'), 'utf8').match(/^Sitemap: (\S+)\/sitemap\.xml$/m)?.[1];
  const projectFiles = readdirSync(join(dist, '_seo/projects')).map((n) => `_seo/projects/${n}`);
  const serviceFiles = readdirSync(join(dist, '_seo/services')).map((n) => `_seo/services/${n}`);
  const read = (f) => readFileSync(join(dist, f), 'utf8');
  const errors = [];
  const full = new Map();
  if (serviceFiles.length !== 7) errors.push(`${serviceFiles.length} service pages (expected 7)`);
  for (const f of [...Object.keys(ENTITY_PAGES), ...projectFiles, ...serviceFiles]) {
    const html = read(f);
    if (ldBlocks(html).length !== 1) errors.push(`${f}: ${ldBlocks(html).length} JSON-LD blocks`);
    errors.push(...validateLd(f, html, builtOrigin));
    for (const n of nodesOf(html)) if (n['@id'] && isFull(n)) full.set(n['@id'], [...(full.get(n['@id']) ?? []), f]);
  }
  for (const f of [...PLAIN_PAGES, '404.html', 'app.html']) if (read(f).includes('application/ld+json')) errors.push(`${f} has JSON-LD`);
  for (const [id, where] of full) if (where.length > 1) errors.push(`${id} in full on ${where.join(', ')}`);
  for (const f of projectFiles) {
    const work = nodesOf(read(f)).find((n) => n['@type'] === 'CreativeWork');
    if (!work?.disambiguatingDescription || !Object.values(seo.PROJECT_TYPE_HINTS).includes(work.disambiguatingDescription)) errors.push(`${f}: project type wording missing`);
  }
  assert(errors.length === 0, errors.join('\n      '));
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
