'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { tmdbImage } from '@/lib/tmdb-image';

export type VideoSource = { label: string; src: string };

/** Click-to-load facade: no third-party iframe, scripts or cookies until the user presses play. */
export function VideoPlayer({
  sources,
  title,
  posterPath,
}: {
  sources: VideoSource[];
  title: string;
  posterPath: string | null;
}) {
  const [playing, setPlaying] = useState(false);
  const [i, setI] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const source = sources[i];
  if (!source) return null;

  return (
    <div>
      {sources.length > 1 && (
        <div role="group" aria-label="Choose a source" className="mb-3 flex flex-wrap gap-2">
          {sources.map((s, j) => (
            <button
              key={s.src}
              type="button"
              aria-pressed={j === i}
              onClick={() => setI(j)}
              className={`min-h-9 rounded-full border px-3 py-1 text-sm ${j === i ? 'border-accent bg-accent text-bg' : 'border-border hover:border-accent'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      {playing ? (
        <>
          <iframe
            ref={frameRef}
            key={source.src}
            src={source.src}
            title={`${title} (${source.label})`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="aspect-video w-full rounded-xl bg-black"
          />
          {/* Some embeds nest a redirecting iframe, which loses fullscreen permission; fullscreen our own frame instead. */}
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => frameRef.current?.requestFullscreen().catch(() => {})}
              className="min-h-9 rounded-full border border-border px-3 py-1 text-sm hover:border-accent"
            >
              ⛶ Full screen
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="group relative block aspect-video w-full overflow-hidden rounded-xl bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
        >
          {posterPath && (
            <Image
              src={tmdbImage(posterPath, 'w1280')}
              alt=""
              fill
              sizes="(min-width: 1024px) 768px, 100vw"
              className="object-cover opacity-60 transition group-hover:opacity-75"
            />
          )}
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-16 place-items-center rounded-full bg-accent text-2xl text-bg shadow-lg transition group-hover:scale-110">
              ▶
            </span>
          </span>
          <span className="sr-only">
            Play {title} ({source.label})
          </span>
        </button>
      )}
    </div>
  );
}
