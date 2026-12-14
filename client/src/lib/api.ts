import { notFound } from 'next/navigation';

/** Server-side only: talks to the API over the internal URL (never exposed to the browser). */
const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';
// Lets these server-side calls skip the API's per-IP throttle (every visitor's render comes from this IP).
const INTERNAL_TOKEN = process.env.INTERNAL_API_TOKEN;

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API request failed (${status})`);
  }
}

type FetchOptions = RequestInit & { next?: { revalidate?: number | false } };

/** GET JSON from the API. 404 → Next's not-found page; anything else non-2xx → ApiError (caught by error.tsx). */
export async function api<T>(path: string, init: FetchOptions = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      headers: {
        accept: 'application/json',
        ...(INTERNAL_TOKEN && { 'x-internal-token': INTERNAL_TOKEN }),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(503); // API unreachable
  }
  if (res.status === 404) notFound();
  if (!res.ok) throw new ApiError(res.status);
  return (await res.json()) as T;
}

/** Build a query string, dropping empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}
