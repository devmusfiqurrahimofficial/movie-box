'use client';

import { useState } from 'react';
import { ghostButtonClass } from '@/components/admin/ui';

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      className={ghostButtonClass}
      onClick={async () => {
        setBusy(true);
        await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
        window.location.assign('/admin/login'); // full reload drops any cached admin state
      }}
    >
      Log out
    </button>
  );
}
