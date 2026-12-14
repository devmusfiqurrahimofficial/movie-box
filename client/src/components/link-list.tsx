import type { CloudLink } from '@/lib/types';

/** Server validates links (https + host allowlist); this re-check stops a bad row from ever becoming an href. */
const isSafe = (url: string) => url.startsWith('https://') && URL.canParse(url);

export function LinkList({ links }: { links: CloudLink[] }) {
  const safe = links.filter((l) => isSafe(l.url));
  if (safe.length === 0) {
    return <p className="text-muted">Not available to watch yet.</p>;
  }
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
      {safe.map((l, i) => (
        <li key={`${l.url}-${i}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
          <span className="min-w-32 flex-1 break-words font-medium">{l.label}</span>
          <span className="flex gap-2 text-xs text-muted">
            {l.quality && <span className="rounded bg-surface-2 px-2 py-0.5">{l.quality}</span>}
            {l.size && <span className="rounded bg-surface-2 px-2 py-0.5">{l.size}</span>}
            <span className="rounded bg-surface-2 px-2 py-0.5">{l.host}</span>
          </span>
          <a
            href={l.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-bg hover:bg-accent-hover"
          >
            Open<span className="sr-only"> {l.label} on {l.host} (opens in a new tab)</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
