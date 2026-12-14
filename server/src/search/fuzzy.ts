/** Pure text helpers for typo-tolerant search. No I/O. */

/** Lowercase, strip diacritics and punctuation, collapse spaces: "Amélie: Part-2!" → "amelie part 2". */
export function normalize(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const ARTICLE = /^(the|a|an) /;

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[b.length];
}

const ratio = (a: string, b: string) =>
  1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);

/**
 * 0..1 similarity of a normalized query to a title. Also compares against the title's
 * same-length prefix (user still typing / title has a subtitle) and without a leading article.
 */
export function similarity(query: string, title: string): number {
  const q = normalize(query);
  const t = normalize(title);
  if (!q || !t) return 0;
  let best = 0;
  for (const variant of new Set([t, t.replace(ARTICLE, '')])) {
    best = Math.max(
      best,
      ratio(q, variant),
      ratio(q, variant.slice(0, q.length)) * 0.95, // prefix match ranks just below a full match
    );
  }
  return best;
}

const MAX_CANDIDATES = 4;

/**
 * Alternative queries for when TMDB (prefix-matching, not typo-tolerant) finds little:
 * normalized text, long words cut to ~60% (drops a typo near the end), and each long word alone.
 */
export function fallbackQueries(query: string): string[] {
  const norm = normalize(query);
  const words = norm.split(' ').filter(Boolean);
  const cut = (w: string) =>
    w.length > 4 ? w.slice(0, Math.max(3, Math.ceil(w.length * 0.6))) : w;
  const out = new Set<string>([
    norm,
    words.map(cut).join(' '),
    ...(words.length > 1 ? words.filter((w) => w.length > 4) : []),
  ]);
  out.delete(query.trim().toLowerCase()); // already searched
  out.delete('');
  return [...out].slice(0, MAX_CANDIDATES);
}
