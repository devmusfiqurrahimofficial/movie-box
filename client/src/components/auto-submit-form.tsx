'use client';

import { useRouter } from 'next/navigation';

/** GET form that applies on change (JS) but still has a submit button (no JS). Empty fields are dropped from the URL. */
export function AutoSubmitForm({
  children,
  className,
  action = '/browse',
}: {
  children: React.ReactNode;
  className?: string;
  action?: string;
}) {
  const router = useRouter();
  return (
    <form
      action={action}
      className={className}
      onChange={(e) => e.currentTarget.requestSubmit()}
      onSubmit={(e) => {
        e.preventDefault();
        // Build the URL instead of disabling empty controls (disabled ones stay stuck after Back).
        const params = new URLSearchParams();
        for (const [k, v] of new FormData(e.currentTarget)) if (typeof v === 'string' && v) params.append(k, v);
        router.push(`${action}${params.size ? `?${params}` : ''}`);
      }}
    >
      {children}
    </form>
  );
}
