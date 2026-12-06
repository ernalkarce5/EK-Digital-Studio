/**
 * GET /sitemap.xml — always current, without rebuilding the site.
 *
 * Reads ONLY public data with the public anon key (RLS returns published rows only):
 * no service-role key, no private routes, no drafts, no questionnaire links.
 * Static routes come from the shared SEO module; lastmod is included only where a real
 * timestamp exists (settings, profile, services, projects).
 *
 * Netlify env (scope: Functions): VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (already set for
 * the site) and VITE_SITE_URL (falls back to Netlify's URL).
 */
import { canonicalUrl, escapeHtml, isActiveService, isPrivatePath, PUBLIC_ROUTES, servicePath } from '../../src/lib/seo.ts';

export const config = { path: '/sitemap.xml' };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
type Row = Record<string, unknown>;

const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);
const latest = (rows: Row[], key = 'updated_at') => rows.map((r) => day(r[key])).filter(Boolean).sort().pop();

export function renderSitemap(
  origin: string,
  data: { settings: Row | null; profile: Row | null; projects: Row[]; services: Row[]; servicesLastmod?: string },
): string {
  const projects = data.projects.filter((p) => (p.status === undefined || p.status === 'published') && typeof p.slug === 'string' && SLUG.test(p.slug));
  // Service pages: published services with their own page (merged services redirect instead).
  const services = data.services.filter((s) => (s.is_published === undefined || s.is_published === true) && isActiveService(s.slug));
  const lastmod: Record<string, string | undefined> = {
    '/': day(data.settings?.updated_at),
    '/about': day(data.profile?.updated_at),
    '/projects': latest(projects),
    '/services': data.servicesLastmod ?? latest(data.services),
  };
  const urls = [
    ...PUBLIC_ROUTES.map((r) => ({ loc: canonicalUrl(origin, r.path), lastmod: lastmod[r.path], path: r.path })),
    ...services.map((s) => ({ loc: canonicalUrl(origin, servicePath(String(s.slug))), lastmod: day(s.updated_at), path: servicePath(String(s.slug)) })),
    ...projects.map((p) => ({ loc: canonicalUrl(origin, `/projects/${p.slug}`), lastmod: day(p.updated_at), path: `/projects/${p.slug}` })),
  ].filter((u) => !isPrivatePath(u.path));
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>\n    <loc>${escapeHtml(u.loc)}</loc>\n${u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>\n` : ''}  </url>`).join('\n')}
</urlset>
`;
}

export default async function handler(): Promise<Response> {
  const env = process.env;
  const origin = (env.VITE_SITE_URL || env.URL || '').replace(/\/$/, '');
  const supabaseUrl = (env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').replace(/\/$/, '');
  const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '';
  const unavailable = () =>
    new Response('Sitemap temporarily unavailable.', { status: 503, headers: { 'retry-after': '600', 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });
  if (!origin || !supabaseUrl || !anonKey) return unavailable();

  const get = async (path: string): Promise<Row[]> => {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers: { apikey: anonKey, authorization: `Bearer ${anonKey}` }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Row[];
  };
  try {
    const [settings, profiles, projects, services] = await Promise.all([
      get('site_settings?select=updated_at&id=eq.1'),
      get('profiles?select=updated_at&is_public=eq.true&limit=1'),
      get('projects?select=slug,status,updated_at&status=eq.published&order=display_order.asc,published_at.desc'),
      get('services?select=slug,updated_at&is_published=eq.true&order=display_order.asc'),
    ]);
    // Only project and service pages that exist in the deployed build (one published after the
    // last build would answer 404 until the next deploy). Without the manifest, list all published.
    let built: { projects?: string[]; services?: string[] } | null = null;
    try {
      const res = await fetch(`${origin}/_seo/pages.json`, { signal: AbortSignal.timeout(4000) });
      if (res.ok) built = (await res.json()) as { projects?: string[]; services?: string[] };
    } catch {
      built = null;
    }
    const inBuild = (rows: Row[], list: string[] | undefined) => (list ? rows.filter((r) => list.includes(String(r.slug))) : rows);
    // The /services lastmod still reflects every published service (the overview lists them all).
    const servicePages = inBuild(services, built?.services);
    const xml = renderSitemap(origin, {
      settings: settings[0] ?? null,
      profile: profiles[0] ?? null,
      projects: inBuild(projects, built?.projects),
      services: servicePages,
      servicesLastmod: latest(services),
    });
    return new Response(xml, {
      status: 200,
      headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600, must-revalidate' },
    });
  } catch {
    // Never serve a partial sitemap (it would look like pages were removed).
    return unavailable();
  }
}
