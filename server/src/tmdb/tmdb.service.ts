import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  BadGatewayException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Cache } from 'cache-manager';
import { setTimeout as sleep } from 'node:timers/promises';
import type { Env } from '../config/env';
import type {
  TmdbGenre,
  TmdbMovie,
  TmdbMovieDetails,
  TmdbMultiResult,
  TmdbPage,
  TmdbTvDetails,
} from './tmdb.types';

const BASE_URL = 'https://api.themoviedb.org/3';
const TIMEOUT_MS = 8_000;
const RETRY_DELAY_MS = 300;
export const TTL = { list: 60 * 60_000, detail: 24 * 60 * 60_000 } as const;

export type TmdbParams = Record<string, string | number | boolean | undefined>;

@Injectable()
export class TmdbService {
  private readonly logger = new Logger(TmdbService.name);
  private readonly inflight = new Map<string, Promise<unknown>>();
  private readonly apiKey: string;

  constructor(
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    config: ConfigService<Env, true>,
  ) {
    this.apiKey = config.get('TMDB_API_KEY', { infer: true });
  }

  trending(window: 'day' | 'week' = 'week', page = 1) {
    return this.get<TmdbPage<TmdbMovie>>(`/trending/movie/${window}`, { page });
  }

  nowPlaying(page = 1) {
    return this.get<TmdbPage<TmdbMovie>>('/movie/now_playing', { page });
  }

  upcoming(page = 1) {
    return this.get<TmdbPage<TmdbMovie>>('/movie/upcoming', { page });
  }

  popular(page = 1) {
    return this.get<TmdbPage<TmdbMovie>>('/movie/popular', { page });
  }

  topRated(page = 1) {
    return this.get<TmdbPage<TmdbMovie>>('/movie/top_rated', { page });
  }

  discover(params: TmdbParams) {
    return this.get<TmdbPage<TmdbMovie>>('/discover/movie', {
      include_adult: false,
      include_video: false,
      sort_by: 'popularity.desc',
      ...params,
    });
  }

  byGenre(genreId: number, page = 1) {
    return this.discover({ with_genres: genreId, page });
  }

  details(id: number) {
    if (!Number.isInteger(id) || id < 1) throw new NotFoundException();
    return this.get<TmdbMovieDetails>(
      `/movie/${id}`,
      { append_to_response: 'videos,credits,similar,watch/providers' },
      TTL.detail,
    );
  }

  /** TV series details (cached like movie details). */
  tvDetails(id: number) {
    if (!Number.isInteger(id) || id < 1) throw new NotFoundException();
    return this.get<TmdbTvDetails>(
      `/tv/${id}`,
      { append_to_response: 'credits' },
      TTL.detail,
    );
  }

  /** Movie-only search (used to match Internet Archive titles). */
  searchMovie(query: string) {
    return this.get<TmdbPage<TmdbMovie>>('/search/movie', {
      query,
      include_adult: false,
    });
  }

  searchMulti(query: string, page = 1) {
    return this.get<TmdbPage<TmdbMultiResult>>('/search/multi', {
      query,
      page,
      include_adult: false,
    });
  }

  async genres(): Promise<TmdbGenre[]> {
    const res = await this.get<{ genres: TmdbGenre[] }>(
      '/genre/movie/list',
      {},
      TTL.detail,
    );
    return res.genres;
  }

  /** Cached, de-duplicated GET. Concurrent identical calls share one upstream request. */
  private async get<T>(
    path: string,
    params: TmdbParams,
    ttl: number = TTL.list,
  ): Promise<T> {
    const query = new URLSearchParams();
    const entries = Object.entries({ language: 'en-US', ...params }).sort(
      ([a], [b]) => a.localeCompare(b),
    );
    for (const [k, v] of entries) if (v !== undefined) query.set(k, String(v));
    const key = `tmdb:${path}?${query.toString()}`;

    const cached = await this.cache.get<T>(key);
    if (cached != null) return cached;

    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) return pending;

    const request = this.fetchWithRetry<T>(path, query)
      .then(async (data) => {
        await this.cache.set(key, data, ttl);
        return data;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, request);
    return request;
  }

  private async fetchWithRetry<T>(
    path: string,
    query: URLSearchParams,
  ): Promise<T> {
    const url = `${BASE_URL}${path}?${query.toString()}&api_key=${encodeURIComponent(this.apiKey)}`;

    for (let attempt = 0; ; attempt++) {
      const canRetry = attempt === 0;
      let res: Response;
      try {
        res = await fetch(url, {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (err) {
        if (canRetry) {
          await sleep(RETRY_DELAY_MS);
          continue;
        }
        this.logger.error(`TMDB ${path} failed: ${this.scrub(err)}`);
        throw new BadGatewayException();
      }

      if (res.ok) {
        try {
          return (await res.json()) as T;
        } catch (err) {
          this.logger.error(`TMDB ${path} bad JSON: ${this.scrub(err)}`);
          throw new BadGatewayException();
        }
      }

      await res.body?.cancel(); // free the socket
      if (canRetry && (res.status === 429 || res.status >= 500)) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      if (res.status === 404) throw new NotFoundException();
      this.logger.error(`TMDB ${path} → HTTP ${res.status}`);
      throw new BadGatewayException();
    }
  }

  /** Error text without the API key (some fetch errors echo the URL). */
  private scrub(err: unknown): string {
    const text =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    return text.replaceAll(this.apiKey, '***');
  }
}
