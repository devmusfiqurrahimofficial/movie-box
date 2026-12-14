import { connection } from 'next/server';
import { HeroCarousel } from '@/components/hero-carousel';
import { MovieRow } from '@/components/movie-row';
import { api } from '@/lib/api';
import type { HomeSections } from '@/lib/types';

/** Data cache revalidation for the home payload (the API also caches TMDB for 1h). */
const REVALIDATE_S = 600;

// No Suspense here: data comes from the Next data cache, and a streamed shell would push the
// metadata out of <head> (non-JS crawlers miss it).
export default async function HomePage() {
  // Render per request from the data cache: no API needed at build time.
  await connection();
  const home = await api<HomeSections>('/movies/home', { next: { revalidate: REVALIDATE_S } });
  return (
    <>
      <HeroCarousel movies={home.trending.filter((m) => m.backdropPath).slice(0, 5)} />
      <div className="relative z-10 -mt-6 space-y-10">
        <MovieRow title="Watch full movies here" movies={home.watchNow} moreHref="/watch" />
        <MovieRow title="Free to watch" movies={home.free} moreHref="/browse?free=true" />
        <MovieRow title="New Releases" movies={home.newReleases} moreHref="/browse?new=true" />
        <MovieRow title="Trending" movies={home.trending} />
        <MovieRow title="Popular" movies={home.popular} moreHref="/browse?sort=popularity" />
        <MovieRow title="Top Rated" movies={home.topRated} moreHref="/browse?sort=rating" />
        <MovieRow title="Upcoming" movies={home.upcoming} />
        <MovieRow title="Now Playing" movies={home.nowPlaying} />
        {home.genres.map((g) => (
          <MovieRow key={g.id} title={g.name} movies={g.movies} moreHref={`/browse?genre=${g.id}`} />
        ))}
      </div>
    </>
  );
}
