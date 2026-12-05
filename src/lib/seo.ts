/**
 * Single source of truth for public-page SEO.
 *
 * Used by:
 *  - the runtime <Seo /> component (src/components/common/Seo.tsx),
 *  - the build-time static HTML generator (scripts/prerender.mjs),
 *  - the dynamic sitemap (netlify/functions/sitemap.mts).
 *
 * Deliberately free of runtime imports, browser APIs and import.meta.env so Node can load it
 * directly (type stripping). The production origin is always passed in (VITE_SITE_URL), so a
 * future custom domain is a configuration change only.
 */

export interface SeoSettings {
  website_name: string;
  studio_name: string;
  tagline: string;
  description: string;
  seo_title: string;
  seo_description: string;
  og_image_path: string | null;
  hero_heading: string;
  hero_subheading: string;
}

/** Fallback texts (mirror the seed migration); used until/unless Site Settings are loaded. */
export const DEFAULT_SEO_SETTINGS: SeoSettings = {
  website_name: 'Ernal Karce',
  studio_name: 'EK Digital Studio',
  tagline: 'Web Developer & Digital Solutions Designer',
  description:
    'Ernal Karce designs and builds fast, considered websites and web applications for individuals, startups and growing businesses.',
  hero_heading: 'We Build Digital Experiences That Move Businesses Forward.',
  hero_subheading:
    'Design-led websites and web applications, built carefully from first sketch to launch, for people who want their online presence to work as hard as they do.',
  og_image_path: null,
  seo_title: 'Ernal Karce — EK Digital Studio',
  seo_description:
    'Web design and development studio of Ernal Karce. Websites, booking systems and custom web applications built with care.',
};

/** Main navigation (same order and labels as the site's navbar). */
export const MAIN_NAV: ReadonlyArray<{ to: string; label: string }> = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/projects', label: 'Projects' },
  { to: '/services', label: 'Services' },
  { to: '/process', label: 'Process' },
  { to: '/contact', label: 'Contact' },
];

export type PageKey ='home' | 'about' | 'projects' | 'services' | 'process' | 'contact' | 'privacy';

/** Indexable static public routes (project detail pages are added from published projects). */
export const PUBLIC_ROUTES: ReadonlyArray<{ key: PageKey; path: string }> = [
  { key: 'home', path: '/' },
  { key: 'about', path: '/about' },
  { key: 'projects', path: '/projects' },
  { key: 'services', path: '/services' },
  { key: 'process', path: '/process' },
  { key: 'contact', path: '/contact' },
  { key: 'privacy', path: '/privacy' },
];

/** Project types and the wording the project pages show for them (badge label + hint). */
export type ProjectKind = 'demo' | 'personal' | 'client';
export const PROJECT_TYPE_LABELS: Record<ProjectKind, string> = {
  demo: 'Demo Project',
  personal: 'Personal Project',
  client: 'Client Project',
};
export const PROJECT_TYPE_HINTS: Record<ProjectKind, string> = {
  demo: 'A concept built to demonstrate capabilities. Not commissioned client work.',
  personal: 'A self-initiated project.',
  client: 'Delivered for a real client.',
};

/** Social profiles that can be configured in Site Settings (display order). */
export const SOCIAL_KEYS = ['instagram', 'linkedin', 'github', 'x', 'behance', 'dribbble'] as const;
export type SocialKey = (typeof SOCIAL_KEYS)[number];

/** Never indexable, never in the sitemap or generated pages. */
export const PRIVATE_PATH_PREFIXES = ['/admin', '/moderator', '/questionnaire'] as const;
export const isPrivatePath = (path: string): boolean =>
  PRIVATE_PATH_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`));

/**
 * Titles, visible H1 text (plain) and meta descriptions of the static pages. The pages render
 * these same strings, so the generated HTML and the live page cannot drift apart.
 */
export const PAGE_SEO = {
  about: { title: 'About' },
  projects: {
    title: 'Projects',
    heading: 'Selected projects',
    intro:
      'Websites, booking systems and web applications. Each project is labelled as a client, personal or demo project, so you always know what you are looking at.',
    description:
      'Portfolio of websites, booking systems and web applications by Ernal Karce. Demo, personal and client projects are clearly labelled.',
  },
  services: {
    title: 'Services',
    heading: 'Services shaped around what you need',
    intro:
      'Every project is scoped individually. Start with the overview, then jump to the details of any service. Not sure which fits? Describe your goal and we will work it out together.',
    description: 'Website design, development, redesigns, responsive design, booking systems, custom web applications and maintenance.',
  },
  process: {
    title: 'Development Process',
    heading: 'How we work together',
    intro: 'A transparent, staged process: you always know what is happening, what comes next and what is expected from each side.',
    description: 'How a project with EK Digital Studio works: consultation, planning, design approval, development, testing and launch.',
  },
  contact: {
    title: 'Contact',
    heading: "Let's talk about your project",
    intro: 'Share a few details about what you are planning. The more context you give, the more useful my first reply will be.',
    description: 'Start a project with EK Digital Studio. Tell me about your website or web application.',
  },
  privacy: {
    title: 'Privacy Policy',
    heading: 'Privacy Policy',
    intro: 'What personal data this website collects, why, and what you can do about it. Written to be read, not skimmed past.',
  },
  notFound: {
    title: 'Page not found',
    heading: 'This page could not be found',
  },
} as const;

export const privacyDescription = (websiteName: string) => `How ${websiteName} handles personal data submitted through this website.`;
export const aboutDescription = (s: SeoSettings, profile: { short_intro?: string | null; professional_title?: string | null } | null, name: string) =>
  profile?.short_intro || `About ${name}, ${profile?.professional_title || s.tagline}.`;

// ── URL helpers ─────────────────────────────────────────────────────

export const normalizeOrigin = (origin: string): string => origin.trim().replace(/\/+$/, '');

/** Path only, no query/hash, single slashes, no trailing slash (except the root). */
export function normalizePath(path: string): string {
  let p = (path || '/').split(/[?#]/)[0] || '/';
  if (!p.startsWith('/')) p = `/${p}`;
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

export const canonicalUrl = (origin: string, path: string): string => {
  const p = normalizePath(path);
  return `${normalizeOrigin(origin)}${p === '/' ? '/' : p}`;
};

/** Public Supabase Storage URL for a media path (absolute URLs pass through). */
export function mediaPublicUrl(supabaseUrl: string, bucket: string, path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (!supabaseUrl) return null;
  return `${normalizeOrigin(supabaseUrl)}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** Meta descriptions: whitespace collapsed, at most `max` characters, cut at a word boundary. */
export function truncateDescription(text: string, max = 160): string {
  const t = (text || '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:–—-]+$/, '')}…`;
}

// ── Metadata ────────────────────────────────────────────────────────

export interface MetaInput {
  path: string;
  /** Page title without the site name (omit on the home page). */
  title?: string;
  description?: string | null;
  /** Absolute image URL (resolve storage paths with mediaPublicUrl first). */
  image?: string | null;
  type?: 'website' | 'article';
  noindex?: boolean;
}

export interface PageMeta {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  siteName: string;
  type: 'website' | 'article';
  image: string;
  /** True when the image is the built-in 1200×630 share image (its size is known). */
  imageIsDefault: boolean;
  lang: 'en';
}

export const defaultShareImage = (origin: string) => `${normalizeOrigin(origin)}/og-image.png`;

export function buildMeta(input: MetaInput, s: SeoSettings, origin: string, siteImage: string | null = null): PageMeta {
  const siteTitle = s.seo_title || `${s.website_name} — ${s.studio_name}`;
  const image = input.image || siteImage || defaultShareImage(origin);
  return {
    title: input.title ? `${input.title} — ${s.website_name}` : siteTitle,
    description: truncateDescription(input.description || s.seo_description || s.description),
    canonical: canonicalUrl(origin, input.path),
    robots: input.noindex ? 'noindex, nofollow' : 'index, follow',
    siteName: s.studio_name,
    type: input.type ?? 'website',
    image,
    imageIsDefault: image === defaultShareImage(origin),
    lang: 'en',
  };
}

// ── HTML rendering (build-time) ─────────────────────────────────────

export const escapeHtml = (value: string): string =>
  String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** The <head> tags for a page; the runtime <Seo /> sets exactly the same set. */
export function renderHeadTags(m: PageMeta): string {
  const tag = (attr: 'name' | 'property', key: string, value: string) => `<meta ${attr}="${key}" content="${escapeHtml(value)}" />`;
  return [
    `<title>${escapeHtml(m.title)}</title>`,
    tag('name', 'description', m.description),
    tag('name', 'robots', m.robots),
    `<link rel="canonical" href="${escapeHtml(m.canonical)}" />`,
    tag('property', 'og:site_name', m.siteName),
    tag('property', 'og:type', m.type),
    tag('property', 'og:title', m.title),
    tag('property', 'og:description', m.description),
    tag('property', 'og:url', m.canonical),
    tag('property', 'og:image', m.image),
    ...(m.imageIsDefault ? [tag('property', 'og:image:width', '1200'), tag('property', 'og:image:height', '630')] : []),
    tag('property', 'og:locale', 'en_US'),
    tag('name', 'twitter:card', 'summary_large_image'),
    tag('name', 'twitter:title', m.title),
    tag('name', 'twitter:description', m.description),
    tag('name', 'twitter:image', m.image),
  ].join('\n    ');
}

// ── Structured data (JSON-LD) ───────────────────────────────────────
//
// One <script type="application/ld+json"> per public page, written into the static HTML at
// build time. Each entity is described in full on ONE page and referenced elsewhere by @id with
// a minimal stub, so every reference resolves on the page itself:
//
//   /                  WebSite + Organization (full), Person (stub)
//   /about             Person (full), Organization (stub)
//   /services          one Service per published service, Organization (stub)
//   /projects/<slug>   CreativeWork + BreadcrumbList, Person (stub)
//
// Only real, public data (Site Settings, the public profile, published services and projects).
// Never: address, phone, WhatsApp, prices, offers, ratings, reviews or awards.

export type JsonLdNode = Record<string, unknown>;

export interface StructuredDataContext {
  origin: string;
  studioName: string;
  websiteName: string;
  description?: string | null;
  /** Absolute logo URL (resolve storage paths with mediaPublicUrl first). */
  logoUrl?: string | null;
  /** Public business email (Site Settings). */
  email?: string | null;
  person: {
    name: string;
    jobTitle?: string | null;
    description?: string | null;
    /** Absolute image URL. */
    imageUrl?: string | null;
    knowsAbout?: ReadonlyArray<string> | null;
    /** The person's own profiles (https only; use socialProfileUrls). */
    sameAs?: ReadonlyArray<string> | null;
  };
}

export interface StructuredService {
  slug: string;
  title: string;
  summary?: string | null;
}

export interface StructuredProject {
  slug: string;
  title: string;
  shortDescription?: string | null;
  /** Absolute cover image URL. */
  imageUrl?: string | null;
  publishedAt?: string | null;
  category?: string | null;
  technologies?: ReadonlyArray<string> | null;
  projectType?: string | null;
}

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

export const jsonLdIds = (origin: string) => {
  const o = normalizeOrigin(origin);
  return {
    website: `${o}/#website`,
    organization: `${o}/#organization`,
    person: `${o}/about#person`,
    service: (slug: string) => `${o}/services#${slug}`,
    work: (slug: string) => `${o}/projects/${slug}#work`,
    breadcrumb: (slug: string) => `${o}/projects/${slug}#breadcrumb`,
  };
};

/** Absolute https URL, or null (rejects javascript:, data:, relative and malformed values). */
export function httpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' && !!u.hostname ? u.href : null;
  } catch {
    return null;
  }
}

/** The configured social profile URLs, in display order: known keys and https URLs only. */
export function socialProfileUrls(links: unknown): string[] {
  if (!links || typeof links !== 'object') return [];
  const map = links as Record<string, unknown>;
  return SOCIAL_KEYS.map((k) => httpsUrl(map[k])).filter((u): u is string => !!u);
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : undefined);
const absolute = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined;
  } catch {
    return undefined;
  }
};
const isoDate = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);

/** Drops undefined/null/empty values so no property is ever emitted without real data. */
function compact(node: JsonLdNode): JsonLdNode {
  const out: JsonLdNode = {};
  for (const [k, v] of Object.entries(node)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v) && v.length === 0) continue;
    out[k] = v;
  }
  return out;
}

const organizationStub = (ctx: StructuredDataContext): JsonLdNode => ({
  '@type': 'Organization',
  '@id': jsonLdIds(ctx.origin).organization,
  name: ctx.studioName,
  url: canonicalUrl(ctx.origin, '/'),
});
const personStub = (ctx: StructuredDataContext): JsonLdNode => ({
  '@type': 'Person',
  '@id': jsonLdIds(ctx.origin).person,
  name: ctx.person.name,
  url: canonicalUrl(ctx.origin, '/about'),
});
const graph = (nodes: JsonLdNode[]): JsonLdNode => ({ '@context': 'https://schema.org', '@graph': nodes });

/** Home page: the website and the studio (Organization founded by the Person). */
export function homeJsonLd(ctx: StructuredDataContext): JsonLdNode {
  const id = jsonLdIds(ctx.origin);
  const email = text(ctx.email);
  return graph([
    compact({
      '@type': 'WebSite',
      '@id': id.website,
      url: canonicalUrl(ctx.origin, '/'),
      name: ctx.studioName,
      alternateName: ctx.websiteName && ctx.websiteName !== ctx.studioName ? ctx.websiteName : undefined,
      inLanguage: 'en',
      publisher: { '@id': id.organization },
    }),
    compact({
      ...organizationStub(ctx),
      logo: httpsUrl(ctx.logoUrl) ?? undefined,
      description: text(ctx.description),
      email: email && EMAIL_RE.test(email) ? email : undefined,
      founder: { '@id': id.person },
    }),
    personStub(ctx),
  ]);
}

/** About page: the Person (founder of, and working for, the studio) with their own profiles. */
export function aboutJsonLd(ctx: StructuredDataContext): JsonLdNode {
  const id = jsonLdIds(ctx.origin);
  const knowsAbout = [...new Set((ctx.person.knowsAbout ?? []).map(text).filter((t): t is string => !!t))];
  return graph([
    compact({
      ...personStub(ctx),
      jobTitle: text(ctx.person.jobTitle),
      description: text(ctx.person.description),
      image: absolute(ctx.person.imageUrl),
      knowsAbout,
      sameAs: [...new Set((ctx.person.sameAs ?? []).map(httpsUrl).filter((u): u is string => !!u))],
      worksFor: { '@id': id.organization },
    }),
    organizationStub(ctx),
  ]);
}

/** Services page: one Service per published service (anchored at /services#<slug>). */
export function servicesJsonLd(ctx: StructuredDataContext, services: ReadonlyArray<StructuredService>): JsonLdNode | null {
  const id = jsonLdIds(ctx.origin);
  const seen = new Set<string>();
  const nodes = services
    .filter((s) => typeof s.slug === 'string' && SLUG_RE.test(s.slug) && text(s.title) && !seen.has(s.slug) && seen.add(s.slug))
    .map((s) =>
      compact({
        '@type': 'Service',
        '@id': id.service(s.slug),
        url: `${canonicalUrl(ctx.origin, '/services')}#${s.slug}`,
        name: text(s.title),
        description: text(s.summary),
        provider: { '@id': id.organization },
      }),
    );
  return nodes.length ? graph([...nodes, organizationStub(ctx)]) : null;
}

/**
 * Project page: the portfolio piece as a CreativeWork, plus its breadcrumb trail.
 * The project type is stated with the same hint the page shows (e.g. demo: "Not commissioned
 * client work"); no client, sponsor or funder is ever claimed, and the live/demo URL is not used.
 */
export function projectJsonLd(ctx: StructuredDataContext, project: StructuredProject): JsonLdNode | null {
  if (!SLUG_RE.test(project.slug) || !text(project.title)) return null;
  const id = jsonLdIds(ctx.origin);
  const url = canonicalUrl(ctx.origin, `/projects/${project.slug}`);
  const kind = project.projectType as ProjectKind;
  const keywords = [...new Set((project.technologies ?? []).map(text).filter((t): t is string => !!t))].join(', ');
  return graph([
    compact({
      '@type': 'CreativeWork',
      '@id': id.work(project.slug),
      url,
      name: text(project.title),
      description: text(project.shortDescription),
      image: absolute(project.imageUrl),
      datePublished: isoDate(project.publishedAt),
      genre: text(project.category),
      keywords,
      disambiguatingDescription: Object.hasOwn(PROJECT_TYPE_HINTS, kind) ? PROJECT_TYPE_HINTS[kind] : undefined,
      creator: { '@id': id.person },
    }),
    {
      '@type': 'BreadcrumbList',
      '@id': id.breadcrumb(project.slug),
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: canonicalUrl(ctx.origin, '/') },
        { '@type': 'ListItem', position: 2, name: PAGE_SEO.projects.title, item: canonicalUrl(ctx.origin, '/projects') },
        { '@type': 'ListItem', position: 3, name: text(project.title), item: url },
      ],
    },
    personStub(ctx),
  ]);
}

/**
 * JSON for a <script> element: `<`, `>` and `&` become </>/& (so "</script>" or
 * "<!--" in any value cannot end or alter the element), and U+2028/U+2029 are escaped too.
 * The result is still exactly the same JSON value when parsed.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

/** The <script> tag; data-seo-path lets the app remove it after client-side navigation. */
export function renderJsonLd(data: JsonLdNode | null, path: string): string {
  if (!data) return '';
  return `<script type="application/ld+json" data-seo-path="${escapeHtml(normalizePath(path))}">${serializeJsonLd(data)}</script>`;
}
