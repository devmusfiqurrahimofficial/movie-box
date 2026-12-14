import type { TmdbMovie, TmdbVideo } from '../tmdb/tmdb.types';
import { pickTrailer, pickWatch, toSummary } from './movie.mapper';

const video = (p: Partial<TmdbVideo>): TmdbVideo => ({
  key: 'dQw4w9WgXcQ',
  site: 'YouTube',
  type: 'Trailer',
  name: 'v',
  official: false,
  ...p,
});

describe('pickTrailer', () => {
  it('prefers official trailer, then any trailer, then teaser', () => {
    expect(
      pickTrailer([
        video({ type: 'Teaser', name: 'teaser' }),
        video({ name: 'fan' }),
        video({ official: true, name: 'official' }),
      ])?.name,
    ).toBe('official');
    expect(
      pickTrailer([
        video({ type: 'Teaser', name: 'teaser' }),
        video({ name: 'fan' }),
      ])?.name,
    ).toBe('fan');
    expect(pickTrailer([video({ type: 'Teaser', name: 'teaser' })])?.name).toBe(
      'teaser',
    );
  });

  it('ignores non-YouTube, clips, and malformed keys', () => {
    expect(
      pickTrailer([
        video({ site: 'Vimeo' }),
        video({ type: 'Clip' }),
        video({ key: '"><script>' }),
      ]),
    ).toBeNull();
    expect(pickTrailer([])).toBeNull();
  });
});

describe('toSummary', () => {
  it('normalizes empty date and rounds rating', () => {
    const m = {
      id: 1,
      title: 'T',
      overview: 'o',
      poster_path: null,
      backdrop_path: null,
      release_date: '',
      vote_average: 7.456,
      genre_ids: [28],
    } as unknown as TmdbMovie;
    expect(toSummary(m, true)).toEqual({
      id: 1,
      title: 'T',
      overview: 'o',
      posterPath: null,
      backdropPath: null,
      releaseDate: null,
      rating: 7.5,
      genreIds: [28],
      available: true,
    });
  });
});

describe('pickWatch', () => {
  const p = (id: number, prio: number) => ({
    provider_id: id,
    provider_name: `P${id}`,
    logo_path: `/p${id}.png`,
    display_priority: prio,
  });
  const results = {
    US: {
      link: 'https://www.themoviedb.org/movie/550/watch?locale=US',
      flatrate: [p(8, 2), p(9, 1)],
      free: [p(1, 5)],
      ads: [p(2, 3), p(1, 5)],
      buy: [p(3, 1)],
    },
    GB: { link: 'https://evil.example/x', rent: [p(4, 1)] },
    CA: { link: 'https://www.themoviedb.org/x' },
  };

  it('groups by type, merges free + ads, dedupes, sorts by TMDB priority', () => {
    expect(pickWatch(results, 'US')).toEqual({
      region: 'US',
      link: 'https://www.themoviedb.org/movie/550/watch?locale=US',
      stream: [
        { id: 9, name: 'P9', logoPath: '/p9.png' },
        { id: 8, name: 'P8', logoPath: '/p8.png' },
      ],
      free: [
        { id: 2, name: 'P2', logoPath: '/p2.png' },
        { id: 1, name: 'P1', logoPath: '/p1.png' },
      ],
      rent: [],
      buy: [{ id: 3, name: 'P3', logoPath: '/p3.png' }],
    });
  });

  it('drops a link that is not a TMDB watch page', () => {
    expect(pickWatch(results, 'GB')?.link).toBeNull();
  });

  it('null when the region is missing, empty, or a prototype key', () => {
    expect(pickWatch(results, 'BD')).toBeNull();
    expect(pickWatch(results, 'CA')).toBeNull();
    expect(pickWatch(results, 'constructor')).toBeNull();
    expect(pickWatch(undefined, 'US')).toBeNull();
  });
});
