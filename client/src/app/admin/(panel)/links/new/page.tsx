'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { inputClass } from '@/components/admin/ui';
import type { Suggestion } from '@/lib/types';
import { tmdbImage } from '@/lib/tmdb-image';

/** Find a movie on TMDB (via the public suggest endpoint), then edit its links. */
export default function NewTitlePage() {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<Suggestion[]>([]);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(term)}`, { signal: controller.signal });
        if (res.ok) {
          setResults(((await res.json()) as Suggestion[]).filter((s) => s.mediaType === 'movie'));
          setSearched(true);
        }
      } catch {
        // aborted
      }
    }, 300);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [q]);

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Add a title</h1>
      <label className="block text-sm">
        Search TMDB for a movie
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={100}
          autoFocus
          placeholder="e.g. Interstellar"
          className={`${inputClass} mt-1 w-full`}
        />
      </label>
      <ul className="divide-y divide-border rounded-xl border border-border bg-surface" aria-live="polite">
        {results.map((s) => (
          <li key={s.id}>
            <Link href={`/admin/links/${s.id}`} className="flex items-center gap-3 px-3 py-2 hover:bg-surface-2">
              <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-surface-2">
                {s.imagePath && <Image src={tmdbImage(s.imagePath, 'w185')} alt="" fill sizes="32px" className="object-cover" />}
              </span>
              <span className="flex-1">
                {s.title} {s.subtitle && <span className="text-muted">({s.subtitle})</span>}
              </span>
              {s.available && <span className="text-xs text-ok">Has links</span>}
            </Link>
          </li>
        ))}
        {searched && results.length === 0 && <li className="px-3 py-2 text-sm text-muted">No movies found.</li>}
      </ul>
    </div>
  );
}
