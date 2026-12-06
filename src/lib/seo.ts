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
  hero_heading: 'Websites and web applications that move your business forward.',
  hero_subheading:
    "I'm Ernal Karce, founder of EK Digital Studio. I design and build fast, responsive websites, booking systems and custom web applications, from the first sketch to launch.",
  og_image_path: null,
  seo_title: 'Custom Website Design & Development — EK Digital Studio',
  seo_description:
    'EK Digital Studio is the web design and development studio of Ernal Karce: custom websites, booking systems and web applications, from sketch to launch.',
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
  projects: {
    title: 'Web Design & Development Portfolio',
    heading: 'Website and web application projects',
    intro:
      'Websites, booking systems and web applications. Each project is labelled as a client, personal or demo project, so you always know what you are looking at.',
    description:
      'Website and web application projects for restaurants, barbershops, gyms, car rental and more, each labelled as a client, personal or demo project.',
  },
  services: {
    title: 'Web Design & Development Services',
    heading: 'Web design and development services',
    intro:
      'Every project is scoped individually. Choose a service to see what it includes, how it works and related projects. Not sure which fits? Describe your goal and we will work it out together.',
    description:
      'Website design, development, redesigns, booking systems, custom web applications and maintenance, planned and built by Ernal Karce at EK Digital Studio.',
  },
  process: {
    title: 'Web Design & Development Process',
    heading: 'My web design and development process',
    intro: 'A transparent, staged process: you always know what is happening, what comes next and what is expected from each side.',
    description:
      'How a website project with EK Digital Studio works: consultation, written proposal, design approval, development, testing and launch.',
  },
  contact: {
    title: 'Start Your Website Project',
    heading: "Let's talk about your project",
    intro: 'Share a few details about what you are planning. The more context you give, the more useful my first reply will be.',
    description:
      'Tell me about the website, booking system or web application you are planning, and I will reply with questions or suggested next steps.',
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

export const privacyDescription = (studioName: string) => `How ${studioName} handles personal data submitted through this website.`;
export const aboutTitle = (name: string) => `About ${name}, Web Developer`;
export const aboutDescription = (s: SeoSettings, name: string) =>
  `${name} is a web developer and the founder of ${s.studio_name}, designing and building modern, responsive websites and web applications.`;

// ── Service landing pages (/services/<slug>) ────────────────────────
//
// The service texts (title, summary, description, benefits, what's included) are managed in the
// admin. What the database does not model lives here: the search title and description of each
// service page, the example projects it links to and its related services. Links are always
// filtered against PUBLISHED services and projects before they are shown.

/** Services merged into another one: never listed, no page; the URL redirects (public/_redirects). */
export const MERGED_SERVICES: Readonly<Record<string, string>> = {
  'responsive-web-design': 'website-design',
};

export const isServiceSlug = (slug: unknown): slug is string => typeof slug === 'string' && SLUG_RE.test(slug);
/** A service that has its own page: a safe slug that has not been merged into another service. */
export const isActiveService = (slug: unknown): slug is string => isServiceSlug(slug) && !Object.hasOwn(MERGED_SERVICES, slug);
export const servicePath = (slug: string) => `/services/${slug}`;

export interface ServicePageConfig {
  /** Search title (the site suffix is appended). */
  title: string;
  description: string;
  /** Example project slugs, in display order. */
  projects: ReadonlyArray<string>;
  /** Related service slugs, in display order. */
  related: ReadonlyArray<string>;
  /** This website itself is the example (portfolio websites). */
  selfExample?: boolean;
}

export const SERVICE_PAGES: Readonly<Record<string, ServicePageConfig>> = {
  'website-design': {
    title: 'Website Design Services',
    description:
      'Custom website design: page structure, responsive desktop and mobile layouts, typography and an interactive prototype you approve before development.',
    projects: ['shrek-s-bbq-premium-restaurant-website', 'elora-wedding', 'noir-lounge-shisha-bar'],
    related: ['website-development', 'website-redesign', 'portfolio-website-design'],
  },
  'website-development': {
    title: 'Website Development Services',
    description:
      'Website development with modern tools: responsive front-end builds, contact and enquiry forms, basic on-page SEO and content management where needed.',
    projects: ['shrek-s-bbq-premium-restaurant-website', 'nexora-gaming-center', 'veloradrive-rent-a-car'],
    related: ['website-design', 'booking-reservation-systems', 'website-maintenance'],
  },
  'website-redesign': {
    title: 'Website Redesign Services',
    description:
      'Website redesign that starts with a review of your current site, plans the content and URL migration and sets up redirects for changed URLs.',
    projects: [],
    related: ['website-design', 'website-development', 'website-maintenance'],
  },
  'booking-reservation-systems': {
    title: 'Online Booking & Reservation Systems',
    description:
      'Online booking systems for appointments, rentals and reservations: an availability calendar, validated booking forms and an admin view to manage bookings.',
    projects: ['blackstyle-barbershop', 'veloradrive-rent-a-car', 'restaurant-premium-restaurant-website-reservation-system', 'noir-lounge-shisha-bar'],
    related: ['custom-web-applications', 'website-development'],
  },
  'custom-web-applications': {
    title: 'Custom Web Application Development',
    description:
      'Custom web applications shaped around your workflow: dashboards, client portals and data tools with user roles, delivered in clear, reviewable stages.',
    projects: ['restaurant-premium-restaurant-website-reservation-system', 'veloradrive-rent-a-car'],
    related: ['booking-reservation-systems', 'website-development'],
  },
  'website-maintenance': {
    title: 'Website Maintenance Services',
    description:
      'Website maintenance after launch: dependency and security updates, content updates, bug fixes and performance checks, on terms agreed in advance.',
    projects: [],
    related: ['website-redesign', 'website-development'],
  },
  'portfolio-website-design': {
    title: 'Portfolio Website Design',
    description:
      'Portfolio website design and development for freelancers and creatives: project galleries, individual project pages, a contact form and a responsive layout.',
    projects: [],
    related: ['website-design', 'website-development'],
    selfExample: true,
  },
};

const servicePageConfig = (slug: string): ServicePageConfig | undefined =>
  Object.hasOwn(SERVICE_PAGES, slug) ? SERVICE_PAGES[slug] : undefined;

/** Search title and description of a service page (a service added later in the admin uses its own texts). */
export function serviceSeo(service: { slug: string; title: string; summary?: string | null }): { title: string; description: string } {
  const c = servicePageConfig(service.slug);
  return { title: c?.title ?? service.title, description: c?.description ?? service.summary ?? '' };
}

/** The configured example project slugs of a service (not yet checked against published projects). */
export const serviceExampleSlugs = (slug: string): string[] => [...(servicePageConfig(slug)?.projects ?? [])];

/** Published example projects of a service, in configured order. */
export function serviceProjectSlugs(slug: string, publishedProjects: ReadonlyArray<string>): string[] {
  return (servicePageConfig(slug)?.projects ?? []).filter((p) => publishedProjects.includes(p));
}

/** Published, active related services of a service, in configured order. */
export function relatedServiceSlugs(slug: string, publishedServices: ReadonlyArray<string>): string[] {
  return (servicePageConfig(slug)?.related ?? []).filter((s) => s !== slug && isActiveService(s) && publishedServices.includes(s));
}

/** Published, active services that list a project as an example (shown on the project page). */
export function projectServiceSlugs(projectSlug: string, publishedServices: ReadonlyArray<string>): string[] {
  return Object.entries(SERVICE_PAGES)
    .filter(([slug, c]) => c.projects.includes(projectSlug) && isActiveService(slug) && publishedServices.includes(slug))
    .map(([slug]) => slug);
}

export const isSelfExampleService = (slug: string): boolean => !!servicePageConfig(slug)?.selfExample;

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
  /** Page title without the studio name, which is appended (omit on the home page). */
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
    title: input.title ? `${input.title} — ${s.studio_name}` : siteTitle,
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
//   /services          ItemList linking to the service pages (no Service entities)
//   /services/<slug>   Service + BreadcrumbList, Organization (stub)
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
    serviceList: `${o}/services#list`,
    service: (slug: string) => `${o}/services/${slug}#service`,
    serviceBreadcrumb: (slug: string) => `${o}/services/${slug}#breadcrumb`,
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

const breadcrumbList = (ctx: StructuredDataContext, id: string, trail: ReadonlyArray<[string, string]>): JsonLdNode => ({
  '@type': 'BreadcrumbList',
  '@id': id,
  itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: canonicalUrl(ctx.origin, path) })),
});

/**
 * Services overview: a list of links to the service pages. Each Service is described only on its
 * own page, so the overview does not repeat (or contradict) them.
 */
export function servicesJsonLd(ctx: StructuredDataContext, services: ReadonlyArray<StructuredService>): JsonLdNode | null {
  const seen = new Set<string>();
  const items = services
    .filter((s) => isActiveService(s.slug) && text(s.title) && !seen.has(s.slug) && seen.add(s.slug))
    .map((s, i) => ({ '@type': 'ListItem', position: i + 1, name: text(s.title), url: canonicalUrl(ctx.origin, servicePath(s.slug)) }));
  return items.length ? graph([{ '@type': 'ItemList', '@id': jsonLdIds(ctx.origin).serviceList, name: PAGE_SEO.services.heading, itemListElement: items }]) : null;
}

/** Service page: the Service (provided by the studio) and its breadcrumb trail. */
export function serviceJsonLd(ctx: StructuredDataContext, service: StructuredService): JsonLdNode | null {
  if (!isActiveService(service.slug) || !text(service.title)) return null;
  const id = jsonLdIds(ctx.origin);
  const path = servicePath(service.slug);
  return graph([
    compact({
      '@type': 'Service',
      '@id': id.service(service.slug),
      url: canonicalUrl(ctx.origin, path),
      name: text(service.title),
      description: text(service.summary),
      provider: { '@id': id.organization },
    }),
    breadcrumbList(ctx, id.serviceBreadcrumb(service.slug), [
      ['Home', '/'],
      ['Services', '/services'],
      [text(service.title) as string, path],
    ]),
    organizationStub(ctx),
  ]);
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
    breadcrumbList(ctx, id.breadcrumb(project.slug), [
      ['Home', '/'],
      ['Projects', '/projects'],
      [text(project.title) as string, `/projects/${project.slug}`],
    ]),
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
