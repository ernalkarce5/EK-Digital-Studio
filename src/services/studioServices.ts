// Data access for the `services` table (the studio's service offerings).
import { db, publicDb } from '@/lib/supabase';
import { unwrap } from '@/lib/errors';
import { isActiveService, projectServiceSlugs, relatedServiceSlugs, serviceExampleSlugs, serviceProjectSlugs } from '@/lib/seo';
import { listPublishedProjectsBySlugs } from '@/services/projects';
import type { ProjectWithCategory, Service } from '@/types/database';

export type ServiceInput = Omit<Service, 'id' | 'created_at' | 'updated_at'>;
export type ServiceLink = Pick<Service, 'slug' | 'title' | 'summary'>;

/** Published services that have their own page (merged services are left out). */
export async function listPublishedServices(): Promise<Service[]> {
  const res = await publicDb().from('services').select('*').eq('is_published', true).order('display_order');
  return (unwrap(res) as Service[]).filter((s) => isActiveService(s.slug));
}

async function listPublishedServiceLinks(): Promise<ServiceLink[]> {
  const res = await publicDb().from('services').select('slug, title, summary').eq('is_published', true).order('display_order');
  return (unwrap(res) as ServiceLink[]).filter((s) => isActiveService(s.slug));
}

export interface ServicePageResult {
  service: Service | null;
  related: ServiceLink[];
  projects: ProjectWithCategory[];
}

/** A published service with its related services and example projects (published only). */
export async function getPublishedServicePage(slug: string): Promise<ServicePageResult> {
  if (!isActiveService(slug)) return { service: null, related: [], projects: [] };
  const [serviceRes, links] = await Promise.all([
    publicDb().from('services').select('*').eq('is_published', true).eq('slug', slug).maybeSingle(),
    listPublishedServiceLinks(),
  ]);
  const service = unwrap(serviceRes) as Service | null;
  if (!service) return { service: null, related: [], projects: [] };
  const bySlug = new Map(links.map((s) => [s.slug, s]));
  const related = relatedServiceSlugs(slug, [...bySlug.keys()]).map((s) => bySlug.get(s)!);
  // Only the configured example slugs are requested; RLS returns published projects only.
  const candidates = serviceExampleSlugs(slug);
  const found = candidates.length ? await listPublishedProjectsBySlugs(candidates) : [];
  const projects = serviceProjectSlugs(slug, found.map((p) => p.slug)).map((s) => found.find((p) => p.slug === s)!);
  return { service, related, projects };
}

/** Published services that list this project as an example. */
export async function listServicesForProject(projectSlug: string): Promise<ServiceLink[]> {
  const links = await listPublishedServiceLinks();
  const bySlug = new Map(links.map((s) => [s.slug, s]));
  return projectServiceSlugs(projectSlug, [...bySlug.keys()]).map((s) => bySlug.get(s)!);
}

export async function listAllServices(): Promise<Service[]> {
  const res = await db().from('services').select('*').order('display_order').order('title');
  return unwrap(res) as Service[];
}

export async function createService(input: ServiceInput): Promise<Service> {
  return unwrap(await db().from('services').insert(input).select('*').single()) as Service;
}

export async function updateService(id: string, input: Partial<ServiceInput>): Promise<Service> {
  return unwrap(await db().from('services').update(input).eq('id', id).select('*').single()) as Service;
}

export async function deleteService(id: string): Promise<void> {
  const rows = unwrap(await db().from('services').delete().eq('id', id).select('id')) as { id: string }[];
  if (!rows.length) throw new Error('The service could not be deleted (not found or not permitted).');
}
