import type { MovieSummary } from '@/lib/types';
import { MovieCard } from './movie-card';

export function MovieGrid({
  movies,
  linkTo = (m) => `/movie/${m.id}`,
}: {
  movies: MovieSummary[];
  linkTo?: (m: MovieSummary) => string | null;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
      {movies.map((m) => (
        <li key={m.id}>
          <MovieCard movie={m} href={linkTo(m)} />
        </li>
      ))}
    </ul>
  );
}
