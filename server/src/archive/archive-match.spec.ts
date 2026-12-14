import type { TmdbMovie } from '../tmdb/tmdb.types';
import {
  archiveYear,
  isOpenLicense,
  pickMatch,
  titleCandidates,
} from './archive-match';

const tmdb = (id: number, title: string, date: string, original = title) =>
  ({ id, title, original_title: original, release_date: date }) as TmdbMovie;

describe('archive matching', () => {
  it('accepts only public domain / Creative Commons license URLs', () => {
    expect(
      isOpenLicense('http://creativecommons.org/licenses/publicdomain/'),
    ).toBe(true);
    expect(
      isOpenLicense('http://creativecommons.org/publicdomain/mark/1.0/'),
    ).toBe(true);
    expect(
      isOpenLicense('https://creativecommons.org/licenses/by-nc/4.0/'),
    ).toBe(true);
    expect(isOpenLicense(undefined)).toBe(false);
    expect(isOpenLicense('')).toBe(false);
    expect(
      isOpenLicense('https://evil.example/creativecommons.org/licenses/'),
    ).toBe(false);
  });

  it('cleans titles and keeps parenthetical alternates', () => {
    expect(titleCandidates('House_On_Haunted_Hill.avi')).toEqual([
      'House On Haunted Hill',
    ]);
    expect(
      titleCandidates(
        'Das Kabinett des Doktor Caligari ( The Cabinet of Dr. Caligari )',
      ),
    ).toEqual([
      'Das Kabinett des Doktor Caligari',
      'The Cabinet of Dr. Caligari',
    ]);
    expect(titleCandidates('The Lost World (1925)')).toEqual([
      'The Lost World',
    ]);
  });

  it('year from the field, else from the title, else null', () => {
    expect(archiveYear('1940', 'x')).toBe(1940);
    expect(archiveYear(['1954'], 'x')).toBe(1954);
    expect(archiveYear(undefined, 'New Job ( Charles Chaplin-1915)')).toBe(
      1915,
    );
    expect(archiveYear(undefined, 'Three Stooges Episodes')).toBeNull();
  });

  it('matches whole titles within ±1 year only', () => {
    const results = [
      tmdb(1, 'The Lost World: Jurassic Park', '1997-05-23'),
      tmdb(2, 'The Lost World', '1960-07-13'),
      tmdb(3, 'The Lost World', '1925-02-02'),
    ];
    expect(pickMatch(results, 'The Lost World', 1925)?.id).toBe(3);
    expect(pickMatch(results, 'The Lost World', 1926)?.id).toBe(3);
    expect(pickMatch(results, 'The Lost World', 1940)).toBeNull();
    expect(
      pickMatch([tmdb(4, 'Nosferatu', '1922-03-04')], 'His Girl Friday', 1922),
    ).toBeNull();
    expect(
      pickMatch(
        [tmdb(5, 'M', '1931-05-11', 'M - Eine Stadt sucht einen Mörder')],
        'M Eine Stadt sucht einen Morder',
        1931,
      )?.id,
    ).toBe(5);
  });
});
