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
  return buildSite({
    template: TEMPLATE,
    data: {
      settings: db.site_settings[0],
      profile: db.profiles.find((p) => p.is_public) ?? null,
      projects: db.projects.filter((p) => p.status === 'published'),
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
  for (const path of ['/', '/about', '/projects', '/projects/harbor-apartments', '/services', '/process', '/contact', '/privacy']) {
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
  });
});
