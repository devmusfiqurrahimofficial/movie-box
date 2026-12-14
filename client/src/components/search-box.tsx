'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { Suggestion } from '@/lib/types';
import { tmdbImage } from '@/lib/tmdb-image';

const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;

const hrefFor = (s: Suggestion) =>
  s.mediaType === 'movie' ? `/movie/${s.id}` : `/search?q=${encodeURIComponent(s.title)}`;

/**
 * ARIA combobox with debounced, abortable suggestions. Still a plain GET form underneath,
 * so search works without JavaScript and Enter with nothing highlighted goes to /search.
 */
export function SearchBox() {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapper = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_CHARS) {
      setItems([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return; // keep the old list; the full search page still works
        setItems((await res.json()) as Suggestion[]);
        setActive(-1);
        setOpen(true);
      } catch {
        // aborted by a newer keystroke, or offline
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort(); // stale request never overwrites newer results
    };
  }, [query]);

  // Close when focus or a click leaves the widget.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!wrapper.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);

  const go = (s: Suggestion) => {
    setOpen(false);
    setQuery('');
    router.push(hrefFor(s));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (!items.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
    } else if (e.key === 'Enter' && open && active >= 0) {
      e.preventDefault();
      go(items[active]);
    }
  };

  const showList = open && items.length > 0;
  return (
    <form
      ref={wrapper}
      action="/search"
      role="search"
      className="relative"
      onSubmit={() => setOpen(false)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <label htmlFor="site-search" className="sr-only">
        Search movies, TV and people
      </label>
      <input
        id="site-search"
        name="q"
        type="search"
        required
        maxLength={100}
        placeholder="Search movies, TV, people…"
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => items.length && setOpen(true)}
        onKeyDown={onKeyDown}
        className="h-10 w-full rounded-full border border-border bg-surface px-4 text-sm placeholder:text-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Suggestions"
        hidden={!showList}
        className="absolute inset-x-0 top-12 z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-border bg-surface p-1 shadow-2xl"
      >
        {items.map((s, i) => (
          <li
            key={`${s.mediaType}-${s.id}`}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === active}
            onPointerDown={(e) => e.preventDefault()} // keep input focus
            onClick={() => go(s)}
            onPointerMove={() => setActive(i)}
            className={`flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 ${i === active ? 'bg-surface-2' : ''}`}
          >
            <span className="relative h-12 w-8 shrink-0 overflow-hidden rounded bg-surface-2">
              {s.imagePath && <Image src={tmdbImage(s.imagePath, 'w185')} alt="" fill sizes="32px" className="object-cover" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm">{s.title}</span>
              <span className="block text-xs capitalize text-muted">
                {s.mediaType === 'person' ? 'Person' : s.mediaType === 'tv' ? 'TV' : 'Movie'}
                {s.subtitle && ` · ${s.subtitle}`}
              </span>
            </span>
            {s.available && <span className="text-[11px] font-semibold text-ok">Available</span>}
          </li>
        ))}
      </ul>
    </form>
  );
}
