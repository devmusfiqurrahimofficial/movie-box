/** Only the TMDB v3 fields this app reads. */

export interface TmdbPage<T> {
  page: number;
  results: T[];
  total_pages: number;
  total_results: number;
}

export interface TmdbMovie {
  id: number;
  title: string;
  original_title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string; // '' when unknown
  vote_average: number;
  vote_count: number;
  popularity: number;
  original_language: string;
  genre_ids: number[];
}

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface TmdbVideo {
  key: string;
  site: string; // 'YouTube' | 'Vimeo' | ...
  type: string; // 'Trailer' | 'Teaser' | ...
  name: string;
  official: boolean;
}

export interface TmdbCast {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
  order: number;
}

export interface TmdbCrew {
  id: number;
  name: string;
  job: string;
}

export interface TmdbMovieDetails extends Omit<TmdbMovie, 'genre_ids'> {
  genres: TmdbGenre[];
  runtime: number | null;
  tagline: string | null;
  status: string;
  imdb_id: string | null;
  videos: { results: TmdbVideo[] };
  credits: { cast: TmdbCast[]; crew: TmdbCrew[] };
  similar: TmdbPage<TmdbMovie>;
  'watch/providers'?: { results?: Record<string, TmdbWatchRegion> };
}

/** Streaming availability per country (TMDB data from JustWatch). */
export interface TmdbWatchProvider {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
  display_priority: number;
}
export interface TmdbWatchRegion {
  link?: string;
  flatrate?: TmdbWatchProvider[];
  free?: TmdbWatchProvider[];
  ads?: TmdbWatchProvider[];
  rent?: TmdbWatchProvider[];
  buy?: TmdbWatchProvider[];
}

export interface TmdbTv {
  id: number;
  name: string;
  original_name: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date: string;
  vote_average: number;
  vote_count: number;
  popularity: number;
  original_language: string;
  genre_ids: number[];
}

export interface TmdbTvSeason {
  season_number: number;
  episode_count: number;
  air_date: string;
  poster_path: string | null;
}

export interface TmdbTvDetails extends Omit<TmdbTv, 'genre_ids'> {
  genres: TmdbGenre[];
  number_of_seasons: number;
  number_of_episodes: number;
  status: string;
  seasons: TmdbTvSeason[];
}

export interface TmdbPerson {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department: string;
  popularity: number;
  known_for?: { title?: string; name?: string }[];
}

export type TmdbMultiResult =
  | (TmdbMovie & { media_type: 'movie' })
  | (TmdbTv & { media_type: 'tv' })
  | (TmdbPerson & { media_type: 'person' });
