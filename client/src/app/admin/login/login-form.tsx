'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { inputClass } from '@/components/admin/ui';
import { safeNext } from '@/lib/admin-rules';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: form.get('email'), password: form.get('password') }),
      });
      if (res.ok) {
        router.replace(safeNext(params.get('next')));
        router.refresh();
        return;
      }
      setError(
        res.status === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : res.status === 401 || res.status === 400
            ? 'Invalid email or password.'
            : 'Login failed. Try again.',
      );
    } catch {
      setError('Network error. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-6 space-y-4">
      <label className="block text-sm">
        Email
        <input name="email" type="email" required autoComplete="username" maxLength={254} className={`${inputClass} mt-1 w-full`} />
      </label>
      <label className="block text-sm">
        Password
        <input name="password" type="password" required autoComplete="current-password" maxLength={200} className={`${inputClass} mt-1 w-full`} />
      </label>
      {error && (
        <p role="alert" className="text-sm text-accent-hover">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="h-10 w-full rounded-lg bg-accent font-semibold text-bg hover:bg-accent-hover disabled:opacity-60"
      >
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
