/** Parse /browse search params with the same limits as the API, dropping anything invalid (never a 400). */

export const SORTS = {
  popularity: 'Most popular',
  rating: 'Top rated',
  release: 'Newest',
  title: 'Title A–Z',
} as const;
export type Sort = keyof typeof SORTS;

export const LANGUAGES: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  it: 'Italian',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Chinese',
  hi: 'Hindi',
  bn: 'Bengali',
  ta: 'Tamil',
  te: 'Telugu',
  ml: 'Malayalam',
  tr: 'Turkish',
  pt: 'Portuguese',
  ru: 'Russian',
};

export interface BrowseParams {
  genre?: number;
  year?: number;
  rating?: number;
  lang?: string;
  sort: Sort;
  new?: boolean;
  free?: boolean;
  page: number;
}

type Raw = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : undefined);
const int = (v: string | undefined, min: number, max: number) => {
  const n = Number(v);
  return v && Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};

export function parseBrowseParams(sp: Raw): BrowseParams {
  const rating = Number(one(sp.rating));
  const lang = one(sp.lang);
  const sort = one(sp.sort);
  return {
    genre: int(one(sp.genre), 1, 1_000_000),
    year: int(one(sp.year), 1874, 2100),
    rating: one(sp.rating) && rating >= 0 && rating <= 10 ? rating : undefined,
    lang: lang && /^[a-z]{2}$/.test(lang) ? lang : undefined,
    sort: sort && Object.hasOwn(SORTS, sort) ? (sort as Sort) : 'popularity',
    new: one(sp.new) === 'true' || undefined,
    free: one(sp.free) === 'true' || undefined,
    page: int(one(sp.page), 1, 500) ?? 1,
  };
}
