// Pure admin rules, kept import-free so `node --test` can run them directly.

export interface LinkRow {
  label: string;
  url: string;
  quality: string;
  size: string;
}

/** Mirrors the API DTO so most mistakes are caught before a round trip; the API stays the authority (host allowlist lives there). */
export function validateRows(rows: LinkRow[], published: boolean): string | null {
  if (rows.length > 20) return 'At most 20 links per title';
  for (const [i, r] of rows.entries()) {
    const n = `Link ${i + 1}`;
    const url = r.url.trim();
    if (!r.label.trim()) return `${n}: label is required`;
    if (r.label.trim().length > 100) return `${n}: label is too long (max 100)`;
    if (!url.startsWith('https://') || !URL.canParse(url)) return `${n}: URL must start with https://`;
    if (r.quality.trim() && !/^[\w .+-]{1,20}$/.test(r.quality.trim()))
      return `${n}: quality may only use letters, digits, space, . + -`;
    if (r.size.trim() && !/^\d+(\.\d+)? ?(KB|MB|GB|TB)$/i.test(r.size.trim()))
      return `${n}: size must look like "1.4 GB"`;
  }
  if (published && rows.length === 0) return 'Add at least one link before publishing';
  return null;
}

/** Post-login redirect target: only same-site /admin paths, never `//host` or absolute URLs (open redirect). */
export function safeNext(next: string | null): string {
  return next && /^\/admin(\/|\?|$)/.test(next) && !next.includes('\\') ? next : '/admin';
}
