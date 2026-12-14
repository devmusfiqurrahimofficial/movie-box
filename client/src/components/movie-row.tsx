import Link from 'next/link';
import type { MovieSummary } from '@/lib/types';
import { MovieCard } from './movie-card';
import { RowScroller } from './row-scroller';

export function MovieRow({
  title,
  movies,
  moreHref,
}: {
  title: string;
  /** Optional: a data-cache entry from an older API (before a row existed) can lack it. */
  movies?: MovieSummary[];
  moreHref?: string;
}) {
  if (!movies?.length) return null; // a failed TMDB section degrades to nothing
  return (
    // content-visibility: offscreen rows skip rendering, so their lazy posters don't compete with the hero (LCP).
    <section
      aria-labelledby={slug(title)}
      className="mx-auto max-w-7xl px-4 [contain-intrinsic-size:auto_360px] [content-visibility:auto] sm:px-6"
    >
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id={slug(title)} className="text-lg font-semibold sm:text-xl">
          {title}
        </h2>
        {moreHref && (
          <Link href={moreHref} className="text-sm text-muted hover:text-fg">
            See all <span aria-hidden>→</span>
          </Link>
        )}
      </div>
      <RowScroller label={title}>
        {movies.map((m) => (
          <li key={m.id} className="w-36 shrink-0 snap-start lg:w-44">
            <MovieCard movie={m} />
          </li>
        ))}
      </RowScroller>
    </section>
  );
}

const slug = (s: string) => `row-${s.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
