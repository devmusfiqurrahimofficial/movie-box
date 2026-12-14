'use client';

// Error boundaries must be client components. Never shows error details to users.
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Something went wrong</h1>
      <p className="text-muted">We couldn’t load this page. Please try again in a moment.</p>
      <button
        type="button"
        onClick={reset}
        className="rounded-full bg-accent px-5 py-2 font-medium text-bg hover:bg-accent-hover"
      >
        Try again
      </button>
    </div>
  );
}
