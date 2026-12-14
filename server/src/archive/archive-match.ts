import { levenshtein, normalize } from '../search/fuzzy';
import type { TmdbMovie } from '../tmdb/tmdb.types';

/** Internet Archive item identifier (what goes in archive.org/embed/<id>). */
/**
 * Curated IA collections only: community uploads (opensource_movies, animation_unsorted…) often carry
 * false license claims. feature_films already contains the noir / sci-fi / silent sub-collections.
 */
export const ARCHIVE_COLLECTIONS = [
  'feature_films',
  'prelinger',
  'classic_cartoons',
  'more_animation',
];
/** All openly licensed items in ARCHIVE_COLLECTIONS: ~11.7k (Dec 2026). */
export const MAX_IMPORT = 20_000;

export const ARCHIVE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

// Only items their uploader marked public domain / Creative Commons. Items without a
// license (often ripped copyrighted films) are never imported or accepted.
const OPEN_LICENSE =
  /^https?:\/\/creativecommons\.org\/(publicdomain|licenses)\//i;
export const isOpenLicense = (url: unknown): boolean =>
  typeof url === 'string' && OPEN_LICENSE.test(url);

export interface ArchiveDoc {
  identifier: string;
  title: string;
  year: number;
  downloads: number;
}

const YEAR = /\b(18[89]\d|19\d\d|20[0-3]\d)\b/;
const MATCH_MIN = 0.85;

/** "The Lost World (1925) [HD].avi" → "The Lost World"; parenthetical text kept as alternates. */
export function titleCandidates(raw: string): string[] {
  const base = raw
    .replace(/\.(avi|mp4|mkv|mpe?g|ogv|wmv)$/i, '')
    .replace(/_/g, ' ');
  const inner = [...base.matchAll(/[([]([^)\]]+)[)\]]/g)].map((m) => m[1]);
  const main = base.replace(/[([][^)\]]*[)\]]/g, ' ');
  return [main, ...inner]
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter((t) => t.length > 1 && !/^\d+$/.test(t));
}

/** IA's `year` field, else a year inside the title; null when unknown (such items are skipped). */
export function archiveYear(year: unknown, title: string): number | null {
  const n = Number(Array.isArray(year) ? year[0] : year);
  if (Number.isInteger(n) && n >= 1880 && n <= 2039) return n;
  const m = YEAR.exec(title);
  return m ? Number(m[1]) : null;
}

/** Whole-title closeness (not prefix): "The Lost World" must not match "The Lost World: Jurassic Park". */
export function titleRatio(a: string, b: string): number {
  const x = normalize(a);
  const y = normalize(b);
  if (!x || !y) return 0;
  return 1 - levenshtein(x, y) / Math.max(x.length, y.length);
}

/** Best TMDB result within ±1 year of the IA item and ≥ 0.85 title closeness, else null. */
export function pickMatch(
  results: TmdbMovie[],
  title: string,
  year: number,
): TmdbMovie | null {
  let best: TmdbMovie | null = null;
  let bestScore = 0;
  for (const m of results) {
    const y = Number(m.release_date?.slice(0, 4));
    if (!y || Math.abs(y - year) > 1) continue;
    const score = Math.max(
      titleRatio(m.title, title),
      titleRatio(m.original_title ?? '', title),
    );
    if (score > bestScore) {
      best = m;
      bestScore = score;
    }
  }
  return bestScore >= MATCH_MIN ? best : null;
}
