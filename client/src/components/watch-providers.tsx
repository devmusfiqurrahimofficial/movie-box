import Image from 'next/image';
import { AutoSubmitForm } from '@/components/auto-submit-form';
import { tmdbImage } from '@/lib/tmdb-image';
import type { WatchOptions, WatchProvider } from '@/lib/types';

const regionName = (code: string) => new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;

/** Free (incl. ad-supported) legal streaming from TMDB (data by JustWatch); paid options are one link away. */
export function WatchProviders({
  movieId,
  watch,
  region,
  regions,
}: {
  movieId: number;
  watch: WatchOptions | null;
  region: string;
  regions: string[];
}) {
  const options = regions.includes(region) ? regions : [...regions, region].sort();
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      {watch && watch.free.length > 0 ? (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Watch free in {regionName(region)}
          </h3>
          <ul className="flex flex-wrap gap-2">
            {watch.free.map((p) => (
              <li key={p.id}>
                <ProviderLogo provider={p} href={watch.link} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted">
          Not free to stream in {regionName(region)}
          {regions.length > 0 ? ' — pick a country below.' : '.'}
        </p>
      )}
      {watch?.link && watch.stream.length + watch.rent.length + watch.buy.length > 0 && (
        <a
          href={watch.link}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="mt-3 inline-block text-xs text-muted underline hover:text-fg"
        >
          Paid options (subscription, rent, buy)<span className="sr-only"> (opens in a new tab)</span>
        </a>
      )}

      {options.length > 1 && (
        <AutoSubmitForm action={`/movie/${movieId}`} className="mt-4 flex items-center gap-2 text-sm">
          <label htmlFor="watch-region" className="text-muted">
            Country
          </label>
          <select
            id="watch-region"
            name="region"
            defaultValue={region}
            className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-surface-2 px-2"
          >
            {options.map((r) => (
              <option key={r} value={r}>
                {regionName(r)}
              </option>
            ))}
          </select>
          <button type="submit" className="h-9 rounded-lg border border-border px-3 hover:bg-surface-2">
            Show
          </button>
        </AutoSubmitForm>
      )}

      <p className="mt-3 text-xs text-muted">
        Streaming data by{' '}
        <a href="https://www.justwatch.com/" target="_blank" rel="noopener noreferrer" className="underline hover:text-fg">
          JustWatch
        </a>
      </p>
    </div>
  );
}

function ProviderLogo({ provider: p, href }: { provider: WatchProvider; href: string | null }) {
  const logo = p.logoPath ? (
    <Image src={tmdbImage(p.logoPath, 'w185')} alt="" width={44} height={44} className="size-11 rounded-lg" />
  ) : (
    <span className="grid size-11 place-items-center rounded-lg bg-surface-2 text-[10px] leading-tight">{p.name}</span>
  );
  if (!href) return <span title={p.name}>{logo}<span className="sr-only">{p.name}</span></span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer nofollow"
      title={`Watch on ${p.name}`}
      className="block rounded-lg ring-accent transition hover:ring-2 focus-visible:ring-2 focus-visible:outline-none"
    >
      {logo}
      <span className="sr-only">Watch on {p.name} (opens in a new tab)</span>
    </a>
  );
}
