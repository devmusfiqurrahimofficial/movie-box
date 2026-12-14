'use client';

import { useRef } from 'react';

/** Horizontal row with prev/next buttons for mouse users; touch and keyboard scroll natively. */
export function RowScroller({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLUListElement>(null);
  const scroll = (dir: 1 | -1) =>
    ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.85, behavior: 'smooth' });

  const button =
    'absolute top-1/3 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-bg/80 text-xl shadow ring-1 ring-border transition hover:bg-surface-2 sm:grid';
  return (
    <div className="relative">
      <button type="button" aria-label={`Scroll ${label} left`} onClick={() => scroll(-1)} className={`${button} -left-3`}>
        ‹
      </button>
      <ul
        ref={ref}
        aria-label={label}
        tabIndex={0}
        className="scrollbar-none flex snap-x gap-3 overflow-x-auto scroll-smooth pb-2 focus-visible:outline-2 focus-visible:outline-accent sm:gap-4"
      >
        {children}
      </ul>
      <button type="button" aria-label={`Scroll ${label} right`} onClick={() => scroll(1)} className={`${button} -right-3`}>
        ›
      </button>
    </div>
  );
}
