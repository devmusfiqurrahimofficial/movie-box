// Source URL for next/image. The Next optimizer resizes it to the srcset widths and serves WebP from
// this origin (no extra TLS handshake for the LCP image), so pick a size ≥ the largest rendered width.
export type TmdbSize = 'w185' | 'w500' | 'w780' | 'w1280';

export const tmdbImage = (path: string, size: TmdbSize) => `https://image.tmdb.org/t/p/${size}${path}`;
