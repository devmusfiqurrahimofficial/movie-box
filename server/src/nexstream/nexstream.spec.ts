import type { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { NexStreamService } from './nexstream.service';

const key = 'nx_test_key_0123456789abcdefghijklmnop';

const config = { get: () => key } as unknown as ConfigService<Env, true>;

describe('NexStreamService', () => {
  it('builds a movie embed url from the tmdb id', () => {
    const svc = new NexStreamService(config);
    expect(svc.movieEmbedUrl(550)).toBe(
      `https://api.codespecters.com/embed/movie/550?apikey=${key}`,
    );
  });

  it('rejects non-positive / non-integer movie ids', () => {
    const svc = new NexStreamService(config);
    for (const id of [0, -1, 1.5, NaN])
      expect(svc.movieEmbedUrl(id)).toBeNull();
  });

  it('builds a tv episode embed url', () => {
    const svc = new NexStreamService(config);
    expect(svc.tvEmbedUrl(1399, 1, 1)).toBe(
      `https://api.codespecters.com/embed/tv/1399/1/1?apikey=${key}`,
    );
  });

  it('rejects invalid tv ids', () => {
    const svc = new NexStreamService(config);
    expect(svc.tvEmbedUrl(1399, 0, 1)).toBeNull();
    expect(svc.tvEmbedUrl(1399, 1, -2)).toBeNull();
  });

  it('returns null when no api key is configured', () => {
    const noKey = { get: () => undefined } as unknown as ConfigService<
      Env,
      true
    >;
    const svc = new NexStreamService(noKey);
    expect(svc.movieEmbedUrl(550)).toBeNull();
    expect(svc.tvEmbedUrl(1399, 1, 1)).toBeNull();
  });
});
