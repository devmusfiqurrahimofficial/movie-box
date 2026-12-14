'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ErrorNote, ghostButtonClass, inputClass, Spinner } from '@/components/admin/ui';
import { adminFetch, AdminApiError, useAdminData } from '@/lib/admin-client';
import type { LinkList } from '@/lib/types';

type Filter = '' | 'true' | 'false';

export default function LinksPage() {
  const [page, setPage] = useState(1);
  const [published, setPublished] = useState<Filter>('');
  const { data, error, loading, reload } = useAdminData<LinkList>(
    `/admin/links?page=${page}${published ? `&published=${published}` : ''}`,
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function act(key: string, run: () => Promise<unknown>) {
    setBusy(key);
    setActionError(null);
    try {
      await run();
      await reload();
    } catch (e) {
      setActionError((e as AdminApiError).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-2xl font-bold">Links</h1>
        <label className="flex items-center gap-2 text-sm text-muted">
          Show
          <select
            value={published}
            onChange={(e) => {
              setPublished(e.target.value as Filter);
              setPage(1);
            }}
            className={inputClass}
          >
            <option value="">All</option>
            <option value="true">Published</option>
            <option value="false">Drafts</option>
          </select>
        </label>
        <Link href="/admin/links/new" className={ghostButtonClass}>
          + Add title
        </Link>
      </div>

      <ErrorNote message={error ?? actionError} />
      {loading && !data ? (
        <Spinner />
      ) : data && data.results.length === 0 ? (
        <p className="text-muted">No titles yet.</p>
      ) : (
        data && (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface text-muted">
                <tr>
                  <th scope="col" className="px-4 py-2 font-medium">Title</th>
                  <th scope="col" className="px-4 py-2 font-medium">Links</th>
                  <th scope="col" className="px-4 py-2 font-medium">Status</th>
                  <th scope="col" className="px-4 py-2 font-medium">Updated</th>
                  <th scope="col" className="px-4 py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.results.map((r) => {
                  const key = `${r.mediaType}-${r.tmdbId}`;
                  const q = `?mediaType=${r.mediaType}`;
                  const name = r.title ?? `${r.mediaType} #${r.tmdbId}`;
                  return (
                    <tr key={key}>
                      <td className="px-4 py-2">
                        <Link href={`/admin/links/${r.tmdbId}${q}`} className="font-medium hover:text-accent-hover">
                          {name}
                        </Link>
                        <span className="ml-2 text-xs uppercase text-muted">{r.mediaType}</span>
                      </td>
                      <td className="px-4 py-2">{r.links.length}</td>
                      <td className="px-4 py-2">
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={r.published}
                            disabled={busy === key || (!r.published && r.links.length === 0)}
                            onChange={(e) =>
                              act(key, () =>
                                adminFetch(`/admin/links/${r.tmdbId}/publish${q}`, {
                                  method: 'PATCH',
                                  body: JSON.stringify({ published: e.target.checked }),
                                }),
                              )
                            }
                            className="size-4 accent-accent"
                          />
                          <span className={r.published ? 'text-ok' : 'text-muted'}>
                            {r.published ? 'Published' : 'Draft'}
                          </span>
                          <span className="sr-only"> — {name}</span>
                        </label>
                      </td>
                      <td className="px-4 py-2 text-muted">{new Date(r.updatedAt).toLocaleDateString()}</td>
                      <td className="px-4 py-2 text-right">
                        <button
                          type="button"
                          disabled={busy === key}
                          onClick={() => {
                            if (window.confirm(`Delete all links for “${name}”?`))
                              void act(key, () => adminFetch(`/admin/links/${r.tmdbId}${q}`, { method: 'DELETE' }));
                          }}
                          className="text-sm text-accent-hover hover:underline disabled:opacity-50"
                        >
                          Delete<span className="sr-only"> {name}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      )}

      {data && data.totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-center gap-4 text-sm">
          <button type="button" className={ghostButtonClass} disabled={page <= 1} onClick={() => setPage(page - 1)}>
            ← Previous
          </button>
          <span className="text-muted">Page {data.page} of {data.totalPages}</span>
          <button type="button" className={ghostButtonClass} disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>
            Next →
          </button>
        </nav>
      )}
    </div>
  );
}
