import Link from 'next/link';
import { SearchBox } from './search-box';

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-bg/85 backdrop-blur">
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:gap-6 sm:px-6"
      >
        <Link href="/" className="shrink-0 text-xl font-bold tracking-tight">
          Movie<span className="text-accent">Box</span>
        </Link>
        {/* Phones: the logo is Home and "New"/"Free" are Browse filters, so only Watch + Browse show. */}
        <ul className="flex items-center gap-5 text-sm text-muted">
          <li className="hidden sm:block">
            <Link href="/" className="hover:text-fg">
              Home
            </Link>
          </li>
          <li>
            <Link href="/watch" className="hover:text-fg">
              Watch
            </Link>
          </li>
          <li>
            <Link href="/browse" className="hover:text-fg">
              Browse
            </Link>
          </li>
          <li className="hidden sm:block">
            <Link href="/browse?free=true" className="hover:text-fg">
              Free
            </Link>
          </li>
          <li className="hidden sm:block">
            <Link href="/browse?new=true" className="hover:text-fg">
              New
            </Link>
          </li>
        </ul>
        <div className="ml-auto w-full max-w-md">
          <SearchBox />
        </div>
      </nav>
    </header>
  );
}
