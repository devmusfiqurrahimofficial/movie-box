import type { Metadata } from 'next';
import { MovieGrid } from '@/components/movie-grid';
import { Pagination } from '@/components/pagination';
import { api } from '@/lib/api';
import type { MoviePage } from '@/lib/types';

type Props = { searchParams: Promise<{ page?: string | string[] }> };

export const metadata: Metadata = {
  title: 'Watch full movies free',
  description: 'Public domain and Creative Commons films you can watch right here, free.',
  alternates: { canonical: '/watch' },
};

export default async function WatchPage({ searchParams }: Props) {
  const raw = (await searchParams).page;
  // The API accepts 1–500; junk falls back to page 1.
  const page = typeof raw === 'string' && /^[1-9]\d{0,2}$/.test(raw) ? Math.min(Number(raw), 500) : 1;
  const data = await api<MoviePage>(`/movies/watch?page=${page}`, { next: { revalidate: 300 } });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold">Watch full movies here</h1>
      <p className="mt-2 max-w-3xl text-sm text-muted">
        Classic films in the public domain or under Creative Commons licenses, played from the Internet Archive.
        Free, no sign-up, no leaving the site.
      </p>
      <p className="mt-6 text-sm text-muted">{data.totalResults.toLocaleString('en-US')} movies</p>
      {data.results.length > 0 ? (
        <div className="mt-4">
          <MovieGrid movies={data.results} />
        </div>
      ) : (
        <p className="mt-6 text-muted">No films yet. Check back soon.</p>
      )}
      <Pagination basePath="/watch" params={{}} page={data.page} totalPages={data.totalPages} />
    </div>
  );
}
