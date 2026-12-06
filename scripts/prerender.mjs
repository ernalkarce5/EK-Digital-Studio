// Build-time static HTML for public routes (runs after `vite build`).
//
// Writes, into dist/:
//   index.html               home page (correct head + semantic content fallback)
//   _seo/<page>.html         about, projects, services, process, contact, privacy
//   _seo/projects/<slug>.html one per PUBLISHED project
//   _seo/services/<slug>.html one per PUBLISHED service (merged services excepted)
//   404.html                 served by Netlify with HTTP 404 for unknown URLs (boots the app)
//   app.html                 the untouched app shell for /admin, /moderator and /questionnaire
//   _redirects               public/_redirects + one rewrite per generated page
//   robots.txt               Sitemap: line made absolute (the sitemap itself is a function)
//
// Public pages also carry their JSON-LD structured data (src/lib/seo.ts); the 404 page and the
// app shell never do.
// Every value comes from src/lib/seo.ts (the same builder the runtime <Seo /> uses) and from
// the same public data the pages display, read with the public anon key (RLS: published only).
// React replaces the fallback content when it starts (createRoot), so nothing is hydrated.
//
//   node --experimental-strip-types scripts/prerender.mjs
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  aboutDescription,
  aboutJsonLd,
  aboutTitle,
  buildMeta,
  DEFAULT_SEO_SETTINGS,
  escapeHtml,
  homeJsonLd,
  isActiveService,
  isSelfExampleService,
  MAIN_NAV,
  mediaPublicUrl,
  PAGE_SEO,
  privacyDescription,
  projectJsonLd,
  projectServiceSlugs,
  PUBLIC_ROUTES,
  renderHeadTags,
  relatedServiceSlugs,
  renderJsonLd,
  serviceJsonLd,
  serviceProjectSlugs,
  servicePath,
  serviceSeo,
  servicesJsonLd,
  socialProfileUrls,
} from '../src/lib/seo.ts';

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Removes the template's generic title/description/Open Graph/Twitter tags. */
function stripHeadMeta(html) {
  return html
    .replace(/[ \t]*<title>[\s\S]*?<\/title>\s*\n?/, '')
    .replace(/[ \t]*<meta (?:name|property)="(?:description|robots|og:[^"]+|twitter:[^"]+)"[^>]*>\s*\n?/g, '')
    .replace(/[ \t]*<link rel="canonical"[^>]*>\s*\n?/g, '')
    .replace(/[ \t]*<!-- \S+ is replaced at build time with VITE_SITE_URL[^>]*-->\s*\n?/, '');
}

function page(template, meta, bodyHtml, jsonLd = '') {
  const head = `  ${renderHeadTags(meta)}${jsonLd ? `\n    ${jsonLd}` : ''}\n    <noscript><style>#ek-splash{display:none}</style></noscript>\n  </head>`;
  return stripHeadMeta(template)
    .replace('</head>', head)
    .replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
}

const nav = (studio) =>
  `<header><a href="/">${escapeHtml(studio)}</a><nav aria-label="Main">${MAIN_NAV.map((n) => `<a href="${n.to}">${escapeHtml(n.label)}</a>`).join(' ')}</nav></header>`;
const shell = (studio, main) => `<div data-prerendered="true">${nav(studio)}<main id="main">${main}</main></div>`;
const p = (text) => (text ? `<p>${escapeHtml(text)}</p>` : '');
/** Paragraphs split on blank lines, exactly like the pages (paragraphs() in src/lib/utils.ts). */
const paras = (text) => String(text ?? '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean).map(p).join('');
const list = (items) => (Array.isArray(items) && items.length ? `<ul>${items.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>` : '');
const links = (items) => (items.length ? `<ul>${items.map(([href, label]) => `<li><a href="${href}">${escapeHtml(label)}</a></li>`).join('')}</ul>` : '');

/**
 * Pure: returns { files: { [path]: content }, rewrites: string[] }.
 * data = { settings, profile, projects, services } (projects/services already published-only).
 */
export function buildSite({ template, data, origin, supabaseUrl = '', bucket = 'media' }) {
  const s = { ...DEFAULT_SEO_SETTINGS, ...(data.settings ?? {}) };
  const media = (path) => mediaPublicUrl(supabaseUrl, bucket, path);
  const siteImage = media(s.og_image_path);
  const meta = (input) => buildMeta(input, s, origin, siteImage);
  const studio = s.studio_name;
  const profile = data.profile ?? null;
  const name = profile?.full_name || s.website_name;
  const projects = (data.projects ?? []).filter((x) => x.status === undefined || x.status === 'published').filter((x) => SLUG.test(x.slug));
  // Merged services (e.g. responsive-web-design) have no page: their URL redirects to the service they joined.
  const services = (data.services ?? []).filter((x) => isActiveService(x.slug));
  const serviceSlugs = services.map((x) => x.slug);
  const projectSlugs = projects.map((x) => x.slug);
  const serviceBySlug = new Map(services.map((x) => [x.slug, x]));
  const projectBySlug = new Map(projects.map((x) => [x.slug, x]));

  // Structured data context: only public Site Settings and the public profile. The social links in
  // Site Settings are the founder's personal profiles, so they belong to the Person (sameAs).
  // No phone or WhatsApp number, no address.
  const ld = {
    origin,
    studioName: studio,
    websiteName: s.website_name,
    description: s.description,
    logoUrl: media(s.logo_path),
    email: s.contact_email ?? null,
    person: {
      name,
      jobTitle: profile?.professional_title || s.tagline,
      description: profile?.short_intro || null,
      imageUrl: media(profile?.avatar_path),
      knowsAbout: Array.isArray(profile?.technologies) ? profile.technologies : [],
      sameAs: socialProfileUrls(s.social_links),
    },
  };
  const jsonLd = {
    home: renderJsonLd(homeJsonLd(ld), '/'),
    about: renderJsonLd(aboutJsonLd(ld), '/about'),
    services: renderJsonLd(servicesJsonLd(ld, services.map((x) => ({ slug: x.slug, title: x.title, summary: x.summary }))), '/services'),
  };

  const files = {};
  const rewrites = [];
  const add = (urlPath, file, html) => {
    files[file] = html;
    if (urlPath !== '/') rewrites.push(`${urlPath}  /${file}  200`);
  };

  const bodies = {
    home: `<h1>${escapeHtml(s.hero_heading)}</h1>${p(s.hero_subheading)}`,
    about: `<h1>${escapeHtml(`${name}. ${profile?.professional_title || s.tagline}`)}</h1>${p(profile?.short_intro)}`,
    projects:
      `<h1>${escapeHtml(PAGE_SEO.projects.heading)}</h1>${p(PAGE_SEO.projects.intro)}` +
      (projects.length
        ? `<ul>${projects.map((x) => `<li><a href="/projects/${x.slug}">${escapeHtml(x.title)}</a>${p(x.short_description)}</li>`).join('')}</ul>`
        : ''),
    services:
      `<h1>${escapeHtml(PAGE_SEO.services.heading)}</h1>${p(PAGE_SEO.services.intro)}` +
      (services.length
        ? `<ul>${services.map((x) => `<li><a href="${servicePath(x.slug)}">${escapeHtml(x.title)}</a>${p(x.summary)}</li>`).join('')}</ul>`
        : ''),
    process: `<h1>${escapeHtml(PAGE_SEO.process.heading)}</h1>${p(PAGE_SEO.process.intro)}`,
    contact: `<h1>${escapeHtml(PAGE_SEO.contact.heading)}</h1>${p(PAGE_SEO.contact.intro)}`,
    privacy: `<h1>${escapeHtml(PAGE_SEO.privacy.heading)}</h1>${p(PAGE_SEO.privacy.intro)}`,
  };
  const metas = {
    home: meta({ path: '/' }),
    about: meta({ path: '/about', title: aboutTitle(name), description: aboutDescription(s, name), image: media(profile?.avatar_path) }),
    projects: meta({ path: '/projects', title: PAGE_SEO.projects.title, description: PAGE_SEO.projects.description }),
    services: meta({ path: '/services', title: PAGE_SEO.services.title, description: PAGE_SEO.services.description }),
    process: meta({ path: '/process', title: PAGE_SEO.process.title, description: PAGE_SEO.process.description }),
    contact: meta({ path: '/contact', title: PAGE_SEO.contact.title, description: PAGE_SEO.contact.description }),
    privacy: meta({ path: '/privacy', title: PAGE_SEO.privacy.title, description: privacyDescription(s.studio_name) }),
  };

  for (const r of PUBLIC_ROUTES) {
    const file = r.key === 'home' ? 'index.html' : `_seo/${r.key}.html`;
    add(r.path, file, page(template, metas[r.key], shell(studio, bodies[r.key]), jsonLd[r.key] ?? ''));
  }
  for (const x of projects) {
    const body =
      `<article><h1>${escapeHtml(x.title)}</h1>${p(x.short_description)}` +
      list(x.technologies) +
      paras(x.full_description) +
      links(projectServiceSlugs(x.slug, serviceSlugs).map((slug) => [servicePath(slug), serviceBySlug.get(slug).title])) +
      `<p><a href="/projects">All projects</a></p></article>`;
    const m = meta({ path: `/projects/${x.slug}`, title: x.title, description: x.short_description, image: media(x.cover_image_path), type: 'article' });
    const structured = projectJsonLd(ld, {
      slug: x.slug,
      title: x.title,
      shortDescription: x.short_description,
      imageUrl: media(x.cover_image_path),
      publishedAt: x.published_at,
      category: x.category?.name ?? null,
      technologies: x.technologies,
      projectType: x.project_type,
    });
    add(`/projects/${x.slug}`, `_seo/projects/${x.slug}.html`, page(template, m, shell(studio, body), renderJsonLd(structured, `/projects/${x.slug}`)));
  }

  for (const x of services) {
    const path = servicePath(x.slug);
    const seo = serviceSeo(x);
    const examples = serviceProjectSlugs(x.slug, projectSlugs).map((slug) => [`/projects/${slug}`, projectBySlug.get(slug).title]);
    const related = relatedServiceSlugs(x.slug, serviceSlugs).map((slug) => [servicePath(slug), serviceBySlug.get(slug).title]);
    const section = (title, html) => (html ? `<h2>${escapeHtml(title)}</h2>${html}` : '');
    const body =
      `<article><nav aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/services">Services</a></nav>` +
      `<h1>${escapeHtml(x.title)}</h1>${p(x.summary)}${paras(x.description)}` +
      section("What's included", list(x.features)) +
      section('Benefits', list(x.benefits)) +
      section('How it works', '<p>Scope, timeline and price are agreed in writing before any work begins. <a href="/process">See the full process</a>.</p>') +
      section('Example projects', links(examples)) +
      (isSelfExampleService(x.slug) ? p(`The ${studio} website you are on is an example: I designed and built it.`) : '') +
      section('Related services', links(related)) +
      `<p><a href="/contact">Discuss this service</a></p></article>`;
    const m = meta({ path, title: seo.title, description: seo.description });
    const structured = serviceJsonLd(ld, { slug: x.slug, title: x.title, summary: x.summary });
    add(path, `_seo${path}.html`, page(template, m, shell(studio, body), renderJsonLd(structured, path)));
  }

  // 404 (status set by Netlify); the app boots and renders its own not-found page.
  const notFound = meta({ path: '/404', title: PAGE_SEO.notFound.title, noindex: true });
  files['404.html'] = page(template, notFound, shell(studio, `<h1>${escapeHtml(PAGE_SEO.notFound.heading)}</h1><p><a href="/">Back to the home page</a></p>`))
    .replace(/<link rel="canonical"[^>]*>\s*/, '')
    .replace(/<meta property="og:url"[^>]*>\s*/, '');

  // Which project and service pages exist in this build: the sitemap function lists only these, so
  // it never advertises a URL that would answer 404 (public slugs only; disallowed in robots.txt).
  files['_seo/pages.json'] = `${JSON.stringify({ projects: projectSlugs, services: serviceSlugs })}\n`;

  // App shell for private routes: untouched template, never indexable.
  files['app.html'] = template.replace('</head>', '  <meta name="robots" content="noindex, nofollow" />\n  </head>');
  return { files, rewrites };
}

async function fetchPublicData(supabaseUrl, anonKey) {
  const get = async (path) => {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`${path.split('?')[0]}: HTTP ${res.status}`);
    return res.json();
  };
  const [settings, profiles, projects, services] = await Promise.all([
    get('site_settings?select=*&id=eq.1'),
    get('profiles?select=full_name,professional_title,short_intro,avatar_path,technologies,updated_at&is_public=eq.true&limit=1'),
    get('projects?select=slug,title,short_description,full_description,cover_image_path,technologies,project_type,published_at,status,updated_at,category:categories(name)&status=eq.published&order=display_order.asc,published_at.desc'),
    get('services?select=slug,title,summary,description,benefits,features,display_order,updated_at&is_published=eq.true&order=display_order.asc'),
  ]);
  return { settings: settings[0] ?? null, profile: profiles[0] ?? null, projects, services };
}

async function main() {
  const { loadEnv } = await import('vite');
  const env = { ...loadEnv('production', process.cwd(), 'VITE_'), ...process.env };
  const origin = (env.VITE_SITE_URL || '').replace(/\/$/, '');
  const supabaseUrl = (env.VITE_SUPABASE_URL || '').replace(/\/$/, '');
  const anonKey = env.VITE_SUPABASE_ANON_KEY || '';
  const bucket = env.VITE_SUPABASE_MEDIA_BUCKET || 'media';
  const dist = join(process.cwd(), 'dist');
  if (!existsSync(join(dist, 'index.html'))) {
    console.error('[prerender] dist/index.html not found. Run vite build first.');
    process.exit(1);
  }
  if (!origin) {
    console.error('[prerender] VITE_SITE_URL is required (absolute canonical URLs).');
    process.exit(1);
  }

  const configured = !!supabaseUrl && !!anonKey && !supabaseUrl.includes('your-project-ref');
  let data = { settings: null, profile: null, projects: [], services: [] };
  if (configured) {
    try {
      data = await fetchPublicData(supabaseUrl, anonKey);
    } catch (err) {
      // Never deploy a site whose project pages silently disappeared: fail the build instead
      // (Netlify keeps the previous deploy live).
      console.error(`[prerender] Could not read public content from Supabase (${err.message}). Build stopped.`);
      process.exit(1);
    }
  } else {
    console.warn('[prerender] Supabase is not configured: generating pages from default texts, without projects.');
  }

  const template = readFileSync(join(dist, 'index.html'), 'utf8');
  const { files, rewrites } = buildSite({ template, data, origin, supabaseUrl, bucket });
  rmSync(join(dist, '_seo'), { recursive: true, force: true });
  rmSync(join(dist, 'sitemap.xml'), { force: true }); // served by netlify/functions/sitemap.mts
  for (const [file, html] of Object.entries(files)) {
    mkdirSync(dirname(join(dist, file)), { recursive: true });
    writeFileSync(join(dist, file), html);
  }

  // Netlify rules: the static part (public/_redirects, copied by Vite) first, then the rewrites.
  const redirectsPath = join(dist, '_redirects');
  const base = existsSync(redirectsPath) ? readFileSync(redirectsPath, 'utf8').trimEnd() : '';
  writeFileSync(redirectsPath, `${base}\n\n# Generated by scripts/prerender.mjs: public pages → static HTML\n${rewrites.join('\n')}\n`);

  const robotsPath = join(dist, 'robots.txt');
  writeFileSync(robotsPath, readFileSync(robotsPath, 'utf8').replace(/^Sitemap:.*$/m, `Sitemap: ${origin}/sitemap.xml`));

  console.log(`[prerender] ${Object.keys(files).length} files: ${rewrites.length} public pages (${data.projects.length} projects, ${JSON.parse(files['_seo/pages.json']).services.length} services), 404.html, app.html.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
