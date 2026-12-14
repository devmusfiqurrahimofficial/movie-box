export function Footer() {
  return (
    <footer className="mt-16 border-t border-border/60">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-8 text-sm text-muted sm:px-6">
        <p>
          <span className="font-semibold text-fg">
            Movie<span className="text-accent">Box</span>
          </span>{' '}
          — discover what to watch next.
        </p>
        <p>
          Movie data and images from{' '}
          <a
            href="https://www.themoviedb.org/"
            className="underline hover:text-fg"
            rel="noopener noreferrer"
            target="_blank"
          >
            TMDB
          </a>
          . This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
      </div>
    </footer>
  );
}
