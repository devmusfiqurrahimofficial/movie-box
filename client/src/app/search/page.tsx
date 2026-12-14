import type { Metadata } from 'next';
import Image from 'next/image';
import { MovieGrid } from '@/components/movie-grid';
import { Pagination } from '@/components/pagination';
import { api, qs } from '@/lib/api';
import type { SearchResponse } from '@/lib/types';
import { tmdbImage } from '@/lib/tmdb-image';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Mirrors the API's rules so a hand-edited URL never turns into an API 400 / error page. */
function parse(sp: Awaited<Props['searchParams']>) {
  const q = (typeof sp.q === 'string' ? sp.q : '').trim().slice(0, 100);
  const n = Number(sp.page);
  const page = Number.isInteger(n) && n >= 1 && n <= 20 ? n : 1;
  return { q, page };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { q } = parse(await searchParams);
  return { title: q ? `Search: ${q}` : 'Search', robots: { index: false } };
}

export default async function SearchPage({ searchParams }: Props) {
  const { q, page } = parse(await searchParams);

  if (!q) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold">Search</h1>
        <p className="mt-2 text-muted">Type a movie, show or person in the search box above.</p>
      </Shell>
    );
  }

  const r = await api<SearchResponse>(`/search${qs({ q, page })}`, { next: { revalidate: 300 } });
  const empty = !r.movies.length && !r.tv.length && !r.people.length;

  return (
    <Shell>
      <h1 className="text-2xl font-bold">
        Results for <span className="text-accent-hover">“{q}”</span>
      </h1>
      {r.fuzzy && !empty && (
        <p className="mt-2 text-sm text-muted">No exact match — showing titles that look similar.</p>
      )}
      {empty && <p className="mt-6 text-muted">Nothing found. Check the spelling or try fewer words.</p>}

      {r.movies.length > 0 && (
        <section aria-labelledby="movies" className="mt-8">
          <h2 id="movies" className="mb-4 text-xl font-semibold">Movies</h2>
          <MovieGrid movies={r.movies} />
        </section>
      )}

      {r.tv.length > 0 && (
        <section aria-labelledby="tv" className="mt-10">
          <h2 id="tv" className="mb-4 text-xl font-semibold">TV shows</h2>
          <MovieGrid movies={r.tv} linkTo={(m) => `/tv/${m.id}`} />
        </section>
      )}

      {r.people.length > 0 && (
        <section aria-labelledby="people" className="mt-10">
          <h2 id="people" className="mb-4 text-xl font-semibold">People</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {r.people.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl bg-surface p-3">
                <span className="relative size-14 shrink-0 overflow-hidden rounded-full bg-surface-2">
                  {p.profilePath && <Image src={tmdbImage(p.profilePath, 'w185')} alt="" fill sizes="56px" className="object-cover" />}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium">{p.name}</span>
                  <span className="block text-xs text-muted">{p.department}</span>
                  {p.knownFor.length > 0 && (
                    <span className="block truncate text-xs text-muted">Known for {p.knownFor.join(', ')}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Pagination basePath="/search" params={{ q }} page={r.page} totalPages={r.totalPages} />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">{children}</div>;
}
