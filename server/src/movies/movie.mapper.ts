import type { CloudLinkView } from '../links/links.service';
import type {
  TmdbGenre,
  TmdbMovie,
  TmdbMovieDetails,
  TmdbTvDetails,
  TmdbVideo,
  TmdbWatchProvider,
  TmdbWatchRegion,
} from '../tmdb/tmdb.types';

/** Slim shape sent to the client (TMDB list items carry ~2x more fields). */
export interface MovieSummary {
  id: number;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  rating: number;
  genreIds: number[];
  available: boolean;
}

export interface MovieDetails {
  id: number;
  title: string;
  tagline: string | null;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  releaseDate: string | null;
  runtime: number | null;
  rating: number;
  voteCount: number;
  genres: TmdbGenre[];
  status: string;
  imdbId: string | null;
  trailer: { key: string; name: string } | null;
  cast: {
    id: number;
    name: string;
    character: string;
    profilePath: string | null;
  }[];
  directors: string[];
  similar: MovieSummary[];
  links: CloudLinkView[];
  /** Legal streaming / rent / buy options in `watch.region`; null if TMDB lists none there. */
  watch: WatchOptions | null;
  /** A full movie playable on the site (openly licensed Internet Archive item). */
  video: { source: 'archive'; id: string } | null;
  /** A full movie playable on-site via the NexStream embed API. */
  stream: { source: 'nexstream'; embedUrl: string } | null;
  /** The country `watch` was picked for (request or WATCH_REGION default). */
  watchRegion: string;
  /** Countries where it streams for free (incl. with ads), for the region picker. */
  watchRegions: string[];
}

/** Slim shape sent to the client for a TV series. */
export interface TvDetails {
  id: number;
  name: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: string | null;
  rating: number;
  voteCount: number;
  genres: TmdbGenre[];
  status: string;
  numberOfSeasons: number;
  numberOfEpisodes: number;
  seasons: { season: number; episodes: number }[];
  /** The season/episode the embed URL is built for. */
  season: number;
  episode: number;
  /** A full episode playable on-site via the NexStream embed API. */
  stream: { source: 'nexstream'; embedUrl: string } | null;
}

export interface WatchProvider {
  id: number;
  name: string;
  logoPath: string | null;
}
export interface WatchOptions {
  region: string;
  /** TMDB's watch page for this title + country (deep links to each service, via JustWatch). */
  link: string | null;
  stream: WatchProvider[];
  free: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}

const CAST_LIMIT = 15;
const SIMILAR_LIMIT = 12;
const YOUTUBE_ID = /^[\w-]{11}$/;
const PROVIDER_LIMIT = 12;
const REGION = /^[A-Z]{2}$/;
const TMDB_WATCH_LINK = /^https:\/\/www\.themoviedb\.org\//;

const rating = (v: number | undefined) => Math.round((v ?? 0) * 10) / 10;

export function toSummary(m: TmdbMovie, available: boolean): MovieSummary {
  return {
    id: m.id,
    title: m.title,
    overview: m.overview ?? '',
    posterPath: m.poster_path ?? null,
    backdropPath: m.backdrop_path ?? null,
    releaseDate: m.release_date || null,
    rating: rating(m.vote_average),
    genreIds: m.genre_ids ?? [],
    available,
  };
}

/** Best YouTube trailer: official Trailer > any Trailer > Teaser. Key is format-checked before it can reach an embed URL. */
export function pickTrailer(
  videos: TmdbVideo[],
): { key: string; name: string } | null {
  const yt = videos.filter(
    (v) => v.site === 'YouTube' && YOUTUBE_ID.test(v.key),
  );
  const best =
    yt.find((v) => v.type === 'Trailer' && v.official) ??
    yt.find((v) => v.type === 'Trailer') ??
    yt.find((v) => v.type === 'Teaser');
  return best ? { key: best.key, name: best.name } : null;
}

/** Merge lists (free + ads), dedupe, order as TMDB ranks them. */
function toProviders(
  ...lists: (TmdbWatchProvider[] | undefined)[]
): WatchProvider[] {
  const seen = new Set<number>();
  return lists
    .flatMap((l) => l ?? [])
    .sort((a, b) => a.display_priority - b.display_priority)
    .filter((p) => !seen.has(p.provider_id) && seen.add(p.provider_id))
    .slice(0, PROVIDER_LIMIT)
    .map((p) => ({
      id: p.provider_id,
      name: p.provider_name,
      logoPath: p.logo_path ?? null,
    }));
}

export function pickWatch(
  results: Record<string, TmdbWatchRegion> | undefined,
  region: string,
): WatchOptions | null {
  const r = results && Object.hasOwn(results, region) ? results[region] : null;
  if (!r) return null;
  const watch: WatchOptions = {
    region,
    link: r.link && TMDB_WATCH_LINK.test(r.link) ? r.link : null,
    stream: toProviders(r.flatrate),
    free: toProviders(r.free, r.ads),
    rent: toProviders(r.rent),
    buy: toProviders(r.buy),
  };
  const any =
    watch.stream.length +
    watch.free.length +
    watch.rent.length +
    watch.buy.length;
  return any > 0 ? watch : null;
}

export function toDetails(
  d: TmdbMovieDetails,
  links: CloudLinkView[],
  availableSimilar: Set<number>,
  region: string,
): MovieDetails {
  const watchResults = d['watch/providers']?.results;
  return {
    id: d.id,
    title: d.title,
    tagline: d.tagline || null,
    overview: d.overview ?? '',
    posterPath: d.poster_path ?? null,
    backdropPath: d.backdrop_path ?? null,
    releaseDate: d.release_date || null,
    runtime: d.runtime || null,
    rating: rating(d.vote_average),
    voteCount: d.vote_count ?? 0,
    genres: d.genres ?? [],
    status: d.status,
    imdbId: d.imdb_id || null,
    trailer: pickTrailer(d.videos?.results ?? []),
    cast: (d.credits?.cast ?? []).slice(0, CAST_LIMIT).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profilePath: c.profile_path ?? null,
    })),
    directors: (d.credits?.crew ?? [])
      .filter((c) => c.job === 'Director')
      .map((c) => c.name),
    similar: (d.similar?.results ?? [])
      .slice(0, SIMILAR_LIMIT)
      .map((m) => toSummary(m, availableSimilar.has(m.id))),
    links,
    watch: pickWatch(watchResults, region),
    video: null,
    stream: null,
    watchRegion: region,
    watchRegions: Object.entries(watchResults ?? {})
      .filter(([k, r]) => REGION.test(k) && (r.free?.length || r.ads?.length))
      .map(([k]) => k)
      .sort(),
  };
}

/** Map TMDB TV details to the slim client shape. */
export function toTvDetails(
  d: TmdbTvDetails,
): Omit<TvDetails, 'stream' | 'season' | 'episode'> {
  return {
    id: d.id,
    name: d.name,
    overview: d.overview ?? '',
    posterPath: d.poster_path ?? null,
    backdropPath: d.backdrop_path ?? null,
    firstAirDate: d.first_air_date || null,
    rating: rating(d.vote_average),
    voteCount: d.vote_count ?? 0,
    genres: d.genres ?? [],
    status: d.status,
    numberOfSeasons: d.number_of_seasons,
    numberOfEpisodes: d.number_of_episodes,
    seasons: (d.seasons ?? []).map((s) => ({
      season: s.season_number,
      episodes: s.episode_count,
    })),
  };
}
