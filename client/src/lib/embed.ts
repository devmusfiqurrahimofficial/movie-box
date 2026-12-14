// On-site players. Only exact, known URL shapes become an iframe src; everything else stays an outbound link.

/** Same rule as the API's ARCHIVE_ID. */
const ARCHIVE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const DRIVE = /^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]{10,200})(?:[/?&#]|$)/;
const MEGA = /^https:\/\/mega\.nz\/(?:file|embed)\/([\w-]{6,64})#([\w-]{16,128})$/;

export const archiveEmbed = (id: string) => (ARCHIVE_ID.test(id) ? `https://archive.org/embed/${id}` : null);
export const archivePage = (id: string) => (ARCHIVE_ID.test(id) ? `https://archive.org/details/${id}` : null);

/** Google Drive / MEGA file link → its official embed player, or null. */
export function embedUrl(url: string): string | null {
  const d = DRIVE.exec(url);
  if (d) return `https://drive.google.com/file/d/${d[1]}/preview`;
  const m = MEGA.exec(url);
  if (m) return `https://mega.nz/embed/${m[1]}#${m[2]}`;
  return null;
}
