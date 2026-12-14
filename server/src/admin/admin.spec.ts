import { NotFoundException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { getModelToken } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import request from 'supertest';
import { createTestApp, type TestApp } from '../../test/create-test-app';
import { ACCESS_COOKIE } from '../auth/cookies';
import { MovieLink } from '../database/schemas/movie-link.schema';
import { ViewStat } from '../database/schemas/view-stat.schema';
import { TmdbService } from '../tmdb/tmdb.service';

const adminCookie = `${ACCESS_COOKIE}=${new JwtService().sign(
  { sub: 'admin', role: 'admin' },
  { secret: process.env.JWT_ACCESS_SECRET!, expiresIn: 600 },
)}`;
const drive = (label = 'Drive 1080p') => ({
  label,
  url: 'https://drive.google.com/file/d/abc',
  quality: '1080p',
  size: '1.4 GB',
});

describe('Admin API', () => {
  let app: TestApp;
  let links: Model<MovieLink>;
  let views: Model<ViewStat>;
  const details = jest.fn((id: number) =>
    id === 404
      ? Promise.reject(new NotFoundException())
      : Promise.resolve({ title: `Movie ${id}`, poster_path: `/p${id}.jpg` }),
  );

  beforeAll(async () => {
    app = await createTestApp((b) =>
      b.overrideProvider(TmdbService).useValue({ details }),
    );
    links = app.get(getModelToken(MovieLink.name));
    views = app.get(getModelToken(ViewStat.name));
  });
  afterAll(() => app.close());
  beforeEach(async () => {
    await Promise.all([links.deleteMany({}), views.deleteMany({})]);
    details.mockClear();
  });

  const http = () => request(app.getHttpServer());
  const as = <T extends request.Test>(r: T) => r.set('Cookie', adminCookie);

  it.each([
    ['get', '/admin/stats'],
    ['get', '/admin/links'],
    ['get', '/admin/links/1'],
    ['put', '/admin/links/1'],
    ['patch', '/admin/links/1/publish'],
    ['delete', '/admin/links/1'],
    ['post', '/admin/links/import'],
  ] as const)('%s %s without a session → 401', async (method, url) => {
    await http()[method](url).send({}).expect(401);
  });

  describe('CRUD', () => {
    it('PUT creates (host derived, unpublished by default), GET returns it with the TMDB title', async () => {
      const res = await as(http().put('/admin/links/550'))
        .send({ links: [drive()] })
        .expect(200);
      expect(res.body).toMatchObject({
        tmdbId: 550,
        mediaType: 'movie',
        title: 'Movie 550',
        published: false,
        links: [
          {
            label: 'Drive 1080p',
            host: 'drive.google.com',
            quality: '1080p',
            size: '1.4 GB',
          },
        ],
      });
      await as(http().get('/admin/links/550')).expect(200);
    });

    it('PUT replaces the link list and can publish in one go', async () => {
      await as(http().put('/admin/links/550'))
        .send({ links: [drive('a'), drive('b')] })
        .expect(200);
      const res = await as(http().put('/admin/links/550'))
        .send({ links: [drive('c')], published: true })
        .expect(200);
      expect(res.body).toMatchObject({
        published: true,
        links: [{ label: 'c' }],
      });
      expect(await links.countDocuments()).toBe(1);
    });

    it('emptying links auto-unpublishes', async () => {
      await as(http().put('/admin/links/550'))
        .send({ links: [drive()], published: true })
        .expect(200);
      const res = await as(http().put('/admin/links/550'))
        .send({ links: [] })
        .expect(200);
      expect((res.body as { published: boolean }).published).toBe(false);
    });

    it('unknown TMDB id → 404, nothing saved', async () => {
      await as(http().put('/admin/links/404'))
        .send({ links: [drive()] })
        .expect(404);
      expect(await links.countDocuments()).toBe(0);
    });

    it.each([
      [
        'disallowed host',
        { links: [{ label: 'x', url: 'https://evil.example/x' }] },
        /not allowed/,
      ],
      [
        'http link',
        { links: [{ label: 'x', url: 'http://mega.nz/x' }] },
        /https/,
      ],
      [
        'javascript link',
        { links: [{ label: 'x', url: 'javascript:alert(1)' }] },
        /https/,
      ],
      [
        'publish with no links',
        { links: [], published: true },
        /at least one link/,
      ],
      [
        'empty label',
        { links: [{ label: '  ', url: 'https://mega.nz/x' }] },
        /label/,
      ],
      ['bad size', { links: [{ ...drive(), size: 'huge' }] }, /size/],
      [
        'client-sent host',
        { links: [{ ...drive(), host: 'mega.nz' }] },
        /host should not exist/,
      ],
      [
        'too many links',
        { links: Array.from({ length: 21 }, () => drive()) },
        /links/,
      ],
      ['bad mediaType', { links: [], mediaType: 'person' }, /mediaType/],
    ])('PUT rejects %s with 400', async (_name, body, msg) => {
      const res = await as(http().put('/admin/links/550'))
        .send(body)
        .expect(400);
      expect(JSON.stringify(res.body)).toMatch(msg);
      expect(await links.countDocuments()).toBe(0);
    });

    it('publish toggle; publishing an empty title is refused; missing → 404', async () => {
      await as(http().put('/admin/links/550'))
        .send({ links: [drive()] })
        .expect(200);
      const on = await as(http().patch('/admin/links/550/publish'))
        .send({ published: true })
        .expect(200);
      expect((on.body as { published: boolean }).published).toBe(true);
      await as(http().patch('/admin/links/550/publish'))
        .send({ published: false })
        .expect(200);

      await as(http().put('/admin/links/551')).send({ links: [] }).expect(200);
      await as(http().patch('/admin/links/551/publish'))
        .send({ published: true })
        .expect(400);
      await as(http().patch('/admin/links/999/publish'))
        .send({ published: false })
        .expect(404);
      await as(http().patch('/admin/links/550/publish'))
        .send({ published: 'yes' })
        .expect(400);
    });

    it('DELETE removes; second DELETE → 404', async () => {
      await as(http().put('/admin/links/550'))
        .send({ links: [drive()] })
        .expect(200);
      await as(http().delete('/admin/links/550')).expect(204);
      await as(http().delete('/admin/links/550')).expect(404);
    });

    it('mediaType keeps movie and tv entries apart', async () => {
      await as(http().put('/admin/links/550'))
        .send({ links: [drive()] })
        .expect(200);
      await as(http().put('/admin/links/550'))
        .send({ links: [drive('tv')], mediaType: 'tv' })
        .expect(200);
      const tv = await as(http().get('/admin/links/550?mediaType=tv')).expect(
        200,
      );
      expect(tv.body).toMatchObject({
        mediaType: 'tv',
        title: null,
        links: [{ label: 'tv' }],
      });
      await as(http().delete('/admin/links/550?mediaType=tv')).expect(204);
      await as(http().get('/admin/links/550')).expect(200);
    });

    it('list paginates, filters, sorts newest first', async () => {
      for (const id of [1, 2, 3])
        await as(http().put(`/admin/links/${id}`)).send({
          links: [drive()],
          published: id !== 2,
        });
      const all = await as(http().get('/admin/links')).expect(200);
      expect(all.body).toMatchObject({ page: 1, total: 3, totalPages: 1 });
      expect(
        (all.body as { results: { tmdbId: number }[] }).results.map(
          (r) => r.tmdbId,
        ),
      ).toEqual([3, 2, 1]);
      const pub = await as(http().get('/admin/links?published=false')).expect(
        200,
      );
      expect(
        (pub.body as { results: { tmdbId: number }[] }).results.map(
          (r) => r.tmdbId,
        ),
      ).toEqual([2]);
      await as(http().get('/admin/links?page=0')).expect(400);
      await as(http().get('/admin/links?published=maybe')).expect(400);
    });
  });

  describe('bulk import', () => {
    it('upserts every item', async () => {
      await as(http().put('/admin/links/10'))
        .send({ links: [drive('old')] })
        .expect(200);
      const res = await as(http().post('/admin/links/import'))
        .send({
          items: [
            { tmdbId: 10, links: [drive('new')], published: true },
            { tmdbId: 11, links: [drive()] },
            { tmdbId: 12, mediaType: 'tv', links: [drive()] },
          ],
        })
        .expect(201);
      expect(res.body).toEqual({ created: 2, updated: 1, total: 3 });
      expect((await links.findOne({ tmdbId: 10 }).lean())?.links[0].label).toBe(
        'new',
      );
    });

    it('is all-or-nothing: one bad item → 400 naming it, nothing written', async () => {
      const res = await as(http().post('/admin/links/import'))
        .send({
          items: [
            { tmdbId: 20, links: [drive()] },
            {
              tmdbId: 21,
              links: [{ label: 'x', url: 'https://evil.example/x' }],
            },
          ],
        })
        .expect(400);
      expect((res.body as { message: string }).message).toMatch(
        /items\[1\] \(tmdbId 21\)/,
      );
      expect(await links.countDocuments()).toBe(0);
    });

    it.each([
      ['empty', { items: [] }],
      ['not an array', { items: 'x' }],
      ['bare array body', [{ tmdbId: 1, links: [] }]],
      ['bad tmdbId', { items: [{ tmdbId: -1, links: [] }] }],
      [
        'duplicates',
        {
          items: [
            { tmdbId: 1, links: [] },
            { tmdbId: 1, links: [] },
          ],
        },
      ],
      [
        'over 500',
        {
          items: Array.from({ length: 501 }, (_, i) => ({
            tmdbId: i + 1,
            links: [],
          })),
        },
      ],
    ])('rejects %s with 400', async (_name, body) => {
      await as(http().post('/admin/links/import')).send(body).expect(400);
      expect(await links.countDocuments()).toBe(0);
    });
  });

  it('stats: counts, top viewed with titles, recent', async () => {
    await as(http().put('/admin/links/1')).send({
      links: [drive(), drive()],
      published: true,
    });
    await as(http().put('/admin/links/2')).send({ links: [drive()] });
    await views.create([
      { tmdbId: 7, count: 5 },
      { tmdbId: 8, count: 50 },
    ]);
    const res = await as(http().get('/admin/stats')).expect(200);
    expect(res.body).toMatchObject({
      titles: 2,
      publishedTitles: 1,
      links: 3,
      topViewed: [
        { tmdbId: 8, count: 50, title: 'Movie 8' },
        { tmdbId: 7, count: 5, title: 'Movie 7' },
      ],
    });
    expect(
      (res.body as { recent: { tmdbId: number }[] }).recent.map(
        (r) => r.tmdbId,
      ),
    ).toEqual([2, 1]);
  });
});
