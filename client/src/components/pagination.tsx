import Link from 'next/link';

/** Prev / next links that keep every other query param. Plain links: crawlable, no JS. */
export function Pagination({
  basePath,
  params,
  page,
  totalPages,
}: {
  basePath: string;
  params: Record<string, string | number | boolean | undefined>;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const href = (p: number) => {
    const sp = new URLSearchParams();
    const all: Record<string, string | number | boolean | undefined> = { ...params, page: p };
    for (const [k, v] of Object.entries(all)) {
      const s = v === undefined || v === false ? '' : String(v);
      if (s && !(k === 'page' && s === '1')) sp.set(k, s);
    }
    const s = sp.toString();
    return s ? `${basePath}?${s}` : basePath;
  };
  const link = 'rounded-full border border-border px-4 py-2 text-sm hover:border-accent';
  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-4">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" className={link}>
          ← Previous
        </Link>
      ) : (
        <span className={`${link} pointer-events-none opacity-40`} aria-hidden>
          ← Previous
        </span>
      )}
      <span className="text-sm text-muted" aria-current="page">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={href(page + 1)} rel="next" className={link}>
          Next →
        </Link>
      ) : (
        <span className={`${link} pointer-events-none opacity-40`} aria-hidden>
          Next →
        </span>
      )}
    </nav>
  );
}
