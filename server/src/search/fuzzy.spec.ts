import { fallbackQueries, levenshtein, normalize, similarity } from './fuzzy';

describe('fuzzy', () => {
  it('normalize strips diacritics, punctuation, case', () => {
    expect(normalize('  Amélie: Part-2! ')).toBe('amelie part 2');
    expect(normalize('Spider-Man')).toBe('spider man');
    expect(normalize('東京物語')).toBe('東京物語'); // non-Latin letters survive
    expect(normalize('!!!')).toBe('');
  });

  it('levenshtein', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('same', 'same')).toBe(0);
  });

  it.each([
    ['intersteller', 'Interstellar', 0.8],
    ['the dark knigt', 'The Dark Knight', 0.9],
    ['avangers', 'Avengers: Infinity War', 0.8], // prefix of a subtitled title
    ['avangers', 'The Avengers', 0.8], // leading article ignored
    ['godfathr', 'The Godfather', 0.8],
    ['leonard dicaprio', 'Leonardo DiCaprio', 0.9],
    ['amelie', 'Amélie', 1],
  ])('%s ~ %s ≥ %d', (q, title, min) => {
    expect(similarity(q, title)).toBeGreaterThanOrEqual(min);
  });

  it('unrelated titles score low', () => {
    expect(similarity('intersteller', 'Mountain Miracle')).toBeLessThan(0.55);
    expect(similarity('godfathr', 'Godzilla')).toBeLessThan(0.55);
    expect(similarity('', 'x')).toBe(0);
  });

  it('full match outranks prefix match', () => {
    expect(similarity('avengers', 'Avengers')).toBeGreaterThan(
      similarity('avengers', 'Avengers: Endgame'),
    );
  });

  it('fallbackQueries: truncated long words, single long words, no duplicates of the original', () => {
    expect(fallbackQueries('intersteller')).toEqual(['interste']);
    expect(fallbackQueries('the dark knigt')).toEqual([
      'the dark kni',
      'knigt',
    ]);
    expect(fallbackQueries('Amélie')).toEqual(['amelie', 'amel']);
    expect(fallbackQueries('leonard dicaprio')).toEqual([
      'leona dicap',
      'leonard',
      'dicaprio',
    ]);
    expect(fallbackQueries('up')).toEqual([]);
    expect(
      fallbackQueries('a b c d e f g h ij kl mnopq rstuv wxyza bcdef').length,
    ).toBeLessThanOrEqual(4);
  });
});
