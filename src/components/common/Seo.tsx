import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useSite } from '@/contexts/SiteContext';
import { mediaUrl } from '@/lib/storage';
import { buildMeta } from '@/lib/seo';

const SITE_URL = (import.meta.env.VITE_SITE_URL || '').replace(/\/$/, '');

function setMeta(attr: 'name' | 'property', key: string, content: string | null) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!content) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.rel = 'canonical';
    document.head.appendChild(el);
  }
  el.href = href;
}

/**
 * Per-page title, description, canonical URL and Open Graph / Twitter tags at runtime.
 * The values come from the shared builder in src/lib/seo.ts, which also produces the static
 * HTML generated at build time (scripts/prerender.mjs), so both always agree.
 * Pass `title` without the site name; it is appended automatically.
 */
export function Seo({
  title,
  description,
  image,
  type = 'website',
  noindex = false,
}: {
  title?: string;
  description?: string;
  /** Storage path or absolute URL. */
  image?: string | null;
  type?: 'website' | 'article';
  noindex?: boolean;
}) {
  const { settings } = useSite();
  const { pathname } = useLocation();

  useEffect(() => {
    const origin = SITE_URL || window.location.origin;
    const m = buildMeta({ path: pathname, title, description, image: mediaUrl(image), type, noindex }, settings, origin, mediaUrl(settings.og_image_path));

    document.title = m.title;
    setMeta('name', 'description', m.description);
    setMeta('name', 'robots', m.robots);
    setCanonical(m.canonical);
    setMeta('property', 'og:site_name', m.siteName);
    setMeta('property', 'og:type', m.type);
    setMeta('property', 'og:title', m.title);
    setMeta('property', 'og:description', m.description);
    setMeta('property', 'og:url', m.canonical);
    setMeta('property', 'og:image', m.image);
    setMeta('property', 'og:image:width', m.imageIsDefault ? '1200' : null);
    setMeta('property', 'og:image:height', m.imageIsDefault ? '630' : null);
    setMeta('property', 'og:locale', 'en_US');
    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', m.title);
    setMeta('name', 'twitter:description', m.description);
    setMeta('name', 'twitter:image', m.image);
  }, [title, description, image, type, noindex, pathname, settings]);

  return null;
}
