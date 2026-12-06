import { Link } from 'react-router';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Seo } from '@/components/common/Seo';
import { PAGE_SEO, servicePath } from '@/lib/seo';
import { PageHeader } from '@/components/common/PageHeader';
import { Button } from '@/components/common/Button';
import { Reveal } from '@/components/common/Reveal';
import { ServiceIcon } from '@/components/common/ServiceIcon';
import { CtaSection } from '@/components/common/CtaSection';
import { EmptyState, ErrorState, Skeleton } from '@/components/common/Feedback';
import { useAsync } from '@/hooks/useAsync';
import { listPublishedServices } from '@/services/studioServices';
import { serviceContactPath } from '@/lib/constants';
import { cn } from '@/lib/utils';
import type { Service } from '@/types/database';

/**
 * Presentation groups for the seeded services. Services added later in the
 * admin (unknown slugs) appear under "Other services", so nothing is hidden.
 */
const GROUPS = [
  {
    id: 'design',
    title: 'Design',
    text: 'Shaping how your website looks, reads and works on every screen.',
    slugs: ['website-design', 'website-redesign', 'portfolio-website-design'],
  },
  {
    id: 'build',
    title: 'Build',
    text: 'Turning approved designs into fast, reliable websites and applications.',
    slugs: ['website-development', 'booking-reservation-systems', 'custom-web-applications'],
  },
  {
    id: 'care',
    title: 'Care & support',
    text: 'Keeping things up to date and working after launch.',
    slugs: ['website-maintenance'],
  },
] as const;

function groupServices(services: Service[]) {
  const known = new Set<string>(GROUPS.flatMap((g) => [...g.slugs]));
  const groups = GROUPS.map((g) => ({
    id: g.id as string,
    title: g.title as string,
    text: g.text as string,
    items: services.filter((s) => (g.slugs as readonly string[]).includes(s.slug)),
  }));
  const other = services.filter((s) => !known.has(s.slug));
  if (other.length) groups.push({ id: 'other', title: 'Other services', text: 'Additional ways I can help.', items: other });
  return groups.filter((g) => g.items.length > 0);
}

/** One service: what it is, then the way to its own page (the full details live there). */
function ServiceCard({ service, index, wide }: { service: Service; index: number; wide: boolean }) {
  const included = service.features.slice(0, 3);
  return (
    <Reveal
      as="article"
      id={service.slug}
      data-service={service.slug}
      className={cn('scroll-mt-28 flex flex-col rounded-[var(--radius-card)] border border-line bg-card p-6 md:p-8', wide && 'lg:col-span-2')}
      innerClassName="flex h-full flex-col"
    >
      <div className="flex items-center justify-between">
        <span className="grid size-11 place-items-center rounded-lg border border-line-strong bg-bg text-accent-2">
          <ServiceIcon name={service.icon} className="size-5" />
        </span>
        <span className="font-mono text-xs text-subtle">{String(index + 1).padStart(2, '0')}</span>
      </div>
      <h3 className="mt-6 text-2xl font-medium tracking-tight">{service.title}</h3>
      <p className="mt-2 text-[17px] leading-relaxed text-fg/90">{service.summary}</p>
      {included.length > 0 && (
        <ul className="mt-5 space-y-1.5 text-[15px] text-muted" aria-label={`${service.title}: highlights`}>
          {included.map((f) => (
            <li key={f} className="flex gap-2.5">
              <span className="mt-2.5 size-1 shrink-0 rounded-full bg-accent" aria-hidden />
              {f}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto flex flex-wrap gap-3 pt-8">
        <Button to={servicePath(service.slug)} variant="primary" arrow aria-label={`View service: ${service.title}`}>
          View service
        </Button>
        <Button to={serviceContactPath(service)} variant="secondary">
          Discuss this service
        </Button>
      </div>
    </Reveal>
  );
}

export default function ServicesPage() {
  const { data, loading, error, publicError, reload } = useAsync(listPublishedServices, []);
  const services = data ?? [];
  const groups = groupServices(services);
  const order = new Map(services.map((s, i) => [s.id, i]));

  return (
    <>
      <Seo title={PAGE_SEO.services.title} description={PAGE_SEO.services.description} />
      <PageHeader
        eyebrow="Services"
        title={
          <>
            Web design and development <em>services</em>
          </>
        }
        description={PAGE_SEO.services.intro}
      >
        {services.length > 0 && (
          <nav aria-label="Services overview" className="mt-10">
            <ul className="flex flex-wrap gap-2">
              {services.map((s) => (
                <li key={s.id}>
                  <Link
                    to={servicePath(s.slug)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-sm transition-colors hover:border-line-strong hover:bg-card"
                  >
                    {s.title}
                    <ArrowUpRight className="size-3.5 text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </PageHeader>

      <div className="container-page mt-14 md:mt-20">
        {loading ? (
          <div className="grid gap-6 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-72 w-full" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={publicError} onRetry={reload} />
        ) : !services.length ? (
          <EmptyState title="Services are being updated" description="Please get in touch to discuss your project." />
        ) : (
          groups.map((g, gi) => (
            <section key={g.id} aria-labelledby={`group-${g.id}`} className={gi === 0 ? undefined : 'mt-24 md:mt-32'}>
              <Reveal className="mb-8 flex flex-col gap-2 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
                <h2 id={`group-${g.id}`} className="text-h2">
                  {g.title}
                </h2>
                <p className="max-w-md text-muted md:text-right">{g.text}</p>
              </Reveal>
              <div className="grid gap-6 lg:grid-cols-2">
                {g.items.map((s, i) => (
                  <ServiceCard key={s.id} service={s} index={order.get(s.id) ?? i} wide={g.items.length % 2 === 1 && i === g.items.length - 1} />
                ))}
              </div>
            </section>
          ))
        )}
        <p className="mt-12 text-sm text-muted">
          Final scope, timeline and pricing are always agreed in writing before work begins. See{' '}
          <Link to="/process" className="inline-flex items-center gap-1 text-fg underline underline-offset-4">
            how the process works <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>{' '}
          or browse{' '}
          <Link to="/projects" className="inline-flex items-center gap-1 text-fg underline underline-offset-4">
            example projects <ArrowRight className="size-3.5" aria-hidden />
          </Link>
          .
        </p>
      </div>

      <CtaSection
        title="Not sure which service fits?"
        text="Describe what you want to achieve. I will suggest the most sensible approach for your goals and budget."
      />
    </>
  );
}
