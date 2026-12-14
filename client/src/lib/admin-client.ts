'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export class AdminApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// Single-flight: parallel 401s share one refresh. Two refreshes with the same token
// would look like token reuse to the API and end the session. The Web Lock serializes
// other tabs too: the next one in line sends the cookie the previous one just rotated.
let refreshing: Promise<boolean> | null = null;
function refresh(): Promise<boolean> {
  const call = () =>
    fetch('/api/auth/refresh', { method: 'POST' })
      .then((r) => r.ok)
      .catch(() => false);
  // navigator.locks is missing on insecure (plain http, non-localhost) origins
  const locked = async (): Promise<boolean> =>
    navigator.locks ? await navigator.locks.request('mb-auth-refresh', call) : call();
  refreshing ??= locked().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

const messageOf = (body: unknown, status: number): string => {
  const m = (body as { message?: unknown } | null)?.message;
  if (typeof m === 'string') return m;
  if (Array.isArray(m)) return m.join('; ');
  return status >= 500 ? 'Server error, try again.' : `Request failed (${status})`;
};

/** Same-origin call to the API through the /api rewrite; refreshes once on 401, then sends the user to login. */
export async function adminFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = () =>
    fetch(`/api${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...init.headers },
    });
  let res = await send();
  if (res.status === 401 && (await refresh())) res = await send();
  if (res.status === 401) {
    window.location.assign(
      `/admin/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
    );
    throw new AdminApiError(401, 'Session expired');
  }
  if (!res.ok) throw new AdminApiError(res.status, messageOf(await res.json().catch(() => null), res.status));
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** GET with loading / error state; `reload` re-runs it. 404 → data null (lets edit pages double as create). */
export function useAdminData<T>(path: string | null) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({
    data: null,
    error: null,
    loading: true,
  });
  const latest = useRef(0); // only the newest request may set state (fast page/filter clicks)
  const load = useCallback(async () => {
    if (!path) return;
    const id = ++latest.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await adminFetch<T>(path);
      if (id === latest.current) setState({ data, error: null, loading: false });
    } catch (e) {
      const err = e as AdminApiError;
      if (id === latest.current) setState({ data: null, error: err.status === 404 ? null : err.message, loading: false });
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return { ...state, reload: load };
}
