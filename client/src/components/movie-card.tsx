import Image from 'next/image';
import Link from 'next/link';
import { year } from '@/lib/format';
import type { MovieSummary } from '@/lib/types';
import { tmdbImage } from '@/lib/tmdb-image';

export function AvailableBadge({ className = '' }: { className?: string }) {
  return (
    <span
      className={`rounded-full bg-ok/90 px-2 py-0.5 text-[11px] font-semibold text-black ${className}`}
    >
      Available
    </span>
  );
}

export function Rating({ value }: { value: number }) {
  if (!value) return null;
  return (
    <span className="text-gold" aria-label={`Rated ${value} out of 10`}>
      ★ <span className="text-fg">{value.toFixed(1)}</span>
    </span>
  );
}

/** Poster card. `href` lets search reuse it for TV (no detail page yet). */
export function MovieCard({
  movie,
  href = `/movie/${movie.id}`,
}: {
  movie: MovieSummary;
  href?: string | null;
}) {
  const body = (
    <>
      <div className="relative aspect-[2/3] overflow-hidden rounded-lg bg-surface-2">
        {movie.posterPath ? (
          <Image
            src={tmdbImage(movie.posterPath, 'w500')}
            alt=""
            // Cards are ~145–200px everywhere: fixed size → a 2-entry srcset (1x w185, 2x w342) instead of 7 per card.
            width={160}
            height={240}
            className="size-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center p-2 text-center text-xs text-muted">
            No poster
          </span>
        )}
        {movie.available && <AvailableBadge className="absolute left-2 top-2" />}
      </div>
      <h3 className="mt-2 line-clamp-2 text-sm font-medium leading-snug group-hover:text-accent-hover">
        {movie.title}
      </h3>
      <p className="mt-0.5 flex gap-2 text-xs text-muted">
        {year(movie.releaseDate) && <span>{year(movie.releaseDate)}</span>}
        <Rating value={movie.rating} />
      </p>
    </>
  );
  return href ? (
    <Link href={href} className="group block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent">
      {body}
    </Link>
  ) : (
    <div className="group">{body}</div>
  );
}
