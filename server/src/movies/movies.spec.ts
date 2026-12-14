import { BadGatewayException, NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { createTestApp, type TestApp } from '../../test/create-test-app';
import { MovieLink } from '../database/schemas/movie-link.schema';
import { ViewStat } from '../database/schemas/view-stat.schema';
import { TmdbService } from '../tmdb/tmdb.service';
import type { TmdbMovie } from '../tmdb/tmdb.types';
import { HOME_GENRES } from './movies.service';

const movie = (id: number): TmdbMovie => ({
  id,
  title: `Movie ${id}`,
  original_title: `Movie ${id}`,
  overview: '',
  poster_path: `/p${id}.jpg`,
  backdrop_path: null,
  release_date: '2026-01-01',
  vote_average: 7,
  vote_count: 100,
  popularity: 1,
  original_language: 'en',
  genre_ids: [28],
});
const page = (...ids: number[]) => ({
  page: 1,
  results: ids.map(movie),
  total_pages: 9999,
  total_results: ids.length,
});

describe('Movies API', () => {
  let app: TestApp;
  let links: Model<MovieLink>;
  let views: Model<ViewStat>;
  const tmdb = {
    trending: jest.fn(),
    discover: jest.fn<Promise<unknown>, [Record<string, string | number>]>(),
    popular: jest.fn(),
    topRated: jest.fn(),
    upcoming: jest.fn(),
    nowPlaying: jest.fn(),
    byGenre: jest.fn(),
    details: jest.fn(),
    tvDetails: jest.fn(),
    genres: jest.fn(),
  };

  beforeAll(async () => {
    app = await createTestApp((b) =>
      b.overrideProvider(TmdbService).useValue(tmdb),
    );
    links = app.get(getModelToken(MovieLink.name));
    views = app.get(getModelToken(ViewStat.name));
    await links.create([
      {
        tmdbId: 1,
        published: true,
        links: [
          {
            label: 'Drive',
            url: 'https://drive.google.com/a',
            host: 'drive.google.com',
          },
        ],
      },
      {
        tmdbId: 2,
        published: false, // unpublished → never public
        links: [{ label: 'Hidden', url: 'https://mega.nz/b', host: 'mega.nz' }],
      },
      { tmdbId: 3, published: true, links: [] }, // published but empty → not available
      {
        tmdbId: 1,
        mediaType: 'tv', // same id, other media type → must not leak into movie 1
        published: true,
        links: [{ label: 'TV', url: 'https://mega.nz/tv', host: 'mega.nz' }],
      },
    ]);
  });

  afterAll(() => app.close());
  beforeEach(() => {
    jest.resetAllMocks();
    for (const fn of [
      'trending',
      'discover',
      'popular',
      'topRated',
      'upcoming',
      'nowPlaying',
      'byGenre',
    ] as const)
      tmdb[fn].mockResolvedValue(page(1, 2, 3, 4));
  });

  const http = () => request(app.getHttpServer());

  describe('GET /movies/home', () => {
    it('returns every section with availability flags', async () => {
      const res = await http().get('/movies/home').expect(200);
      const body = res.body as Record<string, unknown> & {
        trending: { id: number; available: boolean }[];
        genres: { name: string; movies: unknown[] }[];
      };
      for (const k of [
        'trending',
        'newReleases',
        'popular',
        'topRated',
        'upcoming',
        'nowPlaying',
        'free',
      ])
        expect(body[k]).toHaveLength(4);
      expect(body.genres.map((g) => g.name)).toEqual(
        HOME_GENRES.map((g) => g.name),
      );
      expect(body.trending.map((m) => m.available)).toEqual([
        true,
        false,
        false,
        false,
      ]);
      expect(tmdb.byGenre).toHaveBeenCalledTimes(HOME_GENRES.length);
    });

    it('new releases = last 60 days', async () => {
      await http().get('/movies/home').expect(200);
      const params = tmdb.discover.mock.calls[0][0] as Record<string, string>;
      const gte = new Date(params['primary_release_date.gte']).getTime();
      const lte = new Date(params['primary_release_date.lte']).getTime();
      expect(Math.round((lte - gte) / 86_400_000)).toBe(60);
    });

    it('free row = free or ad-supported in WATCH_REGION', async () => {
      await http().get('/movies/home').expect(200);
      expect(tmdb.discover.mock.calls[1][0]).toEqual({
        watch_region: 'US',
        with_watch_monetization_types: 'free|ads',
      });
    });

    it('a failed section degrades to []', async () => {
      tmdb.popular.mockRejectedValue(new BadGatewayException());
      const res = await http().get('/movies/home').expect(200);
      expect((res.body as { popular: unknown[] }).popular).toEqual([]);
    });

    it('all sections failed → generic 502', async () => {
      for (const fn of Object.values(tmdb))
        fn.mockRejectedValue(new BadGatewayException());
      const res = await http().get('/movies/home').expect(502);
      expect(res.body).toEqual({
        statusCode: 502,
        message: 'Internal server error',
      });
    });
  });

  describe('GET /movies/discover', () => {
    const params = () =>
      tmdb.discover.mock.calls[0][0] as Record<string, unknown>;

    it('maps query to TMDB params and caps totalPages at 500', async () => {
      const res = await http()
        .get(
          '/movies/discover?genre=28&year=2024&rating=7.5&lang=ko&sort=title&page=3',
        )
        .expect(200);
      expect(params()).toMatchObject({
        with_genres: 28,
        primary_release_year: 2024,
        'vote_average.gte': 7.5,
        with_original_language: 'ko',
        sort_by: 'title.asc',
        page: 3,
      });
      expect(res.body).toMatchObject({ page: 1, totalPages: 500 });
    });

    it('defaults: popularity, page 1', async () => {
      await http().get('/movies/discover').expect(200);
      expect(params()).toMatchObject({ sort_by: 'popularity.desc', page: 1 });
    });

    it('sort=rating adds a vote floor; sort=release caps at today; new=true adds 60-day range', async () => {
      await http().get('/movies/discover?sort=rating').expect(200);
      expect(params()['vote_count.gte']).toBe(200);
      tmdb.discover.mockClear();
      await http().get('/movies/discover?sort=release').expect(200);
      expect(params()['primary_release_date.lte']).toBeDefined();
      tmdb.discover.mockClear();
      await http().get('/movies/discover?new=true').expect(200);
      expect(params()['primary_release_date.gte']).toBeDefined();
      tmdb.discover.mockClear();
      await http().get('/movies/discover?free=true').expect(200);
      expect(params()).toMatchObject({
        watch_region: 'US',
        with_watch_monetization_types: 'free|ads',
      });
    });

    it.each([
      'page=0',
      'page=501',
      'page=abc',
      'page=1&page=2',
      'genre=-1',
      'year=99999',
      'rating=11',
      'lang=english',
      'lang=EN',
      'sort=random',
      'new=yes',
      'free=maybe',
      'unknown=1',
      'lang[$ne]=x',
    ])('rejects ?%s with 400', async (qs) => {
      await http().get(`/movies/discover?${qs}`).expect(400);
      expect(tmdb.discover).not.toHaveBeenCalled();
    });
  });

  it('GET /movies/genres (not parsed as an id)', async () => {
    tmdb.genres.mockResolvedValue([{ id: 28, name: 'Action' }]);
    await http()
      .get('/movies/genres')
      .expect(200, [{ id: 28, name: 'Action' }]);
    expect(tmdb.details).not.toHaveBeenCalled();
  });

  describe('GET /movies/:id', () => {
    const details = (id: number) => ({
      ...movie(id),
      genres: [{ id: 28, name: 'Action' }],
      runtime: 120,
      tagline: '',
      status: 'Released',
      imdb_id: 'tt1',
      videos: {
        results: [
          {
            key: 'dQw4w9WgXcQ',
            site: 'YouTube',
            type: 'Trailer',
            name: 'T',
            official: true,
          },
        ],
      },
      credits: {
        cast: Array.from({ length: 30 }, (_, i) => ({
          id: i,
          name: `A${i}`,
          character: 'c',
          profile_path: null,
          order: i,
        })),
        crew: [
          { id: 9, name: 'Dir', job: 'Director' },
          { id: 8, name: 'Ed', job: 'Editor' },
        ],
      },
      similar: page(1, 5),
      'watch/providers': {
        results: {
          US: {
            link: 'https://www.themoviedb.org/movie/1/watch?locale=US',
            flatrate: [
              {
                provider_id: 8,
                provider_name: 'Netflix',
                logo_path: '/n.png',
                display_priority: 1,
              },
            ],
          },
          GB: {
            link: 'https://www.themoviedb.org/movie/1/watch?locale=GB',
            ads: [
              {
                provider_id: 300,
                provider_name: 'Pluto TV',
                logo_path: '/p.png',
                display_priority: 9,
              },
            ],
          },
          IN: {
            link: 'https://www.themoviedb.org/movie/1/watch?locale=IN',
            buy: [
              {
                provider_id: 192,
                provider_name: 'YouTube',
                logo_path: '/y.png',
                display_priority: 3,
              },
            ],
          },
        },
      },
    });

    it('merges published links, flags similar, counts the view', async () => {
      tmdb.details.mockResolvedValue(details(1));
      const res = await http().get('/movies/1').expect(200);
      const body = res.body as {
        links: { label: string }[];
        cast: unknown[];
        directors: string[];
        trailer: { key: string };
        tagline: string | null;
        similar: { id: number; available: boolean }[];
      };
      expect(body.links).toEqual([
        {
          label: 'Drive',
          url: 'https://drive.google.com/a',
          host: 'drive.google.com',
        },
      ]);
      expect(body.cast).toHaveLength(15);
      expect(body.directors).toEqual(['Dir']);
      expect(body.trailer.key).toBe('dQw4w9WgXcQ');
      expect(body.tagline).toBeNull();
      expect(body.similar).toEqual([
        expect.objectContaining({ id: 1, available: true }),
        expect.objectContaining({ id: 5, available: false }),
      ]);
      // view count is fire-and-forget: poll instead of guessing a delay
      let count: number | undefined;
      for (let i = 0; i < 40 && count === undefined; i++) {
        count = (await views.findOne({ tmdbId: 1 }).lean())?.count;
        if (count === undefined) await new Promise((r) => setTimeout(r, 25));
      }
      expect(count).toBe(1);
    });

    it('streaming options: WATCH_REGION by default, ?region= overrides (any case)', async () => {
      tmdb.details.mockResolvedValue(details(3));
      type Body = {
        watch: {
          region: string;
          stream: unknown[];
          buy: { name: string }[];
        } | null;
        watchRegions: string[];
      };
      const us = (await http().get('/movies/3').expect(200)).body as Body;
      expect(us.watch).toMatchObject({
        region: 'US',
        stream: [{ id: 8, name: 'Netflix', logoPath: '/n.png' }],
      });
      expect(us.watchRegions).toEqual(['GB']); // only countries where it's free; US/IN are paid-only
      const inRes = (await http().get('/movies/3?region=in').expect(200))
        .body as Body;
      expect(inRes.watch).toMatchObject({
        region: 'IN',
        buy: [{ name: 'YouTube' }],
      });
      const none = (await http().get('/movies/3?region=BD').expect(200))
        .body as Body & { watchRegion: string };
      expect(none.watch).toBeNull();
      expect(none.watchRegion).toBe('BD');
    });

    it.each(['USA', 'u1', '__proto__', 'region=US&region=IN'])(
      'bad region %s → 400',
      async (r) => {
        const q = r.includes('=') ? r : `region=${r}`;
        await http().get(`/movies/3?${q}`).expect(400);
      },
    );

    it('offers a nexstream embed for the movie', async () => {
      tmdb.details.mockResolvedValue(details(1));
      const res = await http().get('/movies/1').expect(200);
      const body = res.body as {
        stream: { source: string; embedUrl: string } | null;
      };
      expect(body.stream).toEqual({
        source: 'nexstream',
        embedUrl:
          'https://api.codespecters.com/embed/movie/1?apikey=test-nexstream-key-0123456789abcdef',
      });
    });

    it('unpublished links stay hidden', async () => {
      tmdb.details.mockResolvedValue(details(2));
      const res = await http().get('/movies/2').expect(200);
      expect((res.body as { links: unknown[] }).links).toEqual([]);
    });

    it('non-numeric id → 400; TMDB 404 → 404 and no view counted', async () => {
      await http().get('/movies/abc').expect(400);
      tmdb.details.mockRejectedValue(new NotFoundException());
      await http().get('/movies/777').expect(404);
      expect(await views.findOne({ tmdbId: 777 })).toBeNull();
    });
  });

  describe('GET /movies/tv/:id', () => {
    const show = (id: number) => ({
      id,
      name: `Show ${id}`,
      original_name: `Show ${id}`,
      overview: 'A great TV series.',
      poster_path: `/p${id}.jpg`,
      backdrop_path: null,
      first_air_date: '2020-01-01',
      vote_average: 8,
      vote_count: 200,
      popularity: 2,
      original_language: 'en',
      genre_ids: [18],
      genres: [{ id: 18, name: 'Drama' }],
      number_of_seasons: 2,
      number_of_episodes: 20,
      status: 'Returning Series',
      seasons: [
        {
          season_number: 1,
          episode_count: 10,
          air_date: '2020-01-01',
          poster_path: null,
        },
        {
          season_number: 2,
          episode_count: 10,
          air_date: '2022-01-01',
          poster_path: null,
        },
      ],
    });

    it('returns TV details with NexStream embed for S1E1 by default', async () => {
      tmdb.tvDetails.mockResolvedValue(show(1399));
      const res = await http().get('/movies/tv/1399').expect(200);
      const body = res.body as {
        name: string;
        numberOfSeasons: number;
        numberOfEpisodes: number;
        season: number;
        episode: number;
        stream: { source: string; embedUrl: string } | null;
      };
      expect(body.name).toBe('Show 1399');
      expect(body.numberOfSeasons).toBe(2);
      expect(body.numberOfEpisodes).toBe(20);
      expect(body.season).toBe(1);
      expect(body.episode).toBe(1);
      expect(body.stream).toEqual({
        source: 'nexstream',
        embedUrl:
          'https://api.codespecters.com/embed/tv/1399/1/1?apikey=test-nexstream-key-0123456789abcdef',
      });
    });

    it('honors ?season=&episode= query params', async () => {
      tmdb.tvDetails.mockResolvedValue(show(1399));
      const res = await http()
        .get('/movies/tv/1399?season=2&episode=5')
        .expect(200);
      const body = res.body as {
        season: number;
        episode: number;
        stream: { embedUrl: string } | null;
      };
      expect(body.season).toBe(2);
      expect(body.episode).toBe(5);
      expect(body.stream!.embedUrl).toBe(
        'https://api.codespecters.com/embed/tv/1399/2/5?apikey=test-nexstream-key-0123456789abcdef',
      );
    });

    it('invalid season/episode → 400', async () => {
      await http().get('/movies/tv/1399?season=0').expect(400);
      await http().get('/movies/tv/1399?episode=-1').expect(400);
      tmdb.tvDetails.mockResolvedValue(show(1399));
      await http().get('/movies/tv/1399?season=abc').expect(400);
    });

    it('TMDB 404 → 404', async () => {
      tmdb.tvDetails.mockRejectedValue(new NotFoundException());
      await http().get('/movies/tv/999999').expect(404);
    });
  });
});
