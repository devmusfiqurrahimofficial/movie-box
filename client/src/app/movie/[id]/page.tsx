import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { LinkList } from '@/components/link-list';
import { AvailableBadge, Rating } from '@/components/movie-card';
import { MovieRow } from '@/components/movie-row';
import { VideoPlayer, type VideoSource } from '@/components/video-player';
import { WatchProviders } from '@/components/watch-providers';
import { api } from '@/lib/api';
import { archiveEmbed, archivePage, embedUrl } from '@/lib/embed';
import { runtime, year } from '@/lib/format';
import type { MovieDetails } from '@/lib/types';
import { tmdbImage } from '@/lib/tmdb-image';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ region?: string | string[] }>;
};

/** Junk ?region= falls back to the API default instead of failing the page. */
const regionOf = (r: string | string[] | undefined) =>
  typeof r === 'string' && /^[A-Za-z]{2}$/.test(r) ? r.toUpperCase() : undefined;

/**
 * One API call per request, shared by generateMetadata and the page.
 * no-store: each page view must reach the API so its view counter is accurate
 * (the API serves TMDB details from its own 24h cache, so this stays cheap).
 */
const getMovie = cache((id: string, region: string | undefined) => {
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  return api<MovieDetails>(`/movies/${id}${region ? `?region=${region}` : ''}`, { cache: 'no-store' });
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const m = await getMovie((await params).id, regionOf((await searchParams).region));
  const title = year(m.releaseDate) ? `${m.title} (${year(m.releaseDate)})` : m.title;
  const description = m.overview.length > 160 ? `${m.overview.slice(0, 157)}…` : m.overview;
  const image = m.backdropPath ?? m.posterPath;
  return {
    title,
    description,
    alternates: { canonical: `/movie/${m.id}` },
    openGraph: {
      type: 'video.movie',
      title,
      description,
      images: image ? [{ url: tmdbImage(image, 'w780'), width: 780 }] : undefined,
    },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function MoviePage({ params, searchParams }: Props) {
  const region = regionOf((await searchParams).region);
  const m = await getMovie((await params).id, region);
  const meta = [year(m.releaseDate), runtime(m.runtime)].filter(Boolean);
  const archiveSrc = m.video ? archiveEmbed(m.video.id) : null;
  const sources = [
    ...(archiveSrc ? [{ label: 'Internet Archive', src: archiveSrc }] : []),
    ...m.links.map((l) => ({ label: `${l.label} · ${l.host}`, src: embedUrl(l.url) })),
  ].filter((s): s is VideoSource => s.src !== null);
  const sourcePage = m.video ? archivePage(m.video.id) : null;

  return (
    <article>
      <JsonLd movie={m} />

      <header className="relative">
        <div className="absolute inset-0 -z-10 h-[70vh] max-h-[640px] overflow-hidden">
          {m.backdropPath && (
            <Image src={tmdbImage(m.backdropPath, 'w1280')} alt="" fill priority sizes="100vw" className="object-cover opacity-40" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/70 to-bg/20" />
        </div>

        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 pt-10 sm:flex-row sm:gap-10 sm:px-6 sm:pt-24">
          <div className="relative aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-xl bg-surface-2 shadow-2xl sm:w-64">
            {m.posterPath && (
              <Image src={tmdbImage(m.posterPath, 'w780')} alt={`${m.title} poster`} fill sizes="(min-width: 640px) 256px, 160px" className="object-cover" />
            )}
          </div>

          <div className="flex-1">
            <h1 className="text-3xl font-bold sm:text-5xl">{m.title}</h1>
            {m.tagline && <p className="mt-2 text-lg italic text-muted">{m.tagline}</p>}
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
              {meta.map((x) => (
                <span key={x}>{x}</span>
              ))}
              <Rating value={m.rating} />
              {m.voteCount > 0 && <span>({m.voteCount.toLocaleString('en-US')} votes)</span>}
              {(m.links.length > 0 || sources.length > 0) && <AvailableBadge />}
            </p>
            {m.genres.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Genres">
                {m.genres.map((g) => (
                  <li key={g.id}>
                    <Link href={`/browse?genre=${g.id}`} className="rounded-full border border-border px-3 py-1 text-xs hover:border-accent hover:text-accent-hover">
                      {g.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-6 max-w-3xl leading-relaxed text-fg/90">{m.overview || 'No overview available.'}</p>
            {m.directors.length > 0 && (
              <p className="mt-4 text-sm">
                <span className="text-muted">Directed by </span>
                {m.directors.join(', ')}
              </p>
            )}
          </div>
        </div>
      </header>

      {sources.length > 0 && (
        <section aria-labelledby="watch-now" className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
          <h2 id="watch-now" className="mb-4 text-xl font-semibold">
            Watch now
          </h2>
          <VideoPlayer sources={sources} title={m.title} posterPath={m.backdropPath} />
          {archiveSrc && sourcePage && (
            <p className="mt-2 text-xs text-muted">
              Public domain / Creative Commons film hosted by the{' '}
              <a href={sourcePage} target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-fg">
                Internet Archive<span className="sr-only"> (opens in a new tab)</span>
              </a>
              .
            </p>
          )}
        </section>
      )}

      {m.stream && (
        <section aria-labelledby="stream" className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
          <h2 id="stream" className="mb-4 text-xl font-semibold">
            Stream
          </h2>
          <VideoPlayer
            sources={[{ label: 'NexStream', src: m.stream.embedUrl }]}
            title={m.title}
            posterPath={m.backdropPath}
          />
          <p className="mt-2 text-xs text-muted">
            Stream provided by{' '}
            <a
              href="https://api.codespecters.com"
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="underline hover:text-fg"
            >
              NexStream
            </a>
            .
          </p>
        </section>
      )}

      <div className="mx-auto mt-12 grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="watch">
          <h2 id="watch" className="mb-4 text-xl font-semibold">
            Where to watch
          </h2>
          <WatchProviders
            movieId={m.id}
            watch={m.watch}
            region={m.watchRegion}
            regions={m.watchRegions}
          />
          {m.links.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold text-muted">Direct links</h3>
              <LinkList links={m.links} />
            </div>
          )}
        </section>

        {m.trailer && (
          <section aria-labelledby="trailer" className="lg:row-start-1 lg:col-start-1">
            <h2 id="trailer" className="mb-4 text-xl font-semibold">
              Trailer
            </h2>
            <VideoPlayer
              sources={[
                {
                  label: 'Trailer',
                  src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.trailer.key)}?autoplay=1&rel=0`,
                },
              ]}
              title={m.trailer.name}
              posterPath={m.backdropPath}
            />
          </section>
        )}
      </div>

      {m.cast.length > 0 && (
        <section aria-labelledby="cast" className="mx-auto mt-12 max-w-7xl px-4 sm:px-6">
          <h2 id="cast" className="mb-4 text-xl font-semibold">
            Cast
          </h2>
          <ul className="scrollbar-none flex gap-4 overflow-x-auto pb-2" tabIndex={0} aria-label="Cast">
            {m.cast.map((c) => (
              <li key={`${c.id}-${c.character}`} className="w-24 shrink-0 text-center">
                <div className="relative mx-auto size-24 overflow-hidden rounded-full bg-surface-2">
                  {c.profilePath && <Image src={tmdbImage(c.profilePath, 'w185')} alt="" fill sizes="96px" className="object-cover" />}
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-medium">{c.name}</p>
                <p className="line-clamp-2 text-xs text-muted">{c.character}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-12">
        <MovieRow title="More like this" movies={m.similar} />
      </div>
    </article>
  );
}

/** schema.org Movie. `<` is escaped so a TMDB string can never close the script tag. */
function JsonLd({ movie: m }: { movie: MovieDetails }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'Movie',
    name: m.title,
    description: m.overview || undefined,
    datePublished: m.releaseDate ?? undefined,
    image: m.posterPath ? tmdbImage(m.posterPath, 'w500') : undefined,
    genre: m.genres.map((g) => g.name),
    director: m.directors.map((name) => ({ '@type': 'Person', name })),
    actor: m.cast.slice(0, 5).map((c) => ({ '@type': 'Person', name: c.name })),
    aggregateRating:
      m.voteCount > 0
        ? { '@type': 'AggregateRating', ratingValue: m.rating, bestRating: 10, ratingCount: m.voteCount }
        : undefined,
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
