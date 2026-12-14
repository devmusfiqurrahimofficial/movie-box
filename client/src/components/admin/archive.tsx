'use client';

import { useEffect, useState } from 'react';
import { buttonClass, ErrorNote, ghostButtonClass, inputClass } from '@/components/admin/ui';
import { adminFetch, AdminApiError } from '@/lib/admin-client';
import { archivePage } from '@/lib/embed';

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
/** Accepts a bare identifier or an archive.org/details|embed/<id> URL. */
const toArchiveId = (v: string) =>
  /^https:\/\/archive\.org\/(?:details|embed)\/([^/?#]+)/.exec(v.trim())?.[1] ?? v.trim();

type ImportStatus = {
  running: boolean;
  scanned: number;
  checked: number;
  matched: number;
  added: number;
  startedAt: string | null;
  finishedAt: string | null;
  failed: boolean;
};
const POLL_MS = 3000;

/** Starts the background import and shows its progress (also picks up a run started earlier). */
export function ArchiveImport() {
  const [status, setStatus] = useState<ImportStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const running = status?.running ?? false;

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const st = await adminFetch<ImportStatus>('/admin/archive/import');
        if (!live) return;
        setStatus(st);
        if (st.running) timer = setTimeout(poll, POLL_MS);
      } catch (err) {
        if (live) setError((err as AdminApiError).message);
      }
    };
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [running]);

  async function onStart() {
    setError(null);
    setStarting(true);
    try {
      setStatus(await adminFetch<ImportStatus>('/admin/archive/import', { method: 'POST', body: '{}' }));
    } catch (err) {
      setError((err as AdminApiError).status === 409 ? 'An import is already running.' : (err as AdminApiError).message);
    } finally {
      setStarting(false);
    }
  }

  const pct = status && status.scanned > 0 ? Math.round((status.checked / status.scanned) * 100) : 0;
  return (
    <section className="max-w-3xl space-y-4" aria-labelledby="archive-import">
      <h2 id="archive-import" className="text-xl font-bold">
        Free full movies (Internet Archive)
      </h2>
      <p className="text-sm text-muted">
        Checks every public domain / Creative Commons film in the Internet Archive&apos;s curated collections (feature films,
        classic cartoons, Prelinger Archives: about 11,700), matches each to TMDB and adds the new ones. They play on the movie page. Only films released by 1977 are added
        automatically (newer uploads marked as open are often mislabeled); add a newer one by hand on its movie page
        after checking its license. It runs in the background (about 15 minutes); you can leave this page. Safe to run
        again: only new films are added.
      </p>
      {status && (status.running || status.finishedAt) && (
        <div role="status" className="space-y-2 text-sm">
          {status.running ? (
            <>
              <progress value={status.checked} max={status.scanned || 1} className="h-2 w-full accent-accent" aria-label="Import progress" />
              <p>
                {status.scanned === 0
                  ? 'Getting the film list…'
                  : `Checked ${status.checked.toLocaleString('en-US')} of ${status.scanned.toLocaleString('en-US')} (${pct}%), added ${status.added.toLocaleString('en-US')} so far.`}
              </p>
            </>
          ) : status.failed ? (
            <p className="text-accent-hover">
              The last import stopped early (Internet Archive or database unreachable) after adding{' '}
              {status.added.toLocaleString('en-US')} films. Run it again to continue.
            </p>
          ) : (
            <p className="text-ok">
              Done: checked {status.scanned.toLocaleString('en-US')} films, matched {status.matched.toLocaleString('en-US')}{' '}
              to TMDB, added {status.added.toLocaleString('en-US')} new.
            </p>
          )}
        </div>
      )}
      <ErrorNote message={error} />
      <button type="button" onClick={onStart} disabled={running || starting} className={buttonClass}>
        {running ? 'Importing…' : 'Import all free movies'}
      </button>
    </section>
  );
}

type Video = { tmdbId: number; archiveId: string; manual: boolean };

/** Attach / replace / remove the on-site Archive video of one movie. */
export function ArchiveVideoEditor({ tmdbId }: { tmdbId: number }) {
  const [video, setVideo] = useState<Video | null>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    adminFetch<Video>(`/admin/videos/${tmdbId}`)
      .then((v) => live && (setVideo(v), setValue(v.archiveId)))
      .catch((err: AdminApiError) => live && err.status !== 404 && setError(err.message));
    return () => {
      live = false;
    };
  }, [tmdbId]);

  async function run(fn: () => Promise<void>, done: string) {
    setError(null);
    setSaved(null);
    setBusy(true);
    try {
      await fn();
      setSaved(done);
    } catch (err) {
      setError((err as AdminApiError).message);
    } finally {
      setBusy(false);
    }
  }

  const save = () => {
    const archiveId = toArchiveId(value);
    if (!ID.test(archiveId)) return setError('Enter an Internet Archive identifier or archive.org/details/… link.');
    void run(async () => {
      const v = await adminFetch<Video>(`/admin/videos/${tmdbId}`, { method: 'PUT', body: JSON.stringify({ archiveId }) });
      setVideo(v);
      setValue(v.archiveId);
    }, 'Video saved.');
  };
  const remove = () =>
    void run(async () => {
      await adminFetch(`/admin/videos/${tmdbId}`, { method: 'DELETE' });
      setVideo(null);
      setValue('');
    }, 'Video removed.');

  const page = video && archivePage(video.archiveId);
  return (
    <fieldset className="space-y-3 rounded-xl border border-border bg-surface p-4">
      <legend className="px-1 font-semibold">Full movie (Internet Archive)</legend>
      <p className="text-sm text-muted">
        {video ? (
          <>
            Playing on the site from{' '}
            {page && (
              <a href={page} target="_blank" rel="noopener noreferrer nofollow" className="underline">
                {video.archiveId}
              </a>
            )}
            {video.manual ? ' (set by hand).' : ' (found by import).'}
          </>
        ) : (
          'None. Only public domain / Creative Commons items are accepted.'
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Internet Archive identifier or link"
          placeholder="identifier or https://archive.org/details/…"
          value={value}
          maxLength={200}
          onChange={(e) => setValue(e.target.value)}
          className={`${inputClass} min-w-64 flex-1`}
        />
        <button type="button" disabled={busy || !value.trim()} onClick={save} className={buttonClass}>
          {video ? 'Replace' : 'Add'}
        </button>
        {video && (
          <button type="button" disabled={busy} onClick={remove} className={ghostButtonClass}>
            Remove video
          </button>
        )}
      </div>
      <ErrorNote message={error} />
      {saved && (
        <p role="status" className="text-sm text-ok">
          {saved}
        </p>
      )}
    </fieldset>
  );
}
