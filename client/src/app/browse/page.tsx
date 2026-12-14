import type { Metadata } from 'next';
import { AutoSubmitForm } from '@/components/auto-submit-form';
import { MovieGrid } from '@/components/movie-grid';
import { Pagination } from '@/components/pagination';
import { api, qs } from '@/lib/api';
import { LANGUAGES, parseBrowseParams, SORTS } from '@/lib/browse-params';
import type { MoviePage } from '@/lib/types';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = {
  title: 'Browse movies',
  description: 'Filter movies by genre, year, rating and language.',
};

const RATINGS = [9, 8, 7, 6, 5];

export default async function BrowsePage({ searchParams }: Props) {
  const p = parseBrowseParams(await searchParams);
  const [genres, data] = await Promise.all([
    api<{ id: number; name: string }[]>('/movies/genres', { next: { revalidate: 86_400 } }),
    api<MoviePage>(`/movies/discover${qs({ ...p })}`, { next: { revalidate: 300 } }),
  ]);
  const thisYear = new Date().getFullYear();
  const field = 'h-10 rounded-lg border border-border bg-surface px-3 text-sm focus:border-accent focus:outline-none';

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-2xl font-bold">{p.free ? 'Free to watch' : p.new ? 'New releases' : 'Browse movies'}</h1>

      <AutoSubmitForm className="mt-6 flex flex-wrap items-end gap-3">
        <Select label="Genre" name="genre" value={p.genre} className={field}>
          <option value="">All genres</option>
          {genres.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </Select>
        <Select label="Year" name="year" value={p.year} className={field}>
          <option value="">Any year</option>
          {Array.from({ length: 60 }, (_, i) => thisYear + 1 - i).map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </Select>
        <Select label="Rating" name="rating" value={p.rating} className={field}>
          <option value="">Any rating</option>
          {RATINGS.map((r) => (
            <option key={r} value={r}>{r}+</option>
          ))}
        </Select>
        <Select label="Language" name="lang" value={p.lang} className={field}>
          <option value="">Any language</option>
          {Object.entries(LANGUAGES).map(([code, name]) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </Select>
        <Select label="Sort by" name="sort" value={p.sort} className={field}>
          {Object.entries(SORTS).map(([key, name]) => (
            <option key={key} value={key}>{name}</option>
          ))}
        </Select>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="new" value="true" defaultChecked={p.new} className="size-4 accent-accent" />
          New releases only
        </label>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="free" value="true" defaultChecked={p.free} className="size-4 accent-accent" />
          Free to watch only
        </label>
        <button type="submit" className="h-10 rounded-lg bg-accent px-4 text-sm font-semibold text-bg hover:bg-accent-hover">
          Apply
        </button>
      </AutoSubmitForm>

      <p className="mt-6 text-sm text-muted" aria-live="polite">
        {data.totalResults.toLocaleString('en-US')} movies
      </p>
      {data.results.length > 0 ? (
        <div className="mt-4">
          <MovieGrid movies={data.results} />
        </div>
      ) : (
        <p className="mt-6 text-muted">No movies match these filters.</p>
      )}

      <Pagination basePath="/browse" params={{ ...p, page: undefined }} page={data.page} totalPages={data.totalPages} />
    </div>
  );
}

function Select({
  label,
  name,
  value,
  className,
  children,
}: {
  label: string;
  name: string;
  value: string | number | undefined;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}
      {/* key resets the uncontrolled select when the URL (and so the default) changes */}
      <select key={String(value ?? '')} name={name} defaultValue={value ?? ''} className={`${className} text-fg`}>
        {children}
      </select>
    </label>
  );
}
