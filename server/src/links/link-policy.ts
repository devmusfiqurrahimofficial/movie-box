import type { CloudLink } from '../database/schemas/movie-link.schema';

export const MAX_URL_LENGTH = 2048;

export interface LinkInput {
  label: string;
  url: string;
  quality?: string;
  size?: string;
}

/**
 * Server-side link rules: https only, no embedded credentials, host on the allowlist (exact match).
 * Returns the normalized link with `host` derived from the URL, never trusted from the client.
 * Throws Error(message) on violation.
 */
export function toCloudLink(
  input: LinkInput,
  allowedHosts: readonly string[],
): CloudLink {
  if (!URL.canParse(input.url))
    throw new Error(`"${input.label}": not a valid URL`);
  const url = new URL(input.url);
  if (url.protocol !== 'https:')
    throw new Error(`"${input.label}": link must use https`);
  if (url.username || url.password)
    throw new Error(`"${input.label}": link must not contain credentials`);
  // Normalizing percent-encodes non-ASCII, which can push a URL past the schema limit.
  if (url.href.length > MAX_URL_LENGTH)
    throw new Error(`"${input.label}": link is too long`);
  const host = url.hostname.toLowerCase();
  if (!allowedHosts.includes(host))
    throw new Error(`"${input.label}": host ${host} is not allowed`);
  return {
    label: input.label.trim(),
    url: url.href,
    quality: input.quality?.trim() || undefined,
    size: input.size?.trim() || undefined,
    host,
  };
}
