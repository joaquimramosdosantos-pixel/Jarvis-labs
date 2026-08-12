import Link from 'next/link';

export type CrmOption = { id: string; label: string };

export function CrmHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.22em] text-cyan-300">{eyebrow}</p>
        <h1 className="mt-3 font-[var(--font-display)] text-4xl font-semibold tracking-tight">
          {title}
        </h1>
        <p className="mt-2 max-w-2xl text-slate-500">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return (
    <div className="rounded-xl border border-dashed p-8 text-center">
      <p className="text-sm font-medium text-slate-300">{title}</p>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
    </div>
  );
}

export function Pagination({
  slug,
  path,
  page,
  total,
  pageSize,
  query,
}: {
  slug: string;
  path: string;
  page: number;
  total: number;
  pageSize: number;
  query: Record<string, string | undefined>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (target: number) => {
    const params = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => value && params.set(key, value));
    params.set('page', String(target));
    return `/app/${slug}/crm/${path}?${params.toString()}`;
  };
  return (
    <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Paginação">
      <Link
        aria-disabled={page <= 1}
        className={page <= 1 ? 'pointer-events-none text-slate-700' : 'text-cyan-200'}
        href={href(Math.max(1, page - 1))}
      >
        Anterior
      </Link>
      <span className="text-slate-500">
        Página {page} de {pages}
      </span>
      <Link
        aria-disabled={page >= pages}
        className={page >= pages ? 'pointer-events-none text-slate-700' : 'text-cyan-200'}
        href={href(Math.min(pages, page + 1))}
      >
        Próxima
      </Link>
    </nav>
  );
}

export function RecordCard({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string | null;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <article className="rounded-xl border p-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0">
          <h3 className="truncate font-medium text-slate-100">{title}</h3>
          {subtitle ? <p className="mt-1 truncate text-sm text-slate-500">{subtitle}</p> : null}
          {meta ? <div className="mt-3 text-xs text-slate-600">{meta}</div> : null}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap gap-3 text-xs">{actions}</div> : null}
      </div>
    </article>
  );
}
