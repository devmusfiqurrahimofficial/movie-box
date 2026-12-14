import { BadGatewayException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { createTestApp, type TestApp } from '../../test/create-test-app';
import { MovieLink } from '../database/schemas/movie-link.schema';
import { TmdbService } from '../tmdb/tmdb.service';
import type { TmdbMultiResult } from '../tmdb/tmdb.types';
import type { SearchResponse, Suggestion } from './search.service';

const movie = (
  id: number,
  title: string,
  popularity = 10,
): TmdbMultiResult => ({
  media_type: 'movie',
  id,
  title,
  original_title: title,
  overview: '',
  poster_path: null,
  backdrop_path: null,
  release_date: '2014-11-05',
  vote_average: 8,
  vote_count: 1,
  popularity,
  original_language: 'en',
  genre_ids: [],
});
const tv = (id: number, name: string): TmdbMultiResult => ({
  media_type: 'tv',
  id,
  name,
  original_name: name,
  overview: '',
  poster_path: null,
  backdrop_path: null,
  first_air_date: '2020-01-01',
  vote_average: 7,
  vote_count: 1,
  popularity: 10,
  original_language: 'en',
  genre_ids: [],
});
const person = (id: number, name: string): TmdbMultiResult => ({
  media_type: 'person',
  id,
  name,
  profile_path: null,
  known_for_department: 'Acting',
  popularity: 10,
  known_for: [{ title: 'Titanic' }, { name: 'Some Show' }],
});
const page = (...results: TmdbMultiResult[]) => ({
  page: 1,
  results,
  total_pages: 99,
  total_results: results.length,
});

describe('Search API', () => {
  let app: TestApp;
  const searchMulti = jest.fn<Promise<unknown>, [string, number]>();

  beforeAll(async () => {
    app = await createTestApp((b) =>
      b.overrideProvider(TmdbService).useValue({ searchMulti }),
    );
    const links: Model<MovieLink> = app.get(getModelToken(MovieLink.name));
    await links.create([
      {
        tmdbId: 20,
        published: true,
        links: [{ label: 'L', url: 'https://mega.nz/x', host: 'mega.nz' }],
      },
      {
        tmdbId: 30,
        mediaType: 'tv',
        published: true,
        links: [{ label: 'L', url: 'https://mega.nz/y', host: 'mega.nz' }],
      },
    ]);
  });
  afterAll(() => app.close());
  beforeEach(() => searchMulti.mockReset());

  const http = () => request(app.getHttpServer());

  it('groups movies / tv / people, flags availability per media type', async () => {
    searchMulti.mockResolvedValue(
      page(
        movie(10, 'Batman'),
        movie(20, 'Batman Begins'),
        tv(30, 'Batman'),
        person(40, 'Batman Fan'),
      ),
    );
    const res = await http().get('/search?q=batman').expect(200);
    const body = res.body as SearchResponse;
    expect(body.fuzzy).toBe(false);
    expect(body.totalPages).toBe(20); // capped
    expect(body.movies.map((m) => [m.id, m.available])).toEqual(
      expect.arrayContaining([
        [10, false],
        [20, true],
      ]),
    );
    expect(body.tv).toEqual([
      expect.objectContaining({
        id: 30,
        title: 'Batman',
        releaseDate: '2020-01-01',
        available: true,
      }),
    ]);
    expect(body.people).toEqual([
      {
        id: 40,
        name: 'Batman Fan',
        profilePath: null,
        department: 'Acting',
        knownFor: ['Titanic', 'Some Show'],
      },
    ]);
    expect(searchMulti).toHaveBeenCalledTimes(1); // enough direct hits → no fallback
  });

  it('boosts titles with cloud links above equally-matching ones', async () => {
    searchMulti.mockResolvedValue(
      page(
        movie(10, 'Batman', 50),
        movie(20, 'Batman', 50),
        movie(11, 'Batman', 50),
      ),
    );
    const body = (await http().get('/search?q=batman').expect(200))
      .body as SearchResponse;
    expect(body.movies[0].id).toBe(20);
  });

  it('typo: thin direct result triggers fallbacks, keeps similar titles, drops junk', async () => {
    searchMulti.mockImplementation((q) =>
      Promise.resolve(
        q === 'interste'
          ? page(
              movie(157336, 'Interstellar', 200),
              movie(99, 'Interstate 60'),
              movie(98, 'Mountain Miracle'),
            )
          : page(),
      ),
    );
    const body = (await http().get('/search?q=intersteller').expect(200))
      .body as SearchResponse;
    expect(searchMulti.mock.calls.map((c) => c[0])).toEqual([
      'intersteller',
      'interste',
    ]);
    expect(body.fuzzy).toBe(true);
    expect(body.totalPages).toBe(1);
    expect(body.movies[0].title).toBe('Interstellar');
    expect(body.movies.map((m) => m.title)).not.toContain('Mountain Miracle');
  });

  it('a failing fallback query does not fail the search', async () => {
    searchMulti
      .mockResolvedValueOnce(page())
      .mockRejectedValueOnce(new BadGatewayException())
      .mockResolvedValue(page(movie(1, 'The Dark Knight')));
    const body = (await http().get('/search?q=the dark knigt').expect(200))
      .body as SearchResponse;
    expect(body.movies.map((m) => m.title)).toEqual(['The Dark Knight']);
  });

  it('no fallback on page > 1', async () => {
    searchMulti.mockResolvedValue(page());
    await http().get('/search?q=intersteller&page=2').expect(200);
    expect(searchMulti).toHaveBeenCalledTimes(1);
    expect(searchMulti).toHaveBeenCalledWith('intersteller', 2);
  });

  it('suggest: top 8, mixed types, compact shape', async () => {
    searchMulti.mockResolvedValue(
      page(
        ...Array.from({ length: 12 }, (_, i) => movie(100 + i, `Star ${i}`)),
        person(5, 'Star Person'),
      ),
    );
    const res = await http().get('/search/suggest?q=star').expect(200);
    const body = res.body as Suggestion[];
    expect(body).toHaveLength(8);
    expect(body[0]).toEqual({
      mediaType: 'movie',
      id: expect.any(Number) as number,
      title: expect.stringMatching(/^Star/) as string,
      subtitle: '2014',
      imagePath: null,
      available: false,
    });
  });

  it('trims the query', async () => {
    searchMulti.mockResolvedValue(
      page(movie(1, 'Up'), movie(2, 'Up 2'), movie(3, 'Up 3')),
    );
    await http().get('/search?q=%20%20up%20%20').expect(200);
    expect(searchMulti).toHaveBeenCalledWith('up', 1);
  });

  it.each([
    '/search',
    '/search?q=',
    '/search?q=%20%20',
    `/search?q=${'x'.repeat(101)}`,
    '/search?q=a&page=0',
    '/search?q=a&page=21',
    '/search?q[$ne]=1',
    '/search?q=a&q=b',
    '/search?q=a&extra=1',
    '/search/suggest',
    '/search/suggest?q=a&page=2',
  ])('rejects %s with 400', async (url) => {
    await http().get(url).expect(400);
    expect(searchMulti).not.toHaveBeenCalled();
  });
});
