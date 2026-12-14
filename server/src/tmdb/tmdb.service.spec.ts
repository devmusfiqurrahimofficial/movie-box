import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { BadGatewayException, NotFoundException } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { validateEnv } from '../config/env';
import type { Cache } from 'cache-manager';
import { TmdbModule } from './tmdb.module';
import { TmdbService } from './tmdb.service';

const KEY = process.env.TMDB_API_KEY!;
const page = { page: 1, results: [], total_pages: 1, total_results: 0 };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('TmdbService', () => {
  let moduleRef: TestingModule;
  let tmdb: TmdbService;
  let fetchMock: jest.SpiedFunction<typeof fetch>;

  beforeEach(async () => {
    // fresh module → fresh cache per test
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        TmdbModule,
      ],
    })
      .setLogger({ log() {}, error() {}, warn() {} })
      .compile();
    tmdb = moduleRef.get(TmdbService);
    await moduleRef.get<Cache>(CACHE_MANAGER).clear(); // store is module-scoped, shared across instances
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(async () => {
    fetchMock.mockRestore();
    await moduleRef.close();
  });

  const calledUrl = (i = 0) => new URL(fetchMock.mock.calls[i][0] as string);

  it('builds the URL with key, language and params', async () => {
    fetchMock.mockResolvedValue(json(page));
    await tmdb.byGenre(28, 2);
    const url = calledUrl();
    expect(url.origin + url.pathname).toBe(
      'https://api.themoviedb.org/3/discover/movie',
    );
    expect(url.searchParams.get('api_key')).toBe(KEY);
    expect(url.searchParams.get('with_genres')).toBe('28');
    expect(url.searchParams.get('page')).toBe('2');
    expect(url.searchParams.get('include_adult')).toBe('false');
    expect(url.searchParams.get('language')).toBe('en-US');
  });

  it('caches responses', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(page)));
    await tmdb.popular();
    await tmdb.popular();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await tmdb.popular(2); // different params → different key
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('de-duplicates concurrent identical requests', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json(page)));
    const [a, b, c] = await Promise.all([
      tmdb.trending(),
      tmdb.trending(),
      tmdb.trending(),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(b).toEqual(c);
  });

  it.each([503, 429])('retries once on %i then succeeds', async (status) => {
    fetchMock
      .mockResolvedValueOnce(json({}, status))
      .mockResolvedValueOnce(json(page));
    await expect(tmdb.upcoming()).resolves.toEqual(page);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retries once on network error / timeout', async () => {
    fetchMock
      .mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'))
      .mockResolvedValueOnce(json(page));
    await expect(tmdb.nowPlaying()).resolves.toEqual(page);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives up after the second failure with 502 and does not cache it', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({}, 500)));
    await expect(tmdb.topRated()).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fetchMock.mockImplementation(() => Promise.resolve(json(page)));
    await expect(tmdb.topRated()).resolves.toEqual(page);
  });

  it('404 → NotFound without retry; 401 → 502 without retry', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 404));
    await expect(tmdb.details(999999999)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    fetchMock.mockResolvedValueOnce(json({}, 401));
    await expect(tmdb.popular()).rejects.toBeInstanceOf(BadGatewayException);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('invalid ids never reach TMDB', () => {
    expect(() => tmdb.details(0)).toThrow(NotFoundException);
    expect(() => tmdb.details(1.5)).toThrow(NotFoundException);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('details appends videos, credits, similar, watch providers', async () => {
    fetchMock.mockResolvedValue(json({ id: 550 }));
    await tmdb.details(550);
    const url = calledUrl();
    expect(url.pathname).toBe('/3/movie/550');
    expect(url.searchParams.get('append_to_response')).toBe(
      'videos,credits,similar,watch/providers',
    );
  });

  it('genres unwraps the list', async () => {
    fetchMock.mockResolvedValue(json({ genres: [{ id: 28, name: 'Action' }] }));
    await expect(tmdb.genres()).resolves.toEqual([{ id: 28, name: 'Action' }]);
  });

  it('bad JSON → 502', async () => {
    fetchMock.mockResolvedValue(new Response('<html>', { status: 200 }));
    await expect(tmdb.popular()).rejects.toBeInstanceOf(BadGatewayException);
  });
});
