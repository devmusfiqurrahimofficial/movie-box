'use client';

import Link from 'next/link';
import { ErrorNote, Spinner } from '@/components/admin/ui';
import { useAdminData } from '@/lib/admin-client';
import type { AdminStats } from '@/lib/types';

export default function DashboardPage() {
  const { data, error, loading } = useAdminData<AdminStats>('/admin/stats');
  if (loading) return <Spinner />;
  if (error || !data) return <ErrorNote message={error ?? 'Could not load stats.'} />;

  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-bold">Dashboard</h1>
      <dl className="grid gap-4 sm:grid-cols-3">
        {[
          ['Titles with links', data.titles],
          ['Published', data.publishedTitles],
          ['Total links', data.links],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-surface p-5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="mt-1 text-3xl font-bold">{Number(value).toLocaleString('en-US')}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="top">
          <h2 id="top" className="mb-3 text-lg font-semibold">Most viewed</h2>
          {data.topViewed.length === 0 ? (
            <p className="text-sm text-muted">No views yet.</p>
          ) : (
            <ol className="divide-y divide-border rounded-xl border border-border bg-surface">
              {data.topViewed.map((v) => (
                <li key={v.tmdbId} className="flex justify-between px-4 py-2 text-sm">
                  <Link href={`/movie/${v.tmdbId}`} className="hover:text-accent-hover">
                    {v.title ?? `#${v.tmdbId}`}
                  </Link>
                  <span className="text-muted">{v.count.toLocaleString('en-US')} views</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section aria-labelledby="recent">
          <h2 id="recent" className="mb-3 text-lg font-semibold">Recently updated</h2>
          {data.recent.length === 0 ? (
            <p className="text-sm text-muted">
              Nothing yet. <Link href="/admin/links/new" className="underline">Add a title</Link>.
            </p>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {data.recent.map((r) => (
                <li key={`${r.mediaType}-${r.tmdbId}`} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                  <Link href={`/admin/links/${r.tmdbId}?mediaType=${r.mediaType}`} className="truncate hover:text-accent-hover">
                    {r.title ?? `${r.mediaType} #${r.tmdbId}`}
                  </Link>
                  <span className={r.published ? 'text-ok' : 'text-muted'}>{r.published ? 'Published' : 'Draft'}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
