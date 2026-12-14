// Small shared admin styles/components.

export const inputClass =
  'h-10 rounded-lg border border-border bg-surface px-3 text-sm focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/40';

export const buttonClass =
  'inline-flex h-9 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-bg hover:bg-accent-hover disabled:opacity-60';

export const ghostButtonClass =
  'inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:border-accent disabled:opacity-60';

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-sm text-accent-hover">
      {message}
    </p>
  );
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <p role="status" className="py-10 text-center text-muted">
      {label}
    </p>
  );
}
