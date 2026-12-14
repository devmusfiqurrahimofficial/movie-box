import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { AutoSubmitForm } from '@/components/auto-submit-form';
import { VideoPlayer } from '@/components/video-player';
import { api } from '@/lib/api';
import { qs } from '@/lib/api';
import { year } from '@/lib/format';
import type { TvDetails } from '@/lib/types';
import { tmdbImage } from '@/lib/tmdb-image';

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ season?: string | string[]; episode?: string | string[] }>;
};

const seasonOf = (v: string | string[] | undefined): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : undefined;
  return n !== undefined && Number.isInteger(n) && n >= 1 ? n : undefined;
};
const episodeOf = (v: string | string[] | undefined): number | undefined => {
  const n = typeof v === 'string' ? Number(v) : undefined;
  return n !== undefined && Number.isInteger(n) && n >= 1 ? n : undefined;
};

/** One API call per request, shared by generateMetadata and the page. */
const getTv = cache((id: string, season: number | undefined, episode: number | undefined) => {
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  return api<TvDetails>(`/movies/tv/${id}${qs({ season, episode })}`, { cache: 'no-store' });
});

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const m = await getTv(
    (await params).id,
    seasonOf((await searchParams).season),
    episodeOf((await searchParams).episode),
  );
  return {
    title: m.name,
    description: m.overview.length > 160 ? `${m.overview.slice(0, 157)}…` : m.overview,
    alternates: { canonical: `/tv/${m.id}` },
    openGraph: {
      type: 'video.tv_show',
      title: m.name,
      description: m.overview,
    },
    twitter: { card: 'summary_large_image', title: m.name, description: m.overview },
  };
}

export default async function TvPage({ params, searchParams }: Props) {
  const season = seasonOf((await searchParams).season) ?? 1;
  const episode = episodeOf((await searchParams).episode) ?? 1;
  const m = await getTv((await params).id, season, episode);
  const s = m.seasons.find((x) => x.season === season);
  // Switching season keeps the episode number; clamp it when the new season is shorter.
  if (s && s.episodes >= 1 && episode > s.episodes) redirect(`/tv/${m.id}?season=${season}&episode=${s.episodes}`);

  return (
    <article>
      <JsonLd show={m} />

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
              <Image src={tmdbImage(m.posterPath, 'w780')} alt={`${m.name} poster`} fill sizes="(min-width: 640px) 256px, 160px" className="object-cover" />
            )}
          </div>

          <div className="flex-1">
            <h1 className="text-3xl font-bold sm:text-5xl">{m.name}</h1>
            <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted">
              {year(m.firstAirDate) && <span>{year(m.firstAirDate)}</span>}
              <span>{m.numberOfSeasons} seasons</span>
              <span>{m.numberOfEpisodes} episodes</span>
              <span>★ {m.rating.toFixed(1)}</span>
              {m.voteCount > 0 && <span>({m.voteCount.toLocaleString('en-US')} votes)</span>}
            </p>
            {m.genres.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2" aria-label="Genres">
                {m.genres.map((g) => (
                  <li key={g.id}>
                    <a href={`/browse?genre=${g.id}`} className="rounded-full border border-border px-3 py-1 text-xs hover:border-accent hover:text-accent-hover">
                      {g.name}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-6 max-w-3xl leading-relaxed text-fg/90">{m.overview || 'No overview available.'}</p>
            {m.status && (
              <p className="mt-4 text-sm">
                <span className="text-muted">Status </span>{m.status}
              </p>
            )}
          </div>
        </div>
      </header>

      {/* Stream section */}
      {m.stream && (
        <section aria-labelledby="stream" className="mx-auto mt-12 max-w-5xl px-4 sm:px-6">
          <h2 id="stream" className="mb-4 text-xl font-semibold">
            Stream Season {season}, Episode {episode}
          </h2>
          <VideoPlayer
            sources={[{ label: 'NexStream', src: m.stream.embedUrl }]}
            title={m.name}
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
          {s && m.numberOfSeasons > 1 && (
            <AutoSubmitForm action={`/tv/${m.id}`} className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <label className="text-muted">
                Season{' '}
                <select
                  key={`s${season}`}
                  name="season"
                  defaultValue={String(season)}
                  className="rounded border border-border bg-surface px-2 py-1 text-sm text-fg"
                >
                  {m.seasons.map((x) => (
                    <option key={x.season} value={x.season}>
                      Season {x.season}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-muted">
                Episode{' '}
                <select
                  key={`e${season}-${episode}`}
                  name="episode"
                  defaultValue={String(episode)}
                  className="rounded border border-border bg-surface px-2 py-1 text-sm text-fg"
                >
                  {Array.from({ length: s.episodes }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      Episode {n}
                    </option>
                  ))}
                </select>
              </label>
            </AutoSubmitForm>
          )}
        </section>
      )}

      <div className="mx-auto mt-12 grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="seasons" className="lg:row-start-1 lg:col-start-1">
          <h2 id="seasons" className="mb-4 text-xl font-semibold">Seasons</h2>
          <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {m.seasons.map((s) => (
              <li key={s.season} className="rounded-xl bg-surface p-3">
                <span className="block font-medium">Season {s.season}</span>
                <span className="block text-xs text-muted">{s.episodes} episodes</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
}

function JsonLd({ show: m }: { show: TvDetails }) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    name: m.name,
    description: m.overview || undefined,
    datePublished: m.firstAirDate ?? undefined,
    image: m.posterPath ? tmdbImage(m.posterPath, 'w500') : undefined,
    genre: m.genres.map((g) => g.name),
    numberOfSeasons: m.numberOfSeasons,
    numberOfEpisodes: m.numberOfEpisodes,
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}