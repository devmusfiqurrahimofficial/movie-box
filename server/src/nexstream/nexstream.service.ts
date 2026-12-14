import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';

/**
 * NexStream (api.codespecters.com) — free embeddable streaming for movies & TV.
 *
 * The API key is domain-locked and only ever used server-side to build the embed
 * URL; the browser receives a ready-to-use iframe src (click-to-loaded, like the
 * Internet Archive / Drive / MEGA players) and never the key itself.
 */
@Injectable()
export class NexStreamService {
  private readonly logger = new Logger(NexStreamService.name);
  private readonly key: string;

  constructor(config: ConfigService<Env, true>) {
    this.key = config.get('NEXSTREAM_API_KEY', { infer: true }) ?? '';
  }

  /** Embed URL for a movie, or null when the key is missing or the id is invalid. */
  movieEmbedUrl(tmdbId: number): string | null {
    if (!this.key || !isTmdbId(tmdbId)) return null;
    return `https://api.codespecters.com/embed/movie/${tmdbId}?apikey=${this.key}`;
  }

  /** Embed URL for a TV episode, or null when the key is missing or any id is invalid. */
  tvEmbedUrl(tmdbId: number, season: number, episode: number): string | null {
    if (
      !this.key ||
      !isTmdbId(tmdbId) ||
      !isTmdbId(season) ||
      !isTmdbId(episode)
    )
      return null;
    return `https://api.codespecters.com/embed/tv/${tmdbId}/${season}/${episode}?apikey=${this.key}`;
  }
}

const isTmdbId = (v: number): boolean => Number.isInteger(v) && v >= 1;
