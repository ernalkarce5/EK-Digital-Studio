import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';
import type { MockSupabase } from './mock-supabase';
// The real generator and shared SEO module (same code the production build uses).
import { buildSite } from '../../scripts/prerender.mjs';
import { PAGE_SEO } from '../../src/lib/seo';

const ORIGIN = 'http://localhost:4174'; // VITE_SITE_URL of the e2e build
const TEMPLATE = readFileSync(join(process.cwd(), 'dist-e2e', 'index.html'), 'utf8');

/** Generates the static pages from the SAME data the mock backend serves. */
function generate(mock: MockSupabase) {
  const db = mock.db as unknown as Record<string, Array<Record<string, unknown>>>;
  // The build reads projects with their category embedded (categories RLS: published only).
  const category = (id: unknown) => db.categories.find((c) => c.id === id && c.is_published !== false);
  return buildSite({
    template: TEMPLATE,
    data: {
      settings: db.site_settings[0],
      profile: db.profiles.find((p) => p.is_public) ?? null,
      projects: db.projects
        .filter((p) => p.status === 'published')
        .map((p) => ({ ...p, category: category(p.category_id) ? { name: category(p.category_id)?.name } : null })),
      services: db.services.filter((s) => s.is_published),
    },
    origin: ORIGIN,
    supabaseUrl: 'http://mock-supabase.test',
    bucket: 'media',
  }) as { files: Record<string, string>; rewrites: string[] };
}

const fileFor = (path: string) => (path === '/' ? 'index.html' : `_seo${path === '/projects' ? '/projects' : path}.html`);
const read = async (page: Page) =>
  page.evaluate(() => ({
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute('content'),
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    robots: document.querySelector('meta[name="robots"]')?.getAttribute('content'),
    ogImage: document.querySelector('meta[property="og:image"]')?.getAttribute('content'),
    ogUrl: document.querySelector('meta[property="og:url"]')?.getAttribute('content'),
    h1: [...document.querySelectorAll('h1')].map((h) => (h.textContent ?? '').replace(/\s+/g, ' ').trim()),
    prerendered: !!document.querySelector('[data-prerendered]'),
  }));
const staticValues = (html: string) => {
  const get = (re: RegExp) => html.match(re)?.[1]?.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  return {
    title: get(/<title>([^<]*)<\/title>/),
    description: get(/<meta name="description" content="([^"]*)"/),
    canonical: get(/<link rel="canonical" href="([^"]*)"/),
    robots: get(/<meta name="robots" content="([^"]*)"/),
    ogImage: get(/<meta property="og:image" content="([^"]*)"/),
    h1: get(/<h1>([^<]*)<\/h1>/),
  };
};

test.describe('Static SEO HTML and the running app', () => {
  for (const path of ['/', '/about', '/projects', '/projects/harbor-apartments', '/services', '/services/website-design', '/process', '/contact', '/privacy']) {
    test(`${path}: the app starts from the generated HTML and keeps identical metadata`, async ({ page, mock, consoleErrors }) => {
      const { files } = generate(mock);
      const html = files[fileFor(path)];
      expect(html, `generated ${fileFor(path)}`).toBeTruthy();
      const before = staticValues(html);
      expect(before.canonical).toBe(`${ORIGIN}${path === '/' ? '/' : path}`);
      expect(before.robots).toBe('index, follow');

      // Serve the generated file for this URL, as Netlify's rewrite does.
      await page.route(`${ORIGIN}${path}`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
      await page.goto(path);
      await expect(page.locator('[data-prerendered]')).toHaveCount(0); // React replaced the fallback
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForTimeout(400);
      const after = await read(page);

      expect(after.title).toBe(before.title);
      expect(after.description).toBe(before.description);
      expect(after.canonical).toBe(before.canonical);
      expect(after.ogUrl).toBe(before.canonical);
      expect(after.robots).toBe(before.robots);
      expect(after.ogImage).toBe(before.ogImage);
      expect(after.h1).toHaveLength(1);
      expect(after.h1[0]).toBe(before.h1); // the fallback H1 is the visible H1
      expect(consoleErrors).toEqual([]);
    });
  }

  test('the 404 page boots the app (status set by Netlify) and is noindex', async ({ page, mock }) => {
    const { files } = generate(mock);
    await page.route(`${ORIGIN}/projects/nonexistent-project`, (r) => r.fulfill({ status: 404, contentType: 'text/html', body: files['404.html'] }));
    const res = await page.goto('/projects/nonexistent-project');
    expect(res?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: PAGE_SEO.notFound.heading })).toBeVisible();
    expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex, nofollow');
  });

  test('canonical is normalised at runtime: no trailing slash, no query string', async ({ page, mock }) => {
    void mock;
    await page.goto('/about/?utm_source=newsletter#team');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(`${ORIGIN}/about`);
    await page.goto('/projects?category=web');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe(`${ORIGIN}/projects`);
  });

  test('the questionnaire and app routes never receive public SEO metadata', async ({ page, mock }) => {
    const { files } = generate(mock);
    for (const f of Object.keys(files)) expect(files[f]).not.toContain('/questionnaire');
    await page.goto('/questionnaire');
    await expect(page.getByRole('heading', { name: 'Open the link from your message' })).toBeVisible();
    expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex, nofollow');
    expect(await page.locator('link[rel="canonical"]').count()).toBe(0);
    expect(await page.locator('script[type="application/ld+json"]').count()).toBe(0);
  });
});

// ── Structured data (JSON-LD) in the running app ────────────────────
type LdNode = Record<string, unknown> & { '@type': string; '@id'?: string };
const ldOf = async (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => ({
      path: s.getAttribute('data-seo-path'),
      text: s.textContent ?? '',
      inHead: s.parentElement === document.head,
    })),
  );
const serve = async (page: Page, path: string, html: string, headers: Record<string, string> = {}) =>
  page.route(`${ORIGIN}${path}`, (r) => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', headers, body: html }));

test.describe('Structured data (JSON-LD)', () => {
  for (const path of ['/', '/about', '/services', '/services/booking-reservation-systems', '/projects/harbor-apartments']) {
    test(`${path}: JSON-LD is in the raw HTML, survives app start and matches the visible page`, async ({ page, mock, consoleErrors }) => {
      const { files } = generate(mock);
      const html = files[fileFor(path)];
      const raw = [...html.matchAll(/<script type="application\/ld\+json" data-seo-path="([^"]*)">([\s\S]*?)<\/script>/g)];
      expect(raw).toHaveLength(1);
      expect(raw[0][1]).toBe(path);

      await serve(page, path, html);
      await page.goto(path);
      await expect(page.locator('[data-prerendered]')).toHaveCount(0); // the app has started
      await page.waitForTimeout(400);
      const blocks = await ldOf(page);
      expect(blocks).toHaveLength(1);
      expect(blocks[0].inHead).toBe(true);
      expect(blocks[0].text).toBe(raw[0][2]); // untouched by the app
      const nodes = (JSON.parse(blocks[0].text) as { '@graph': LdNode[] })['@graph'];

      const h1 = ((await page.getByRole('heading', { level: 1 }).first().textContent()) ?? '').replace(/\s+/g, ' ').trim();
      if (path === '/projects/harbor-apartments') {
        const work = nodes.find((n) => n['@type'] === 'CreativeWork')!;
        expect(work.name).toBe(h1);
        await expect(page.getByText(String(work.description), { exact: true }).first()).toBeVisible();
        await expect(page.getByText(String(work.disambiguatingDescription), { exact: true }).first()).toBeVisible(); // demo hint shown on the page
        await expect(page.getByText(String(work.genre), { exact: true }).first()).toBeVisible();
        const crumbs = nodes.find((n) => n['@type'] === 'BreadcrumbList') as unknown as { itemListElement: Array<{ item: string }> };
        expect(crumbs.itemListElement.map((i) => i.item)).toEqual([`${ORIGIN}/`, `${ORIGIN}/projects`, `${ORIGIN}/projects/harbor-apartments`]);
        expect(work.url).toBe(await page.locator('link[rel="canonical"]').getAttribute('href'));
      }
      if (path === '/about') {
        const person = nodes.find((n) => n['@type'] === 'Person')!;
        expect(h1.startsWith(`${person.name}.`)).toBe(true);
        expect(h1).toContain(String(person.jobTitle));
        for (const url of person.sameAs as string[]) await expect(page.locator(`a[href="${url}"]`).first()).toBeAttached(); // the same profiles are linked
      }
      if (path === '/services') {
        // An ItemList of links to the service pages; the Service entities live on those pages.
        expect(nodes.filter((n) => n['@type'] === 'Service')).toHaveLength(0);
        const list = nodes.find((n) => n['@type'] === 'ItemList') as unknown as { itemListElement: Array<{ name: string; url: string }> };
        expect(list.itemListElement.map((i) => i.name)).not.toContain('Responsive Web Design'); // merged
        expect(list.itemListElement).toHaveLength(6);
        for (const it of list.itemListElement) {
          await expect(page.getByRole('heading', { name: it.name, exact: true }).first()).toBeVisible();
          await expect(page.locator(`a[href="${it.url.slice(ORIGIN.length)}"]`).first()).toBeAttached(); // linked on the page
        }
      }
      if (path === '/services/booking-reservation-systems') {
        const service = nodes.find((n) => n['@type'] === 'Service')!;
        expect(service.name).toBe(h1);
        expect(service.url).toBe(await page.locator('link[rel="canonical"]').getAttribute('href'));
        expect(service['@id']).toBe(`${ORIGIN}/services/booking-reservation-systems#service`);
        await expect(page.getByText(String(service.description), { exact: true }).first()).toBeVisible();
        const crumbs = nodes.find((n) => n['@type'] === 'BreadcrumbList') as unknown as { itemListElement: Array<{ name: string; item: string }> };
        expect(crumbs.itemListElement.map((i) => i.item)).toEqual([`${ORIGIN}/`, `${ORIGIN}/services`, `${ORIGIN}/services/booking-reservation-systems`]);
        // The visible breadcrumb shows the same trail.
        const nav = page.getByRole('navigation', { name: 'Breadcrumb' });
        for (const it of crumbs.itemListElement.slice(0, 2)) await expect(nav.getByRole('link', { name: it.name })).toBeVisible();
        await expect(nav.getByText(crumbs.itemListElement[2].name)).toBeVisible();
      }
      if (path === '/') {
        const org = nodes.find((n) => n['@type'] === 'Organization')!;
        const site = nodes.find((n) => n['@type'] === 'WebSite')!;
        expect(site.name).toBe(await page.locator('meta[property="og:site_name"]').getAttribute('content'));
        expect(org.email).toBe('hello@example.com');
        await expect(page.locator('a[href="mailto:hello@example.com"]').first()).toBeAttached();
        expect(JSON.stringify(nodes)).not.toMatch(/telephone|whatsapp|address|sameAs/);
      }
      expect(consoleErrors).toEqual([]);
    });
  }

  test('client-side navigation removes the JSON-LD of the page it was generated for', async ({ page, mock }) => {
    const { files } = generate(mock);
    await serve(page, '/projects/harbor-apartments', files['_seo/projects/harbor-apartments.html']);
    await page.goto('/projects/harbor-apartments');
    await expect(page.locator('[data-prerendered]')).toHaveCount(0);
    expect(await ldOf(page)).toHaveLength(1);
    await page.getByRole('link', { name: 'Back to Projects' }).click();
    await expect(page).toHaveURL(`${ORIGIN}/projects`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await ldOf(page)).toHaveLength(0);
  });

  test('navigating from a service page to a related service drops the first page JSON-LD', async ({ page, mock }) => {
    const { files } = generate(mock);
    expect(files['_seo/services/responsive-web-design.html']).toBeUndefined(); // merged: no page
    await serve(page, '/services/booking-reservation-systems', files['_seo/services/booking-reservation-systems.html']);
    await page.goto('/services/booking-reservation-systems');
    await expect(page.locator('[data-prerendered]')).toHaveCount(0);
    expect(await ldOf(page)).toHaveLength(1);
    await page.getByRole('navigation', { name: 'Related services' }).getByRole('link', { name: /Custom Web Applications/ }).click();
    await expect(page).toHaveURL(`${ORIGIN}/services/custom-web-applications`);
    await expect(page.getByRole('heading', { level: 1, name: 'Custom Web Applications' })).toBeVisible();
    expect(await ldOf(page)).toHaveLength(0);
  });

  test('a trailing-slash URL keeps its JSON-LD (same page)', async ({ page, mock }) => {
    const { files } = generate(mock);
    await serve(page, '/about/', files['_seo/about.html']);
    await page.goto('/about/');
    await expect(page.locator('[data-prerendered]')).toHaveCount(0);
    await page.waitForTimeout(400);
    expect(await ldOf(page)).toHaveLength(1);
  });

  test('with the production Content-Security-Policy: no violations, the app still starts', async ({ page, mock }) => {
    const { files } = generate(mock);
    // The exact CSP from netlify.toml. The e2e backend is a mock on http://mock-supabase.test, which
    // the production connect-src/img-src rightly refuse; those directives are not what JSON-LD could
    // affect, so violations are checked for script-src (inline and external scripts) only.
    const csp = readFileSync(join(process.cwd(), 'netlify.toml'), 'utf8').match(/Content-Security-Policy = "([^"]+)"/)?.[1] ?? '';
    expect(csp).toContain("script-src 'self'");
    const headerCsp = csp.replace(/;\s*upgrade-insecure-requests/, ''); // the e2e server is plain http on localhost
    await page.addInitScript(() => {
      (window as unknown as { __csp: string[] }).__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    for (const path of ['/', '/projects/harbor-apartments']) {
      await serve(page, path, files[fileFor(path)], { 'content-security-policy': headerCsp });
      await page.goto(path);
      await expect(page.locator('[data-prerendered]')).toHaveCount(0); // the module script ran under the CSP
      expect(await ldOf(page)).toHaveLength(1);
      const violations = await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp);
      expect(violations.filter((v) => v.startsWith('script-src'))).toEqual([]);
    }
  });
});
