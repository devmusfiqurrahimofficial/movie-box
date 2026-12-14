import { NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { createTestApp, type TestApp } from '../../test/create-test-app';
import { ACCESS_COOKIE } from '../auth/cookies';
import { FreeVideo } from '../database/schemas/free-video.schema';
import { TmdbService } from '../tmdb/tmdb.service';

const adminCookie = `${ACCESS_COOKIE}=${new JwtService().sign(
  { sub: 'admin', role: 'admin' },
  { secret: process.env.JWT_ACCESS_SECRET!, expiresIn: 600 },
)}`;
const PD = 'http://creativecommons.org/licenses/publicdomain/';

const iaDocs = [
  {
    identifier: 'his_girl_friday',
    title: 'His Girl Friday',
    year: '1940',
    downloads: 900,
    licenseurl: PD,
  },
  {
    identifier: 'hggf_copy',
    title: 'His Girl Friday (1940)',
    year: '1940',
    downloads: 100,
    licenseurl: PD,
  },
  {
    identifier: 'ripped_blockbuster',
    title: 'The Fast and the Furious',
    year: '2001',
    downloads: 800,
  }, // no license
  {
    identifier: 'stooges',
    title: 'Three Stooges Episodes',
    downloads: 700,
    licenseurl: PD,
  }, // no year
  // modern upload claiming a license: matched, but never auto-imported
  {
    identifier: 'rockstar-2011',
    title: 'Rockstar',
    year: '2011',
    downloads: 600,
    licenseurl: PD,
  },
  {
    identifier: 'nomatch',
    title: 'Some Obscure Reel',
    year: '1930',
    downloads: 50,
    licenseurl: PD,
  },
  {
    identifier: 'bad id with spaces',
    title: 'Nosferatu',
    year: '1922',
    downloads: 40,
    licenseurl: PD,
  },
];
const movie = (id: number, title: string, date: string) => ({
  id,
  title,
  original_title: title,
  release_date: date,
  poster_path: `/p${id}.jpg`,
  backdrop_path: null,
  vote_average: 7.46,
});

describe('Internet Archive full movies', () => {
  let app: TestApp;
  let videos: Model<FreeVideo>;
  const searchMovie = jest.fn((q: string) =>
    Promise.resolve({
      results: q.includes('His Girl Friday')
        ? [movie(3085, 'His Girl Friday', '1940-01-11')]
        : q === 'Rockstar'
          ? [movie(79464, 'Rockstar', '2011-11-11')]
          : [],
    }),
  );
  const details = jest.fn((id: number) =>
    id === 404
      ? Promise.reject(new NotFoundException())
      : Promise.resolve({
          ...movie(id, `Movie ${id}`, '1950-01-01'),
          genres: [],
          videos: { results: [] },
          credits: { cast: [], crew: [] },
          similar: { results: [] },
        }),
  );
  let iaMeta: Record<string, unknown> = {};
  let fetchSpy: jest.SpiedFunction<typeof fetch>;

  beforeAll(async () => {
    app = await createTestApp((b) =>
      b.overrideProvider(TmdbService).useValue({ searchMovie, details }),
    );
    videos = app.get(getModelToken(FreeVideo.name));
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await videos.deleteMany({});
    searchMovie.mockClear();
    fetchSpy = jest.spyOn(global, 'fetch').mockImplementation((input) => {
      const url = input as string;
      const body = url.includes('/advancedsearch.php')
        ? { response: { docs: iaDocs } }
        : { metadata: iaMeta };
      return Promise.resolve(
        new Response(JSON.stringify(body), { status: 200 }),
      );
    });
  });
  afterEach(() => fetchSpy.mockRestore());

  const http = () => request(app.getHttpServer());
  const as = <T extends request.Test>(r: T) => r.set('Cookie', adminCookie);
  type Status = { running: boolean; failed: boolean; [k: string]: unknown };
  /** Start an import (202) and poll its status until it finishes. */
  const runImport = async (body: object = {}): Promise<Status> => {
    await as(http().post('/admin/archive/import')).send(body).expect(202);
    for (let i = 0; i < 200; i++) {
      const res = await as(http().get('/admin/archive/import')).expect(200);
      const st = res.body as Status;
      if (!st.running) return st;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error('import did not finish');
  };

  it.each([
    ['post', '/admin/archive/import'],
    ['get', '/admin/archive/import'],
    ['get', '/admin/videos/1'],
    ['put', '/admin/videos/1'],
    ['delete', '/admin/videos/1'],
  ] as const)('%s %s without a session → 401', async (method, url) => {
    await http()[method](url).send({}).expect(401);
  });

  it('imports only licensed, dated, matched items; most downloaded copy wins; re-run adds nothing', async () => {
    const st = await runImport({ limit: 50 });
    expect(st).toMatchObject({
      running: false,
      failed: false,
      scanned: 4,
      checked: 4,
      matched: 2,
      added: 1,
    });
    expect(st.finishedAt).toEqual(expect.any(String));
    const url = decodeURIComponent(fetchSpy.mock.calls[0][0] as string);
    expect(url).toContain('rows=50');
    expect(url).toContain('licenseurl:*creativecommons.org*');
    expect(
      new URL(fetchSpy.mock.calls[0][0] as string).searchParams.get('q'),
    ).toContain(
      'collection:(feature_films OR prelinger OR classic_cartoons OR more_animation)',
    );
    const doc = await videos.findOne({ tmdbId: 3085 }).lean();
    expect(doc).toMatchObject({
      archiveId: 'his_girl_friday',
      downloads: 900,
      rating: 7.5,
      manual: false,
    });
    expect(await runImport()).toMatchObject({ matched: 2, added: 0 });
    expect(fetchSpy.mock.calls.at(-1)?.[0] as string).toContain('rows=20000');
  });

  it('public: /movies/watch lists them, the movie page gets the player, lists flag them available', async () => {
    await runImport();
    const list = await http().get('/movies/watch').expect(200);
    expect(list.body).toMatchObject({
      page: 1,
      totalResults: 1,
      results: [
        {
          id: 3085,
          title: 'His Girl Friday',
          posterPath: '/p3085.jpg',
          available: true,
        },
      ],
    });
    const page = await http().get('/movies/3085').expect(200);
    expect((page.body as { video: unknown }).video).toEqual({
      source: 'archive',
      id: 'his_girl_friday',
    });
    expect(
      ((await http().get('/movies/1').expect(200)).body as { video: unknown })
        .video,
    ).toBeNull();
    await http().get('/movies/watch?page=0').expect(400);
  });

  it('IA outage → the job ends as failed', async () => {
    fetchSpy.mockResolvedValue(new Response('down', { status: 503 }));
    expect(await runImport()).toMatchObject({
      running: false,
      failed: true,
      added: 0,
    });
  });

  it('IA 200 with an error body → the job ends as failed', async () => {
    fetchSpy.mockResolvedValue(new Response(JSON.stringify({ error: 'busy' })));
    expect(await runImport()).toMatchObject({ failed: true, scanned: 0 });
  });

  it('one import at a time (409 while running); limit is bounded', async () => {
    let release!: () => void;
    fetchSpy.mockImplementation(
      () =>
        new Promise((r) => {
          release = () =>
            r(new Response(JSON.stringify({ response: { docs: [] } })));
        }),
    );
    await as(http().post('/admin/archive/import')).send({}).expect(202);
    await as(http().post('/admin/archive/import')).send({}).expect(409);
    expect((await as(http().get('/admin/archive/import'))).body).toMatchObject({
      running: true,
    });
    release();
    await new Promise((r) => setTimeout(r, 50));
    expect((await as(http().get('/admin/archive/import'))).body).toMatchObject({
      running: false,
      scanned: 0,
    });
    for (const limit of [0, 20_001, 'all'])
      await as(http().post('/admin/archive/import'))
        .send({ limit })
        .expect(400);
  });

  describe('admin override', () => {
    it('attaches an openly licensed video; a later import keeps it', async () => {
      iaMeta = { mediatype: 'movies', licenseurl: PD };
      const res = await as(http().put('/admin/videos/3085'))
        .send({ archiveId: 'hggf_copy' })
        .expect(200);
      expect(res.body).toMatchObject({
        tmdbId: 3085,
        archiveId: 'hggf_copy',
        manual: true,
        title: 'Movie 3085',
      });
      await runImport();
      expect((await videos.findOne({ tmdbId: 3085 }).lean())?.archiveId).toBe(
        'hggf_copy',
      );
      await as(http().get('/admin/videos/3085')).expect(200);
      await as(http().delete('/admin/videos/3085')).expect(204);
      await as(http().get('/admin/videos/3085')).expect(404);
      await as(http().delete('/admin/videos/3085')).expect(404);
    });

    it.each([
      ['no license', { mediatype: 'movies' }],
      ['not a video', { mediatype: 'texts', licenseurl: PD }],
      ['unknown item', undefined],
    ])('rejects %s with 400', async (_name, meta) => {
      iaMeta = meta as Record<string, unknown>;
      await as(http().put('/admin/videos/3085'))
        .send({ archiveId: 'x_item' })
        .expect(400);
      expect(await videos.countDocuments()).toBe(0);
    });

    it.each([
      {},
      { archiveId: '../etc/passwd' },
      { archiveId: 'a b' },
      { archiveId: { $ne: 1 } },
    ])('bad body %j → 400 before any request', async (body) => {
      await as(http().put('/admin/videos/3085')).send(body).expect(400);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('unknown TMDB movie → 404', async () => {
      iaMeta = { mediatype: 'movies', licenseurl: PD };
      await as(http().put('/admin/videos/404'))
        .send({ archiveId: 'x_item' })
        .expect(404);
    });
  });
});
