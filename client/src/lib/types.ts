// Mirrors of the API response shapes (kept per app on purpose: no monorepo tooling).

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

export interface CloudLink {
  label: string;
  url: string;
  quality?: string;
  size?: string;
  host: string;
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
  genres: { id: number; name: string }[];
  status: string;
  imdbId: string | null;
  trailer: { key: string; name: string } | null;
  cast: { id: number; name: string; character: string; profilePath: string | null }[];
  directors: string[];
  similar: MovieSummary[];
  links: CloudLink[];
  watch: WatchOptions | null;
  watchRegion: string;
  watchRegions: string[];
  /** A full movie playable on-site (openly licensed, Internet Archive). */
  video: { source: 'archive'; id: string } | null;
  /** A full movie playable on-site via the NexStream embed API. */
  stream: { source: 'nexstream'; embedUrl: string } | null;
}

export interface WatchProvider {
  id: number;
  name: string;
  logoPath: string | null;
}

export interface WatchOptions {
  region: string;
  link: string | null;
  stream: WatchProvider[];
  free: WatchProvider[];
  rent: WatchProvider[];
  buy: WatchProvider[];
}

export interface HomeSections {
  watchNow: MovieSummary[];
  free: MovieSummary[];
  trending: MovieSummary[];
  newReleases: MovieSummary[];
  popular: MovieSummary[];
  topRated: MovieSummary[];
  upcoming: MovieSummary[];
  nowPlaying: MovieSummary[];
  genres: { id: number; name: string; movies: MovieSummary[] }[];
}

export interface MoviePage {
  page: number;
  totalPages: number;
  totalResults: number;
  results: MovieSummary[];
}

export interface PersonSummary {
  id: number;
  name: string;
  profilePath: string | null;
  department: string;
  knownFor: string[];
}

export interface SearchResponse {
  query: string;
  page: number;
  totalPages: number;
  fuzzy: boolean;
  movies: MovieSummary[];
  tv: MovieSummary[];
  people: PersonSummary[];
}

export interface Suggestion {
  mediaType: 'movie' | 'tv' | 'person';
  id: number;
  title: string;
  subtitle: string | null;
  imagePath: string | null;
  available: boolean;
}

export type MediaType = 'movie' | 'tv';

export interface TvDetails {
  id: number;
  name: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  firstAirDate: string | null;
  rating: number;
  voteCount: number;
  genres: { id: number; name: string }[];
  status: string;
  numberOfSeasons: number;
  numberOfEpisodes: number;
  seasons: { season: number; episodes: number }[];
  season: number;
  episode: number;
  stream: { source: 'nexstream'; embedUrl: string } | null;
}

export interface LinkEntry {
  tmdbId: number;
  mediaType: MediaType;
  title: string | null;
  posterPath: string | null;
  published: boolean;
  links: CloudLink[];
  updatedAt: string;
}

export interface LinkList {
  page: number;
  totalPages: number;
  total: number;
  results: LinkEntry[];
}

export interface AdminStats {
  titles: number;
  publishedTitles: number;
  links: number;
  topViewed: { tmdbId: number; count: number; title: string | null }[];
  recent: LinkEntry[];
}
