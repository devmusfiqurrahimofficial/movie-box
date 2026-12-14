import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-24 text-center">
      <p className="text-6xl font-bold text-accent">404</p>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="text-muted">That movie or page doesn’t exist.</p>
      <Link href="/" className="rounded-full bg-surface-2 px-5 py-2 font-medium hover:bg-border">
        Back to home
      </Link>
    </div>
  );
}
