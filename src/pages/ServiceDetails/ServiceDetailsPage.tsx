import { Link, Navigate, useParams } from 'react-router';
import { motion } from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, ChevronRight, Plus } from 'lucide-react';
import { Seo } from '@/components/common/Seo';
import { Button } from '@/components/common/Button';
import { Reveal } from '@/components/common/Reveal';
import { ServiceIcon } from '@/components/common/ServiceIcon';
import { CtaSection } from '@/components/common/CtaSection';
import { ErrorState, Skeleton } from '@/components/common/Feedback';
import { ProjectCard } from '@/components/projects/ProjectCard';
import { useAsync } from '@/hooks/useAsync';
import { getPublishedServicePage } from '@/services/studioServices';
import { isSelfExampleService, MERGED_SERVICES, serviceSeo, servicePath } from '@/lib/seo';
import { PROCESS_STAGES, serviceContactPath } from '@/lib/constants';
import { paragraphs } from '@/lib/utils';
import NotFoundPage from '@/pages/NotFound/NotFoundPage';

const EASE = [0.16, 1, 0.3, 1] as const;

function Breadcrumbs({ title }: { title: string }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
        <li>
          <Link to="/" className="transition-colors hover:text-fg">
            Home
          </Link>
        </li>
        <li aria-hidden>
          <ChevronRight className="size-3.5" />
        </li>
        <li>
          <Link to="/services" className="transition-colors hover:text-fg">
            Services
          </Link>
        </li>
        <li aria-hidden>
          <ChevronRight className="size-3.5" />
        </li>
        <li aria-current="page" className="text-fg">
          {title}
        </li>
      </ol>
    </nav>
  );
}

function ListBlock({ title, items, icon: Icon }: { title: string; items: string[]; icon: typeof Check }) {
  if (!items.length) return null;
  return (
    <Reveal as="section" className="border-t border-line pt-8">
      <h2 className="text-xl font-medium tracking-tight">{title}</h2>
      <ul className="mt-5 space-y-3">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-[16px] leading-relaxed text-muted">
            <Icon className="mt-1 size-4 shrink-0 text-accent" aria-hidden />
            {item}
          </li>
        ))}
      </ul>
    </Reveal>
  );
}

export default function ServiceDetailsPage() {
  const { slug = '' } = useParams();
  const merged = Object.hasOwn(MERGED_SERVICES, slug) ? MERGED_SERVICES[slug] : null;
  const { data, loading, error, publicError, reload } = useAsync(() => getPublishedServicePage(slug), [slug]);

  // A merged service lives on as part of another one (Netlify answers this URL with a 301 too).
  if (merged) return <Navigate to={servicePath(merged)} replace />;
  if (loading) {
    return (
      <div className="container-page pt-32 md:pt-44" aria-busy="true">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-8 h-16 w-2/3" />
        <Skeleton className="mt-4 h-6 w-1/2" />
        <Skeleton className="mt-14 h-48 w-full" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="container-page pt-32 md:pt-44">
        <ErrorState message={publicError} onRetry={reload} />
      </div>
    );
  }
  if (!data?.service) return <NotFoundPage message="This service does not exist or is no longer offered." />;

  const { service, related, projects } = data;
  const seo = serviceSeo(service);
  const description = paragraphs(service.description);
  const contact = serviceContactPath(service);
  const selfExample = isSelfExampleService(service.slug);

  return (
    <>
      <Seo title={seo.title} description={seo.description} />
      <article>
        <header className="container-page pt-28 md:pt-40">
          <Breadcrumbs title={service.title} />
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: EASE }}>
            <span className="mt-10 grid size-12 place-items-center rounded-lg border border-line-strong bg-card text-accent-2">
              <ServiceIcon name={service.icon} className="size-5" />
            </span>
            <h1 className="text-display mt-6 max-w-5xl">{service.title}</h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted md:text-xl">{service.summary}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Button to={contact} size="lg" arrow>
                Discuss this service
              </Button>
              <Button to="/services" size="lg" variant="secondary">
                All services
              </Button>
            </div>
          </motion.div>
        </header>

        <div className="container-page mt-16 grid gap-14 md:mt-24 lg:grid-cols-12">
          <div className="space-y-12 lg:col-span-8">
            {description.length > 0 && (
              <Reveal as="section" aria-labelledby="service-overview">
                <h2 id="service-overview" className="text-xl font-medium tracking-tight">
                  Overview
                </h2>
                <div className="prose-ek mt-5 text-[17px] leading-relaxed text-muted">
                  {description.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </Reveal>
            )}
            <ListBlock title="What's included" items={service.features} icon={Check} />
            <ListBlock title="Benefits" items={service.benefits} icon={Plus} />
          </div>

          <aside className="lg:col-span-4" aria-labelledby="service-process">
            <div className="rounded-[var(--radius-card)] border border-line bg-card p-6 md:p-7 lg:sticky lg:top-28">
              <h2 id="service-process" className="eyebrow">
                How it works
              </h2>
              <ol className="mt-5 space-y-3">
                {PROCESS_STAGES.map((stage, i) => (
                  <li key={stage.title} className="flex gap-3 text-sm leading-relaxed">
                    <span className="font-mono text-xs text-accent">{String(i + 1).padStart(2, '0')}</span>
                    <span>
                      <span className="text-fg">{stage.title}</span>
                      <span className="block text-muted">{stage.summary}</span>
                    </span>
                  </li>
                ))}
              </ol>
              <p className="mt-5 text-sm leading-relaxed text-muted">
                Scope, timeline and price are agreed in writing before any work begins.
              </p>
              <Link to="/process" className="group mt-5 inline-flex items-center gap-1.5 text-sm font-medium">
                See the full process
                <ArrowRight className="size-4 text-accent transition-transform group-hover:translate-x-1" aria-hidden />
              </Link>
            </div>
          </aside>
        </div>

        {(projects.length > 0 || selfExample) && (
          <section className="container-page mt-24" aria-labelledby="service-examples">
            <h2 id="service-examples" className="text-h2">
              Example projects
            </h2>
            {projects.length > 0 && (
              <div className="mt-10 grid gap-x-8 gap-y-14 md:grid-cols-2 lg:grid-cols-3">
                {projects.map((p, i) => (
                  <ProjectCard key={p.id} project={p} index={i} />
                ))}
              </div>
            )}
            {selfExample && (
              <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-muted">
                The EK Digital Studio website you are on is an example: I designed and built it to present my{' '}
                <Link to="/projects" className="text-fg underline underline-offset-4">
                  projects
                </Link>{' '}
                and services.
              </p>
            )}
          </section>
        )}

        {related.length > 0 && (
          <nav className="container-page mt-24" aria-labelledby="related-services">
            <h2 id="related-services" className="eyebrow">
              Related services
            </h2>
            <ul className="mt-6 grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
              {related.map((s) => (
                <li key={s.slug} className="bg-bg">
                  <Link to={servicePath(s.slug)} className="group flex h-full flex-col p-6 transition-colors hover:bg-card md:p-7">
                    <span className="flex items-start justify-between gap-4">
                      <span className="text-lg font-medium tracking-tight">{s.title}</span>
                      <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                    </span>
                    <span className="mt-1.5 text-sm leading-relaxed text-muted">{s.summary}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </article>
      <CtaSection
        title="Have a project like this in mind?"
        text="Tell me what you are planning. I will reply with questions, ideas and a clear next step."
      />
    </>
  );
}
