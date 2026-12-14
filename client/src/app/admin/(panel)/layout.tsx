import type { Metadata } from 'next';
import Link from 'next/link';
import { LogoutButton } from './logout-button';

export const metadata: Metadata = { title: 'Admin', robots: { index: false } };

const NAV = [
  ['/admin', 'Dashboard'],
  ['/admin/links', 'Links'],
  ['/admin/links/new', 'Add title'],
  ['/admin/import', 'Bulk import'],
] as const;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <nav aria-label="Admin" className="mb-8 flex flex-wrap items-center gap-2 border-b border-border pb-4">
        <span className="mr-4 text-sm font-semibold uppercase tracking-widest text-accent">Admin</span>
        {NAV.map(([href, label]) => (
          // prefetch off: admin data is per-session and fetched client-side anyway
          <Link key={href} href={href} prefetch={false} className="rounded-lg px-3 py-1.5 text-sm hover:bg-surface-2">
            {label}
          </Link>
        ))}
        <div className="ml-auto">
          <LogoutButton />
        </div>
      </nav>
      {children}
    </div>
  );
}
