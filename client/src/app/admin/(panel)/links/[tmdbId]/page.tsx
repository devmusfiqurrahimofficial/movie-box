'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArchiveVideoEditor } from '@/components/admin/archive';
import { buttonClass, ErrorNote, ghostButtonClass, inputClass, Spinner } from '@/components/admin/ui';
import { adminFetch, AdminApiError, useAdminData } from '@/lib/admin-client';
import { validateRows, type LinkRow } from '@/lib/admin-rules';
import type { LinkEntry, MediaType } from '@/lib/types';

type Row = LinkRow;
const emptyRow = (): Row => ({ label: '', url: '', quality: '', size: '' });

export default function EditLinksPage() {
  const router = useRouter();
  const id = Number(useParams<{ tmdbId: string }>().tmdbId);
  const mediaType: MediaType = useSearchParams().get('mediaType') === 'tv' ? 'tv' : 'movie';
  const validId = Number.isInteger(id) && id > 0;
  const { data, error, loading, reload } = useAdminData<LinkEntry>(
    validId ? `/admin/links/${id}?mediaType=${mediaType}` : null,
  );

  const [rows, setRows] = useState<Row[]>([emptyRow()]);
  const [published, setPublished] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    setRows(data.links.map((l) => ({ label: l.label, url: l.url, quality: l.quality ?? '', size: l.size ?? '' })));
    setPublished(data.published);
  }, [data]);

  if (!validId) return <ErrorNote message="Invalid TMDB id." />;
  if (loading) return <Spinner />;

  const update = (i: number, patch: Partial<Row>) => {
    setSaved(false);
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  };

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateRows(rows, published);
    setSaveError(problem);
    setSaved(false);
    if (problem) return;
    setBusy(true);
    try {
      await adminFetch(`/admin/links/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          mediaType,
          published,
          links: rows.map((r) => ({
            label: r.label.trim(),
            url: r.url.trim(),
            ...(r.quality.trim() && { quality: r.quality.trim() }),
            ...(r.size.trim() && { size: r.size.trim() }),
          })),
        }),
      });
      setSaved(true);
      await reload(); // a first save turns "New" into the stored entry (title, header)
    } catch (err) {
      setSaveError((err as AdminApiError).status === 404 ? 'That TMDB id does not exist.' : (err as AdminApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSave} className="max-w-4xl space-y-6" noValidate>
      <div>
        <h1 className="text-2xl font-bold">{data?.title ?? (data ? `${mediaType} #${id}` : `New: TMDB #${id}`)}</h1>
        <p className="text-sm text-muted">
          {mediaType === 'movie' ? 'Movie' : 'TV'} · TMDB id {id} {!data && '· not saved yet'}
        </p>
      </div>

      <ErrorNote message={error} />

      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">Links</legend>
        {rows.map((r, i) => (
          <div key={i} className="grid gap-2 rounded-xl border border-border bg-surface p-3 sm:grid-cols-[1fr_2fr_7rem_7rem_auto]">
            <input aria-label={`Link ${i + 1} label`} placeholder="Label (e.g. Drive 1080p)" value={r.label} maxLength={100} onChange={(e) => update(i, { label: e.target.value })} className={inputClass} />
            <input aria-label={`Link ${i + 1} URL`} placeholder="https://…" type="url" value={r.url} maxLength={2048} onChange={(e) => update(i, { url: e.target.value })} className={inputClass} />
            <input aria-label={`Link ${i + 1} quality`} placeholder="1080p" value={r.quality} maxLength={20} onChange={(e) => update(i, { quality: e.target.value })} className={inputClass} />
            <input aria-label={`Link ${i + 1} size`} placeholder="1.4 GB" value={r.size} maxLength={20} onChange={(e) => update(i, { size: e.target.value })} className={inputClass} />
            <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className={ghostButtonClass}>
              Remove<span className="sr-only"> link {i + 1}</span>
            </button>
          </div>
        ))}
        <button type="button" disabled={rows.length >= 20} onClick={() => setRows((rs) => [...rs, emptyRow()])} className={ghostButtonClass}>
          + Add link
        </button>
      </fieldset>

      {mediaType === 'movie' && <ArchiveVideoEditor tmdbId={id} />}

      <label className="flex items-center gap-2">
        <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="size-4 accent-accent" />
        Published (visible on the site)
      </label>

      <ErrorNote message={saveError} />
      {saved && (
        <p role="status" className="text-sm text-ok">
          Saved.
        </p>
      )}
      <div className="flex gap-3">
        <button type="submit" disabled={busy} className={buttonClass}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={() => router.push('/admin/links')} className={ghostButtonClass}>
          Back to list
        </button>
      </div>
    </form>
  );
}
