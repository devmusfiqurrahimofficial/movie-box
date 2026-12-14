import { BadGatewayException, HttpException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ArchiveService } from '../archive/archive.service';
import { InjectModel } from '@nestjs/mongoose';
import { NexStreamService } from '../nexstream/nexstream.service';
import { Model } from 'mongoose';
import type { Env } from '../config/env';
import { ViewStat } from '../database/schemas/view-stat.schema';
import { LinksService } from '../links/links.service';
import { TmdbParams, TmdbService } from '../tmdb/tmdb.service';
import type { TmdbMovie } from '../tmdb/tmdb.types';
import { DiscoverQueryDto, SORTS } from './discover-query.dto';
import {
  MovieDetails,
  MovieSummary,
  TvDetails,
  toDetails,
  toSummary,
  toTvDetails,
} from './movie.mapper';

export const HOME_GENRES = [
  { id: 28, name: 'Action' },
  { id: 35, name: 'Comedy' },
  { id: 27, name: 'Horror' },
  { id: 878, name: 'Sci-Fi' },
  { id: 16, name: 'Animation' },
  { id: 18, name: 'Drama' },
] as const;

export const NEW_RELEASE_DAYS = 60;
const DAY_MS = 86_400_000;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);

export interface HomeSections {
  /** Full movies playable on the site (most downloaded first). */
  watchNow: MovieSummary[];
  /** Free (or free with ads) to stream in WATCH_REGION. */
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

@Injectable()
export class MoviesService {
  private readonly logger = new Logger(MoviesService.name);

  constructor(
    private readonly tmdb: TmdbService,
    private readonly links: LinksService,
    @InjectModel(ViewStat.name) private readonly views: Model<ViewStat>,
    private readonly config: ConfigService<Env, true>,
    private readonly archive: ArchiveService,
    private readonly nexstream: NexStreamService,
  ) {}

  /** All home rows in parallel. A failed row degrades to [] so one TMDB hiccup can't blank the page. */
  async home(now = new Date()): Promise<HomeSections> {
    const watchNow = this.archive
      .list(1)
      .then((p) => p.results)
      .catch((err: unknown) => {
        this.logger.warn(`home: watchNow failed: ${String(err)}`);
        return [];
      });
    const settled = await Promise.allSettled([
      this.tmdb.trending(),
      this.tmdb.discover(newReleaseRange(now)),
      this.tmdb.popular(),
      this.tmdb.topRated(),
      this.tmdb.upcoming(),
      this.tmdb.nowPlaying(),
      this.tmdb.discover(this.freeParams()),
      ...HOME_GENRES.map((g) => this.tmdb.byGenre(g.id)),
    ]);
    const lists: TmdbMovie[][] = settled.map((s) =>
      s.status === 'fulfilled' ? s.value.results : [],
    );
    const failed = settled.filter((s) => s.status === 'rejected').length;
    if (failed === settled.length) throw new BadGatewayException();
    if (failed) this.logger.warn(`home: ${failed} section(s) failed`);

    const available = await this.links.availableIds(
      lists.flat().map((m) => m.id),
    );
    const [
      trending,
      newReleases,
      popular,
      topRated,
      upcoming,
      nowPlaying,
      free,
      ...byGenre
    ] = lists.map((l) => l.map((m) => toSummary(m, available.has(m.id))));
    return {
      watchNow: await watchNow,
      free,
      trending,
      newReleases,
      popular,
      topRated,
      upcoming,
      nowPlaying,
      genres: HOME_GENRES.map((g, i) => ({ ...g, movies: byGenre[i] })),
    };
  }

  async discover(q: DiscoverQueryDto, now = new Date()): Promise<MoviePage> {
    const params: TmdbParams = {
      page: q.page,
      sort_by: SORTS[q.sort],
      with_genres: q.genre,
      primary_release_year: q.year,
      'vote_average.gte': q.rating,
      with_original_language: q.lang,
    };
    // Without a vote floor, "top rated" is full of 10.0 titles with one vote.
    if (q.sort === 'rating') params['vote_count.gte'] = 200;
    // Newest-first would otherwise lead with unreleased placeholder entries.
    if (q.sort === 'release') params['primary_release_date.lte'] = isoDate(now);
    if (q.new) Object.assign(params, newReleaseRange(now));
    if (q.free) Object.assign(params, this.freeParams());

    const res = await this.tmdb.discover(params);
    const available = await this.links.availableIds(
      res.results.map((m) => m.id),
    );
    return {
      page: res.page,
      totalPages: Math.min(res.total_pages, 500),
      totalResults: res.total_results,
      results: res.results.map((m) => toSummary(m, available.has(m.id))),
    };
  }

  /** Every full movie playable on the site. */
  watchable(page: number) {
    return this.archive.list(page);
  }

  genres() {
    return this.tmdb.genres();
  }

  async details(id: number, region?: string): Promise<MovieDetails> {
    const [movie, links, video] = await Promise.all([
      this.tmdb.details(id),
      this.links.published(id),
      this.archive.forMovie(id),
    ]);
    const stream = this.nexstream.movieEmbedUrl(id);
    const available = await this.links.availableIds(
      (movie.similar?.results ?? []).map((m) => m.id),
    );
    this.countView(id);
    return {
      ...toDetails(
        movie,
        links,
        available,
        region ?? this.config.get('WATCH_REGION', { infer: true }),
      ),
      video,
      stream: stream ? { source: 'nexstream', embedUrl: stream } : null,
    };
  }

  /** TV series details + NexStream embed for the requested season/episode (defaults to S1E1). */
  async tvDetails(
    id: number,
    season: number,
    episode: number,
  ): Promise<TvDetails> {
    if (season < 1 || episode < 1) throw new HttpException('Invalid season/episode', 400);
    const show = await this.tmdb.tvDetails(id);
    const stream = this.nexstream.tvEmbedUrl(id, season, episode);
    return {
      ...toTvDetails(show),
      stream: stream ? { source: 'nexstream', embedUrl: stream } : null,
      season,
      episode,
    };
  }

  /** TMDB discover filter: streamable for free (incl. with ads) in the default country. */
  private freeParams(): TmdbParams {
    return {
      watch_region: this.config.get('WATCH_REGION', { infer: true }),
      with_watch_monetization_types: 'free|ads',
    };
  }

  /** Fire-and-forget: stats must never slow down or fail a page view. */
  private countView(tmdbId: number): void {
    this.views
      .updateOne({ tmdbId }, { $inc: { count: 1 } }, { upsert: true })
      .exec()
      .catch((err: unknown) =>
        this.logger.warn(`view count failed for ${tmdbId}: ${String(err)}`),
      );
  }
}

function newReleaseRange(now: Date): TmdbParams {
  return {
    'primary_release_date.gte': isoDate(
      new Date(now.getTime() - NEW_RELEASE_DAYS * DAY_MS),
    ),
    'primary_release_date.lte': isoDate(now),
  };
}
