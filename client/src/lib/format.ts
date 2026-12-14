export const year = (date: string | null) => (date ? date.slice(0, 4) : null);

export const runtime = (minutes: number | null) =>
  minutes ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : null;
