/** Types for scripts/prerender.mjs (used by the e2e tests). */
export interface PrerenderData {
  settings: Record<string, unknown> | null;
  profile: Record<string, unknown> | null;
  projects: Array<Record<string, unknown>>;
  services: Array<Record<string, unknown>>;
}

export function buildSite(input: {
  template: string;
  data: PrerenderData;
  origin: string;
  supabaseUrl?: string;
  bucket?: string;
}): { files: Record<string, string>; rewrites: string[] };
