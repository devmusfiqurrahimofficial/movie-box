'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { year } from '@/lib/format';
import type { MovieSummary } from '@/lib/types';
import { AvailableBadge, Rating } from './movie-card';
import { tmdbImage } from '@/lib/tmdb-image';

const INTERVAL_MS = 7000;

export function HeroCarousel({ movies }: { movies: MovieSummary[] }) {
  const slides = movies.filter((m) => m.backdropPath).slice(0, 5);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  // Hidden slides are still "in viewport", so they'd compete with the LCP image: load them after the page.
  const [pageLoaded, setPageLoaded] = useState(false);

  useEffect(() => {
    if (document.readyState === 'complete') return setPageLoaded(true);
    const onLoad = () => setPageLoaded(true);
    window.addEventListener('load', onLoad, { once: true });
    return () => window.removeEventListener('load', onLoad);
  }, []);

  useEffect(() => {
    if (paused || slides.length < 2) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), INTERVAL_MS);
    return () => clearInterval(t);
  }, [paused, slides.length]);

  if (slides.length === 0) return null;
  const go = (i: number) => setIndex((i + slides.length) % slides.length);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Trending now"
      className="relative h-[62vh] min-h-[420px] max-h-[720px] overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {slides.map((m, i) => (
        <div
          key={m.id}
          role="group"
          aria-roledescription="slide"
          aria-label={`${i + 1} of ${slides.length}`}
          aria-hidden={i !== index}
          inert={i !== index}
          className={`absolute inset-0 transition-opacity duration-700 ${i === index ? 'opacity-100' : 'opacity-0'}`}
        >
          {(i === 0 || i === index || pageLoaded) && (
            <Image
              src={tmdbImage(m.backdropPath!, 'w1280')}
              alt=""
              fill
              priority={i === 0} // LCP image
              sizes="100vw"
              className="object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/50 to-bg/10" />
          <div className="absolute inset-0 bg-gradient-to-r from-bg/90 via-bg/30 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 mx-auto max-w-7xl px-4 pb-14 sm:px-6">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-accent">
              Trending this week
            </p>
            <h2 className="max-w-2xl text-3xl font-bold sm:text-5xl">{m.title}</h2>
            <p className="mt-3 flex items-center gap-3 text-sm text-muted">
              {year(m.releaseDate) && <span>{year(m.releaseDate)}</span>}
              <Rating value={m.rating} />
              {m.available && <AvailableBadge />}
            </p>
            <p className="mt-3 line-clamp-3 max-w-xl text-sm text-fg/85 sm:text-base">{m.overview}</p>
            <Link
              href={`/movie/${m.id}`}
              className="mt-5 inline-block rounded-full bg-accent px-6 py-2.5 font-semibold text-bg hover:bg-accent-hover"
            >
              View details
            </Link>
          </div>
        </div>
      ))}

      {slides.length > 1 && (
        <div className="absolute bottom-5 right-4 flex items-center gap-2 sm:right-6">
          <button type="button" onClick={() => go(index - 1)} aria-label="Previous slide" className="grid size-9 place-items-center rounded-full bg-bg/70 ring-1 ring-border hover:bg-surface-2">
            ‹
          </button>
          {slides.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => go(i)}
              aria-label={`Show slide ${i + 1}: ${m.title}`}
              aria-current={i === index}
              className="group grid h-6 min-w-6 place-items-center" // 24px target, small visual dot
            >
              <span
                aria-hidden
                className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-accent' : 'w-2 bg-fg/40 group-hover:bg-fg/70'}`}
              />
            </button>
          ))}
          <button type="button" onClick={() => go(index + 1)} aria-label="Next slide" className="grid size-9 place-items-center rounded-full bg-bg/70 ring-1 ring-border hover:bg-surface-2">
            ›
          </button>
        </div>
      )}
    </section>
  );
}
