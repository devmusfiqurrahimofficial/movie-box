import { ConfigModule } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import type { Model } from 'mongoose';
import { validateEnv } from '../config/env';
import { DatabaseModule } from './database.module';
import { MovieLink } from './schemas/movie-link.schema';
import { RefreshToken } from './schemas/refresh-token.schema';
import { ViewStat } from './schemas/view-stat.schema';

describe('DatabaseModule', () => {
  let moduleRef: TestingModule;
  let links: Model<MovieLink>;
  let tokens: Model<RefreshToken>;
  let views: Model<ViewStat>;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
        DatabaseModule,
      ],
    }).compile();
    links = moduleRef.get(getModelToken(MovieLink.name));
    tokens = moduleRef.get(getModelToken(RefreshToken.name));
    views = moduleRef.get(getModelToken(ViewStat.name));
    await Promise.all([
      links.syncIndexes(),
      tokens.syncIndexes(),
      views.syncIndexes(),
    ]);
  });

  afterAll(() => moduleRef.close());

  const link = {
    label: 'Drive 1080p',
    url: 'https://drive.google.com/file/d/abc',
    host: 'drive.google.com',
  };

  it('MovieLink is unique per (tmdbId, mediaType)', async () => {
    await links.create({ tmdbId: 550, mediaType: 'movie', links: [link] });
    await links.create({ tmdbId: 550, mediaType: 'tv' });
    await expect(
      links.create({ tmdbId: 550, mediaType: 'movie' }),
    ).rejects.toMatchObject({
      code: 11000,
    });
  });

  it('MovieLink defaults and timestamps', async () => {
    const doc = await links.create({ tmdbId: 13 });
    expect(doc.mediaType).toBe('movie');
    expect(doc.published).toBe(false);
    expect(doc.links).toEqual([]);
    expect(doc.createdAt).toBeInstanceOf(Date);
  });

  // Deliberately invalid input, so the patches are untyped.
  it.each<[string, Record<string, unknown>]>([
    ['http url', { links: [{ ...link, url: 'http://drive.google.com/x' }] }],
    ['javascript url', { links: [{ ...link, url: 'javascript:alert(1)' }] }],
    ['long label', { links: [{ ...link, label: 'x'.repeat(101) }] }],
    ['bad mediaType', { mediaType: 'person' }],
    ['non-integer tmdbId', { tmdbId: 1.5 }],
    ['zero tmdbId', { tmdbId: 0 }],
  ])('MovieLink rejects %s', async (_name, patch) => {
    await expect(links.create({ tmdbId: 99, ...patch })).rejects.toThrow();
  });

  it('indexes exist (unique compound, TTL, view count)', async () => {
    const linkIdx = await links.collection.indexes();
    expect(linkIdx).toContainEqual(
      expect.objectContaining({
        key: { tmdbId: 1, mediaType: 1 },
        unique: true,
      }),
    );
    expect(linkIdx).toContainEqual(
      expect.objectContaining({ key: { published: 1, updatedAt: -1 } }),
    );

    const tokenIdx = await tokens.collection.indexes();
    expect(tokenIdx).toContainEqual(
      expect.objectContaining({ key: { expiresAt: 1 }, expireAfterSeconds: 0 }),
    );
    expect(tokenIdx).toContainEqual(
      expect.objectContaining({ key: { jtiHash: 1 }, unique: true }),
    );

    const viewIdx = await views.collection.indexes();
    expect(viewIdx).toContainEqual(
      expect.objectContaining({ key: { tmdbId: 1 }, unique: true }),
    );
    expect(viewIdx).toContainEqual(
      expect.objectContaining({ key: { count: -1 } }),
    );
  });

  it('sanitizeFilter neutralizes operator injection', async () => {
    await tokens.create({
      jtiHash: 'real',
      expiresAt: new Date(Date.now() + 60_000),
    });
    // What an attacker would send as a JSON body: { "jtiHash": { "$ne": null } }
    const payload = JSON.parse('{"$ne":null}') as string;
    // wrapped in $eq → cannot cast an object to string → query rejected, nothing leaks
    await expect(tokens.findOne({ jtiHash: payload })).rejects.toThrow(/Cast/);
    expect(await tokens.findOne({ jtiHash: 'real' })).not.toBeNull();
  });
});
